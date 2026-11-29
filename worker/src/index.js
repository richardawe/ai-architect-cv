/**
 * cv-chat — Cloudflare Worker that proxies the CV page chat widget to OpenRouter.
 *
 * The browser never sees the OpenRouter key: it lives in the Worker secret
 * OPENROUTER_API_KEY (set with `npx wrangler secret put OPENROUTER_API_KEY`).
 *
 *   POST /chat   { "messages": [ { "role": "user" | "assistant", "content": "..." }, ... ] }
 *     → 200 text/event-stream (OpenRouter SSE, passed through unchanged)
 *     → 4xx/5xx application/json { "error": { "message": "...", "code": "..." } }
 *
 * The system prompt (Richard's CV context) is added here, server-side; clients
 * cannot supply their own system prompt, model or token budget.
 */

const OPENROUTER_URL = 'https://openrouter.ai/api/v1/chat/completions';
const DEFAULT_MODEL  = 'openrouter/free';

// ── Abuse limits ─────────────────────────────────────────────────────────────
const MAX_MESSAGES        = 8;      // page sends the last 8 turns (incl. the new one)
const MAX_USER_CHARS      = 1000;   // page input has maxlength=500
const MAX_ASSISTANT_CHARS = 6000;   // previous replies echoed back as context
const MAX_TOTAL_CHARS     = 16000;
const MAX_BODY_BYTES      = 32 * 1024;
const MAX_TOKENS          = 1200;   // headroom for reasoning models (was 600)
const TEMPERATURE         = 0.7;

// Best-effort fallback limiter (per isolate) when no RATE_LIMITER binding exists.
const RL_LIMIT     = 10;            // requests …
const RL_WINDOW_MS = 60_000;        // … per minute per IP
const rlHits = new Map();

// Same context the page used to send from script.js.
const SYSTEM_PROMPT = `You are the AI assistant on Richard Awe's portfolio website. Answer visitor questions about Richard enthusiastically and accurately — his skills, projects, background, and what makes him exceptional. Be warm, specific, and professional. Reference concrete project names and architectural decisions when relevant. Keep responses to 2–4 paragraphs unless asked for detail. If someone wants to work with Richard, direct them to richard3d7@gmail.com. Do not perform tasks unrelated to Richard.

Richard Awe is an AI Architect & Full-Stack Engineer and Founder of 3d7 Technologies. His signature approach: hybrid deterministic/LLM architectures — code handles correctness-critical decisions; AI handles language, extraction, and generation. Every project ships with GitHub Actions pipelines.

CORE SKILLS: Multi-Agent AI Architecture · GitHub Actions Orchestration · RAG Pipelines · LLM Integration (OpenAI, Claude, OpenRouter) · Transformers.js / Browser-Native ML · Vector Databases · Python 3.12 · TypeScript · JavaScript · PHP 8.4 · React · Next.js · Laravel 13 · Flask · Django · Node.js/Express · MySQL · PostgreSQL · ChromaDB · Playwright · libsodium · JWT · OAuth 2.0 · GitHub Pages · Vercel · cPanel CI/CD

KEY PROJECTS: (1) EU261 Auto-Claim Agent — agentic legal-tech system filing flight compensation claims via GitHub Actions state machine (11 workflows on Issue label transitions), hybrid AI/rules engine, libsodium PII encryption. (2) UK Politics AI Positioning Matrix — live political dashboard updating every 6h via cron, multi-provider AI abstraction swappable at runtime, credibility-weighted signal scoring, fully static Next.js. (3) EV Showcase — autonomous daily EV database growth via LLM + Wikipedia image pipeline, GitHub Actions, static. (4) Brand Reel — browser-native brand video generation, no server, Remotion + Canvas 2D + MediaRecorder. (5) BrowserML — Transformers.js + Web Workers, 100% client-side AI, zero data egress. (6) EnergyTRM — full ETRM portal in production, Laravel 13/PHP 8.4/MySQL, two-stage GitHub Actions CI/CD.

EARLIER WORK: AI Metrics Intelligence Platform · AI Agent Workflow System (5-step multi-agent) · Intelligent Email Assistant (Gmail OAuth + RAG) · DataRadar document intelligence · Humanitarian Intelligence Platform Nigeria · Kidemia AI learning · RegAlertPro regulatory SaaS · DocumentHelp.ai.

BACKGROUND: Lead Business Analyst at Fitch Ratings (Mar 2025–present) · Product Owner at 3D7 Technologies (2024) · Lead BA at RAC Limited (2023–2024) · Lead BA at HMRC (2022–2023) · Lead BA at European Central Bank (2020–2021) · Lead BA at Lloyds Banking Group (2019–2020) · Senior BA at HSBC (2015–2019).`;

// ── CORS ─────────────────────────────────────────────────────────────────────
const LOCAL_ORIGIN = /^http:\/\/(localhost|127\.0\.0\.1)(:\d{1,5})?$/;

function isAllowedOrigin(origin, env) {
  if (!origin) return false;
  const allowed = env.ALLOWED_ORIGIN || 'https://richardawe.github.io';
  return origin === allowed || LOCAL_ORIGIN.test(origin);
}

function corsHeaders(origin) {
  return {
    'Access-Control-Allow-Origin': origin,
    'Access-Control-Allow-Methods': 'POST, OPTIONS',
    'Access-Control-Allow-Headers': 'Content-Type',
    'Access-Control-Max-Age': '86400',
    'Vary': 'Origin',
  };
}

function jsonError(status, code, message, origin, extra = {}) {
  const headers = { 'Content-Type': 'application/json', ...extra };
  if (origin) Object.assign(headers, corsHeaders(origin));
  return new Response(JSON.stringify({ error: { code, message } }), { status, headers });
}

