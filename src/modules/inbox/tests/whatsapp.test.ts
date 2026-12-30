import { createHmac } from 'node:crypto'
import type { SupabaseClient } from '@supabase/supabase-js'
import { describe, expect, it, vi } from 'vitest'
import {
  MessagingWindowClosedError,
  MockMessagingProvider,
  RealMessagingProvider,
  verifyMetaWebhookChallenge,
  verifyMetaWebhookSignature,
} from '../../../integrations/meta'
import { processWhatsAppWebhookEvents, sendConversationReply } from '../service'

function signBody(body: string, secret: string): string {
  return `sha256=${createHmac('sha256', secret).update(Buffer.from(body, 'utf8')).digest('hex')}`
}

type Row = Record<string, unknown>

function createFakeSupabase() {
  const tables: Record<string, Row[]> = {
    channels: [],
    contacts: [],
    conversations: [],
    messages: [],
  }
  const selectLogs: Array<{ table: string; cols: string }> = []
  let seq = 0

  function nextId(prefix: string): string {
    seq += 1
    return `${prefix}-${seq}`
  }

  const client = {
    from(table: string) {
      let mode: 'select' | 'insert' | 'update' = 'select'
      const filters: Array<[string, unknown]> = []
      let payload: Row = {}

      const matches = (row: Row) => filters.every(([k, v]) => row[k] === v)

      const execute = () => {
        const rows = tables[table] ?? []
        if (mode === 'select') {
          return { data: rows.filter(matches).map((r) => ({ ...r })), error: null }
        }
        if (mode === 'insert') {
          const newRow: Row = {
            id: (payload.id as string) ?? nextId(table),
            created_at: '2026-12-23T06:00:00.000Z',
            updated_at: '2026-12-23T06:00:00.000Z',
            ...payload,
          }
          rows.push(newRow)
          return { data: [{ ...newRow }], error: null }
        }
        const matched = rows.filter(matches)
        for (const row of matched) {
          Object.assign(row, payload)
        }
        return { data: matched.map((r) => ({ ...r })), error: null }
      }

      const builder = {
        select(cols = '*') {
          selectLogs.push({ table, cols })
          return builder
        },
        insert(row: Row) {
          mode = 'insert'
          payload = row
          return builder
        },
        update(patch: Row) {
          mode = 'update'
          payload = patch
          return builder
        },
        eq(col: string, val: unknown) {
          filters.push([col, val])
          return builder
        },
        async maybeSingle() {
          const res = execute()
          return { data: res.data[0] ?? null, error: null }
        },
        async single() {
          const res = execute()
          if (!res.data[0]) {
            return { data: null, error: { message: 'Row not found' } }
          }
          return { data: res.data[0], error: null }
        },
        then(
          onFulfilled: (value: { data: Row[]; error: null }) => unknown,
          onRejected?: (reason: unknown) => unknown
        ) {
          return Promise.resolve(execute()).then(onFulfilled, onRejected)
        },
      }
      return builder
    },
  }

  return {
    tables,
    selectLogs,
    supabase: client as unknown as SupabaseClient,
  }
}

describe('meta webhook verification & HMAC signature', () => {
  it('verifies GET webhook challenge and fails closed when unconfigured', () => {
    const params = new URLSearchParams({
      'hub.mode': 'subscribe',
      'hub.verify_token': 'secret-verify-token',
      'hub.challenge': '123456789',
    })

    expect(verifyMetaWebhookChallenge(params, 'secret-verify-token')).toEqual({
      ok: true,
      challenge: '123456789',
    })
    expect(verifyMetaWebhookChallenge(params, 'wrong-token')).toMatchObject({
      ok: false,
      status: 403,
    })
    expect(verifyMetaWebhookChallenge(params, undefined)).toMatchObject({
      ok: false,
      status: 503,
    })

    const badMode = new URLSearchParams({
      'hub.mode': 'unsubscribe',
      'hub.verify_token': 'secret-verify-token',
      'hub.challenge': '123',
    })
    expect(verifyMetaWebhookChallenge(badMode, 'secret-verify-token')).toMatchObject({
      ok: false,
      status: 403,
    })
  })

  it('verifies X-Hub-Signature-256 on raw body and rejects tampering', () => {
    const rawBody = '{"object":"whatsapp_business_account","entry":[]}'
    const secret = 'test-app-secret'
    const validSig = signBody(rawBody, secret)

    expect(verifyMetaWebhookSignature(rawBody, validSig, secret)).toEqual({ ok: true })
    expect(verifyMetaWebhookSignature(`${rawBody} `, validSig, secret)).toMatchObject({
      ok: false,
      status: 401,
    })
    expect(verifyMetaWebhookSignature(rawBody, undefined, secret)).toMatchObject({
      ok: false,
      status: 401,
    })
    expect(verifyMetaWebhookSignature(rawBody, 'sha256=not-hex', secret)).toMatchObject({
      ok: false,
      status: 401,
    })
    expect(verifyMetaWebhookSignature(rawBody, validSig, '')).toMatchObject({
      ok: false,
      status: 503,
    })
  })
})

