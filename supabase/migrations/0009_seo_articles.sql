-- 0009_seo_articles.sql
-- AI-generated SEO articles, metadata, JSON-LD, and head snippets + RLS (P3-5).

create table if not exists public.seo_articles (
  id uuid primary key default gen_random_uuid(),
  org_id uuid not null references public.orgs(id) on delete cascade,
  audit_id uuid references public.seo_audits(id) on delete set null,
  topic text not null check (char_length(trim(topic)) between 2 and 240),
  target_keyword text not null check (char_length(trim(target_keyword)) between 1 and 140),
  slug text not null,
  title text not null,
  meta_description text not null,
  content_markdown text not null,
  word_count integer not null default 0 check (word_count >= 0),
  json_ld jsonb not null default '{}'::jsonb,
  head_snippet text not null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index if not exists idx_seo_articles_org_created on public.seo_articles(org_id, created_at desc);
create index if not exists idx_seo_articles_audit_id on public.seo_articles(audit_id);

create trigger trg_seo_articles_updated_at
  before update on public.seo_articles
  for each row execute function public.set_updated_at();

alter table public.seo_articles enable row level security;

create policy "seo_articles_select_member"
  on public.seo_articles for select
  to authenticated
  using (public.is_org_member(org_id));

create policy "seo_articles_insert_member"
  on public.seo_articles for insert
  to authenticated
  with check (public.is_org_member(org_id));

create policy "seo_articles_update_member"
  on public.seo_articles for update
  to authenticated
  using (public.is_org_member(org_id))
  with check (public.is_org_member(org_id));

create policy "seo_articles_delete_member"
  on public.seo_articles for delete
  to authenticated
  using (public.is_org_member(org_id));
