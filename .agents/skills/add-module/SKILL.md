---
name: add-module
description: Use when creating or extending an Amphibya feature module (forms, booking, rentals, inbox, seo, ads) — gives the exact folder layout, DB/RLS, API and test checklist so every module is built the same way.
---

# Add or extend a module

## Goal
Every module looks and behaves the same: tenant-safe, toggleable per org, exposed through the public API, tested.

## Steps
1. **Confirm the task ID** in `IMPLEMENTATION_PLAN.md` and read `AGENTS.md` section 4.
2. **Folder**: `src/modules/<name>/{schema.ts,service.ts,api.ts,ui/,tests/}`.
3. **Migration** (new file in `supabase/migrations/`):
   - every table has `id uuid pk`, `org_id uuid not null references orgs`, `created_at`, `updated_at`;
   - `alter table ... enable row level security;`
   - policies: select/insert/update/delete only where `org_id` is in the user's orgs;
   - index every `org_id` and every foreign key used in filters.
4. **schema.ts**: zod schemas for inputs/outputs; derive TS types from them.
5. **service.ts**: all business logic, no HTTP code. Takes `orgId` explicitly.
6. **api.ts**: dashboard route handlers + `/api/v1/...` public handlers (API-key auth, scope `<name>:read|write`, rate limit, zod validation, consistent error shape).
7. **UI**: reuse existing components; empty, loading and error states; register the sidebar item in the module registry so it only shows when enabled in `org_modules`.
8. **Tests**: service unit tests; an RLS test (other org cannot read/write); one Playwright happy path.
9. **Finish**: typecheck + lint + tests green, tick the plan, log progress.

## Do not
- Do not query without `org_id`. Do not use the service-role key in client code.
- Do not edit applied migrations; add a new one.
