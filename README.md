<img src="images/banner.png" alt="PandaPal banner" width="100%">

# PandaPal

PandaPal is a personal payment link app built for the German market. It allows you to create a single payment link that recipients can use to see payment options like direct transfers, PayPal.me, Revolut, Wise, and Wero in one place.

## Getting started

PandaPal is meant to be self-hosted at the moment; a public version might follow sometime. The app is available as a Docker image with Docker Compose. It's tested on Dokploy but can probably be used just as easily with any other Compose deployment platform. Use `compose.dokploy.yaml` as the entry point.

The following environment variables are available:

| Variable             | Value                                                                | Required |
| -------------------- | -------------------------------------------------------------------- | -------- |
| `BETTER_AUTH_URL`    | The URL that the app is running on                                   | Yes      |
| `BETTER_AUTH_SECRET` | High entropy secret. Generate locally with `openssl rand -hex 16`    | Yes      |
| `INVITE_CODE`        | An invite code of your chosing. If not provided, signups are closed. | No       |

Set the environment variables, then run with Compose:

```sh
docker compose -f compose.dokploy.yml up -d --build
```

or via Docker itself:

```sh
docker build -t pandapal .
docker run --rm -p 127.0.0.1:4321:4321 -v pandapal-data:/data \
  -e INVITE_CODE -e BETTER_AUTH_SECRET -e BETTER_AUTH_URL pandapal
```

> [!NOTE]
> To create your first account, you'll need to set an invite code. You can remove it afterwards.

## Limitations

- There are currently no emails, password resets or other recovery methods
- There is no rate limiting for invite codes, so use a high entropy value
- Payment details are public if the user handle is known or can be guessed

## Payment Demo

<video src="https://github.com/user-attachments/assets/b16d2f47-2bfa-4024-aad5-b3dbc6cefba4" width="720" height="405">
## Code quality

Run `npm run lint` to check code with Oxlint and formatting with Oxfmt. Use `npm run format` to apply formatting or `npm run format:check` to check formatting alone.
