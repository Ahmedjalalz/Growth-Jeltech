-- 0013_inbox_module.sql
-- Unified Leads Inbox module tables, RLS, grants, and Realtime (P4-1).
-- Aligned with the existing schema already deployed on Supabase project `lpxwaarncboswcfnlmpd`.
-- SECURITY NOTE:
--   1. `channels.access_token_encrypted` must never be selected or returned in client queries;
--      always select explicit non-secret columns (see `CHANNEL_PUBLIC_COLUMNS` in schema.ts).
--   2. Follow-up migration `0014` should move encrypted tokens to a server-only table (or revoke
--      column SELECT from `authenticated`) and evaluate composite `(org_id, ...)` foreign keys.

-- 1. Connected messaging channels per org
create table if not exists public.channels (
  id uuid primary key default gen_random_uuid(),
  org_id uuid not null references public.orgs(id) on delete cascade,
  provider text not null check (provider in ('whatsapp', 'instagram', 'messenger')),
  display_name text not null check (char_length(trim(display_name)) between 1 and 140),
  external_account_id text not null check (char_length(trim(external_account_id)) between 1 and 160),
  phone_or_handle text,
  status text not null default 'connected' check (status in ('connected', 'disconnected', 'error')),
  is_mock boolean not null default false,
  access_token_encrypted text,
  config jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (org_id, provider, external_account_id)
);

create index if not exists idx_channels_org_id on public.channels(org_id);

drop trigger if exists trg_channels_updated_at on public.channels;
create trigger trg_channels_updated_at
  before update on public.channels
  for each row execute function public.set_updated_at();

