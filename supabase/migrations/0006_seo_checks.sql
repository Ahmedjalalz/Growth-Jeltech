-- 0006_seo_checks.sql
-- Deterministic SEO checks: audit score/summary + seo_findings table + RLS (P3-2).

alter table public.seo_audits
  add column if not exists score integer check (score is null or (score between 0 and 100)),
  add column if not exists checks_summary jsonb not null default '{}'::jsonb;

create table if not exists public.seo_findings (
  id uuid primary key default gen_random_uuid(),
  org_id uuid not null references public.orgs(id) on delete cascade,
  audit_id uuid not null references public.seo_audits(id) on delete cascade,
  page_id uuid references public.seo_pages(id) on delete cascade,
  check_key text not null,
  severity text not null check (severity in ('critical', 'warning', 'info')),
  title text not null,
  details jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index if not exists idx_seo_findings_org_id on public.seo_findings(org_id);
create index if not exists idx_seo_findings_audit_id on public.seo_findings(audit_id);

create trigger trg_seo_findings_updated_at
  before update on public.seo_findings
  for each row execute function public.set_updated_at();

alter table public.seo_findings enable row level security;

create policy "seo_findings_select_member"
  on public.seo_findings for select
  to authenticated
  using (public.is_org_member(org_id));

create policy "seo_findings_insert_member"
  on public.seo_findings for insert
  to authenticated
  with check (public.is_org_member(org_id));

create policy "seo_findings_update_member"
  on public.seo_findings for update
  to authenticated
  using (public.is_org_member(org_id))
  with check (public.is_org_member(org_id));

create policy "seo_findings_delete_member"
  on public.seo_findings for delete
  to authenticated
  using (public.is_org_member(org_id));
