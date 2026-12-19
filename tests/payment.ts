import { test } from "node:test";
import assert from "node:assert/strict";
import {
  parseAmountInCents,
  parseSettings,
  parsePaymentMethods,
  getPaymentMethods,
  generateGiroCode,
  isValidGermanIban,
} from "../src/lib/payment.ts";
import { PNG } from "pngjs";
import jsQR from "jsqr";

test("Euro input uses integer units and rejects ambiguous inputs", () => {
  for (const value of ["25,50", "25.50", "25,5"])
    assert.equal(parseAmountInCents(value), 2550);
  for (const value of ["-2", "0", "1.000", "1e3", "1,2.4", "9999999999"])
    assert.equal(parseAmountInCents(value), 0);
});
test("EPC round trip with UTF-8 name and optional BIC", async () => {
  const iban = "DE89370400440532013000";
  assert.ok(!isValidGermanIban(iban.slice(0, -1) + "1"));
  for (const bic of ["", "COBADEFFXXX"]) {
    const data = new FormData();
    for (const [fieldName, fieldValue] of Object.entries({
      iban,
      bic,
      accountHolder: "Jörg Müller",
      handle: "test",
    }))
      data.set(fieldName, fieldValue);
    const bank = getPaymentMethods({ ...parseSettings(data), ...parsePaymentMethods(data) }, 2550)[0];
    if (bank.kind !== "bank") assert.fail();
    const png = PNG.sync.read(
      Buffer.from(
        (await generateGiroCode(bank.payload)).split(",")[1],
        "base64",
      ),
    );
    const decoded = jsQR(
      new Uint8ClampedArray(png.data),
      png.width,
      png.height,
    );
    assert.equal(
      decoded?.data,
      [
        "BCD",
        "002",
        "1",
        "SCT",
        bic,
        "Jörg Müller",
        iban,
        "EUR25.50",
      ].join("\n"),
    );
  }
});
