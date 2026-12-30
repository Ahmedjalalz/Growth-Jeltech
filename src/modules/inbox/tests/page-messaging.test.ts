import { createHmac } from 'node:crypto'
import type { SupabaseClient } from '@supabase/supabase-js'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { POST as metaWebhookPost } from '../../../app/api/webhooks/meta/route'
import { MessagingWindowClosedError, RealMessagingProvider } from '../../../integrations/meta'
import { processMetaWebhookEvents } from '../service'

type Row = Record<string, unknown>

function createFakeSupabase() {
  const tables: Record<string, Row[]> = {
    channels: [],
    contacts: [],
    conversations: [],
    messages: [],
  }
  let seq = 0
  const nextId = (prefix: string) => {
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
            created_at: '2026-12-30T06:00:00.000Z',
            updated_at: '2026-12-30T06:00:00.000Z',
            ...payload,
          }
          rows.push(newRow)
          return { data: [{ ...newRow }], error: null }
        }
        const matched = rows.filter(matches)
        for (const row of matched) Object.assign(row, payload)
        return { data: matched.map((r) => ({ ...r })), error: null }
      }

      const builder = {
        select() {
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
          if (!res.data[0]) return { data: null, error: { message: 'Row not found' } }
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

  return { tables, supabase: client as unknown as SupabaseClient }
}

const ORIGINAL_APP_SECRET = process.env.META_APP_SECRET

afterEach(() => {
  if (ORIGINAL_APP_SECRET === undefined) {
    delete process.env.META_APP_SECRET
  } else {
    process.env.META_APP_SECRET = ORIGINAL_APP_SECRET
  }
})

describe('Messenger & Instagram Graph API Send API', () => {
  it('sends text and attachment payloads with Bearer header (token never in URL) and retries 429', async () => {
    const calls: Array<{ url: string; init: RequestInit }> = []
    const fetchMock = vi.fn(async (input: string | URL | Request, init?: RequestInit) => {
      calls.push({ url: String(input), init: init ?? {} })
      if (calls.length === 1) {
        return new Response(JSON.stringify({ error: { message: 'rate limit' } }), { status: 429 })
      }
      return new Response(
        JSON.stringify({
          recipient_id: 'psid-123',
          message_id: `m_out_${calls.length}`,
        }),
        { status: 200 }
      )
    })

    const provider = new RealMessagingProvider({
      graphVersion: 'v22.0',
      pageAccessToken: 'page-secret-xyz',
      fetchFn: fetchMock,
      retryDelayMs: 0,
    })

    const fbRes = await provider.sendMessage({
      provider: 'messenger',
      channelExternalAccountId: 'page-999',
      externalRecipientId: 'psid-123',
      messageType: 'text',
      body: 'Hello from Messenger!',
      lastInboundAt: new Date(Date.now() - 60_000).toISOString(),
    })

    expect(fbRes.externalMessageId).toBe('m_out_2')
    expect(calls[0].url).toBe('https://graph.facebook.com/v22.0/page-999/messages')
    expect(calls[0].url).not.toContain('page-secret-xyz')
    expect((calls[0].init.headers as Record<string, string>).authorization).toBe(
      'Bearer page-secret-xyz'
    )
    expect(JSON.parse(String(calls[1].init.body))).toEqual({
      recipient: { id: 'psid-123' },
      messaging_type: 'RESPONSE',
      message: { text: 'Hello from Messenger!' },
    })

    const igRes = await provider.sendMessage({
      provider: 'instagram',
      channelExternalAccountId: 'ig-acct-777',
      externalRecipientId: 'igsid-456',
      messageType: 'image',
      mediaUrl: 'https://example.com/reel-thumb.jpg',
    })

    expect(igRes.externalMessageId).toBe('m_out_3')
    expect(calls[2].url).toBe('https://graph.facebook.com/v22.0/ig-acct-777/messages')
    expect(JSON.parse(String(calls[2].init.body))).toEqual({
      recipient: { id: 'igsid-456' },
      message: {
        attachment: {
          type: 'image',
          payload: {
            url: 'https://example.com/reel-thumb.jpg',
            is_reusable: true,
          },
        },
      },
    })

    // Closed 24h window blocks send when lastInboundAt is supplied and expired
    await expect(
      provider.sendMessage({
        provider: 'instagram',
        channelExternalAccountId: 'ig-acct-777',
        externalRecipientId: 'igsid-456',
        messageType: 'text',
        body: 'Too late',
        lastInboundAt: new Date(Date.now() - 30 * 60 * 60 * 1000).toISOString(),
      })
    ).rejects.toBeInstanceOf(MessagingWindowClosedError)
  })
})

describe('Page & Instagram webhooks', () => {
  it('parses Messenger text/attachments/postbacks, skips echoes, and parses delivery receipts', () => {
    const parser = new RealMessagingProvider({ graphVersion: 'v22.0', pageAccessToken: 'unused' })

    const pagePayload = {
      object: 'page',
      entry: [
        {
          id: 'page-100',
          time: 1767000000000,
          messaging: [
            {
              sender: { id: 'psid-1' },
              recipient: { id: 'page-100' },
              timestamp: 1767000001000,
              message: { mid: 'm_in_1', text: 'Hi from FB!' },
            },
            {
              sender: { id: 'page-100' },
              recipient: { id: 'psid-1' },
              timestamp: 1767000002000,
              message: { mid: 'm_echo_1', text: 'Echo reply', is_echo: true },
            },
            {
              sender: { id: 'psid-1' },
              recipient: { id: 'page-100' },
              timestamp: 1767000003000,
              postback: { mid: 'm_pb_1', title: 'Get Quote', payload: 'QUOTE_CTA' },
            },
            {
              sender: { id: 'psid-1' },
              recipient: { id: 'page-100' },
              delivery: { mids: ['m_out_1'], watermark: 1767000004000 },
            },
          ],
        },
      ],
    }

    const inbound = parser.parseWebhookPayload(pagePayload)
    expect(inbound).toHaveLength(2)
    expect(inbound[0]).toMatchObject({
      provider: 'messenger',
      channelExternalAccountId: 'page-100',
      externalMessageId: 'm_in_1',
      senderExternalId: 'psid-1',
      messageType: 'text',
      body: 'Hi from FB!',
    })
    expect(inbound[1]).toMatchObject({
      provider: 'messenger',
      externalMessageId: 'm_pb_1',
      messageType: 'interactive',
      body: 'Get Quote',
    })

    const statuses = parser.parseWebhookStatuses(pagePayload)
    expect(statuses).toHaveLength(1)
    expect(statuses[0]).toMatchObject({
      provider: 'messenger',
      externalMessageId: 'm_out_1',
      deliveryStatus: 'delivered',
    })
  })

  it('persists Instagram & Messenger contacts under provider-specific IDs idempotently', async () => {
    const { supabase, tables } = createFakeSupabase()
    tables.channels.push(
      { id: 'ch-ig', org_id: 'org-1', provider: 'instagram', external_account_id: 'ig-acct-1' },
      { id: 'ch-fb', org_id: 'org-1', provider: 'messenger', external_account_id: 'fb-page-1' }
    )
    tables.messages.push({
      id: 'msg-out-fb',
      org_id: 'org-1',
      conversation_id: 'conv-fb-1',
      channel_id: 'ch-fb',
      external_message_id: 'm_fb_out_1',
      delivery_status: 'sent',
    })

    const parser = new RealMessagingProvider({ graphVersion: 'v22.0', pageAccessToken: 'unused' })
    const igPayload = {
      object: 'instagram',
      entry: [
        {
          id: 'ig-acct-1',
          time: 1767000010000,
          messaging: [
            {
              sender: { id: 'igsid-88' },
              recipient: { id: 'ig-acct-1' },
              timestamp: 1767000010000,
              message: {
                mid: 'ig_mid_1',
                attachments: [{ type: 'image', payload: { url: 'https://example.com/item.jpg' } }],
              },
            },
          ],
        },
      ],
    }

    const fbPayload = {
      object: 'page',
      entry: [
        {
          id: 'fb-page-1',
          messaging: [
            {
              sender: { id: 'psid-77' },
              recipient: { id: 'fb-page-1' },
              timestamp: 1767000020000,
              message: { mid: 'fb_mid_1', text: 'Need help booking' },
            },
            {
              sender: { id: 'psid-77' },
              recipient: { id: 'fb-page-1' },
              delivery: { mids: ['m_fb_out_1'], watermark: 1767000030000 },
            },
          ],
        },
      ],
    }

    const igFirst = await processMetaWebhookEvents(supabase, igPayload, parser)
    expect(igFirst.insertedMessages).toBe(1)
    expect(tables.contacts[0].instagram_id).toBe('igsid-88')
    expect(tables.messages[1].media_url).toBe('https://example.com/item.jpg')

    const igDup = await processMetaWebhookEvents(supabase, igPayload, parser)
    expect(igDup.duplicateMessages).toBe(1)
    expect(igDup.insertedMessages).toBe(0)

    const fbRes = await processMetaWebhookEvents(supabase, fbPayload, parser)
    expect(fbRes.insertedMessages).toBe(1)
    expect(fbRes.statusUpdates).toBe(1)
    expect(tables.contacts[1].messenger_id).toBe('psid-77')
    expect(tables.messages.find((m) => m.external_message_id === 'm_fb_out_1')?.delivery_status).toBe(
      'delivered'
    )
  })

  it('rejects unsigned/tampered POST requests at /api/webhooks/meta', async () => {
    process.env.META_APP_SECRET = 'test-secret-123'
    const rawBody = JSON.stringify({ object: 'instagram', entry: [] })
    const badSig = `sha256=${createHmac('sha256', 'wrong-secret').update(rawBody).digest('hex')}`

    const res = await metaWebhookPost(
      new Request('http://localhost/api/webhooks/meta', {
        method: 'POST',
        headers: { 'x-hub-signature-256': badSig, 'content-type': 'application/json' },
        body: rawBody,
      })
    )
    expect(res.status).toBe(401)
  })
})
