import { randomBytes, timingSafeEqual } from "node:crypto";
import { betterAuth } from "better-auth";
import { drizzleAdapter } from "better-auth/adapters/drizzle";
import { database } from "../db";

export const siteOrigin = new URL(
  process.env.BETTER_AUTH_URL || "http://localhost:4321",
).origin;
const secret =
  process.env.BETTER_AUTH_SECRET ||
  (import.meta.env.DEV ? randomBytes(32).toString("hex") : "");
if (secret.length < 32)
  throw Error(
    "Set BETTER_AUTH_SECRET to a random secret of at least 32 characters.",
  );
const inviteCode = process.env.INVITE_CODE?.trim();
export const isRegistrationEnabled = Boolean(inviteCode);

export function isValidInviteCode(value: string) {
  if (!inviteCode) return false;
  const expected = Buffer.from(inviteCode);
  const submitted = Buffer.from(value.trim());
  return expected.length === submitted.length && timingSafeEqual(expected, submitted);
}

export const auth = betterAuth({
  baseURL: siteOrigin,
  secret,
  database: drizzleAdapter(database, { provider: "sqlite" }),
  emailAndPassword: { enabled: true, disableSignUp: !isRegistrationEnabled, minPasswordLength: 10 },
  rateLimit: { enabled: true, storage: "database" },
});