describe('RealMessagingProvider WhatsApp Cloud API', () => {
  it('sends text, image, and template payloads pinned to META_GRAPH_VERSION with retry', async () => {
    const calls: Array<{ url: string; init: RequestInit }> = []
    const fetchMock = vi.fn(async (input: string | URL | Request, init?: RequestInit) => {
      calls.push({ url: String(input), init: init ?? {} })
      if (calls.length === 1) {
        return new Response(JSON.stringify({ error: { message: 'rate limited' } }), {
          status: 429,
        })
      }
      return new Response(
        JSON.stringify({
          messaging_product: 'whatsapp',
          messages: [{ id: `wamid.test.${calls.length}` }],
        }),
        { status: 200 }
      )
    })

    const provider = new RealMessagingProvider({
      graphVersion: 'v22.0',
      accessToken: 'super-secret-token',
      fetchFn: fetchMock,
      retryDelayMs: 0,
    })

    const openInbound = new Date(Date.now() - 60 * 60 * 1000).toISOString()

    // Text send retries after 429
    const textRes = await provider.sendMessage({
      provider: 'whatsapp',
      channelExternalAccountId: '987654321',
      externalRecipientId: '15550101001',
      messageType: 'text',
      body: 'Hello from Amphibya!',
      lastInboundAt: openInbound,
    })
    expect(textRes.externalMessageId).toBe('wamid.test.2')
    expect(calls[0].url).toBe('https://graph.facebook.com/v22.0/987654321/messages')
    expect(JSON.parse(String(calls[1].init.body))).toEqual({
      messaging_product: 'whatsapp',
      recipient_type: 'individual',
      to: '15550101001',
      type: 'text',
      text: { preview_url: true, body: 'Hello from Amphibya!' },
    })

    // Image send
    await provider.sendMessage({
      provider: 'whatsapp',
      channelExternalAccountId: '987654321',
      externalRecipientId: '15550101001',
      messageType: 'image',
      mediaUrl: 'https://example.com/photo.jpg',
      body: 'Preview photo',
      lastInboundAt: openInbound,
    })
    expect(JSON.parse(String(calls[2].init.body))).toMatchObject({
      type: 'image',
      image: { link: 'https://example.com/photo.jpg', caption: 'Preview photo' },
    })

    // Template send bypasses closed 24h window
    const closedInbound = new Date(Date.now() - 48 * 60 * 60 * 1000).toISOString()
    const tplRes = await provider.sendMessage({
      provider: 'whatsapp',
      channelExternalAccountId: '987654321',
      externalRecipientId: '15550101001',
      messageType: 'template',
      templateName: 'quote_followup',
      templateLanguage: 'en_US',
      templateVariables: ['Amina', 'Q-99'],
      lastInboundAt: closedInbound,
    })
    expect(tplRes.usedTemplate).toBe(true)
    expect(JSON.parse(String(calls[3].init.body))).toMatchObject({
      type: 'template',
      template: {
        name: 'quote_followup',
        language: { code: 'en_US' },
        components: [
          {
            type: 'body',
            parameters: [
              { type: 'text', text: 'Amina' },
              { type: 'text', text: 'Q-99' },
            ],
          },
        ],
      },
    })

    // Free-form send outside 24h throws BEFORE fetch
    const callsBefore = calls.length
    await expect(
      provider.sendMessage({
        provider: 'whatsapp',
        channelExternalAccountId: '987654321',
        externalRecipientId: '15550101001',
        messageType: 'text',
        body: 'Should be blocked',
        lastInboundAt: closedInbound,
      })
    ).rejects.toBeInstanceOf(MessagingWindowClosedError)
    expect(calls.length).toBe(callsBefore)

    // Instagram requires META_PAGE_ACCESS_TOKEN when calling live Graph API
    await expect(
      provider.sendMessage({
        provider: 'instagram',
        channelExternalAccountId: 'ig-1',
        externalRecipientId: 'user-1',
        messageType: 'text',
        body: 'Hi',
      })
    ).rejects.toThrow(/META_PAGE_ACCESS_TOKEN/)
  })

  it('retrieves media metadata without leaking token and parses inbound messages/statuses', async () => {
    const fetchMock = vi.fn(async (input: string | URL | Request) => {
      expect(String(input)).toBe(
        'https://graph.facebook.com/v22.0/media-123?phone_number_id=987654321'
      )
      return new Response(
        JSON.stringify({
          id: 'media-123',
          url: 'https://lookaside.fbsbx.com/example',
          mime_type: 'image/jpeg',
          file_size: 4096,
        }),
        { status: 200 }
      )
    })

    const provider = new RealMessagingProvider({
      graphVersion: 'v22.0',
      accessToken: 'secret-token',
      fetchFn: fetchMock,
    })

    const meta = await provider.getMediaMetadata('media-123', '987654321')
    expect(meta.mimeType).toBe('image/jpeg')

    const payload = {
      object: 'whatsapp_business_account',
      entry: [
        {
          changes: [
            {
              field: 'messages',
              value: {
                metadata: { phone_number_id: '987654321' },
                contacts: [{ wa_id: '15550101099', profile: { name: 'Synthetic Lead' } }],
                messages: [
                  {
                    from: '15550101099',
                    id: 'wamid.in.1',
                    timestamp: '1766400000',
                    type: 'text',
                    text: { body: 'Need a quote' },
                  },
                  {
                    from: '15550101099',
                    id: 'wamid.in.2',
                    timestamp: '1766400060',
                    type: 'image',
                    image: { id: 'img-55', mime_type: 'image/jpeg', caption: 'Room photo' },
                  },
                ],
                statuses: [
                  {
                    id: 'wamid.out.1',
                    status: 'failed',
                    timestamp: '1766400100',
                    recipient_id: '15550101099',
                    errors: [{ code: 131047, title: 'Re-engagement message' }],
                  },
                ],
              },
            },
          ],
        },
      ],
    }

    const inbound = provider.parseWebhookPayload(payload)
    expect(inbound).toHaveLength(2)
    expect(inbound[0]).toMatchObject({
      senderName: 'Synthetic Lead',
      body: 'Need a quote',
      messageType: 'text',
    })
    expect(inbound[1]).toMatchObject({
      mediaId: 'img-55',
      mediaMimeType: 'image/jpeg',
      body: 'Room photo',
    })

    const statuses = provider.parseWebhookStatuses(payload)
    expect(statuses).toHaveLength(1)
    expect(statuses[0]).toMatchObject({
      externalMessageId: 'wamid.out.1',
      deliveryStatus: 'failed',
      errorMessage: 'Re-engagement message',
    })
  })
})

