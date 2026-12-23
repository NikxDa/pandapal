import { maxHandleChanges } from "../src/lib/payment.ts";
import { test } from "node:test";
import assert from "node:assert/strict";
import { mkdtempSync, rmSync } from "node:fs";
import { spawn } from "node:child_process";
import { tmpdir } from "node:os";
import { randomBytes } from "node:crypto";
import { setTimeout as delay } from "node:timers/promises";

test("SSR accounts, live profiles, isolation, status and logout", async (testContext) => {
  const dataDirectory = mkdtempSync(tmpdir() + "/panda-");
  const origin = "http://127.0.0.1:14328";
  const inviteCode = randomBytes(24).toString("hex");
  const server = spawn(process.execPath, ["dist/server/entry.mjs"], {
    stdio: "inherit",
    env: {
      ...process.env,
      PORT: "14328",
      HOST: "127.0.0.1",
      DATA_DIR: dataDirectory,
      BETTER_AUTH_URL: origin,
      INVITE_CODE: inviteCode,
      BETTER_AUTH_SECRET: randomBytes(32).toString("hex"),
    },
  });
  testContext.after(() => {
    server.kill();
    rmSync(dataDirectory, { recursive: true, force: true });
  });
  const get = (requestPath: string, cookie = "") =>
    fetch(origin + requestPath, { headers: { cookie }, redirect: "manual" });
  for (let attempt = 0; attempt < 60; attempt++) {
    try {
      await get("/");
      break;
    } catch {
      await delay(100);
    }
  }
  assert.equal((await get("/")).status, 200);
  const signupPage = await get("/register");
  assert.equal(signupPage.headers.get("referrer-policy"), "same-origin");
  for (const invalidOrigin of ["null", "https://unrelated.example"]) {
    const rejectedSignup = await fetch(origin + "/action", {
      method: "POST",
      headers: { origin: invalidOrigin, "sec-fetch-site": "same-origin" },
      body: new URLSearchParams({ action: "register" }),
      redirect: "manual",
    });
    assert.equal(rejectedSignup.status, 403);
  }
  const post = (cookie: string, action: string, fields: Record<string, string> = {}) =>
    fetch(origin + "/action", {
      method: "POST",
      headers: { cookie, origin, "sec-fetch-site": "same-origin" },
      redirect: "manual",
      body: new URLSearchParams({ action, ...fields }),
    });
  const password = "Example12345!";
  const invalidInvites: Record<string, string>[] = [{}, { inviteCode: "wrong" }];
  for (const fields of invalidInvites) {
    const rejected = await post("", "register", { email: "a@example.org", password, ...fields });
    assert.equal(rejected.headers.get("location"), "/register?error=invite");
    assert.equal(rejected.headers.getSetCookie().length, 0);
  }
  async function authenticate(email: string, action = "register") {
    const response = await post("", action, {
      email,
      password,
      ...(action === "register" ? { inviteCode } : {}),
    });
    assert.equal(response.headers.get("location"), "/dashboard");
    const cookie = response.headers
      .getSetCookie()
      .map((cookieHeader) => cookieHeader.split(";")[0])
      .join("; ");
    assert.ok(cookie);
    return cookie;
  }
  const ownerCookie = await authenticate("a@example.org"),
    otherUserCookie = await authenticate("b@example.org");
  for (const route of ["/dashboard", "/settings", "/payment-methods"]) {
    assert.equal((await get(route)).headers.get("location"), "/");
    assert.equal((await get(route, ownerCookie)).status, 200);
  }
  const enabledSwitch = /role="switch"[^>]*checked/;
  assert.match(await (await get("/settings", ownerCookie)).text(), enabledSwitch);
  const settings = { handle: "nik", themeHue: "180", publicLink: "on" };
  assert.equal(
    (await post(ownerCookie, "settings", settings)).headers.get("location"),
    "/payment-methods",
  );
  assert.match(
    (await post(otherUserCookie, "settings", settings)).headers.get("location")!,
    /error/,
  );
  const quickLink = "/@nik/25,50";
  assert.equal((await get(quickLink)).status, 404);
  assert.equal(
    (await post(ownerCookie, "create", { amount: "20" })).headers.get("location"),
    "/payment-methods",
  );
  const setup = {
    password,
    paypalUsername: "name",
    iban: "DE89370400440532013000",
    accountHolder: "Jörg Müller",
  };
  assert.equal(
    (await post(ownerCookie, "payment-methods", setup)).headers.get("location"),
    "/dashboard",
  );
  assert.match(await (await get("/payment-methods", ownerCookie)).text(), /DE89 3704/);
  assert.doesNotMatch(await (await get("/settings", ownerCookie)).text(), /DE89 3704/);
  assert.match(
    (await get(quickLink + "?method=paypal")).headers.get("location")!,
    /paypal\.me\/name\/25\.50$/,
  );
  const redirectLocation = (
    await post(ownerCookie, "create", {
      amount: "12",
      note: "Original",
    })
  ).headers.get("location")!;
  const token = redirectLocation.split("#r-")[1];
  assert.ok(token);
  const edit = await post(ownerCookie, "edit", { token, amount: "25,50", note: "<script>pizza" });
  assert.equal(edit.headers.get("location"), redirectLocation);
  await post(otherUserCookie, "edit", { token, amount: "10", note: "Unauthorized" });
  await post(ownerCookie, "edit", { token, amount: "0", note: "Invalid" });
  assert.match(await (await get("/dashboard", ownerCookie)).text(), new RegExp(token));
  assert.doesNotMatch(await (await get("/dashboard", otherUserCookie)).text(), new RegExp(token));
  assert.equal(
    (await post(ownerCookie, "settings", { ...settings, themeHue: "32" })).headers.get("location"),
    "/settings?saved=1",
  );
  assert.match(await (await get(quickLink + "?method=bank")).text(), /DE89 3704/);
  const requestPath = "/r/" + token;
  await post(ownerCookie, "settings", { handle: "nik" });
  assert.doesNotMatch(await (await get("/settings", ownerCookie)).text(), enabledSwitch);
  assert.equal((await get(quickLink)).status, 404);
  assert.match(
    await (await get("/settings", ownerCookie)).text(),
    /<iframe src="\/settings\/preview"/,
  );
  assert.equal((await get("/settings/preview")).status, 401);
  const preview = await get("/settings/preview", ownerCookie);
  assert.equal(preview.status, 200);
  assert.equal(preview.headers.get("x-frame-options"), "SAMEORIGIN");
  assert.match(await preview.text(), /checkout__card" inert/);
  assert.match(await (await get(requestPath + "?method=bank")).text(), /DE89 3704/);
  await post(ownerCookie, "settings", { ...settings, themeHue: "32" });
  assert.match(await (await get(quickLink)).text(), /--theme-hue:\s*32/);
  assert.doesNotMatch(await (await get(quickLink)).text(), /Als bezahlt markieren/);
  await post(otherUserCookie, "status", { token, status: "paid" });
  const options = await (await get(requestPath)).text();
  assert.match(options, /--theme-hue:\s*32/);
  assert.match(options, /value="bank"/);
  assert.match(options, /value="paypal"/);
  assert.doesNotMatch(options, /DE8937|GiroCode|paypal.me\/name|site-header/);
  assert.match(options, /Wie möchtest du bezahlen/);
  assert.match(options, /Als bezahlt markieren/);
  assert.match(options, /&lt;script/);
  assert.equal(options.match(/type="radio"/g)?.length, 2);
  const paypalPath = requestPath + "?method=paypal";
  const paypalRedirect = await get(paypalPath);
  assert.equal(paypalRedirect.status, 303);
  assert.equal(paypalRedirect.headers.get("location"), "https://paypal.me/name/25.50");
  const bankPath = requestPath + "?method=bank";
  const html = await (await get(bankPath)).text();
  assert.doesNotMatch(html, /paypal.me\/name/);
  assert.match(html, /DE89 3704 0044 0532 0130 00/);
  assert.match(html, /data-copy="DE89370400440532013000"/);
  assert.doesNotMatch(html, /data:image\/png/);
  const qrPath = bankPath + "&tab=qr";
  const qrPage = await (await get(qrPath)).text();
  assert.match(qrPage, /data:image\/png/);
  assert.doesNotMatch(qrPage, /transfer__fields/);
  assert.match(html, /&lt;script/);
  const replacement = { paypalUsername: "newname" };
  const anonymousSave = await post("", "payment-methods", { ...replacement, password });
  assert.equal(anonymousSave.headers.get("location"), "/");
  for (const fields of [replacement, { ...replacement, password: "incorrect-password" }]) {
    const rejected = await post(ownerCookie, "payment-methods", fields);
    assert.match(rejected.headers.get("location")!, /^\/payment-methods\?error=/);
    assert.match(await (await get("/payment-methods", ownerCookie)).text(), /DE89 3704/);
  }
  const newMethods = {
    password,
    paypalUsername: "newname",
    revTag: "nik",
    weroContact: "nik@example.org",
  };
  assert.equal(
    (await post(ownerCookie, "payment-methods", newMethods)).headers.get("location"),
    "/payment-methods?saved=1",
  );
  assert.match((await get(quickLink + "?method=paypal")).headers.get("location")!, /newname/);
  const updatedOptions = await (await get(requestPath)).text();
  assert.match(updatedOptions, /value="revolut"/);
  assert.match(updatedOptions, /value="wero"/);
  assert.doesNotMatch(updatedOptions, /value="bank"/);
  assert.doesNotMatch(await (await get(bankPath)).text(), /DE89 3704/);
  assert.equal((await get(paypalPath)).headers.get("location"), "https://paypal.me/newname/25.50");
  await post(ownerCookie, "payment-methods", { ...setup, ...newMethods });
  assert.match(await (await get(qrPath)).text(), /GiroCode/);
  async function assertMenuEdit(status: string) {
    const edited = await post(ownerCookie, "edit", { token, amount: "42", note: status });
    assert.equal(edited.headers.get("location"), redirectLocation);
    const dashboard = await (await get("/dashboard", ownerCookie)).text();
    const menu = dashboard.match(/<form[^>]*class="request-menu"[^>]*>(.*?)<\/form>/s)?.[1];
    assert.ok(menu);
    assert.equal(
      dashboard.split("</table>")[0].match(/<button[^>]*popovertarget="edit-request"/g)?.length,
      1,
    );
    assert.match(menu, /popovertarget="edit-request"/);
    assert.match(menu, /data-amount="42,00"/);
    assert.ok(menu.includes('data-note="' + status + '"'));
    assert.ok(dashboard.includes("badge--" + status));
  }
  await fetch(origin + requestPath, {
    method: "POST",
    headers: { origin, "sec-fetch-site": "same-origin" },
    body: new URLSearchParams({ action: "report" }),
    redirect: "manual",
  });
  await assertMenuEdit("reported");
  await post(ownerCookie, "status", { token, status: "paid" });
  await assertMenuEdit("paid");
  assert.match(await (await get(requestPath)).text(), /Als bezahlt markiert/);
  assert.equal((await get(paypalPath)).status, 200);
  assert.doesNotMatch(await (await get(requestPath)).text(), /Als bezahlt markieren/);
  assert.doesNotMatch(await (await get(qrPath)).text(), /GiroCode/);
  await post(ownerCookie, "status", { token, status: "open" });
  assert.match(await (await get(qrPath)).text(), /GiroCode/);
  await post(ownerCookie, "status", { token, status: "revoked" });
  await assertMenuEdit("revoked");
  assert.equal((await get(requestPath)).status, 404);
  const rename = async (handle: string, confirmedHandle = "") =>
    (
      await post(ownerCookie, "settings", { handle, confirmedHandle, publicLink: "on" })
    ).headers.get("location")!;
  const saved = "/settings?saved=1";
  const rejected = /^\/settings\?error=/;
  assert.match(await (await get("/settings", ownerCookie)).text(), /<dialog id="rename"/);
  assert.match(await rename("second"), rejected);
  assert.equal(await rename("NIK"), saved);
  assert.equal(await rename("second", "nik"), saved);
  assert.match(await rename("third", "nik"), rejected);
  assert.match(await rename("NiK", "second"), rejected);
  assert.match(
    (await post(otherUserCookie, "settings", { handle: "NIK" })).headers.get("location")!,
    rejected,
  );
  assert.equal(
    (await post(otherUserCookie, "settings", { handle: "taken" })).headers.get("location"),
    "/payment-methods",
  );
  assert.match(await rename("taken", "second"), rejected);
  const previous = ["nik"];
  let current = "second";
  while (previous.length < maxHandleChanges) {
    const next = "handle_" + (previous.length + 1);
    assert.equal(await rename(next, current), saved);
    previous.push(current);
    current = next;
  }
  assert.match(await rename("over_limit", current), rejected);
  assert.equal(await rename(current), saved);
  assert.doesNotMatch(await (await get("/settings", ownerCookie)).text(), /<dialog id="rename"/);
  for (const old of previous) {
    for (const suffix of ["", "?amount=10", "/25,50?method=paypal&tab=qr"]) {
      const redirect = await get("/@" + old + suffix);
      assert.equal(redirect.status, 307);
      assert.equal(redirect.headers.get("location"), "/@" + current + suffix);
    }
  }
  assert.equal((await get("/@" + current)).status, 200);
  await post(ownerCookie, "settings", { handle: current });
  for (const handle of [current, ...previous]) {
    for (const path of [
      "/@" + handle,
      "/@" + handle + "/12?method=paypal",
      "/preview/" + handle + ".jpg",
    ]) {
      assert.equal((await get(path)).status, 404);
    }
  }
  assert.doesNotMatch(await (await get("/dashboard", ownerCookie)).text(), /Schnelllink kopieren/);
  const created = await post(ownerCookie, "create", { amount: "12" });
  const newToken = created.headers.get("location")!.split("#r-")[1];
  assert.ok(newToken);
  assert.equal((await get("/r/" + newToken)).status, 200);
  assert.equal(await rename(current), saved);
  assert.equal((await get("/@" + current)).status, 200);
  await post(ownerCookie, "logout");
  assert.equal((await get("/dashboard", ownerCookie)).status, 302);
  await authenticate("a@example.org", "login");
});
