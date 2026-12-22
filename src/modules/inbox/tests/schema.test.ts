import fs from 'node:fs'
import path from 'node:path'
import { describe, expect, it } from 'vitest'
import {
  CHANNEL_PUBLIC_COLUMNS,
  createChannelInputSchema,
  createContactInputSchema,
  createConversationInputSchema,
  createMessageInputSchema,
  updateConversationInputSchema,
} from '../schema'

const SAMPLE_UUID_A = '11111111-1111-4111-8111-111111111111'
const SAMPLE_UUID_B = '22222222-2222-4222-8222-222222222222'

describe('inbox module schema', () => {
  it('validates channel, contact, conversation, and message inputs with defaults', () => {
    expect(CHANNEL_PUBLIC_COLUMNS).not.toContain('access_token_encrypted')

    const channel = createChannelInputSchema.parse({
      provider: 'whatsapp',
      display_name: 'Main WhatsApp Test Line',
      external_account_id: '123456789012345',
      phone_or_handle: '+923001234567',
      is_mock: true,
    })
    expect(channel.status).toBe('connected')
    expect(channel.config).toEqual({})

    const contact = createContactInputSchema.parse({
      name: 'Sara Khan',
      phone: '+923001234567',
      whatsapp_id: '923001234567',
      lead_score: 82,
      tags: ['hot-lead'],
    })
    expect(contact.tags).toEqual(['hot-lead'])

    const conversation = createConversationInputSchema.parse({
      channel_id: SAMPLE_UUID_A,
      contact_id: SAMPLE_UUID_B,
      provider: 'whatsapp',
    })
    expect(conversation.status).toBe('open')
    expect(conversation.tags).toEqual([])

    const patch = updateConversationInputSchema.parse({
      status: 'resolved',
      assigned_to: null,
      unread_count: 0,
      ai_draft_reply: 'Thanks for reaching out!',
    })
    expect(patch.status).toBe('resolved')

    const message = createMessageInputSchema.parse({
      conversation_id: SAMPLE_UUID_A,
      channel_id: SAMPLE_UUID_B,
      direction: 'inbound',
      sender_type: 'contact',
      external_message_id: 'wamid.HBgMOTIzMDAxMjM0NTY3',
      body: 'Hi, do you have availability on Saturday?',
    })
    expect(message.message_type).toBe('text')
    expect(message.delivery_status).toBe('received')
    expect(message.raw_payload).toEqual({})
  })

  it('rejects invalid providers, out-of-range lead scores, and non-http media URLs', () => {
    expect(() =>
      createChannelInputSchema.parse({
        provider: 'telegram',
        display_name: 'Unsupported',
        external_account_id: 'acct-1',
      })
    ).toThrow()

    expect(() =>
      createContactInputSchema.parse({
        name: 'Bad Score',
        lead_score: 120,
      })
    ).toThrow()

    expect(() =>
      createMessageInputSchema.parse({
        conversation_id: SAMPLE_UUID_A,
        channel_id: SAMPLE_UUID_B,
        direction: 'outbound',
        sender_type: 'agent',
        message_type: 'image',
        media_url: 'ftp://example.com/file.png',
      })
    ).toThrow()
  })

  it('enables RLS, policies, grants, indexes, and Realtime in 0013_inbox_module.sql', () => {
    const sqlPath = path.join(
      process.cwd(),
      'supabase',
      'migrations',
      '0013_inbox_module.sql'
    )
    const sql = fs.readFileSync(sqlPath, 'utf8').toLowerCase()

    const inboxTables = ['channels', 'contacts', 'conversations', 'messages']
    for (const table of inboxTables) {
      expect(sql).toContain(`alter table public.${table} enable row level security;`)
      expect(sql).toMatch(new RegExp(`create policy\\s+"[^"]+"\\s+on\\s+public\\.${table}\\b`))
    }

    // Channels writes require admin role
    expect(sql).toMatch(/create policy "channels_insert_admin"[\s\S]*?is_org_admin\(org_id\)/)
    expect(sql).toMatch(/create policy "channels_update_admin"[\s\S]*?is_org_admin\(org_id\)/)
    expect(sql).toMatch(/create policy "channels_delete_admin"[\s\S]*?is_org_admin\(org_id\)/)

    // Webhook idempotency and 24h window support
    expect(sql).toContain('last_inbound_at timestamptz')
    expect(sql).toContain('idx_messages_org_external_id')

    // Authenticated grant only (no anon grants on private inbox tables)
    expect(sql).toContain('to authenticated;')
    expect(sql).not.toContain('to anon')

    // Supabase Realtime enabled for conversations and messages
    expect(sql).toContain('alter publication supabase_realtime add table public.conversations;')
    expect(sql).toContain('alter publication supabase_realtime add table public.messages;')
  })
})
