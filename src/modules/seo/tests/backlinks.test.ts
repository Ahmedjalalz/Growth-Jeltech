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
      },
      { aiProvider: { name: 'mock', generateJson: generateSpy } }
    )

    expect(first.cached).toBe(false)
    expect(first.record.status).toBe('draft')
    expect(first.record.opportunities.length).toBeGreaterThanOrEqual(3)
    expect(first.record.opportunities.every((o) => o.manualOnly === true)).toBe(true)
    expect(first.record.opportunities.every((o) => o.targetUrls.length > 0)).toBe(true)
    expect(first.record.opportunities[0]?.targetUrls.some((u) => u.url.includes('business.google.com'))).toBe(true)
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

  it('infers niche from siteUrl when niche is omitted and attaches targetUrls', async () => {
    const now = new Date().toISOString()
    let savedRecord: Record<string, unknown> | null = null

    const mockClient = {
      from(table: string) {
        if (table === 'seo_audits') {
          return {
            select: () => ({
              eq: () => ({
                eq: () => ({
                  eq: () => ({
                    order: () => ({
                      limit: () => ({
                        maybeSingle: async () => ({ data: null, error: null }),
                      }),
                    }),
                  }),
                }),
              }),
            }),
          }
        }
        if (table === 'seo_backlink_opportunities') {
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
                id: '77777777-7777-4777-8777-777777777778',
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
        }
        throw new Error(`Unexpected table ${table}`)
      },
    } as unknown as SupabaseClient

    const mockOut = buildDeterministicMockBacklinks({
      businessName: 'JD Miles Logistics',
      niche: 'freight dispatch',
      location: 'USA',
      siteUrl: 'https://jdmileslogistics.com/',
    })
    const generateSpy = vi.fn<AiProvider['generateJson']>(async () => ({
      model: 'mock-model',
      inputTokens: 90,
      outputTokens: 140,
      text: JSON.stringify({
        opportunities: mockOut.opportunities.map((o) => ({ ...o, targetUrls: [] })),
      }),
    }))

    const res = await generateBacklinkOpportunities(
      mockClient,
      orgId,
      {
        businessName: 'JD Miles Logistics',
        siteUrl: 'https://jdmileslogistics.com/',
        location: 'USA',
      },
      {
        aiProvider: { name: 'mock', generateJson: generateSpy },
        fetchOptions: {
          lookupFn: async () => [{ address: '93.184.216.34', family: 4 }],
          fetchFn: async () =>
            new Response(
              '<html><head><title>JD Miles Logistics</title></head><body><h1>Trucking Dispatch</h1><p>Trucking dispatch and trucking dispatch nationwide.</p></body></html>',
              { status: 200, headers: { 'content-type': 'text/html' } }
            ),
        },
      }
    )

    expect(res.record.niche).toContain('trucking dispatch')
    expect(res.record.opportunities[0]?.targetUrls.length).toBeGreaterThan(0)
  })
})
