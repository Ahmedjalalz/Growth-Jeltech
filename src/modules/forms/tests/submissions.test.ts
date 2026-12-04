import type { SupabaseClient } from '@supabase/supabase-js'
import { describe, expect, it } from 'vitest'
import { submissionsToCsv, updateSubmissionStatus } from '../service'

describe('submissions workflow and CSV export', () => {
  it('exports submissions to RFC 4180 CSV and neutralizes formula injection', () => {
    const csv = submissionsToCsv([
      {
        id: 'sub-1',
        formName: 'Move Quote',
        customerName: 'Alice, "The Boss"',
        customerEmail: 'alice@example.com',
        detailsSummary: '=SUM(A1:A2)',
        estimatedQuote: '$500',
        status: 'new',
        submittedAt: '2026-12-04',
      },
    ])

    const lines = csv.split('\r\n')
    expect(lines[0]).toBe('ID,Form,Customer Name,Customer Email,Summary,Estimated Quote,Status,Submitted')
    expect(lines[1]).toContain('"Alice, ""The Boss"""')
    expect(lines[1]).toContain("'=SUM(A1:A2)")
  })

  it('updates submission status scoped by orgId and submissionId', async () => {
    const eqCalls: Array<[string, string]> = []
    const client = {
      from: () => ({
        update: (patch: Record<string, unknown>) => {
          expect(patch).toEqual({ status: 'won' })
          return {
            eq: (col1: string, val1: string) => {
              eqCalls.push([col1, val1])
              return {
                eq: async (col2: string, val2: string) => {
                  eqCalls.push([col2, val2])
                  return { error: null }
                },
              }
            },
          }
        },
      }),
    } as unknown as SupabaseClient

    await updateSubmissionStatus(client, 'org-1', 'sub-1', 'won')
    expect(eqCalls).toEqual([
      ['org_id', 'org-1'],
      ['id', 'sub-1'],
    ])
  })
})
