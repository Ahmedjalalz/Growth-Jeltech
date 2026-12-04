-- 0003_forms_module.sql
-- Forms & Quote Builder module tables + Row Level Security (P2-1).

-- 1. Forms
create table if not exists public.forms (
  id uuid primary key default gen_random_uuid(),
  org_id uuid not null references public.orgs(id) on delete cascade,
  name text not null check (char_length(trim(name)) between 1 and 140),
  slug text not null unique check (slug ~ '^[a-z0-9]+(?:-[a-z0-9]+)*$'),
  description text,
  is_published boolean not null default true,
  quote_formula jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index if not exists idx_forms_org_id on public.forms(org_id);

create trigger trg_forms_updated_at
  before update on public.forms
  for each row execute function public.set_updated_at();

-- 2. Form fields (JSON schema per field)
create table if not exists public.form_fields (
  id uuid primary key default gen_random_uuid(),
  org_id uuid not null references public.orgs(id) on delete cascade,
  form_id uuid not null references public.forms(id) on delete cascade,
  sort_order integer not null default 0 check (sort_order >= 0),
  field_key text not null check (field_key ~ '^[a-z][a-z0-9_]{0,63}$'),
  label text not null check (char_length(trim(label)) between 1 and 140),
  field_type text not null check (field_type in ('text', 'email', 'phone', 'select', 'date', 'file', 'textarea', 'number')),
  required boolean not null default false,
  schema_json jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (form_id, field_key)
);

create index if not exists idx_form_fields_org_id on public.form_fields(org_id);
create index if not exists idx_form_fields_form_order on public.form_fields(form_id, sort_order);

create trigger trg_form_fields_updated_at
  before update on public.form_fields
  for each row execute function public.set_updated_at();

-- 3. Form submissions
create table if not exists public.form_submissions (
  id uuid primary key default gen_random_uuid(),
  org_id uuid not null references public.orgs(id) on delete cascade,
  form_id uuid not null references public.forms(id) on delete cascade,
  customer_name text,
  customer_email text,
  customer_phone text,
  answers jsonb not null default '{}'::jsonb,
  estimated_quote_minor integer check (estimated_quote_minor is null or estimated_quote_minor >= 0),
  currency_code text not null default 'USD' check (char_length(currency_code) = 3),
  status text not null default 'new' check (status in ('new', 'contacted', 'won', 'lost')),
  source text not null default 'hosted' check (source in ('hosted', 'embed', 'api')),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index if not exists idx_form_submissions_org_created on public.form_submissions(org_id, created_at desc);
create index if not exists idx_form_submissions_form_id on public.form_submissions(form_id);

create trigger trg_form_submissions_updated_at
  before update on public.form_submissions
  for each row execute function public.set_updated_at();

-- Enable RLS on all 3 tables
alter table public.forms enable row level security;
alter table public.form_fields enable row level security;
alter table public.form_submissions enable row level security;

-- Policies: forms
create policy "forms_select_member"
  on public.forms for select
  to authenticated
  using (public.is_org_member(org_id));

create policy "forms_insert_member"
  on public.forms for insert
  to authenticated
  with check (public.is_org_member(org_id));

create policy "forms_update_member"
  on public.forms for update
  to authenticated
  using (public.is_org_member(org_id))
  with check (public.is_org_member(org_id));

create policy "forms_delete_member"
  on public.forms for delete
  to authenticated
  using (public.is_org_member(org_id));

-- Policies: form_fields
create policy "form_fields_select_member"
  on public.form_fields for select
  to authenticated
  using (public.is_org_member(org_id));

create policy "form_fields_insert_member"
  on public.form_fields for insert
  to authenticated
  with check (public.is_org_member(org_id));

create policy "form_fields_update_member"
  on public.form_fields for update
  to authenticated
  using (public.is_org_member(org_id))
  with check (public.is_org_member(org_id));

create policy "form_fields_delete_member"
  on public.form_fields for delete
  to authenticated
  using (public.is_org_member(org_id));

-- Policies: form_submissions
create policy "form_submissions_select_member"
  on public.form_submissions for select
  to authenticated
  using (public.is_org_member(org_id));

create policy "form_submissions_insert_member"
  on public.form_submissions for insert
  to authenticated
  with check (public.is_org_member(org_id));

create policy "form_submissions_update_member"
  on public.form_submissions for update
  to authenticated
  using (public.is_org_member(org_id))
  with check (public.is_org_member(org_id));

create policy "form_submissions_delete_member"
  on public.form_submissions for delete
  to authenticated
  using (public.is_org_member(org_id));
