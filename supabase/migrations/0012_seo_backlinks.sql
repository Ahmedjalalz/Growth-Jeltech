-- 0012_seo_backlinks.sql
-- Backlink opportunity finder + outreach email drafts (no automated posting) + RLS (P3-7).

create table if not exists public.seo_backlink_opportunities (
  id uuid primary key default gen_random_uuid(),
  org_id uuid not null references public.orgs(id) on delete cascade,
  audit_id uuid references public.seo_audits(id) on delete set null,
  business_name text not null check (char_length(trim(business_name)) between 1 and 140),
  niche text not null check (char_length(trim(niche)) between 2 and 160),
  location text,
  input_hash text not null,
  status text not null default 'draft' check (status in ('draft', 'reviewed', 'archived')),
  opportunities jsonb not null default '[]'::jsonb,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index if not exists idx_seo_backlink_opp_org_created
  on public.seo_backlink_opportunities(org_id, created_at desc);
create index if not exists idx_seo_backlink_opp_org_hash
  on public.seo_backlink_opportunities(org_id, input_hash);

create trigger trg_seo_backlink_opportunities_updated_at
  before update on public.seo_backlink_opportunities
  for each row execute function public.set_updated_at();

alter table public.seo_backlink_opportunities enable row level security;

create policy "seo_backlink_opportunities_select_member"
  on public.seo_backlink_opportunities for select
  to authenticated
  using (public.is_org_member(org_id));

create policy "seo_backlink_opportunities_insert_member"
  on public.seo_backlink_opportunities for insert
  to authenticated
  with check (public.is_org_member(org_id));

create policy "seo_backlink_opportunities_update_member"
  on public.seo_backlink_opportunities for update
  to authenticated
  using (public.is_org_member(org_id))
  with check (public.is_org_member(org_id));

create policy "seo_backlink_opportunities_delete_member"
  on public.seo_backlink_opportunities for delete
  to authenticated
  using (public.is_org_member(org_id));

grant select, insert, update, delete on table public.seo_backlink_opportunities to authenticated;
