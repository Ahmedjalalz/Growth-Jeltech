# Amphibya — Agent Context

> Read this file at the start of EVERY session, then open `IMPLEMENTATION_PLAN.md`.
> This file is the single source of truth for naming, stack, architecture and rules.
> If something here conflicts with a chat message, ask the developer before proceeding.

## 1. What we are building
**Amphibya** (formerly "GrowthPilot AI") is an AI marketing assistant for small businesses plus plug-and-play business modules.

Core Growth Engine
- **SEO Intelligence** — audit a URL, prioritised fixes, AI articles/metadata, keyword research, backlink *opportunities*.
- **Smart Ads (Meta)** — creative scoring, automated campaign setup, monitoring and auto-optimisation.
- **Unified Leads Inbox** — WhatsApp, Instagram, Facebook Messenger in one inbox.

Plug-and-play modules (per-business on/off): **Forms & Quotes**, **Booking**, **Rentals & Listings**.
Everything is also exposed through a **public API** (`/api/v1`) so a business can use the backend on its own website.

Context: university final-year project, solo developer, new to agentic builds, **free tiers only**.
Explain non-obvious decisions in 1–3 sentences. Prefer simple, boring solutions over clever ones.

## 2. Naming (important)
- Product name is **Amphibya**. The string "GrowthPilot" must not appear in code, UI, copy, env names or DB objects.
- The name lives in ONE place: `src/config/brand.ts` (`BRAND.name`, `BRAND.tagline`, `BRAND.domain`). Import it; never hardcode.
- The existing UI is deployed at https://growth.jeltech.net/ — treat it as the visual reference, rename as you touch it.

## 3. Stack (decided — do not change without asking)
| Layer | Choice |
|---|---|
| App | Next.js (App Router) + TypeScript (strict) + Tailwind + shadcn/ui. If the existing UI repo is already React/Next, keep it and migrate in place. |
| Database / Auth / Storage | Supabase (Postgres, Auth, Row Level Security, Storage, Realtime) |
| Background work | `jobs` table + worker route handlers, triggered by Supabase `pg_cron` (+ `pg_net`). No always-on servers. |
| LLM | Gemini API behind `src/lib/ai/`. Default model `gemini-4-hydrogen` (free tier), set via `GEMINI_MODEL` env — never hardcode. Provider must be swappable. Read the current official Gemini API docs/SDK for call syntax; do not guess. |
| Validation | zod everywhere (inputs, LLM outputs, webhooks, env) |
| Hosting | Vercel (Hobby) + Supabase (free) |
| Tests | Vitest (unit) + Playwright (one happy-path e2e per module) |

## 4. Architecture rules (non-negotiable)
1. **Multi-tenant.** Every business table has `org_id`. RLS is enabled on every table. A user can only touch rows of orgs they belong to. The Supabase service-role key is server-only and never reaches the browser.
2. **Module pattern.** Each feature lives in `src/modules/<name>/` (`schema.ts`, `service.ts`, `api.ts`, `ui/`, `tests/`) with its SQL in `supabase/migrations/`. Modules can be toggled per org via `org_modules`. Use the `add-module` skill.
3. **Provider adapters.** Every external service (Meta Ads, WhatsApp, Instagram, Messenger, PageSpeed, LLM) sits behind an interface in `src/integrations/<provider>/` with a **real** and a **mock** implementation, chosen by `USE_MOCK_PROVIDERS`. The demo must work with mocks if an external approval is pending.
4. **LLM calls** go only through `src/lib/ai/`. Structured output validated with zod, retried on parse failure, and logged to `ai_runs` (prompt id, tokens, latency, ok/error). No prompts inside UI components.
5. **Money-moving automation** (anything that creates/changes/pauses ads or budgets):
   - default mode is `suggest` (human approves); `autopilot` is opt-in per org;
   - hard caps: max daily budget, max % change per run, max actions per run;
   - every action written to `audit_log` with before/after and the rule that triggered it;
   - a kill switch per org that stops all automation immediately.
