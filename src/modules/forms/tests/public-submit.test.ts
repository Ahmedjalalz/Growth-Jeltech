import type { SupabaseClient } from '@supabase/supabase-js'
import { beforeEach, describe, expect, it } from 'vitest'
import { checkRateLimit, resetRateLimitBuckets } from '../../../lib/rate-limit'
import { submitPublicForm } from '../service'

describe('rate limiter', () => {
  beforeEach(() => {
    resetRateLimitBuckets()
  })

  it('allows requests up to maxRequests and blocks excess until window resets', () => {
    const t0 = 1_000_000
    expect(checkRateLimit('ip1', { maxRequests: 2, windowMs: 60_000 }, t0).allowed).toBe(true)
    expect(checkRateLimit('ip1', { maxRequests: 2, windowMs: 60_000 }, t0 + 100).allowed).toBe(true)
    expect(checkRateLimit('ip1', { maxRequests: 2, windowMs: 60_000 }, t0 + 200).allowed).toBe(false)

    // After window expires, counter resets
    expect(checkRateLimit('ip1', { maxRequests: 2, windowMs: 60_000 }, t0 + 60_001).allowed).toBe(true)
  })
})

describe('submitPublicForm', () => {
  function makeAdminMock(options: { requiredKey?: string } = {}) {
    const insertedRows: Array<Record<string, unknown>> = []
    const client = {
      from: (table: string) => {
        if (table === 'forms') {
          return {
            select: () => ({
              eq: () => ({
                eq: () => ({
                  maybeSingle: async () => ({
                    data: {
                      id: 'form-1',
                      org_id: 'org-1',
                      slug: 'demo',
                      name: 'Demo Form',
                      is_published: true,
                    },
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
                eq: () => ({
                  order: async () => ({
                    data: options.requiredKey
                      ? [{ field_key: options.requiredKey, label: 'Full Name', required: true }]
                      : [],
                    error: null,
                  }),
                }),
              }),
            }),
          }
        }
        return {
          insert: (row: Record<string, unknown>) => {
            insertedRows.push(row)
            return {
              select: () => ({
                single: async () => ({ data: { id: 'sub-123' }, error: null }),
              }),
            }
          },
        }
      },
    } as unknown as SupabaseClient

    return { client, insertedRows }
  }

  it('rejects submissions with a filled honeypot', async () => {
    const { client } = makeAdminMock()
    await expect(
      submitPublicForm(client, 'demo', {
        answers: { customer_name: 'Bot' },
        currency_code: 'USD',
        source: 'hosted',
        honeypot: 'http://spam.example',
      })
    ).rejects.toThrow()
  })

  it('rejects submissions missing a required field', async () => {
    const { client } = makeAdminMock({ requiredKey: 'customer_name' })
    await expect(
      submitPublicForm(client, 'demo', {
        answers: {},
        currency_code: 'USD',
        source: 'hosted',
      })
    ).rejects.toThrow(/Missing required field: Full Name/)
  })

  it('records valid submission scoped to the form org_id', async () => {
    const { client, insertedRows } = makeAdminMock({ requiredKey: 'customer_name' })
    const res = await submitPublicForm(client, 'demo', {
      answers: { customer_name: 'Jane Doe', customer_email: 'jane@example.com' },
      currency_code: 'USD',
      source: 'embed',
      honeypot: '',
    })

    expect(res).toEqual({ submissionId: 'sub-123', orgId: 'org-1', formId: 'form-1' })
    expect(insertedRows[0]).toMatchObject({
      org_id: 'org-1',
      form_id: 'form-1',
      customer_name: 'Jane Doe',
      source: 'embed',
      status: 'new',
    })
  })
})
