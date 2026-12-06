-- 0005_seo_module.sql
-- SEO Intelligence module tables + Row Level Security (P3-1).

-- 1. SEO Audits
create table if not exists public.seo_audits (
  id uuid primary key default gen_random_uuid(),
  org_id uuid not null references public.orgs(id) on delete cascade,
  seed_url text not null,
  normalized_origin text not null,
  status text not null default 'queued' check (status in ('queued', 'crawling', 'completed', 'failed')),
  pages_crawled integer not null default 0 check (pages_crawled >= 0),
  max_pages integer not null default 25 check (max_pages between 1 and 25),
  frontier_urls jsonb not null default '[]'::jsonb,
  visited_urls jsonb not null default '[]'::jsonb,
  robots_txt_raw text,
  error_message text,
  started_at timestamptz,
  completed_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index if not exists idx_seo_audits_org_created on public.seo_audits(org_id, created_at desc);

create trigger trg_seo_audits_updated_at
  before update on public.seo_audits
  for each row execute function public.set_updated_at();

-- 2. SEO Pages (crawled page snapshots for deterministic checks)
create table if not exists public.seo_pages (
  id uuid primary key default gen_random_uuid(),
  org_id uuid not null references public.orgs(id) on delete cascade,
  audit_id uuid not null references public.seo_audits(id) on delete cascade,
  url text not null,
  status_code integer,
  content_type text,
  byte_size integer not null default 0 check (byte_size >= 0),
  fetch_ms integer not null default 0 check (fetch_ms >= 0),
  links_found jsonb not null default '[]'::jsonb,
  html_snapshot text,
  error_message text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (audit_id, url)
);

create index if not exists idx_seo_pages_org_id on public.seo_pages(org_id);
create index if not exists idx_seo_pages_audit_id on public.seo_pages(audit_id);

create trigger trg_seo_pages_updated_at
  before update on public.seo_pages
  for each row execute function public.set_updated_at();

-- Enable RLS on both tables
alter table public.seo_audits enable row level security;
alter table public.seo_pages enable row level security;

-- Policies: seo_audits
create policy "seo_audits_select_member"
  on public.seo_audits for select
  to authenticated
  using (public.is_org_member(org_id));

create policy "seo_audits_insert_member"
  on public.seo_audits for insert
  to authenticated
  with check (public.is_org_member(org_id));

create policy "seo_audits_update_member"
  on public.seo_audits for update
  to authenticated
  using (public.is_org_member(org_id))
  with check (public.is_org_member(org_id));

create policy "seo_audits_delete_member"
  on public.seo_audits for delete
  to authenticated
  using (public.is_org_member(org_id));

-- Policies: seo_pages
create policy "seo_pages_select_member"
  on public.seo_pages for select
  to authenticated
  using (public.is_org_member(org_id));

create policy "seo_pages_insert_member"
  on public.seo_pages for insert
  to authenticated
  with check (public.is_org_member(org_id));

create policy "seo_pages_update_member"
  on public.seo_pages for update
  to authenticated
  using (public.is_org_member(org_id))
  with check (public.is_org_member(org_id));

create policy "seo_pages_delete_member"
  on public.seo_pages for delete
  to authenticated
  using (public.is_org_member(org_id));
