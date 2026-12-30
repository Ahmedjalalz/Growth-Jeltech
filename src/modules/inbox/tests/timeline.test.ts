import type { SupabaseClient } from '@supabase/supabase-js'
import { describe, expect, it } from 'vitest'
import { getContactTimeline, updateContactIdentity } from '../service'
import {
  buildContactTimeline,
  formatMoneyMinor,
  normalizeEmail,
  phonesMatch,
  resolveSubmissionMatchReason,
} from '../timeline'

type Row = Record<string, unknown>

function createFakeSupabase() {
  const tables: Record<string, Row[]> = {
    contacts: [],
    conversations: [],
    messages: [],
    form_submissions: [],
  }

  const client = {
    from(table: string) {
      let mode: 'select' | 'update' = 'select'
      const filters: Array<(row: Row) => boolean> = []
      let payload: Row = {}

      const execute = () => {
        const rows = tables[table] ?? []
        if (mode === 'select') {
          return { data: rows.filter((r) => filters.every((f) => f(r))).map((r) => ({ ...r })), error: null }
        }
        const matched = rows.filter((r) => filters.every((f) => f(r)))
        for (const r of matched) Object.assign(r, payload)
        return { data: matched.map((r) => ({ ...r })), error: null }
      }

      const builder = {
        select() {
          return builder
        },
        update(patch: Row) {
          mode = 'update'
          payload = patch
          return builder
        },
        eq(col: string, val: unknown) {
          filters.push((r) => r[col] === val)
          return builder
        },
        in(col: string, vals: unknown[]) {
          filters.push((r) => vals.includes(r[col]))
          return builder
        },
        order() {
          return builder
        },
        async maybeSingle() {
          const res = execute()
          return { data: res.data[0] ?? null, error: null }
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

describe('contact timeline linking helpers', () => {
  it('normalizes emails, matches phones safely, and formats minor-unit currency', () => {
    expect(normalizeEmail('  Alice@Example.COM  ')).toBe('alice@example.com')
    expect(normalizeEmail('   ')).toBeNull()

    expect(phonesMatch('+92 300 1234567', '0300-123-4567')).toBe(true)
    expect(phonesMatch('+1 555 010 1001', '15550101001')).toBe(true)
    expect(phonesMatch('123456', '999123456')).toBe(false)
    expect(phonesMatch('123', '123')).toBe(false)

    expect(formatMoneyMinor(115000, 'USD')).toBe('$1,150.00')
    expect(formatMoneyMinor(null, 'USD')).toBeNull()

    expect(
      resolveSubmissionMatchReason(
        { email: 'sara@example.com', phone: null, whatsapp_id: null },
        { id: 'sub-1', customer_email: 'SARA@example.com', customer_phone: null }
      )
    ).toBe('email')
  })

  it('merges messages, form submissions, and future bookings newest-first', () => {
    const events = buildContactTimeline({
      messages: [
        {
          id: 'm1',
          org_id: 'org-1',
          conversation_id: 'c1',
          channel_id: 'ch1',
          direction: 'inbound',
          sender_type: 'contact',
          sender_user_id: null,
          external_message_id: null,
          message_type: 'text',
          body: 'First chat message',
          media_url: null,
          media_mime_type: null,
          template_name: null,
          delivery_status: 'received',
          error_message: null,
          raw_payload: {},
          sent_at: '2026-12-30T08:00:00.000Z',
          created_at: '2026-12-30T08:00:00.000Z',
          updated_at: '2026-12-30T08:00:00.000Z',
          provider: 'whatsapp',
        },
      ],
      submissions: [
        {
          id: 'sub-1',
          formId: 'form-1',
          customerName: 'Sara',
          customerEmail: 'sara@example.com',
          customerPhone: null,
          estimatedQuoteMinor: 85000,
          currencyCode: 'USD',
          status: 'new',
          source: 'hosted',
          createdAt: '2026-12-30T09:00:00.000Z',
          matchedBy: 'email',
        },
      ],
      bookings: [
        {
          id: 'bk-1',
          serviceName: 'Site Survey',
          status: 'confirmed',
          startsAt: '2026-12-30T10:00:00.000Z',
          matchedBy: 'email',
        },
      ],
    })

    expect(events.map((e) => e.kind)).toEqual(['booking', 'form_submission', 'message'])
    expect(events[1].kind === 'form_submission' ? events[1].quoteLabel : null).toBe('$850.00')
  })
})

describe('contact timeline service (org-scoped)', () => {
  it('links same-org submissions via updated email/phone and ignores other orgs', async () => {
    const { supabase, tables } = createFakeSupabase()
    tables.contacts.push({
      id: 'ct-1',
      org_id: 'org-1',
      name: 'Chloe',
      email: null,
      phone: null,
      whatsapp_id: null,
      instagram_id: 'ig-1',
      messenger_id: null,
      handle: '@chloe',
      tags: [],
      lead_score: 78,
      metadata: {},
      created_at: '2026-12-30T06:00:00.000Z',
      updated_at: '2026-12-30T06:00:00.000Z',
    })
    tables.conversations.push({ id: 'conv-1', org_id: 'org-1', contact_id: 'ct-1', provider: 'instagram' })
    tables.messages.push({
      id: 'msg-1',
      org_id: 'org-1',
      conversation_id: 'conv-1',
      channel_id: 'ch-1',
      direction: 'inbound',
      sender_type: 'contact',
      sender_user_id: null,
      external_message_id: 'mid-1',
      message_type: 'text',
      body: 'Hi from IG!',
      media_url: null,
      media_mime_type: null,
      template_name: null,
      delivery_status: 'received',
      error_message: null,
      raw_payload: {},
      sent_at: '2026-12-30T07:00:00.000Z',
      created_at: '2026-12-30T07:00:00.000Z',
      updated_at: '2026-12-30T07:00:00.000Z',
    })
    tables.form_submissions.push(
      {
        id: 'sub-own',
        org_id: 'org-1',
        form_id: 'form-1',
        customer_name: 'Chloe',
        customer_email: 'chloe@example.com',
        customer_phone: null,
        estimated_quote_minor: 95000,
        currency_code: 'USD',
        status: 'new',
        source: 'hosted',
        created_at: '2026-12-30T08:00:00.000Z',
      },
      {
        id: 'sub-other-org',
        org_id: 'org-2',
        form_id: 'form-9',
        customer_name: 'Chloe',
        customer_email: 'chloe@example.com',
        customer_phone: null,
        estimated_quote_minor: 50000,
        currency_code: 'USD',
        status: 'new',
        source: 'hosted',
        created_at: '2026-12-30T08:30:00.000Z',
      }
    )

    // Before saving email, only message shows
    const before = await getContactTimeline(supabase, 'org-1', 'ct-1')
    expect(before?.matchedSubmissions).toHaveLength(0)

    // Save email (normalized to lowercase)
    const updated = await updateContactIdentity(supabase, 'org-1', 'ct-1', {
      email: 'Chloe@Example.com',
    })
    expect(updated.email).toBe('chloe@example.com')

    // After saving email, ONLY org-1 submission links (org-2 ignored!)
    const after = await getContactTimeline(supabase, 'org-1', 'ct-1')
    expect(after?.matchedSubmissions).toHaveLength(1)
    expect(after?.matchedSubmissions[0].id).toBe('sub-own')
    expect(after?.events.map((e) => e.kind)).toEqual(['form_submission', 'message'])
    expect(after?.linkedBookingsCount).toBe(0)
  })
})