6. **Public API** lives under `/api/v1`, authenticated with hashed API keys (shown once), scoped per module, rate limited, documented by an OpenAPI file.
7. **SSRF safety.** Any server fetch of a user-supplied URL must block private/loopback/link-local IPs, cap redirects, size and time.
8. **Webhooks** (Meta) must verify the `X-Hub-Signature-256` signature before doing anything.

## 5. Conventions
- TypeScript strict, no `any` without a comment. Small functions, small PRs/commits.
- Secrets only in `.env.local` / Vercel env. Commit `.env.example` with every variable name (no values). Never print tokens in logs.
- DB changes only through new migration files; never edit an applied migration. Never run destructive SQL without asking.
- Money is stored as integer minor units + currency code. Timestamps are `timestamptz` (UTC); show in the org's timezone (default `Asia/Karachi`).
- Meta Graph API version is pinned in `META_GRAPH_VERSION`; never hardcode it in code.
- UI: reuse existing components; keep the look of the deployed UI; accessible labels; mobile-first.
- Commit message format: `P2-3: add form submissions table` (task id first).

## 6. How the agent must work
1. State which task ID from `IMPLEMENTATION_PLAN.md` you are doing. One task (or one tightly related group) at a time.
2. Produce a short plan first (files to touch, new tables, risks). Wait for approval on anything that touches **auth, RLS, payments/budgets, migrations, or adds a dependency/service**.
3. Implement, then run: typecheck, lint, tests. Fix failures before reporting done.
4. Verify in the browser for UI work (screenshot) and summarise what changed.
5. Tick the task checkbox in `IMPLEMENTATION_PLAN.md`, add one line to its **Progress log**, and add to **Decisions log** below if you made an architectural choice.
6. Never invent API endpoints, permissions or parameters. Read the official docs; if unsure, say so.
7. Never add a paid service. If a free tier limit blocks something, stop and report the options.

## 7. Decisions log
<!-- Append: YYYY-MM-DD — decision — reason -->
- 2026-11-22 — LLM default is `gemini-4-hydrogen` (free tier, multimodal), not Gemini 2.5 — newer, on the free API tier, and Google restricts 2.5 for new projects. Swap by changing `GEMINI_MODEL`.
- 2026-11-22 — Free-tier Gemini content may be used by Google to improve its products → never send real customer messages/PII through it; use synthetic or redacted data for demos.
- Renamed GrowthPilot AI → Amphibya; name centralised in `src/config/brand.ts`.
- 2026-12-22 — Aligned `0013_inbox_module.sql` and `src/modules/inbox/schema.ts` with the live inbox schema already on Supabase project `lpxwaarncboswcfnlmpd` (preserving existing rows and passing live RLS + cross-org link tests); `CHANNEL_PUBLIC_COLUMNS` omits `access_token_encrypted` so tokens are never returned to clients. Follow-up `0014` should move encrypted tokens to a server-only table (or revoke column `SELECT` from `authenticated`).

## 8. Current status
Phase: 4 in progress (`P4-1`–`P4-2` done). Ready for `P4-3`: WhatsApp Cloud API webhook, receive/send, and 24h window + template fallback.

<!-- BEGIN:nextjs-agent-rules -->

## This is NOT the Next.js you know

This version has breaking changes — APIs, conventions, and file structure may all differ from your training data. Read the relevant guide in `node_modules/next/dist/docs/` (resolved from this file's directory; in monorepos the `next` package may not be visible from the repo root) before writing any code. Heed deprecation notices.

This block is written and re-added by `next dev` — verify at `node_modules/next/dist/server/lib/generate-agent-files.js`. Removing it from a diff only re-creates the uncommitted change; committing it with your work keeps the tree clean.

<!-- END:nextjs-agent-rules -->
