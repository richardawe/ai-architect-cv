# cv-chat Worker

A small Cloudflare Worker that sits between the CV page chat widget and OpenRouter,
so the OpenRouter API key never reaches the browser.

- `POST /chat` with `{ "messages": [{ "role": "user" | "assistant", "content": "..." }] }`
- Adds the system prompt / CV context server-side, calls OpenRouter
  (`openrouter/free`, `max_tokens: 1200`, reasoning effort `low`) and streams the SSE response back.
- CORS: only `https://richardawe.github.io` and `http://localhost:*` / `http://127.0.0.1:*`.
- Limits: 8 messages, 1,000 characters per user message, 6,000 per assistant message,
  16,000 in total, 32 KB body. Model, `max_tokens` and system prompt are fixed in the Worker.
- Rate limit: 10 requests per minute per IP (best-effort in memory; see below for
  Cloudflare's Rate Limiting binding).
- Errors come back as JSON: `{ "error": { "code": "...", "message": "..." } }`.

No build step: `src/index.js` is plain JavaScript.

## Deploy

You need a (free) Cloudflare account. From this folder:

```bash
cd worker
```

```bash
npx wrangler login
```

```bash
npx wrangler deploy
```

Wrangler prints the URL, e.g. `https://cv-chat.richard3d7.workers.dev`.

Then set the OpenRouter key as a Worker secret (use a **new** key; you'll be prompted
to paste it, and it is never stored in the repo):

```bash
npx wrangler secret put OPENROUTER_API_KEY
```

Check it works (should stream `data: {...}` lines):

```bash
curl -N -X POST https://cv-chat.richard3d7.workers.dev/chat -H 'Origin: https://richardawe.github.io' -H 'Content-Type: application/json' -d '{"messages":[{"role":"user","content":"What are his main AI skills?"}]}'
```

## Point the page at the Worker

At the top of `../script.js`, replace the placeholder:

```js
const CHAT_ENDPOINT = 'https://cv-chat.richard3d7.workers.dev/chat';
```

with your Worker URL plus `/chat`, e.g. `'https://cv-chat.richard3d7.workers.dev/chat'`.
While the placeholder is left in, the widget shows a friendly "chat unavailable" message
and makes no request.

## Optional settings

- Model / origin: edit `[vars]` in `wrangler.toml` and run `npx wrangler deploy` again.
- Stronger rate limiting: uncomment the `[[ratelimits]]` block in `wrangler.toml`
  (Cloudflare's Rate Limiting binding) and redeploy. The Worker uses it automatically
  when present, and falls back to the in-memory limit otherwise.
- Logs: `npx wrangler tail` shows upstream errors (the key is never logged).

## Local testing

```bash
npx wrangler dev
```

For local dev, put `OPENROUTER_API_KEY=...` in `worker/.dev.vars` (git-ignored), then set
`CHAT_ENDPOINT` to `http://localhost:8787/chat` and serve the site from `http://localhost`.
