import fs from 'node:fs'
import path from 'node:path'
import type { SupabaseClient } from '@supabase/supabase-js'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { GET, POST } from '../../../app/api/v1/forms/[id]/submissions/route'
import * as apiKeysModule from '../../../lib/api-keys'
import { authenticateApiKey, generateApiKey, hashApiKey } from '../../../lib/api-keys'
import { resetRateLimitBuckets } from '../../../lib/rate-limit'
import * as adminModule from '../../../lib/supabase/admin'

describe('api_keys auth & hashing', () => {
  beforeEach(() => {
    resetRateLimitBuckets()
  })

  afterEach(() => {
    vi.restoreAllMocks()
  })

  it('generates prefixed keys and deterministic SHA-256 hashes', () => {
    const generated = generateApiKey()
    expect(generated.rawKey.startsWith('amp_live_')).toBe(true)
    expect(generated.keyPrefix).toBe(generated.rawKey.slice(0, 16))
    expect(generated.keyHash).toBe(hashApiKey(generated.rawKey))
    expect(generated.keyHash).toHaveLength(64)
  })

  it('rejects missing or invalid API keys with 401', async () => {
    const missingReq = new Request('http://localhost:3000/api/v1/forms/f1/submissions')
    const missingRes = await authenticateApiKey(missingReq, 'forms:read')
    expect(missingRes).toEqual({ ok: false, status: 401, error: 'Missing API key' })

    const mockClient = {
      from: () => ({
        select: () => ({
          eq: () => ({
            is: () => ({
              maybeSingle: async () => ({ data: null, error: null }),
            }),
          }),
        }),
      }),
    } as unknown as SupabaseClient

    const invalidReq = new Request('http://localhost:3000/api/v1/forms/f1/submissions', {
      headers: { authorization: 'Bearer amp_live_invalid' },
    })
    const invalidRes = await authenticateApiKey(invalidReq, 'forms:read', mockClient)
    expect(invalidRes).toEqual({ ok: false, status: 401, error: 'Invalid or revoked API key' })
  })

  it('enforces scopes (403) and per-key rate limits (429)', async () => {
    const mockClient = {
      from: () => ({
        select: () => ({
          eq: () => ({
            is: () => ({
              maybeSingle: async () => ({
                data: {
                  id: 'key-1',
                  org_id: 'org-1',
                  scopes: ['forms:read'],
                  rate_limit_per_min: 1,
                  revoked_at: null,
                },
                error: null,
              }),
            }),
          }),
        }),
        update: () => ({ eq: async () => ({ error: null }) }),
      }),
    } as unknown as SupabaseClient

    const writeReq = new Request('http://localhost:3000/api/v1/forms/f1/submissions', {
      headers: { 'x-api-key': 'amp_live_secret' },
    })
    const forbidden = await authenticateApiKey(writeReq, 'forms:write', mockClient)
    expect(forbidden).toEqual({
      ok: false,
      status: 403,
      error: 'Missing required scope: forms:write',
    })

    const readReq = new Request('http://localhost:3000/api/v1/forms/f1/submissions', {
      headers: { authorization: 'Bearer amp_live_secret' },
    })
    const first = await authenticateApiKey(readReq, 'forms:read', mockClient)
    expect(first).toEqual({
      ok: true,
      keyId: 'key-1',
      orgId: 'org-1',
      scopes: ['forms:read'],
    })

    const second = await authenticateApiKey(readReq, 'forms:read', mockClient)
    expect(second).toEqual({
      ok: false,
      status: 429,
      error: 'API key rate limit exceeded',
    })
  })

  it('enables RLS and defines policies on api_keys in 0004_api_keys.sql', () => {
    const sqlPath = path.join(process.cwd(), 'supabase', 'migrations', '0004_api_keys.sql')
    const sql = fs.readFileSync(sqlPath, 'utf8').toLowerCase()
    expect(sql).toContain('alter table public.api_keys enable row level security;')
    expect(sql).toMatch(/create policy\s+"[^"]+"\s+on\s+public\.api_keys\b/)
  })
})

describe('/api/v1/forms/[id]/submissions route', () => {
  afterEach(() => {
    vi.restoreAllMocks()
  })

  it('returns 404 when form does not belong to the authenticated org', async () => {
    vi.spyOn(apiKeysModule, 'authenticateApiKey').mockResolvedValue({
      ok: true,
      keyId: 'key-1',
      orgId: 'org-1',
      scopes: ['forms:read'],
    })

    const adminMock = {
      from: () => ({
        select: () => ({
          eq: () => ({
            eq: () => ({
              maybeSingle: async () => ({ data: null, error: null }),
            }),
          }),
        }),
      }),
    } as unknown as SupabaseClient
    vi.spyOn(adminModule, 'createAdminSupabaseClient').mockReturnValue(adminMock)

    const req = new Request('http://localhost:3000/api/v1/forms/other-org-form/submissions')
    const res = await GET(req, { params: Promise.resolve({ id: 'other-org-form' }) })
    expect(res.status).toBe(404)
  })

  it('creates a submission via POST and lists submissions via GET', async () => {
    vi.spyOn(apiKeysModule, 'authenticateApiKey').mockResolvedValue({
      ok: true,
      keyId: 'key-1',
      orgId: 'org-1',
      scopes: ['forms:read', 'forms:write'],
    })

    const adminMock = {
      from: (table: string) => {
        if (table === 'forms') {
          return {
            select: () => ({
              eq: () => ({
                eq: () => ({
                  maybeSingle: async () => ({
                    data: { id: 'form-1', org_id: 'org-1' },
                    error: null,
                  }),
                }),
              }),
            }),
          }
        }
        if (table === 'form_fields') {
          return {
            select: () => ({
              eq: () => ({
                eq: async () => ({
                  data: [{ field_key: 'customer_name', label: 'Full Name', required: true }],
                  error: null,
                }),
              }),
            }),
          }
        }
        return {
          select: () => ({
            eq: () => ({
              eq: () => ({
                order: () => ({
                  limit: async () => ({
                    data: [{ id: 'sub-1', status: 'new' }],
                    error: null,
                  }),
                }),
              }),
            }),
          }),
          insert: () => ({
            select: () => ({
              single: async () => ({
                data: { id: 'sub-2', status: 'new', created_at: '2026-12-04T00:00:00Z' },
                error: null,
              }),
            }),
          }),
        }
      },
    } as unknown as SupabaseClient
    vi.spyOn(adminModule, 'createAdminSupabaseClient').mockReturnValue(adminMock)

    const postReq = new Request('http://localhost:3000/api/v1/forms/form-1/submissions', {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({
        answers: { customer_name: 'External Lead', customer_email: 'ext@example.com' },
      }),
    })
    const postRes = await POST(postReq, { params: Promise.resolve({ id: 'form-1' }) })
    expect(postRes.status).toBe(201)
    const postJson = (await postRes.json()) as { ok: boolean; data: { id: string } }
    expect(postJson).toMatchObject({ ok: true, data: { id: 'sub-2' } })

    const getReq = new Request('http://localhost:3000/api/v1/forms/form-1/submissions')
    const getRes = await GET(getReq, { params: Promise.resolve({ id: 'form-1' }) })
    expect(getRes.status).toBe(200)
    const getJson = (await getRes.json()) as { ok: boolean; data: Array<{ id: string }> }
    expect(getJson.data).toHaveLength(1)
  })
})
