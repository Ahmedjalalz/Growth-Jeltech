-- 0001_core_multi_tenant.sql
-- Core multi-tenant schema + Row Level Security for Amphibya (P1-1).

create extension if not exists pgcrypto;

-- Shared updated_at trigger helper
create or replace function public.set_updated_at()
returns trigger
language plpgsql
as $$
begin
  new.updated_at = now();
  return new;
end;
$$;

-- 1. Organizations (tenants)
create table if not exists public.orgs (
  id uuid primary key default gen_random_uuid(),
  name text not null check (char_length(trim(name)) between 1 and 120),
  slug text not null unique check (slug ~ '^[a-z0-9]+(?:-[a-z0-9]+)*$'),
  timezone text not null default 'Asia/Karachi',
  created_by uuid not null references auth.users(id) on delete restrict,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create trigger trg_orgs_updated_at
  before update on public.orgs
  for each row execute function public.set_updated_at();

-- 2. Organization memberships
create table if not exists public.org_members (
  org_id uuid not null references public.orgs(id) on delete cascade,
  user_id uuid not null references auth.users(id) on delete cascade,
  role text not null check (role in ('owner', 'admin', 'member')),
  created_at timestamptz not null default now(),
  primary key (org_id, user_id)
);

create index if not exists idx_org_members_user_id on public.org_members(user_id);

-- 3. Per-org plug-and-play module toggles & config
create table if not exists public.org_modules (
  org_id uuid not null references public.orgs(id) on delete cascade,
  module_key text not null check (module_key in ('seo', 'ads', 'inbox', 'forms', 'booking', 'rentals')),
  enabled boolean not null default false,
  config jsonb not null default '{}'::jsonb,
  updated_at timestamptz not null default now(),
  primary key (org_id, module_key)
);

create trigger trg_org_modules_updated_at
  before update on public.org_modules
  for each row execute function public.set_updated_at();

-- 4. Immutable audit log (user & automation actions)
create table if not exists public.audit_log (
  id uuid primary key default gen_random_uuid(),
  org_id uuid not null references public.orgs(id) on delete cascade,
  actor_user_id uuid references auth.users(id) on delete set null,
  actor_type text not null check (actor_type in ('user', 'system', 'automation')),
  action text not null,
  rule_name text,
  entity_type text not null,
  entity_id text,
  before_state jsonb,
  after_state jsonb,
  created_at timestamptz not null default now()
);

create index if not exists idx_audit_log_org_created on public.audit_log(org_id, created_at desc);

-- 5. LLM run telemetry
create table if not exists public.ai_runs (
  id uuid primary key default gen_random_uuid(),
  org_id uuid not null references public.orgs(id) on delete cascade,
  prompt_id text not null,
  model text not null,
  input_tokens integer not null default 0 check (input_tokens >= 0),
  output_tokens integer not null default 0 check (output_tokens >= 0),
  latency_ms integer not null default 0 check (latency_ms >= 0),
  ok boolean not null,
  error_message text,
  created_at timestamptz not null default now()
);

create index if not exists idx_ai_runs_org_created on public.ai_runs(org_id, created_at desc);

-- 6. Background jobs queue (processed by /api/jobs/run)
create table if not exists public.jobs (
  id uuid primary key default gen_random_uuid(),
  org_id uuid not null references public.orgs(id) on delete cascade,
  type text not null,
  payload jsonb not null default '{}'::jsonb,
  status text not null default 'queued' check (status in ('queued', 'running', 'succeeded', 'failed')),
  attempts integer not null default 0 check (attempts >= 0),
  max_attempts integer not null default 3 check (max_attempts >= 1),
  idempotency_key text,
  run_at timestamptz not null default now(),
  locked_at timestamptz,
  locked_by text,
  last_error text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index if not exists idx_jobs_status_run_at on public.jobs(status, run_at);
create index if not exists idx_jobs_org_created on public.jobs(org_id, created_at desc);
create unique index if not exists idx_jobs_org_idempotency
  on public.jobs(org_id, idempotency_key)
  where idempotency_key is not null;

create trigger trg_jobs_updated_at
  before update on public.jobs
  for each row execute function public.set_updated_at();

-- SECURITY DEFINER RLS helper functions (avoid recursive policy lookups on org_members)
create or replace function public.is_org_member(p_org_id uuid)
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select exists (
    select 1
    from public.org_members m
    where m.org_id = p_org_id
      and m.user_id = auth.uid()
  );
$$;

create or replace function public.is_org_admin(p_org_id uuid)
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select exists (
    select 1
    from public.org_members m
    where m.org_id = p_org_id
      and m.user_id = auth.uid()
      and m.role in ('owner', 'admin')
  );
$$;

revoke all on function public.is_org_member(uuid) from public;
revoke all on function public.is_org_admin(uuid) from public;
grant execute on function public.is_org_member(uuid) to authenticated;
grant execute on function public.is_org_admin(uuid) to authenticated;

-- Enable RLS on every core table
alter table public.orgs enable row level security;
alter table public.org_members enable row level security;
alter table public.org_modules enable row level security;
alter table public.audit_log enable row level security;
alter table public.ai_runs enable row level security;
alter table public.jobs enable row level security;

-- Policies: orgs
create policy "orgs_select_member"
  on public.orgs for select
  to authenticated
  using (public.is_org_member(id) or created_by = auth.uid());

create policy "orgs_insert_creator"
  on public.orgs for insert
  to authenticated
  with check (created_by = auth.uid());

create policy "orgs_update_admin"
  on public.orgs for update
  to authenticated
  using (public.is_org_admin(id))
  with check (public.is_org_admin(id));

-- Policies: org_members
create policy "org_members_select_member"
  on public.org_members for select
  to authenticated
  using (public.is_org_member(org_id));

create policy "org_members_insert_admin_or_bootstrap"
  on public.org_members for insert
  to authenticated
  with check (
    public.is_org_admin(org_id)
    or (
      user_id = auth.uid()
      and role = 'owner'
      and exists (
        select 1 from public.orgs o
        where o.id = org_id and o.created_by = auth.uid()
      )
    )
  );

create policy "org_members_update_admin"
  on public.org_members for update
  to authenticated
  using (public.is_org_admin(org_id))
  with check (public.is_org_admin(org_id));

create policy "org_members_delete_admin"
  on public.org_members for delete
  to authenticated
  using (public.is_org_admin(org_id));

-- Policies: org_modules
create policy "org_modules_select_member"
  on public.org_modules for select
  to authenticated
  using (public.is_org_member(org_id));

create policy "org_modules_insert_admin"
  on public.org_modules for insert
  to authenticated
  with check (public.is_org_admin(org_id));

create policy "org_modules_update_admin"
  on public.org_modules for update
  to authenticated
  using (public.is_org_admin(org_id))
  with check (public.is_org_admin(org_id));

create policy "org_modules_delete_admin"
  on public.org_modules for delete
  to authenticated
  using (public.is_org_admin(org_id));

-- Policies: audit_log (append-only from authenticated users)
create policy "audit_log_select_member"
  on public.audit_log for select
  to authenticated
  using (public.is_org_member(org_id));

create policy "audit_log_insert_member"
  on public.audit_log for insert
  to authenticated
  with check (public.is_org_member(org_id));

-- Policies: ai_runs (read by org members; written by server service_role)
create policy "ai_runs_select_member"
  on public.ai_runs for select
  to authenticated
  using (public.is_org_member(org_id));

-- Policies: jobs (org members can view and enqueue queued jobs; worker updates via service_role)
create policy "jobs_select_member"
  on public.jobs for select
  to authenticated
  using (public.is_org_member(org_id));

create policy "jobs_insert_member"
  on public.jobs for insert
  to authenticated
  with check (public.is_org_member(org_id) and status = 'queued');
