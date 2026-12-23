import QRCode from "qrcode";
import type { PaymentProfile } from "../db/schema";

import { formatDecimal } from "./amount.ts";
export { parseAmountInCents, formatDecimal } from "./amount.ts";

export const formatEuros = (amountInCents: number) =>
  new Intl.NumberFormat("de-DE", { style: "currency", currency: "EUR" }).format(
    amountInCents / 100,
  );

export function getRecipientName(profile: PaymentProfile) {
  return profile.displayName || profile.accountHolder || "@" + profile.handle;
}

export function formatIban(iban: string) {
  return iban.match(/.{1,4}/g)?.join(" ") ?? "";
}

export function isValidGermanIban(iban: string) {
  return /^DE\d{20}$/.test(iban) && BigInt(iban.slice(4) + "1314" + iban.slice(2, 4)) % 97n === 1n;
}
export const maxHandleChanges = 5;

export function parseSettings(formData: FormData) {
  const handle = String(formData.get("handle") ?? "")
    .trim()
    .toLowerCase();
  if (!/^[a-z0-9_]{3,30}$/.test(handle))
    throw Error("Bitte 3–30 Buchstaben (a–z), Ziffern oder Unterstriche verwenden.");
  const themeHue = Number(formData.get("themeHue") ?? 246);
  if (!Number.isInteger(themeHue) || themeHue < 0 || themeHue > 359)
    throw Error("Bitte einen gültigen Farbton wählen.");
  const displayName = String(formData.get("displayName") ?? "").trim();
  if (displayName.length > 70 || /[\p{Cc}]/u.test(displayName))
    throw Error("Bitte einen Anzeigenamen mit maximal 70 Zeichen eingeben.");
  return { handle, themeHue, displayName, requestsOnly: !formData.has("publicLink") };
}

export function isPaymentEnabled(profile: PaymentProfile) {
  return Boolean(
    profile.iban ||
    profile.paypalUsername ||
    profile.wiseTag ||
    profile.revTag ||
    profile.weroContact,
  );
}

export function parsePaymentMethods(formData: FormData) {
  const readField = (key: string) => String(formData.get(key) ?? "").trim();
  const accountHolder = readField("accountHolder");
  const paypalUsername = readField("paypalUsername");
  const iban = readField("iban").replace(/\s/g, "").toUpperCase();
  const bic = readField("bic").toUpperCase();
  const wiseTag = readField("wiseTag").replace(/^@/, "");
  const revTag = readField("revTag").replace(/^@/, "");
  const contact = readField("weroContact");
  const isEmail = contact.includes("@");
  const weroContact = isEmail
    ? contact
    : contact
        .replace(/[\s()-]/g, "")
        .replace(/^00/, "+")
        .replace(/^0/, "+49");
  if (wiseTag && !/^[a-zA-Z0-9][a-zA-Z0-9._-]{0,49}$/.test(wiseTag))
    throw Error("Bitte nur den Wisetag eingeben.");
  if (revTag && !/^[a-zA-Z0-9][a-zA-Z0-9._-]{0,29}$/.test(revTag))
    throw Error("Bitte nur den Revtag eingeben.");
  if (
    contact &&
    (isEmail
      ? contact.length > 254 || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(contact)
      : !/^\+[1-9]\d{6,14}$/.test(weroContact))
  )
    throw Error("Bitte eine E-Mail-Adresse oder Mobilnummer für Wero eingeben.");
  if (!iban && !paypalUsername && !wiseTag && !revTag && !weroContact)
    throw Error("Bitte mindestens eine Zahlungsart einrichten.");
  if (iban && !isValidGermanIban(iban)) throw Error("Bitte eine gültige deutsche IBAN eingeben.");
  if (iban && (!accountHolder || accountHolder.length > 70 || /[\p{Cc}]/u.test(accountHolder)))
    throw Error("Bitte den Kontoinhaber wie bei der Bank angeben.");
  if (bic && (!iban || !/^[A-Z]{6}[A-Z0-9]{2}([A-Z0-9]{3})?$/.test(bic)))
    throw Error("Bitte BIC und IBAN prüfen.");
  if (paypalUsername && !/^[a-zA-Z0-9]{1,20}$/.test(paypalUsername))
    throw Error("Bitte nur den PayPal.Me-Namen eingeben.");
  return {
    accountHolder: iban ? accountHolder : "",
    iban,
    bic,
    paypalUsername,
    wiseTag,
    revTag,
    weroContact,
  };
}

export function getPaymentMethods(
  recipient: Pick<
    PaymentProfile,
    "accountHolder" | "iban" | "bic" | "paypalUsername" | "wiseTag" | "revTag" | "weroContact"
  >,
  amountInCents: number,
) {
  const actions = [];
  if (recipient.iban) {
    const payload = [
      "BCD",
      "002",
      "1",
      "SCT",
      recipient.bic,
      recipient.accountHolder,
      recipient.iban,
      "EUR" + formatDecimal(amountInCents, "."),
    ];
    const fields = [
      ["Kontoinhaber", recipient.accountHolder],
      ["IBAN", formatIban(recipient.iban), recipient.iban],
      ["BIC", recipient.bic],
      ["Betrag", formatDecimal(amountInCents)],
    ];
    actions.push({
      kind: "bank" as const,
      fields: fields.filter(([, fieldValue]) => fieldValue),
      payload: payload.join("\n"),
    });
  }
  if (recipient.paypalUsername)
    actions.push({
      kind: "paypal" as const,
      href: `https://paypal.me/${recipient.paypalUsername}/${formatDecimal(amountInCents, ".")}`,
    });
  if (recipient.wiseTag)
    actions.push({
      kind: "wise" as const,
      href: "https://wise.com/pay/me/" + recipient.wiseTag,
    });
  if (recipient.revTag)
    actions.push({
      kind: "revolut" as const,
      href: "https://revolut.me/" + recipient.revTag + "?currency=EUR&amount=" + amountInCents,
    });
  if (recipient.weroContact)
    actions.push({
      kind: "wero" as const,
      fields: [
        [recipient.weroContact.includes("@") ? "E-Mail" : "Mobilnummer", recipient.weroContact],
        ["Betrag", formatDecimal(amountInCents)],
      ],
    });
  return actions;
}
export const generateGiroCode = (payload: string) =>
  QRCode.toDataURL([{ data: Buffer.from(payload), mode: "byte" }], {
    errorCorrectionLevel: "M",
    margin: 4,
    scale: 9,
  });