describe('inbox WhatsApp service layer', () => {
  it('processes webhooks idempotently, updates statuses without regression, and ignores unknown channels', async () => {
    const { supabase, tables } = createFakeSupabase()
    tables.channels.push({
      id: 'ch-1',
      org_id: 'org-1',
      provider: 'whatsapp',
      external_account_id: '987654321',
    })
    tables.messages.push({
      id: 'msg-out-1',
      org_id: 'org-1',
      conversation_id: 'conv-existing',
      channel_id: 'ch-1',
      external_message_id: 'wamid.out.read',
      delivery_status: 'read',
    })

    const parser = new RealMessagingProvider({ graphVersion: 'v22.0', accessToken: 'unused' })
    const payload = {
      object: 'whatsapp_business_account',
      entry: [
        {
          changes: [
            {
              value: {
                metadata: { phone_number_id: '987654321' },
                contacts: [{ wa_id: '15550101055', profile: { name: 'Nadia (Mock)' } }],
                messages: [
                  {
                    from: '15550101055',
                    id: 'wamid.in.dedupe',
                    timestamp: '1766400000',
                    type: 'text',
                    text: { body: 'First hello' },
                  },
                ],
                statuses: [
                  {
                    id: 'wamid.out.read',
                    status: 'sent',
                    timestamp: '1766399000',
                  },
                ],
              },
            },
            {
              value: {
                metadata: { phone_number_id: 'unknown-phone-id' },
                messages: [
                  {
                    from: '15550101099',
                    id: 'wamid.ignored',
                    timestamp: '1766400000',
                    type: 'text',
                    text: { body: 'Ignore me' },
                  },
                ],
              },
            },
          ],
        },
      ],
    }

    const first = await processWhatsAppWebhookEvents(supabase, payload, parser)
    expect(first).toEqual({
      receivedMessages: 2,
      insertedMessages: 1,
      duplicateMessages: 0,
      statusUpdates: 0,
      ignoredEvents: 1,
    })
    expect(tables.contacts).toHaveLength(1)
    expect(tables.conversations).toHaveLength(1)
    expect(tables.messages.find((m) => m.external_message_id === 'wamid.out.read')?.delivery_status).toBe(
      'read'
    )

    const second = await processWhatsAppWebhookEvents(supabase, payload, parser)
    expect(second.insertedMessages).toBe(0)
    expect(second.duplicateMessages).toBe(1)
  })

  it('enforces 24h window and template fallback in sendConversationReply without selecting tokens', async () => {
    const fixedNow = new Date('2026-12-23T12:00:00.000Z')
    const closedInbound = new Date(fixedNow.getTime() - 36 * 60 * 60 * 1000).toISOString()
    const { supabase, tables, selectLogs } = createFakeSupabase()

    tables.channels.push({
      id: 'ch-1',
      org_id: 'org-1',
      provider: 'whatsapp',
      display_name: 'Demo WA',
      external_account_id: 'mock-wa-phone-001',
      phone_or_handle: '+15550100101',
      status: 'connected',
      is_mock: true,
      config: {},
      created_at: closedInbound,
      updated_at: closedInbound,
    })
    tables.contacts.push({
      id: 'ct-1',
      org_id: 'org-1',
      whatsapp_id: '15550101002',
      phone: '+15550101002',
    })
    tables.conversations.push({
      id: 'conv-1',
      org_id: 'org-1',
      channel_id: 'ch-1',
      contact_id: 'ct-1',
      provider: 'whatsapp',
      status: 'open',
      assigned_to: null,
      unread_count: 0,
      tags: [],
      last_message_snippet: 'Old message',
      last_message_at: closedInbound,
      last_inbound_at: closedInbound,
      ai_draft_reply: null,
      metadata: {},
      created_at: closedInbound,
      updated_at: closedInbound,
    })

    const provider = new MockMessagingProvider({ nowFn: () => fixedNow })

    await expect(
      sendConversationReply(
        supabase,
        'org-1',
        'user-1',
        'conv-1',
        { message_type: 'text', body: 'Blocked reply' },
        provider
      )
    ).rejects.toBeInstanceOf(MessagingWindowClosedError)

    const { message, result } = await sendConversationReply(
      supabase,
      'org-1',
      'user-1',
      'conv-1',
      {
        message_type: 'template',
        template_name: 'quote_followup',
        template_variables: ['Bilal', 'Q-1'],
      },
      provider
    )

    expect(result.usedTemplate).toBe(true)
    expect(message.sender_type).toBe('template')
    expect(tables.conversations[0].last_message_snippet).toBe('[Template: quote_followup]')

    const channelSelects = selectLogs.filter((entry) => entry.table === 'channels')
    expect(channelSelects.length).toBeGreaterThan(0)
    expect(channelSelects.every((entry) => !entry.cols.includes('access_token_encrypted'))).toBe(
      true
    )
  })
})
