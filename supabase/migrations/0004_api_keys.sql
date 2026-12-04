-- 0004_api_keys.sql
-- Scoped, hashed API keys for /api/v1 public endpoints (P2-5).

create table if not exists public.api_keys (
  id uuid primary key default gen_random_uuid(),
  org_id uuid not null references public.orgs(id) on delete cascade,
  name text not null check (char_length(trim(name)) between 1 and 120),
  key_prefix text not null,
  key_hash text not null unique,
  scopes text[] not null default '{}'::text[],
  rate_limit_per_min integer not null default 60 check (rate_limit_per_min between 1 and 6000),
  last_used_at timestamptz,
  revoked_at timestamptz,
  created_by uuid references auth.users(id) on delete set null,
  created_at timestamptz not null default now()
);

create index if not exists idx_api_keys_org_id on public.api_keys(org_id);
create index if not exists idx_api_keys_hash_active on public.api_keys(key_hash) where revoked_at is null;

alter table public.api_keys enable row level security;

create policy "api_keys_select_member"
  on public.api_keys for select
  to authenticated
  using (public.is_org_member(org_id));

create policy "api_keys_insert_admin"
  on public.api_keys for insert
  to authenticated
  with check (public.is_org_admin(org_id));

create policy "api_keys_update_admin"
  on public.api_keys for update
  to authenticated
  using (public.is_org_admin(org_id))
  with check (public.is_org_admin(org_id));

create policy "api_keys_delete_admin"
  on public.api_keys for delete
  to authenticated
  using (public.is_org_admin(org_id));
