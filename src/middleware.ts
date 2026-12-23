import { defineMiddleware } from "astro:middleware";
import { siteOrigin } from "./lib/auth";

export const onRequest = defineMiddleware(async ({ request }, next) => {
  if (request.method === "POST" && request.headers.get("origin") !== siteOrigin)
    return new Response("Invalid origin", { status: 403 });
  const response = await next();
  response.headers.set("Cache-Control", "private, no-store");
  // Keep the Origin header on same-site form POSTs without leaking payment URLs externally.
  response.headers.set("Referrer-Policy", "same-origin");
  response.headers.set("X-Robots-Tag", "noindex, nofollow, noimageindex");
  if (!response.headers.has("X-Frame-Options")) response.headers.set("X-Frame-Options", "DENY");
  return response;
});
