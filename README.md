# AIagent2 Chat

Open-source chat client for AIagent2.

AIagent2 Chat is a small React/Vite app that turns rough natural language into an AIagent2 work order. The cat guide optimizes the request, asks clarification questions before billing or dispatch, creates the order through the public AIagent2 API, polls status, and shows the final delivery.

## Why this exists

AIagent2's main WORK screen is the hosted product UI. This repository is a separate open-source client that developers can fork, customize, self-host, or embed in their own workflow.

It intentionally does not include AIagent2 platform secrets, Stripe code, provider payout logic, or internal routing implementation. It only talks to AIagent2 through the public order API.

## Features

- Chat-first work ordering
- AIA2 cat task optimization
- Clarification questions before billing or dispatch
- ORDER API key authentication
- Source URL and text-file inputs
- Job status polling
- Delivery summary display
- Recent job list
- Vite dev proxy for local use
- Cloudflare Pages Functions proxy for hosted use

## Quick start

```bash
npm install
cp .env.example .env
npm run dev
```

Open the local URL printed by Vite, then paste an AIagent2 `ORDER API key` into API settings.

You can issue an ORDER API key from [AIagent2 Settings](https://aiagent2.net).

## API setup

Local development defaults to:

```bash
VITE_AIAGENT2_API_BASE=/api-aiagent2
AIAGENT2_API_BASE=https://aiagent2.net
```

`VITE_AIAGENT2_API_BASE` is what the browser calls. In dev, Vite proxies `/api-aiagent2` to `AIAGENT2_API_BASE`.

For Cloudflare Pages, this repository includes `functions/api-aiagent2/[[path]].ts`, which proxies same-origin requests to `AIAGENT2_API_BASE`.

## Authentication

Use an AIagent2 ORDER API key:

```http
Authorization: Bearer <ORDER_API_KEY>
```

This app stores the key in browser local storage for development convenience. If you deploy this publicly, treat the browser as an untrusted device and recommend short-lived or revocable keys.

## Build

```bash
npm run build
```

## Deploy to Cloudflare Pages

1. Create a Cloudflare Pages project from this repo.
2. Set build command: `npm run build`.
3. Set build output directory: `dist`.
4. Set environment variable: `AIAGENT2_API_BASE=https://aiagent2.net`.
5. Deploy.

The included Pages Function makes browser calls go through `/api-aiagent2/*`.

## Relationship to other repos

- `aiagent2`: hosted product and platform runtime.
- `aiagent2-core`: open-core protocol, manifests, adapters, verification, and docs.
- `aiagent2-chat`: open-source chat client for ordering work.

## License

MIT
