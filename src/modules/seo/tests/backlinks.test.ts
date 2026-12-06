import type { SupabaseClient } from '@supabase/supabase-js'
import { describe, expect, it, vi } from 'vitest'
import type { AiProvider } from '../../../lib/ai'
import { buildDeterministicMockBacklinks } from '../prompts'
import { generateBacklinkOpportunities } from '../service'

const orgId = '22222222-2222-4222-8222-222222222222'

describe('SEO backlink opportunity finder service', () => {
  it('generates white-hat opportunities + outreach drafts, enforces manualOnly, and caches by hash', async () => {
    const now = new Date().toISOString()
    let savedRecord: Record<string, unknown> | null = null

    const mockClient = {
      from(table: string) {
        if (table !== 'seo_backlink_opportunities') throw new Error(`Unexpected table ${table}`)
        return {
          select: () => ({
            eq: () => ({
              eq: () => ({
                order: () => ({
                  limit: () => ({
                    maybeSingle: async () => ({ data: savedRecord, error: null }),
                  }),
                }),
              }),
            }),
          }),
          insert: (row: Record<string, unknown>) => {
            savedRecord = {
              id: '77777777-7777-4777-8777-777777777777',
              created_at: now,
              updated_at: now,
              ...row,
            }
            return {
              select: () => ({
                single: async () => ({ data: savedRecord, error: null }),
              }),
            }
          },
        }
      },
    } as unknown as SupabaseClient

    const mockOutput = buildDeterministicMockBacklinks({
      businessName: 'Paul Movers',
      niche: 'Residential Moving',
      location: 'Auckland',
      siteUrl: 'https://paulmovers.com',
    })

    const generateSpy = vi.fn<AiProvider['generateJson']>(async () => ({
      model: 'mock-model',
      inputTokens: 90,
      outputTokens: 150,
      text: JSON.stringify(mockOutput),
    }))

    const first = await generateBacklinkOpportunities(
      mockClient,
      orgId,
      {
        businessName: 'Paul Movers',
        niche: 'Residential Moving',
        location: 'Auckland',
        siteUrl: 'https://paulmovers.com',
      },
      { aiProvider: { name: 'mock', generateJson: generateSpy } }
    )

    expect(first.cached).toBe(false)
    expect(first.record.status).toBe('draft')
    expect(first.record.opportunities.length).toBeGreaterThanOrEqual(3)
    expect(first.record.opportunities.every((o) => o.manualOnly === true)).toBe(true)
    expect(generateSpy).toHaveBeenCalledTimes(1)

    const second = await generateBacklinkOpportunities(
      mockClient,
      orgId,
      {
        businessName: 'Paul Movers',
        niche: 'Residential Moving',
        location: 'Auckland',
      },
      { aiProvider: { name: 'mock', generateJson: generateSpy } }
    )

    expect(second.cached).toBe(true)
    expect(generateSpy).toHaveBeenCalledTimes(1)
  })
})
