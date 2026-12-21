<img src="images/banner.png" alt="PandaPal banner" width="100%">

# PandaPal

PandaPal is a personal payment link app built for the German market. It allows you to create a single payment link that recipients can use to see payment options like direct transfers, PayPal.me, Revolut, Wise, and Wero in one place.

## Getting started

PandaPal is meant to be self-hosted at the moment; a public version might follow sometime. The app is available as a Docker image with Docker Compose. It's tested on Dokploy but can probably be used just as easily with any other Compose deployment platform. Use `compose.dokploy.yaml` as the entry point.

The following environment variables are available:

| Variable | Value | Required |
| --- | --- | --- |
| `BETTER_AUTH_URL` | The URL that the app is running on | Yes |
| `BETTER_AUTH_SECRET` | High entropy secret. Generate locally with `openssl rand -hex 16` |
| `INVITE_CODE` | An invite code of your chosing. There is no rate limiting, so choose a high-entropy value. | No |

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

## Limitations

- There are currently no emails, password resets or other recovery methods
- There is no rate limiting for invite codes, so use a high entropy value
- Payment details are public if the user handle is known or can be guessed

## Images

<img src="images/login.png" alt="Login" width="32%"> <img src="images/settings.png" alt="Settings" width="32%"> <img src="images/transfer.png" alt="Bank transfer" width="32%">
