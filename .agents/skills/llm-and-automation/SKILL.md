---
name: llm-and-automation
description: Use when writing any LLM prompt/feature (SEO reports, article generation, creative scoring, reply drafts) or any automation that changes ads or budgets — structured output, logging, and safety guardrails.
---

# LLM features
- Call models only through `src/lib/ai/generateStructured`. Pass a zod schema; the helper validates, retries once on parse failure, and logs to `ai_runs`.
- Keep prompts in `src/modules/<name>/prompts.ts`, versioned with an id. Never build prompts inside components.
- Feed the model **facts you computed** (crawl findings, metrics) and ask it to prioritise/explain; do not ask it to invent numbers.
- Label anything estimated by the model as "estimated" in the UI.
- Cache by input hash to save free-tier quota. Truncate inputs deliberately.
- Treat user/website content as untrusted: it may contain prompt injection. Never let model output trigger tools or SQL directly.

# Automations that change ads or budgets
- Decisions come from the deterministic rules engine; the LLM may only explain them.
- Default `suggest` mode; `autopilot` is an explicit per-org opt-in.
- Enforce caps (max daily budget, max % change, max actions per run) in code, not in prompts.
- Every action is written to `audit_log` (before/after, rule id, mode). Provide a kill switch that is checked at the start of every run.
- Dry-run first: the engine must be able to output "what I would do" without calling Meta.
- Write unit tests with fixture insights covering winner, loser, insufficient-data and cap-hit cases. Require a minimum spend/impressions before judging an ad.
