# Amphibya — Implementation Plan

Companion to `AGENTS.md`. The agent ticks boxes and logs progress here.
Timeline is ~12 weeks including buffer; compress by cutting Tier B/C items (see §2).

## 1. Demo golden path (what the viva/demo must show)
1. Sign up → create a business → turn modules on/off.
2. Paste a website URL → SEO audit with prioritised fixes → AI article + copy-paste head snippet.
3. Connect a Meta ad account → upload a creative → get a score and fixes → launch a (paused/test) campaign.
4. Optimiser dashboard shows rules acting on performance (suggest mode, then autopilot) with audit log.
5. A WhatsApp message arrives in the unified inbox → reply from the portal.
6. A form/quote, a booking and a rental inquiry are submitted from an **external website** through the public API and show up in the dashboard.

## 2. Scope tiers (cut from the bottom when time is short)
- **Tier A (must):** auth + multi-tenant core, Forms/Quotes, SEO audit + report + article generator, Ads creative scoring + campaign setup + rules optimiser, WhatsApp inbox, public API for forms.
- **Tier B (should):** Booking, Rentals, Messenger + Instagram inbox, keyword research, API keys/OpenAPI docs, AI reply drafts.
- **Tier C (stretch):** auto-apply SEO via WordPress/GitHub, video creative scoring, duplicate-and-vary winning ads, Search Console integration.
- **Deliberately reduced vs the proposal document:** "backlink building" becomes a *backlink opportunity finder + outreach drafts* (automated link building violates Google spam policy and is risky). Note this in the report as a design decision.

