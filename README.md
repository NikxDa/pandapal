# PandaPay

German-language payment requests built with [Astro](https://docs.astro.build/en/install-and-setup/), TypeScript and the [standalone Node adapter](https://docs.astro.build/en/guides/integrations-guide/node/). Pages and QR codes render on the server. Astro’s client router keeps the checkout background in place between server-rendered steps. Clipboard buttons also use JavaScript. All forms work without JavaScript.

## Local development

Use Node 22.23.4 or a newer supported even-numbered Node release and npm.

```sh
npm ci
export INVITE_CODE="$(openssl rand -hex 16)"
npm run dev
```

Open http://localhost:4321, register, and choose a permanent handle. Set a PayPal.Me username, German bank details, or both. The development server generates a temporary auth secret if none is set. Restarting it can invalidate sessions.

- Share `/@nik/25,50` for an untracked amount. Replace the handle and amount as needed.
- Create a request from the dashboard for a private-to-link note and random `/r/<token>` URL. Anyone with the URL can view the note.
- Anyone with a request link can report a payment. Reports remain open until the recipient confirms receipt. The reporting browser can undo a pending report. Quick links do not support payment reports.
- Verify receipt yourself before marking paid. Reopen to undo or revoke to permanently disable the URL. Existing requests use the current payment methods and theme whenever opened.

## Invite-only registration

Set `INVITE_CODE` in the server environment and share it privately with invitees. The code is case-sensitive and reusable. Change it and restart the service to invalidate the previous code. An unset or blank value closes registration. Existing accounts can always sign in without a code.

## Checks and storage

`npm run check` checks Astro and TypeScript. `npm test` builds and tests the production server with two users and a temporary database on port 14328. It also checks cent parsing and independently decodes generated QR images. No money changes hands.

Drizzle manages SQLite for both Better Auth and application data. Edit `src/db/schema.ts`, run `npm run db:generate` and review and commit the generated migration files. Drizzle applies pending migrations automatically when the server loads the database. Back up the database before updates using a SQLite-aware backup or stop the service and copy the full data directory. This initial migration targets a fresh database.

## Deployment

Run one instance with persistent local storage. Generate a secret once, store it securely and keep it stable between deployments. Set the exact browser origin in BETTER_AUTH_URL. Use HTTPS for a public installation and preserve the original host and scheme in the reverse proxy.

```sh
export INVITE_CODE="$(openssl rand -hex 16)"
export BETTER_AUTH_SECRET="$(openssl rand -hex 32)"
export BETTER_AUTH_URL=http://localhost:4321
docker build -t pandapay .
docker run --rm -p 127.0.0.1:4321:4321 -v pandapay-data:/data \
  -e INVITE_CODE -e BETTER_AUTH_SECRET -e BETTER_AUTH_URL pandapay
```

Alternatively run `npm run build` then `npm start` from the project root with the same environment variables. Include `dist/`, `drizzle/`, `package.json` and production dependencies. DATA_DIR defaults to `./data`. Use `npm run preview` to preview a build locally with the same variables.

### Dokploy via GitHub

1. Connect the GitHub provider in Dokploy and install its GitHub App with access to `NikxDa/pandapay`. In your project, create a Docker Compose service. Select GitHub as the source, this repository, branch `main`, and compose path `./compose.dokploy.yml`.
2. In Dokploy's environment settings, set `BETTER_AUTH_URL` to the exact public origin, e.g. `https://pay.example.org`, and `BETTER_AUTH_SECRET` to a unique persistent secret generated with `openssl rand -hex 32`. Set `INVITE_CODE` to a separate private value to enable registration. The public URL is also used during the build for Astro’s proxy allowlist. Rebuild after a domain change.
3. Point DNS to the Dokploy server. Add the same hostname under Domains, targeting service `app`, port `4321`, path `/`, with HTTPS and Let's Encrypt. Keep the container port internal.
4. Deploy one instance. Enable Auto Deploy for redeployments on pushes to `main`. The named volume at `/data` holds SQLite, including accounts and profile photos. Keep the Compose project name stable and back up the volume before upgrades.

## Before opening registration publicly

Email verification and password recovery are not configured. Profile details are public to anyone who knows or guesses the handle. PandaPay does not establish ownership of an account or confirm payments. Check PayPal.Me amount handling and GiroCode compatibility on the intended banking apps. Review abuse prevention, privacy, retention and logging of payment URLs before launch.