// ── Rate limit ───────────────────────────────────────────────────────────────
async function rateLimited(ip, env) {
  if (env.RATE_LIMITER && typeof env.RATE_LIMITER.limit === 'function') {
    try {
      const { success } = await env.RATE_LIMITER.limit({ key: ip });
      return !success;
    } catch {
      // fall through to in-memory limiter
    }
  }
  const now = Date.now();
  const hits = (rlHits.get(ip) || []).filter(t => now - t < RL_WINDOW_MS);
  hits.push(now);
  rlHits.set(ip, hits);
  if (rlHits.size > 5000) {                        // keep memory bounded
    for (const [k, v] of rlHits) if (!v.length || now - v[v.length - 1] >= RL_WINDOW_MS) rlHits.delete(k);
  }
  return hits.length > RL_LIMIT;
}

// ── Validation ───────────────────────────────────────────────────────────────
function validateMessages(body) {
  const msgs = body && body.messages;
  if (!Array.isArray(msgs) || msgs.length === 0) return 'messages must be a non-empty array.';
  if (msgs.length > MAX_MESSAGES) return `At most ${MAX_MESSAGES} messages are allowed.`;
  let total = 0;
  for (const m of msgs) {
    if (!m || typeof m !== 'object') return 'Each message must be an object.';
    if (m.role !== 'user' && m.role !== 'assistant') return 'Message role must be "user" or "assistant".';
    if (typeof m.content !== 'string') return 'Message content must be a string.';
    const max = m.role === 'user' ? MAX_USER_CHARS : MAX_ASSISTANT_CHARS;
    if (m.content.length > max) return `Message too long (max ${max} characters).`;
    total += m.content.length;
  }
  if (total > MAX_TOTAL_CHARS) return 'Conversation too long.';
  const last = msgs[msgs.length - 1];
  if (last.role !== 'user' || !last.content.trim()) return 'The last message must be a non-empty user message.';
  return null;
}

// ── Handler ──────────────────────────────────────────────────────────────────
export default {
  async fetch(request, env) {
    const url    = new URL(request.url);
    const origin = request.headers.get('Origin') || '';
    const okOrigin = isAllowedOrigin(origin, env) ? origin : null;

    if (url.pathname !== '/chat') return jsonError(404, 'not_found', 'Not found.', okOrigin);
    if (!okOrigin) return jsonError(403, 'forbidden_origin', 'Origin not allowed.', null);

    if (request.method === 'OPTIONS') {
      return new Response(null, { status: 204, headers: corsHeaders(okOrigin) });
    }
    if (request.method !== 'POST') {
      return jsonError(405, 'method_not_allowed', 'Use POST.', okOrigin, { Allow: 'POST, OPTIONS' });
    }

    const ip = request.headers.get('CF-Connecting-IP') || 'unknown';
    if (await rateLimited(ip, env)) {
      return jsonError(429, 'rate_limited', 'Too many requests — please wait a minute and try again.', okOrigin, { 'Retry-After': '60' });
    }

    if (!env.OPENROUTER_API_KEY) {
      console.error('OPENROUTER_API_KEY secret is not set');
      return jsonError(503, 'not_configured', 'Chat is temporarily unavailable.', okOrigin);
    }

    const len = Number(request.headers.get('Content-Length') || 0);
    if (len > MAX_BODY_BYTES) return jsonError(413, 'too_large', 'Request too large.', okOrigin);

    let body;
    try {
      const raw = await request.text();
      if (raw.length > MAX_BODY_BYTES) return jsonError(413, 'too_large', 'Request too large.', okOrigin);
      body = JSON.parse(raw);
    } catch {
      return jsonError(400, 'bad_json', 'Request body must be JSON.', okOrigin);
    }

    const invalid = validateMessages(body);
    if (invalid) return jsonError(400, 'bad_request', invalid, okOrigin);

    const messages = [
      { role: 'system', content: SYSTEM_PROMPT },
      ...body.messages.map(m => ({ role: m.role, content: m.content })),
    ];

    let upstream;
    try {
      upstream = await fetch(OPENROUTER_URL, {
        method: 'POST',
        headers: {
          'Authorization': `Bearer ${env.OPENROUTER_API_KEY}`,
          'Content-Type': 'application/json',
          'HTTP-Referer': env.SITE_URL || 'https://richardawe.github.io/ai-architect-cv/',
          'X-Title': 'Richard Awe CV',
        },
        body: JSON.stringify({
          model: env.CHAT_MODEL || DEFAULT_MODEL,
          stream: true,
          max_tokens: MAX_TOKENS,
          temperature: TEMPERATURE,
          reasoning: { effort: 'low', exclude: true },
          messages,
        }),
      });
    } catch (e) {
      console.error('OpenRouter fetch failed:', e && e.message);
      return jsonError(502, 'upstream_unreachable', 'Chat is temporarily unavailable.', okOrigin);
    }

    if (!upstream.ok || !upstream.body) {
      const detail = await upstream.text().catch(() => '');
      console.error(`OpenRouter error ${upstream.status}: ${detail.slice(0, 500)}`);
      const status = upstream.status === 429 ? 429 : 502;
      const msg = status === 429
        ? 'The assistant is busy right now — please try again shortly.'
        : 'Chat is temporarily unavailable.';
      return jsonError(status, 'upstream_error', msg, okOrigin);
    }

    return new Response(upstream.body, {
      status: 200,
      headers: {
        ...corsHeaders(okOrigin),
        'Content-Type': 'text/event-stream; charset=utf-8',
        'Cache-Control': 'no-cache, no-transform',
        'X-Content-Type-Options': 'nosniff',
      },
    });
  },
};
