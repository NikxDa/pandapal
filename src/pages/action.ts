import { readAvatar } from "../lib/avatar";
import type { APIRoute } from "astro";
import { auth, isValidInviteCode, siteOrigin } from "../lib/auth";
import {
  saveSettings,
  savePaymentMethods,
  getOwnerProfile,
  createPaymentRequest,
  editPaymentRequest,
  updateRequestStatus,
} from "../db/payments";
import {
  parseSettings,
  parsePaymentMethods,
  parseAmountInCents,
  isPaymentEnabled,
} from "../lib/payment";

const authEndpoints = new Map([
  ["login", "sign-in/email"],
  ["register", "sign-up/email"],
  ["logout", "sign-out"],
]);

export const POST: APIRoute = async ({ request, redirect, clientAddress }) => {
  if (Number(request.headers.get("content-length")) > 6 * 1024 * 1024)
    return redirect(
      "/settings?error=" + encodeURIComponent("Das Profilbild darf maximal 5 MB groß sein."),
      303,
    );
  const formData = await request.formData();
  const readField = (key: string) => String(formData.get(key) ?? "");
  const action = readField("action");
  const redirectWithError = (path: string, error: string) =>
    redirect(path + "?error=" + encodeURIComponent(error), 303);
  if (action === "register" && !isValidInviteCode(readField("inviteCode")))
    return redirectWithError("/register", "invite");
  const endpoint = authEndpoints.get(action);
  if (endpoint) {
    const isLogout = action === "logout";
    const authResponse = await auth.handler(
      new Request(siteOrigin + "/api/auth/" + endpoint, {
        method: "POST",
        headers: {
          "content-type": "application/json",
          origin: siteOrigin,
          cookie: request.headers.get("cookie") || "",
          "x-forwarded-for": clientAddress,
        },
        body: JSON.stringify(
          isLogout
            ? {}
            : {
                email: readField("email").trim(),
                password: readField("password"),
                name: "Benutzer",
              },
        ),
      }),
    );
    if (!authResponse.ok)
      return redirectWithError(action === "register" ? "/register" : "/", "auth");
    const response = redirect(isLogout ? "/" : "/dashboard", 303);
    for (const cookie of authResponse.headers.getSetCookie())
      response.headers.append("Set-Cookie", cookie);
    return response;
  }
  const session = await auth.api.getSession({ headers: request.headers });
  if (!session) return redirect("/", 303);
  const ownerId = session.user.id;
  if (action === "settings") {
    let settings;
    try {
      settings = { ...parseSettings(formData), avatar: await readAvatar(formData) };
    } catch (error) {
      return redirectWithError("/settings", (error as Error).message);
    }
    if (!saveSettings(ownerId, settings)) {
      return redirectWithError("/settings", "Benutzername bereits vergeben oder geändert.");
    }
    const profile = getOwnerProfile(ownerId);
    if (!profile || !isPaymentEnabled(profile)) return redirect("/payment-methods", 303);
    return redirect("/settings?saved=1", 303);
  } else if (action === "payment-methods") {
    const profile = getOwnerProfile(ownerId);
    if (!profile) return redirect("/settings", 303);
    const isConfigured = isPaymentEnabled(profile);
    let methods;
    try {
      methods = parsePaymentMethods(formData);
    } catch (error) {
      return redirectWithError("/payment-methods", (error as Error).message);
    }
    const password = readField("password");
    const verification =
      password &&
      (await auth.api.verifyPassword({
        headers: request.headers,
        body: { password },
        asResponse: true,
      }));
    if (!verification || !verification.ok)
      return redirectWithError("/payment-methods", "Bitte bestätige dein aktuelles Passwort.");
    savePaymentMethods(ownerId, methods);
    return redirect(isConfigured ? "/payment-methods?saved=1" : "/dashboard", 303);
  } else if (action === "create" || action === "edit") {
    const amountInCents = parseAmountInCents(readField("amount"));
    const note = readField("note").trim();
    if (!amountInCents || note.length > 280)
      return redirectWithError("/dashboard", "Betrag oder Nachricht prüfen.");
    if (action === "edit") {
      const token = readField("token");
      if (!editPaymentRequest(ownerId, token, amountInCents, note))
        return redirectWithError("/dashboard", "Anfrage konnte nicht gespeichert werden.");
      return redirect("/dashboard#r-" + token, 303);
    }
    const token = createPaymentRequest(ownerId, amountInCents, note);
    if (!token) return redirect("/payment-methods", 303);
    return redirect("/dashboard#r-" + token, 303);
  } else if (action === "status") {
    updateRequestStatus(ownerId, readField("token"), readField("status"));
  }
  return redirect("/dashboard", 303);
};