-- 2. Unified contacts (ready for AI lead scoring in P4-6 and cross-module linking in P4-7)
create table if not exists public.contacts (
  id uuid primary key default gen_random_uuid(),
  org_id uuid not null references public.orgs(id) on delete cascade,
  name text,
  email text,
  phone text,
  whatsapp_id text,
  instagram_id text,
  messenger_id text,
  handle text,
  tags text[] not null default '{}',
  lead_score integer check (lead_score is null or lead_score between 0 and 100),
  metadata jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index if not exists idx_contacts_org_id on public.contacts(org_id);
create index if not exists idx_contacts_org_email on public.contacts(org_id, email) where email is not null;
create index if not exists idx_contacts_org_phone on public.contacts(org_id, phone) where phone is not null;
create unique index if not exists idx_contacts_org_whatsapp_id
  on public.contacts(org_id, whatsapp_id)
  where whatsapp_id is not null;
create unique index if not exists idx_contacts_org_instagram_id
  on public.contacts(org_id, instagram_id)
  where instagram_id is not null;
create unique index if not exists idx_contacts_org_messenger_id
  on public.contacts(org_id, messenger_id)
  where messenger_id is not null;

drop trigger if exists trg_contacts_updated_at on public.contacts;
create trigger trg_contacts_updated_at
  before update on public.contacts
  for each row execute function public.set_updated_at();

-- 3. Conversations (includes `last_inbound_at` for WhatsApp 24-hour window enforcement)
create table if not exists public.conversations (
  id uuid primary key default gen_random_uuid(),
  org_id uuid not null references public.orgs(id) on delete cascade,
  channel_id uuid not null references public.channels(id) on delete cascade,
  contact_id uuid not null references public.contacts(id) on delete cascade,
  provider text not null check (provider in ('whatsapp', 'instagram', 'messenger')),
  status text not null default 'open' check (status in ('open', 'pending', 'resolved', 'archived')),
  assigned_to uuid references auth.users(id) on delete set null,
  unread_count integer not null default 0 check (unread_count >= 0),
  tags text[] not null default '{}',
  last_message_snippet text,
  last_message_at timestamptz,
  last_inbound_at timestamptz,
  ai_draft_reply text,
  metadata jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (org_id, channel_id, contact_id)
);

create index if not exists idx_conversations_org_last_msg
  on public.conversations(org_id, last_message_at desc nulls last);
create index if not exists idx_conversations_channel_id on public.conversations(channel_id);
create index if not exists idx_conversations_contact_id on public.conversations(contact_id);
create index if not exists idx_conversations_assigned_to
  on public.conversations(assigned_to)
  where assigned_to is not null;

drop trigger if exists trg_conversations_updated_at on public.conversations;
create trigger trg_conversations_updated_at
  before update on public.conversations
  for each row execute function public.set_updated_at();

-- 4. Messages (`external_message_id` dedupes retried webhooks per org)
create table if not exists public.messages (
  id uuid primary key default gen_random_uuid(),
  org_id uuid not null references public.orgs(id) on delete cascade,
  conversation_id uuid not null references public.conversations(id) on delete cascade,
  channel_id uuid not null references public.channels(id) on delete cascade,
  direction text not null check (direction in ('inbound', 'outbound')),
  sender_type text not null check (sender_type in ('contact', 'agent', 'system', 'template')),
  sender_user_id uuid references auth.users(id) on delete set null,
  external_message_id text,
  message_type text not null default 'text' check (message_type in ('text', 'image', 'audio', 'video', 'document', 'template', 'interactive', 'unknown')),
  body text,
  media_url text,
  media_mime_type text,
  template_name text,
  delivery_status text not null default 'received' check (delivery_status in ('queued', 'sent', 'delivered', 'read', 'failed', 'received')),
  error_message text,
  raw_payload jsonb not null default '{}'::jsonb,
  sent_at timestamptz not null default now(),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create unique index if not exists idx_messages_org_external_id
  on public.messages(org_id, external_message_id)
  where external_message_id is not null;
create index if not exists idx_messages_org_id on public.messages(org_id);
create index if not exists idx_messages_conversation_sent
  on public.messages(conversation_id, sent_at asc);
create index if not exists idx_messages_channel_id on public.messages(channel_id);

drop trigger if exists trg_messages_updated_at on public.messages;
create trigger trg_messages_updated_at
  before update on public.messages
  for each row execute function public.set_updated_at();

-- Enable RLS on all 4 inbox tables
alter table public.channels enable row level security;
alter table public.contacts enable row level security;
alter table public.conversations enable row level security;
alter table public.messages enable row level security;

-- Policies: channels (members can view; only owner/admin can connect/update/remove)
create policy "channels_select_member"
  on public.channels for select
  to authenticated
  using (public.is_org_member(org_id));

create policy "channels_insert_admin"
  on public.channels for insert
  to authenticated
  with check (public.is_org_admin(org_id));

create policy "channels_update_admin"
  on public.channels for update
  to authenticated
  using (public.is_org_admin(org_id))
  with check (public.is_org_admin(org_id));

create policy "channels_delete_admin"
  on public.channels for delete
  to authenticated
  using (public.is_org_admin(org_id));

-- Policies: contacts
create policy "contacts_select_member"
  on public.contacts for select
  to authenticated
  using (public.is_org_member(org_id));

create policy "contacts_insert_member"
  on public.contacts for insert
  to authenticated
  with check (public.is_org_member(org_id));

create policy "contacts_update_member"
  on public.contacts for update
  to authenticated
  using (public.is_org_member(org_id))
  with check (public.is_org_member(org_id));

create policy "contacts_delete_member"
  on public.contacts for delete
  to authenticated
  using (public.is_org_member(org_id));

-- Policies: conversations
create policy "conversations_select_member"
  on public.conversations for select
  to authenticated
  using (public.is_org_member(org_id));

create policy "conversations_insert_member"
  on public.conversations for insert
  to authenticated
  with check (public.is_org_member(org_id));

create policy "conversations_update_member"
  on public.conversations for update
  to authenticated
  using (public.is_org_member(org_id))
  with check (public.is_org_member(org_id));

create policy "conversations_delete_member"
  on public.conversations for delete
  to authenticated
  using (public.is_org_member(org_id));

-- Policies: messages
create policy "messages_select_member"
  on public.messages for select
  to authenticated
  using (public.is_org_member(org_id));

create policy "messages_insert_member"
  on public.messages for insert
  to authenticated
  with check (public.is_org_member(org_id));

create policy "messages_update_member"
  on public.messages for update
  to authenticated
  using (public.is_org_member(org_id))
  with check (public.is_org_member(org_id));

create policy "messages_delete_member"
  on public.messages for delete
  to authenticated
  using (public.is_org_member(org_id));

-- Table grants for authenticated role (no anon access; webhooks run server-side with service_role)
grant select, insert, update, delete on table
  public.channels,
  public.contacts,
  public.conversations,
  public.messages
to authenticated;

-- Enable Supabase Realtime for live inbox updates (RLS scopes events per org automatically)
do $$
begin
  if exists (select 1 from pg_publication where pubname = 'supabase_realtime') then
    if not exists (
      select 1
      from pg_publication_tables
      where pubname = 'supabase_realtime'
        and schemaname = 'public'
        and tablename = 'conversations'
    ) then
      alter publication supabase_realtime add table public.conversations;
    end if;

    if not exists (
      select 1
      from pg_publication_tables
      where pubname = 'supabase_realtime'
        and schemaname = 'public'
        and tablename = 'messages'
    ) then
      alter publication supabase_realtime add table public.messages;
    end if;
  end if;
end
$$;
