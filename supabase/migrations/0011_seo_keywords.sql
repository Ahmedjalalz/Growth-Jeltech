-- 0011_seo_keywords.sql
-- Keyword research clusters + intent (volumes labeled estimated) + RLS (P3-6).

create table if not exists public.seo_keyword_research (
  id uuid primary key default gen_random_uuid(),
  org_id uuid not null references public.orgs(id) on delete cascade,
  audit_id uuid references public.seo_audits(id) on delete set null,
  seed_topic text not null check (char_length(trim(seed_topic)) between 2 and 200),
  location text,
  input_hash text not null,
  volume_source text not null default 'estimated' check (volume_source in ('estimated', 'search_console')),
  clusters jsonb not null default '[]'::jsonb,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index if not exists idx_seo_keyword_research_org_created
  on public.seo_keyword_research(org_id, created_at desc);
create index if not exists idx_seo_keyword_research_org_hash
  on public.seo_keyword_research(org_id, input_hash);

create trigger trg_seo_keyword_research_updated_at
  before update on public.seo_keyword_research
  for each row execute function public.set_updated_at();

alter table public.seo_keyword_research enable row level security;

create policy "seo_keyword_research_select_member"
  on public.seo_keyword_research for select
  to authenticated
  using (public.is_org_member(org_id));

create policy "seo_keyword_research_insert_member"
  on public.seo_keyword_research for insert
  to authenticated
  with check (public.is_org_member(org_id));

create policy "seo_keyword_research_update_member"
  on public.seo_keyword_research for update
  to authenticated
  using (public.is_org_member(org_id))
  with check (public.is_org_member(org_id));

create policy "seo_keyword_research_delete_member"
  on public.seo_keyword_research for delete
  to authenticated
  using (public.is_org_member(org_id));

grant select, insert, update, delete on table public.seo_keyword_research to authenticated;
