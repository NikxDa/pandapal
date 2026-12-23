import { backgrounds, defaultBackground } from "../lib/backgrounds";
import { index, integer, sqliteTable, text } from "drizzle-orm/sqlite-core";

const timestamps = () => ({
  createdAt: integer({ mode: "timestamp_ms" }).notNull(),
  updatedAt: integer({ mode: "timestamp_ms" }).notNull(),
});

// Better Auth's adapter expects these exact table and field names.
export const user = sqliteTable("user", {
  id: text().primaryKey(),
  name: text().notNull(),
  email: text().notNull().unique(),
  emailVerified: integer({ mode: "boolean" }).notNull().default(false),
  image: text(),
  ...timestamps(),
});
const userReference = () =>
  text()
    .notNull()
    .references(() => user.id, { onDelete: "cascade" });
export const session = sqliteTable(
  "session",
  {
    id: text().primaryKey(),
    expiresAt: integer({ mode: "timestamp_ms" }).notNull(),
    token: text().notNull().unique(),
    ipAddress: text(),
    userAgent: text(),
    userId: userReference(),
    ...timestamps(),
  },
  (table) => [index("sessions_by_user").on(table.userId)],
);
export const account = sqliteTable(
  "account",
  {
    id: text().primaryKey(),
    accountId: text().notNull(),
    providerId: text().notNull(),
    userId: userReference(),
    accessToken: text(),
    refreshToken: text(),
    idToken: text(),
    accessTokenExpiresAt: integer({ mode: "timestamp_ms" }),
    refreshTokenExpiresAt: integer({ mode: "timestamp_ms" }),
    scope: text(),
    password: text(),
    ...timestamps(),
  },
  (table) => [index("accounts_by_user").on(table.userId)],
);
export const verification = sqliteTable("verification", {
  id: text().primaryKey(),
  identifier: text().notNull(),
  value: text().notNull(),
  expiresAt: integer({ mode: "timestamp_ms" }).notNull(),
  ...timestamps(),
});
export const rateLimit = sqliteTable("rateLimit", {
  id: text().primaryKey(),
  key: text().notNull().unique(),
  count: integer().notNull(),
  lastRequest: integer().notNull(),
});

export const paymentProfiles = sqliteTable("payment_profiles", {
  ownerId: userReference().primaryKey(),
  handle: text().notNull().unique(),
  displayName: text().notNull().default(""),
  avatar: text(),
  accountHolder: text().notNull(),
  iban: text().notNull(),
  bic: text().notNull(),
  wiseTag: text().notNull().default(""),
  revTag: text().notNull().default(""),
  weroContact: text().notNull().default(""),
  requestsOnly: integer({ mode: "boolean" }).notNull().default(false),
  themeHue: integer().notNull().default(246),
  paypalUsername: text().notNull(),
  background: text({ enum: backgrounds }).notNull().default(defaultBackground),
});
export type PaymentProfile = Omit<typeof paymentProfiles.$inferSelect, "ownerId">;
export const previousHandles = sqliteTable(
  "previous_handles",
  {
    handle: text().primaryKey(),
    ownerId: text().references(() => paymentProfiles.ownerId, { onDelete: "set null" }),
  },
  (table) => [index("previous_handles_by_owner").on(table.ownerId)],
);
const requestStatuses = ["open", "paid", "revoked"] as const;
export const paymentRequests = sqliteTable(
  "payment_requests",
  {
    token: text().primaryKey(),
    ownerId: text()
      .notNull()
      .references(() => paymentProfiles.ownerId),
    paymentReportId: text(),
    amountInCents: integer().notNull(),
    note: text().notNull(),
    status: text({ enum: requestStatuses }).notNull().default("open"),
    createdAt: integer({ mode: "timestamp_ms" }).notNull(),
  },
  (table) => [index("requests_by_owner").on(table.ownerId, table.createdAt)],
);
export const statusHistory = sqliteTable("status_history", {
  id: integer().primaryKey(),
  requestToken: text()
    .notNull()
    .references(() => paymentRequests.token),
  actorId: userReference(),
  status: text({ enum: requestStatuses }).notNull(),
  changedAt: integer({ mode: "timestamp_ms" }).notNull(),
});
