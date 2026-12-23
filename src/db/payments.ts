import { isPaymentEnabled } from "../lib/payment";
import { randomBytes } from "node:crypto";
import { and, desc, eq, getTableColumns, isNull, ne } from "drizzle-orm";
import { database } from "./index";
import { paymentProfiles, paymentRequests, statusHistory, type PaymentProfile } from "./schema";

const { ownerId: ownerColumn, ...publicProfileColumns } = getTableColumns(paymentProfiles);

export function getOwnerProfile(ownerId: string) {
  return database
    .select(publicProfileColumns)
    .from(paymentProfiles)
    .where(eq(ownerColumn, ownerId))
    .get();
}
export function getPublicProfile(handle: string) {
  return database
    .select(publicProfileColumns)
    .from(paymentProfiles)
    .where(eq(paymentProfiles.handle, handle))
    .get();
}

export function saveSettings(
  ownerId: string,
  settings: Pick<PaymentProfile, "handle" | "themeHue" | "displayName"> & {
    avatar?: string | null;
  },
) {
  return database.transaction((transaction) => {
    const existing = transaction
      .select({ handle: paymentProfiles.handle })
      .from(paymentProfiles)
      .where(eq(ownerColumn, ownerId))
      .get();
    if (existing) {
      if (existing.handle !== settings.handle) return false;
      transaction
        .update(paymentProfiles)
        .set({
          themeHue: settings.themeHue,
          displayName: settings.displayName,
          avatar: settings.avatar,
        })
        .where(eq(ownerColumn, ownerId))
        .run();
      return true;
    }
    return (
      transaction
        .insert(paymentProfiles)
        .values({ ownerId, ...settings, accountHolder: "", iban: "", bic: "", paypalUsername: "" })
        .onConflictDoNothing()
        .run().changes === 1
    );
  });
}

export function savePaymentMethods(
  ownerId: string,
  methods: Omit<PaymentProfile, "handle" | "background" | "themeHue" | "displayName" | "avatar">,
) {
  database.update(paymentProfiles).set(methods).where(eq(ownerColumn, ownerId)).run();
}

export function listPaymentRequests(ownerId: string) {
  return database
    .select({
      token: paymentRequests.token,
      amountInCents: paymentRequests.amountInCents,
      note: paymentRequests.note,
      paymentReportId: paymentRequests.paymentReportId,
      status: paymentRequests.status,
      createdAt: paymentRequests.createdAt,
    })
    .from(paymentRequests)
    .where(eq(paymentRequests.ownerId, ownerId))
    .orderBy(desc(paymentRequests.createdAt))
    .all();
}
export function getPaymentRequest(token: string) {
  return database
    .select({ ...getTableColumns(paymentRequests), profile: publicProfileColumns })
    .from(paymentRequests)
    .innerJoin(paymentProfiles, eq(paymentRequests.ownerId, ownerColumn))
    .where(eq(paymentRequests.token, token))
    .get();
}
export function createPaymentRequest(ownerId: string, amountInCents: number, note: string) {
  const profile = getOwnerProfile(ownerId);
  if (!profile || !isPaymentEnabled(profile)) return;
  const token = randomBytes(18).toString("base64url");
  database
    .insert(paymentRequests)
    .values({
      token,
      ownerId,
      amountInCents,
      note,
      createdAt: new Date(),
    })
    .run();
  return token;
}
export function editPaymentRequest(
  ownerId: string,
  token: string,
  amountInCents: number,
  note: string,
) {
  return database
    .update(paymentRequests)
    .set({ amountInCents, note })
    .where(and(eq(paymentRequests.ownerId, ownerId), eq(paymentRequests.token, token)))
    .run().changes;
}
export function reportPayment(token: string) {
  const paymentReportId = randomBytes(24).toString("base64url");
  const result = database
    .update(paymentRequests)
    .set({ paymentReportId })
    .where(
      and(
        eq(paymentRequests.token, token),
        eq(paymentRequests.status, "open"),
        isNull(paymentRequests.paymentReportId),
      ),
    )
    .run();
  return result.changes ? paymentReportId : undefined;
}

export function undoPaymentReport(token: string, reportId: string) {
  database
    .update(paymentRequests)
    .set({ paymentReportId: null })
    .where(
      and(
        eq(paymentRequests.token, token),
        eq(paymentRequests.status, "open"),
        eq(paymentRequests.paymentReportId, reportId),
      ),
    )
    .run();
}

export function updateRequestStatus(ownerId: string, token: string, status: string) {
  if (status === "dismiss") {
    database
      .update(paymentRequests)
      .set({ paymentReportId: null })
      .where(
        and(
          eq(paymentRequests.ownerId, ownerId),
          eq(paymentRequests.token, token),
          eq(paymentRequests.status, "open"),
        ),
      )
      .run();
    return;
  }
  if (status !== "paid" && status !== "open" && status !== "revoked") return;
  database.transaction((transaction) => {
    const result = transaction
      .update(paymentRequests)
      .set({ status, paymentReportId: null })
      .where(
        and(
          eq(paymentRequests.token, token),
          eq(paymentRequests.ownerId, ownerId),
          ne(paymentRequests.status, "revoked"),
          ne(paymentRequests.status, status),
        ),
      )
      .run();
    if (result.changes)
      transaction
        .insert(statusHistory)
        .values({
          requestToken: token,
          actorId: ownerId,
          status,
          changedAt: new Date(),
        })
        .run();
  });
}
