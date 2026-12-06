import type { SupabaseClient } from '@supabase/supabase-js'
import { afterEach, describe, expect, it } from 'vitest'
import {
  getPageSpeedProvider,
  MockPageSpeedProvider,
  RealPageSpeedProvider,
} from '../../../integrations/pagespeed'
import type { LookupFn } from '../../../lib/net/safe-fetch'
import { runPageSpeedForAudit } from '../service'

const publicLookup: LookupFn = async () => [{ address: '93.184.216.34', family: 4 }]

const originalUseMock = process.env.USE_MOCK_PROVIDERS
const originalApiKey = process.env.PAGESPEED_API_KEY

afterEach(() => {
  if (originalUseMock === undefined) delete process.env.USE_MOCK_PROVIDERS
  else process.env.USE_MOCK_PROVIDERS = originalUseMock

  if (originalApiKey === undefined) delete process.env.PAGESPEED_API_KEY
  else process.env.PAGESPEED_API_KEY = originalApiKey
})

describe('PageSpeed Insights adapter', () => {
  it('returns realistic deterministic metrics from MockPageSpeedProvider', async () => {
    const mock = new MockPageSpeedProvider()
    const mobile = await mock.analyzeUrl('https://example.com', 'mobile')
    const desktop = await mock.analyzeUrl('https://example.com', 'desktop')

    expect(mobile.source).toBe('mock')
    expect(mobile.strategy).toBe('mobile')
    expect(mobile.performanceScore).toBeGreaterThan(0)
    expect(desktop.performanceScore).toBeGreaterThan(mobile.performanceScore!)

    await expect(mock.analyzeUrl('http://localhost:3000')).rejects.toThrow()
  })

  it('parses PageSpeed v5 API response and passes key + strategy in RealPageSpeedProvider', async () => {
    let requestedUrl = ''
    const real = new RealPageSpeedProvider({
      apiKey: 'test-ps-key',
      lookupFn: publicLookup,
      fetchFn: async (input) => {
        requestedUrl = input
        return new Response(
          JSON.stringify({
            originLoadingExperience: { overall_category: 'FAST' },
            lighthouseResult: {
              finalUrl: 'https://example.com/',
              categories: {
                performance: { score: 0.86 },
                seo: { score: 0.94 },
              },
              audits: {
                'largest-contentful-paint': { numericValue: 2134.6 },
                'cumulative-layout-shift': { numericValue: 0.0234 },
                'interaction-to-next-paint': { numericValue: 142.2 },
                'first-contentful-paint': { numericValue: 1120.4 },
                'server-response-time': { numericValue: 185.9 },
              },
            },
          }),
          { status: 200, headers: { 'content-type': 'application/json' } }
        )
      },
    })

    const result = await real.analyzeUrl('https://example.com', 'mobile')
    expect(requestedUrl).toContain('key=test-ps-key')
    expect(requestedUrl).toContain('strategy=mobile')
    expect(result.source).toBe('pagespeed_api')
    expect(result.performanceScore).toBe(86)
    expect(result.seoScore).toBe(94)
    expect(result.lcpMs).toBe(2135)
    expect(result.cls).toBe(0.023)
    expect(result.inpMs).toBe(142)
    expect(result.fcpMs).toBe(1120)
    expect(result.ttfbMs).toBe(186)
    expect(result.fieldTrafficCategory).toBe('FAST')
  })

  it('blocks private/localhost URLs and surfaces API errors in RealPageSpeedProvider', async () => {
    const real = new RealPageSpeedProvider({
      lookupFn: async () => [{ address: '127.0.0.1', family: 4 }],
      fetchFn: async () => new Response('{}', { status: 200 }),
    })

    await expect(real.analyzeUrl('https://internal.example.com')).rejects.toThrow(/private|reserved/i)

    const errorReal = new RealPageSpeedProvider({
      lookupFn: publicLookup,
      fetchFn: async () =>
        new Response(JSON.stringify({ error: { message: 'Quota exceeded' } }), { status: 429 }),
    })
    await expect(errorReal.analyzeUrl('https://example.com')).rejects.toThrow('Quota exceeded')
  })

  it('selects MockPageSpeedProvider or RealPageSpeedProvider via USE_MOCK_PROVIDERS', () => {
    process.env.USE_MOCK_PROVIDERS = 'true'
    expect(getPageSpeedProvider()).toBeInstanceOf(MockPageSpeedProvider)

    process.env.USE_MOCK_PROVIDERS = 'false'
    process.env.PAGESPEED_API_KEY = 'dummy-key'
    expect(getPageSpeedProvider()).toBeInstanceOf(RealPageSpeedProvider)
  })

  it('persists Core Web Vitals on seo_audits via runPageSpeedForAudit', async () => {
    let savedUpdate: Record<string, unknown> | null = null
    const mockClient = {
      from(table: string) {
        if (table !== 'seo_audits') throw new Error(`Unexpected table ${table}`)
        return {
          select: () => ({
            eq: () => ({
              eq: () => ({
                single: async () => ({
                  data: {
                    id: '11111111-1111-4111-8111-111111111111',
                    seed_url: 'https://example.com/',
                  },
                  error: null,
                }),
              }),
            }),
          }),
          update: (patch: Record<string, unknown>) => {
            savedUpdate = patch
            return {
              eq: () => ({
                eq: async () => ({ error: null }),
              }),
            }
          },
        }
      },
    } as unknown as SupabaseClient

    const cwv = await runPageSpeedForAudit(
      mockClient,
      '22222222-2222-4222-8222-222222222222',
      '11111111-1111-4111-8111-111111111111',
      { provider: new MockPageSpeedProvider() }
    )

    expect(cwv.source).toBe('mock')
    expect((savedUpdate as unknown as { core_web_vitals?: { lcpMs: number } } | null)?.core_web_vitals?.lcpMs).toBe(2650)
  })
})