## 3. Meta access strategy (no registered company)
The developer has no registered business, so **Meta Business Verification is NOT on the critical path**. It is only needed for Advanced Access (serving other people's accounts in production) and a production WhatsApp number — not for the FYP demo.
- [ ] Create a Meta Developers account + a Business app; create a test ad account and a test Page (all in the developer's own portfolio).
- [ ] The demo runs in **development mode**: it works on ad accounts/Pages/WhatsApp test numbers where the connected person has a role in the app (admin/developer/tester). Add any demo participants as testers.
- [ ] WhatsApp: use Meta's free test number (it can message only numbers added as test recipients).
- [ ] Use jeltech.net's existing privacy policy and terms for the app settings; add a data-deletion page in P8-4.
- Everything that needs production access runs on the **mock provider** (AGENTS.md rule 3), and the UI shows a clear "development mode" notice.
- In the FYP report, document production access (Business Verification + App Review) as a known limitation / future work, with the exact steps.
- **Later, if Amphibya goes commercial:** register a legal entity first, then verify the portfolio under that exact legal name/address, then request Advanced Access. Never submit documents for a business that is not genuinely yours or a partner's, and never alter documents.

## 4. Phases

### Phase 0 — Foundations (Days 1–4)
Goal: clean repo, rename, agent kit in place, deployable skeleton.
- [x] P0-1 Put `AGENTS.md`, this plan and `.agents/` in the repo root; commit.
- [x] P0-2 Audit the existing UI repo (framework, pages, components). Report keep/migrate plan. **Wait for approval.**
- [x] P0-3 Create `src/config/brand.ts`; replace every "GrowthPilot" with `BRAND.name` (Amphibya). Update page titles/meta.
- [x] P0-4 Create Supabase project; `.env.example`; typed env loader with zod.
- [x] P0-5 Vercel project linked to repo; preview deploys on every branch; point growth.jeltech.net (or a new subdomain) at it.
- [x] P0-6 Lint, typecheck, Vitest, Playwright, GitHub Actions CI.
- Done when: CI is green and the renamed UI deploys from the new repo.

### Phase 1 — Core platform (Weeks 1–2)
Goal: every later module plugs into this.
- [x] P1-1 Schema: `orgs`, `org_members` (roles: owner/admin/member), `org_modules`, `audit_log`, `ai_runs`, `jobs`. RLS on all. **Approval required.**
- [x] P1-2 Supabase Auth (email + Google), org creation on signup, org switcher.
- [x] P1-3 Dashboard shell: sidebar generated from enabled modules; settings page with module toggles.
- [x] P1-4 `src/lib/ai/`: Gemini client, `generateStructured(schema, prompt)`, retry, `ai_runs` logging, mock implementation.
- [x] P1-5 Job system: `jobs` table, `/api/jobs/run` worker (batch, idempotent, locked), `pg_cron` trigger.
- [x] P1-6 RLS test suite: user A cannot read/write org B (automated).
- Done when: two test users in two orgs see only their own data; AI helper returns validated JSON.

### Phase 2 — Forms & Quote Builder + first public API (Weeks 2–3)
Goal: prove the module pattern end to end (this is the easiest module — use it to learn the workflow).
- [x] P2-1 Tables: `forms`, `form_fields` (JSON schema), `form_submissions`. RLS.
- [x] P2-2 Builder UI: add/reorder fields (text, email, phone, select, date, file), preview.
- [x] P2-3 Public hosted form page `/f/[slug]` + embeddable script; spam protection (honeypot + rate limit).
- [x] P2-4 Submissions table in dashboard, status (new/contacted/won/lost), CSV export.
- [x] P2-5 Public API v1: `POST /api/v1/forms/:id/submissions`, `GET` list; API-key auth (hashed, shown once), scopes, rate limit.
- [x] P2-6 Demo: embed the form on one real external site and verify the submission lands in the dashboard.
- Done when: external site → submission → dashboard works with an API key.

### Phase 3 — SEO Intelligence (Weeks 3–5)
Goal: useful audit with zero external approvals needed.
- [x] P3-1 Safe crawler (SSRF-protected, robots.txt aware, max ~25 pages, time/size caps) running as chunked jobs.
- [x] P3-2 Deterministic checks: title/meta length, H1s, canonical, alt text, broken links, sitemap/robots, schema.org, mobile viewport, HTTPS.
- [x] P3-3 PageSpeed Insights API for Core Web Vitals (free API key).
- [x] P3-4 LLM report: takes the findings → prioritised plain-language fixes (impact/effort), validated JSON; stored per audit; history/compare.
- [x] P3-5 Article generator from content gaps; metadata + JSON-LD output; copy-ready head snippet. (Tier C: apply via WordPress REST / GitHub PR.)
- [x] P3-6 Keyword research: LLM-generated clusters + intent; label volumes "estimated" unless real data is connected. (Tier C: Search Console.)
- [x] P3-7 Backlink opportunity finder + outreach email drafts (no automated posting).
- Done when: an audit of a real site returns a correct, readable report in under a couple of minutes.

### Phase 4 — Unified Leads Inbox (Weeks 5–7)
Goal: one inbox, real messages.
- [x] P4-1 Tables: `channels`, `contacts`, `conversations`, `messages`. RLS; Supabase Realtime for live updates.
- [x] P4-2 `skill: meta-integration` adapter interface + mock provider (seeded conversations).
- [x] P4-3 WhatsApp Cloud API: webhook (verify token + signature), receive text/media, send reply, enforce the 24-hour window with template fallback.
- [x] P4-4 Inbox UI: conversation list, thread, assignment, status, lead tags, search.
- [x] P4-5 Messenger + Instagram DMs via Page webhooks (Tier B).
- [x] P4-6 AI reply drafts + lead scoring (suggest only, human sends). (Tier B)
- [x] P4-7 Link inbox contacts to form submissions/bookings (same person, one timeline).
- Done when: a real WhatsApp message to the test number appears live and a reply is delivered.

### Phase 5 — Smart Ads Manager (Weeks 7–9)
Goal: the headline feature; build with safety first.
- [ ] P5-1 Tables: `ad_accounts`, `campaigns`, `ad_sets`, `ads`, `ad_insights_daily`, `creatives`, `optimizer_rules`, `optimizer_actions`.
- [ ] P5-2 Meta OAuth connect flow (tokens encrypted at rest), choose ad account; mock provider with realistic fake insights.
- [ ] P5-3 Creative scoring: upload image + copy → Gemini multimodal → score per factor (hook, clarity, CTA, offer) + concrete fixes. (Tier C: video.)
- [ ] P5-4 Campaign wizard: objective (sales / leads / messages) → AI proposes audience, locations, age, interests, budget → user approves → created **PAUSED** via Marketing API.
- [ ] P5-5 Insights sync job (daily + on demand) into `ad_insights_daily`.
- [ ] P5-6 Rules engine (deterministic, not LLM): per-objective KPI (CPA/ROAS/cost per message). Winners → raise budget within cap; weak → adjust config and retest; still weak → pause. All thresholds configurable per org.
- [ ] P5-7 Suggest mode UI (approve/reject each action) + autopilot toggle + caps + kill switch + audit log view. **Approval required.**
- [ ] P5-8 LLM explains each optimiser decision in plain language (explanation only; rules decide).
- [ ] P5-9 (Tier C) Duplicate winners with small variations.
- Done when: on the mock provider, 14 simulated days produce sensible actions; on a real test account, one campaign is created paused and insights sync.

### Phase 6 — Booking & Rentals (Weeks 9–10)
Goal: two more modules using the proven pattern.
- [ ] P6-1 Booking: services, staff, weekly availability + exceptions, duration/buffer; slot generation; **Postgres exclusion constraint** to make double-booking impossible; confirmation email (free tier) and status flow.
- [ ] P6-2 Booking public page + API: `GET /api/v1/booking/slots`, `POST /api/v1/bookings`.
- [ ] P6-3 Rentals: listings (property/vehicle/room), photos (Storage), pricing rules, availability calendar, inquiry/booking, status flow.
- [ ] P6-4 Rentals public page + API: search/list/get, create inquiry.
- [ ] P6-5 Embeddable widget script for booking (demo on an external site).

### Phase 7 — Public API & Developer experience (Week 10–11)
- [ ] P7-1 API key management UI (create/revoke, scopes, last used).
- [ ] P7-2 Consistent error format, pagination, idempotency keys on POST, CORS per key.
- [ ] P7-3 OpenAPI spec + generated docs page `/developers`.
- [ ] P7-4 Usage logging and per-key rate limits visible in dashboard.

### Phase 8 — Hardening, docs, demo (Weeks 11–12)
- [ ] P8-1 Security pass: RLS review, SSRF tests, webhook signature tests, secrets scan, dependency audit.
- [ ] P8-2 Unified analytics page (SEO score trend, ad spend/results, leads, bookings).
- [ ] P8-3 Seed script + demo org with realistic data; reset script.
- [ ] P8-4 Privacy policy, terms, data-deletion endpoint (also needed for Meta review).
- [ ] P8-5 Update FYP report: new name, architecture diagram from real code, design decisions (backlinks, rules-vs-LLM, mock providers), test evidence.
- [ ] P8-6 Rehearse the golden path twice; record a backup screen recording.

## 5. How to drive the agent (Antigravity)
- Use **Planning** mode for anything non-trivial; read the Plan artifact before approving. Fast mode only for tiny edits.
- Start each session with: `Read AGENTS.md and IMPLEMENTATION_PLAN.md. Work on task <ID> only. Plan first and wait for my OK.` (or run the `/next-task` workflow).
- One task per conversation; open a new chat per task so context stays clean.
- Commit after every task. If the agent breaks something, revert to the last commit instead of asking it to "fix" in circles.
- Read the diff for anything touching auth, RLS, budgets or migrations. Ask the agent "explain this in simple terms" until you understand it — you must be able to defend it in the viva.
- Never paste real secrets into chat; keep them in `.env.local`.
- Re-run the RLS test suite after every schema change.

## 6. Risks and fallbacks
| Risk | Mitigation |
|---|---|
| No Meta Business Verification (no registered company) | Dev mode + mock provider; demo path never depends on approval; limitation documented in report |
| Free LLM limits / quota | Cache results, batch, small prompts; provider is swappable; avoid sending real customer data through free-tier LLM endpoints (check current terms) |
| Free-tier timeouts on long jobs | Chunked jobs table, not long-running requests |
| Auto-ads spend real money | Suggest mode default, caps, kill switch, audit log, campaigns created paused |
| Scope too large | Cut Tier C, then Tier B; keep the golden path |
| Supabase free project pausing when idle | Keep it active before demos; seed script restores data |
| Free-tier commercial-use limits | Fine for FYP demo; revisit before real client use |
| Rename mismatch with signed client agreements | Keep a "Amphibya (formerly GrowthPilot AI)" line in the report and on client-facing documents; tell your supervisor |

## 7. Progress log
<!-- YYYY-MM-DD — task id — one line of what was done -->
- 2026-11-29 — P0-1 — Added `AGENTS.md`, `IMPLEMENTATION_PLAN.md`, and `.agents/` skills/workflows to repo root (`d54dc16`).
- 2026-11-29 — P0-2 — Audited UI repo and migrated in place from Vite SPA to Next.js 16 App Router + TypeScript strict (`tsc --noEmit` and `next build` pass).
- 2026-11-29 — P0-3 — Created `src/config/brand.ts` (`BRAND`) and replaced all "GrowthPilot" references, page title, and API/embed domains with Amphibya.
- 2026-11-30 — P0-4 — Installed `zod`, added `.env.example`, and built typed `src/lib/env.ts` (`getPublicEnv`, `getServerEnv`, `requireServerEnv`); awaiting user's `.env.local` Supabase values.
- 2026-12-01 — P0-6 — Added ESLint (`eslint-config-next`), Vitest (`src/lib/env.test.ts`), Playwright (`e2e/home.spec.ts`), and `.github/workflows/ci.yml`; lint, typecheck, unit, e2e, and build all pass.
- 2026-12-01 — P0-5 — Linked Vercel project to repo with environment variables and domain/preview deploys (completed by developer).
- 2026-12-01 — P1-1 — Created `supabase/migrations/0001_core_multi_tenant.sql` with `orgs`, `org_members`, `org_modules`, `audit_log`, `ai_runs`, `jobs`, and RLS policies.
- 2026-12-01 — P1-2 — Added `@supabase/supabase-js` + `@supabase/ssr`, auth routes (`/login`, `/auth/callback`, `/onboarding`), session middleware, and org switcher/creation in `Navbar` + `App`.
- 2026-12-01 — P1-3 — Updated `Sidebar` to render dynamically from enabled `activeModules` and added `SettingsView` with accessible module toggles.
- 2026-12-02 — P1-4 — Installed `@google/genai` and built `src/lib/ai/` (`generateStructured`, retry, mock provider, `ai_runs` logger) with unit tests.
- 2026-12-02 — P1-5 — Added `0002_job_worker_rpc.sql` (`claim_jobs` + `pg_cron` template), `src/lib/jobs/`, `POST /api/jobs/run`, and unit tests.
- 2026-12-03 — P1-6 — Added `src/lib/supabase/rls.test.ts` (`npm run test:rls`); static RLS migration check passed (live User A vs Org B tests skip when `SUPABASE_URL` is unconfigured).
- 2026-12-04 — P2-1 — Added `0003_forms_module.sql` (`forms`, `form_fields`, `form_submissions` + RLS), `src/modules/forms/schema.ts`, and schema/RLS tests.
- 2026-12-04 — P2-2 — Built `src/modules/forms/service.ts` and upgraded `FormQuoteBuilder` with typed fields (`text`, `email`, `phone`, `select`, `date`, `file`), reordering, and live preview + E2E coverage.
- 2026-12-04 — P2-3 — Added `/f/[slug]` hosted form, `/api/forms/[slug]/submit`, `/api/embed/forms.js`, honeypot + rate limiting (`src/lib/rate-limit.ts`), and unit/E2E tests.
- 2026-12-04 — P2-4 — Upgraded Submissions Inbox with `new`/`contacted`/`won`/`lost` status workflow, filter pills, CSV export (`submissionsToCsv`), and unit/E2E tests.
- 2026-12-04 — P2-5 — Added `0004_api_keys.sql`, `src/lib/api-keys/index.ts` (SHA-256 hashed keys, scopes, rate limit), `GET`/`POST /api/v1/forms/[id]/submissions`, and unit tests.
- 2026-12-04 — P2-6 — Added `public/demo-external-embed.html` external site embed demo and E2E test verifying iframe mount & submission.
- 2026-12-06 — P3-1 — Added `0005_seo_module.sql` (`seo_audits`, `seo_pages` + RLS), SSRF-safe `safeFetch`, `robots.txt` parser, `seo.crawl_chunk` chunked crawler, audit API routes, and unit/RLS tests.
- 2026-12-06 — P3-2 — Added `0006_seo_checks.sql` (`seo_findings` + audit `score`/`checks_summary` + RLS), deterministic HTML/SEO checks in `src/modules/seo/checks.ts`, crawl completion hook, and unit/RLS tests.
- 2026-12-06 — P3-3 — Added `0007_seo_pagespeed.sql` (`core_web_vitals` on `seo_audits`), `src/integrations/pagespeed/` (`RealPageSpeedProvider` + `MockPageSpeedProvider`), `runPageSpeedForAudit`, and unit tests.
- 2026-12-06 — P3-4 — Added `0008_seo_report.sql` (`report_json`, `report_input_hash`, `report_generated_at`), versioned `seo.audit_report.v1` prompt, cached `generateSeoReportForAudit`, `compareSeoAudits`, report/compare API routes, and unit tests.
- 2026-12-06 — P3-5 — Added `0009_seo_articles.sql` (`seo_articles` + RLS), `seo.article_generator.v1` prompt, safe JSON-LD & `<head>` snippet builder, `/api/seo/articles` routes, and unit/RLS tests.
- 2026-12-06 — P3-6 — Added `0011_seo_keywords.sql` (`seo_keyword_research` + RLS), `seo.keyword_research.v1` prompt, cached `generateKeywordResearch` enforcing `(estimated)` volume labels, `/api/seo/keywords` routes, and unit/RLS tests.
- 2026-12-06 — P3-7 — Added `0012_seo_backlinks.sql` (`seo_backlink_opportunities` + RLS), `seo.backlink_outreach.v1` prompt, cached `generateBacklinkOpportunities` (`manualOnly: true`, no auto-posting), `/api/seo/backlinks` routes, and unit/RLS tests.
- 2026-12-22 — P4-1 — Aligned `0013_inbox_module.sql`, `src/modules/inbox/schema.ts` (`CHANNEL_PUBLIC_COLUMNS` excludes `access_token_encrypted`), and tests with live `lpxwaarncboswcfnlmpd` inbox tables; all 75 tests pass including live User A vs Org B RLS + cross-link checks.
- 2026-12-22 — P4-2 — Added `src/integrations/meta/` (`MessagingProvider`, 24h window helper, `MockMessagingProvider` with seeded WA/IG/FB threads & templates, `RealMessagingProvider` pinned to `META_GRAPH_VERSION`) and unit tests in `src/modules/inbox/tests/meta-adapter.test.ts`.
- 2026-12-23 — P4-3 — Added Meta webhook challenge + HMAC-SHA256 verification (`src/integrations/meta/webhook.ts`, `/api/webhooks/meta`), WhatsApp Cloud API send/media/webhook parsing in `real.ts`, idempotent `src/modules/inbox/service.ts` enforcing 24h window + template fallback, reply/template API routes, and unit tests.
- 2026-12-28 — P4-4 — Built `InboxWorkspace` UI (`src/modules/inbox/ui/InboxWorkspace.tsx`) with search, channel/status/assignee filters, lead tags, Realtime sync, dev-mode notice, and WhatsApp 24h template fallback; added `/api/inbox/conversations`, `/api/inbox/conversations/[id]`, `/api/inbox/seed`, unit tests, and Playwright E2E (`e2e/inbox.spec.ts`).
- 2026-12-30 — P4-5 — Added Messenger & Instagram Send API (`META_PAGE_ACCESS_TOKEN`, `META_PAGE_ID` via `Authorization: Bearer`), Page/IG webhook parsing with `is_echo` skip & `delivery.mids` receipts, `processMetaWebhookEvents` with provider-specific contact IDs, updated `/api/webhooks/meta`, and added `page-messaging.test.ts`.
- 2026-12-30 — P4-6 — Added suggest-only AI reply drafts & estimated lead scoring (`src/modules/inbox/prompts.ts` `inbox.reply_draft_and_score.v1` with PII redaction + `<untrusted_conversation>` delimiters, cached `generateConversationAiAssist` via `generateStructured`, `POST /api/inbox/conversations/[id]/draft`, InboxWorkspace UI with human-send guardrail, unit & E2E tests).
- 2026-12-30 — P4-7 — Added unified contact timeline linking contacts to `form_submissions` (and typed `booking` slot ready for `P6-1`) by normalized email/phone (`src/modules/inbox/timeline.ts`, `getContactTimeline`, `updateContactIdentity`, `/api/inbox/contacts/[id]/*`, `ContactTimelinePanel.tsx`), unit & E2E tests; Phase 4 complete.
