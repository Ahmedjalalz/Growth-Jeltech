import type { SupabaseClient } from '@supabase/supabase-js'
import { describe, expect, it } from 'vitest'
import { MockMessagingProvider, RealMessagingProvider } from '../../../integrations/meta'
import {
  getConversationThread,
  InboxValidationError,
  listInboxConversations,
  listOrgMembersForAssignment,
  normalizeTags,
  seedMockInboxForOrg,
  updateContactTags,
  updateConversationMeta,
} from '../service'

type Row = Record<string, unknown>

function createMemorySupabase() {
  const tables: Record<string, Row[]> = {
    channels: [],
    contacts: [],
    conversations: [],
    messages: [],
    org_members: [],
  }
  const selectLogs: Array<{ table: string; cols: string }> = []
  let seq = 0

  const nextId = (prefix: string) => {
    seq += 1
    return `${prefix}-${seq}`
  }

  const client = {
    from(table: string) {
      let mode: 'select' | 'insert' | 'update' = 'select'
      const filters: Array<(row: Row) => boolean> = []
      let payload: Row = {}
      let orderCol: string | null = null
      let orderAsc = true

      const execute = () => {
        const rows = tables[table] ?? []
        if (mode === 'select') {
          const out = rows
            .filter((row) => filters.every((fn) => fn(row)))
            .map((row) => ({ ...row }))
          if (orderCol) {
            out.sort((a, b) => {
              const av = String(a[orderCol!] ?? '')
              const bv = String(b[orderCol!] ?? '')
              return orderAsc ? av.localeCompare(bv) : bv.localeCompare(av)
            })
          }
          return { data: out, error: null }
        }
        if (mode === 'insert') {
          const created: Row = {
            id: (payload.id as string) ?? nextId(table),
            created_at: '2026-12-28T10:00:00.000Z',
            updated_at: '2026-12-28T10:00:00.000Z',
            ...payload,
          }
          rows.push(created)
          return { data: [{ ...created }], error: null }
        }
        const matched = rows.filter((row) => filters.every((fn) => fn(row)))
        for (const row of matched) Object.assign(row, payload)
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
          filters.push((row) => row[col] === val)
          return builder
        },
        in(col: string, vals: unknown[]) {
          filters.push((row) => vals.includes(row[col]))
          return builder
        },
        order(col: string, opts?: { ascending?: boolean }) {
          orderCol = col
          orderAsc = opts?.ascending ?? true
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

  return {
    tables,
    selectLogs,
    supabase: client as unknown as SupabaseClient,
  }
}

describe('inbox UI service operations', () => {
  it('normalizes tags cleanly (trim, dedupe case-insensitively)', () => {
    expect(normalizeTags(['  VIP ', 'vip', '', 'Follow-Up'])).toEqual(['VIP', 'Follow-Up'])
  })

  it('seeds mock inbox idempotently and refuses non-mock seeding', async () => {
    const { supabase, tables } = createMemorySupabase()
    const mockProvider = new MockMessagingProvider({
      nowFn: () => new Date('2026-12-28T12:00:00.000Z'),
    })

    const first = await seedMockInboxForOrg(supabase, 'org-1', mockProvider)
    expect(first.channelsCreated).toBe(3)
    expect(first.conversationsCreated).toBe(4)
    expect(first.messagesCreated).toBeGreaterThanOrEqual(6)

    const second = await seedMockInboxForOrg(supabase, 'org-1', mockProvider)
    expect(second).toEqual({
      channelsCreated: 0,
      contactsCreated: 0,
      conversationsCreated: 0,
      messagesCreated: 0,
    })
    expect(tables.conversations).toHaveLength(4)

    const realProvider = new RealMessagingProvider({ graphVersion: 'v22.0', accessToken: 'unused' })
    await expect(seedMockInboxForOrg(supabase, 'org-1', realProvider)).rejects.toBeInstanceOf(
      InboxValidationError
    )
  })

  it('lists, filters, searches, reads thread, and updates status/assignment/tags without selecting tokens', async () => {
    const { supabase, tables, selectLogs } = createMemorySupabase()
    const mockProvider = new MockMessagingProvider({
      nowFn: () => new Date('2026-12-28T12:00:00.000Z'),
    })
    await seedMockInboxForOrg(supabase, 'org-1', mockProvider)
    tables.org_members.push({ org_id: 'org-1', user_id: 'user-owner', role: 'owner' })

    const waOnly = await listInboxConversations(supabase, 'org-1', { provider: 'whatsapp' })
    expect(waOnly).toHaveLength(2)

    const searchHit = await listInboxConversations(supabase, 'org-1', { search: 'zara' })
    expect(searchHit).toHaveLength(1)
    expect(searchHit[0].contact.name).toContain('Zara')

    const unassignedPending = await listInboxConversations(supabase, 'org-1', {
      status: 'pending',
      assignedTo: 'unassigned',
    })
    expect(unassignedPending).toHaveLength(1)

    const target = waOnly[0]
    const updatedConv = await updateConversationMeta(
      supabase,
      'org-1',
      target.conversation.id,
      {
        status: 'resolved',
        assigned_to: '11111111-1111-4111-8111-111111111111',
        unread_count: 0,
        tags: ['Priority', 'priority'],
      }
    )
    expect(updatedConv.status).toBe('resolved')
    expect(updatedConv.unread_count).toBe(0)
    expect(updatedConv.tags).toEqual(['Priority'])

    const updatedCt = await updateContactTags(supabase, 'org-1', target.contact.id, [
      'VIP',
      'vip',
      'Repeat',
    ])
    expect(updatedCt.tags).toEqual(['VIP', 'Repeat'])

    const thread = await getConversationThread(supabase, 'org-1', target.conversation.id)
    expect(thread).not.toBeNull()
    expect(thread?.messages.length).toBeGreaterThan(0)

    const members = await listOrgMembersForAssignment(supabase, 'org-1')
    expect(members).toEqual([{ userId: 'user-owner', role: 'owner' }])

    const channelSelects = selectLogs.filter((log) => log.table === 'channels')
    expect(channelSelects.length).toBeGreaterThan(0)
    expect(channelSelects.every((log) => !log.cols.includes('access_token_encrypted'))).toBe(true)
  })
})
