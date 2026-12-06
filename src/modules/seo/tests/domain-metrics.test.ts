import { describe, expect, it } from 'vitest'
import { MockSeoMetricsProvider, RealSeoMetricsProvider } from '../../../integrations/seo-metrics'

describe('SEO domain metrics adapter (truthful traffic & rank)', () => {
  it('returns unconnected nulls (never fabricated) when GSC and OpenPageRank are not configured', async () => {
    const provider = new RealSeoMetricsProvider({
      gscClientId: undefined,
      gscClientSecret: undefined,
      gscRefreshToken: undefined,
      openPageRankApiKey: undefined,
      googleApiKey: undefined,
      fetchFn: async () => new Response('{}', { status: 404 }),
    })

    const res = await provider.getDomainMetrics('https://www.jdmileslogistics.com/')
    expect(res.domain).toBe('jdmileslogistics.com')
    expect(res.organicTraffic.connected).toBe(false)
    expect(res.organicTraffic.source).toBe('unconnected')
    expect(res.organicTraffic.clicks).toBeNull()
    expect(res.backlinks.connected).toBe(false)
    expect(res.backlinks.totalBacklinks).toBeNull()
    expect(res.domainAuthority.connected).toBe(false)
    expect(res.domainAuthority.pageRankDecimal).toBeNull()
  })

  it('fetches real GSC organic traffic and OpenPageRank when credentials are provided', async () => {
    const provider = new RealSeoMetricsProvider({
      gscClientId: 'cid',
      gscClientSecret: 'csec',
      gscRefreshToken: 'rtok',
      openPageRankApiKey: 'opr-key',
      googleApiKey: 'g-key',
      fetchFn: async (input) => {
        if (input.includes('oauth2.googleapis.com/token')) {
          return new Response(JSON.stringify({ access_token: 'access-123' }), { status: 200 })
        }
        if (input.includes('searchAnalytics/query')) {
          if (input.includes('sc-domain')) {
            return new Response('{}', { status: 403 })
          }
          return new Response(
            JSON.stringify({
              rows: [
                {
                  keys: ['jd miles logistics'],
                  clicks: 412,
                  impressions: 9800,
                  ctr: 0.042,
                  position: 6.4,
                },
              ],
            }),
            { status: 200 }
          )
        }
        if (input.includes('openpagerank.keywordseverywhere.com')) {
          return new Response(
            JSON.stringify({
              results: [
                {
                  domain: 'jdmileslogistics.com',
                  open_page_rank: 3.8,
                  rank: 1420000,
                  referring_domains: 84,
                },
              ],
            }),
            { status: 200 }
          )
        }
        if (input.includes('tranco-list.eu')) {
          return new Response(
            JSON.stringify({
              ranks: [
                { date: '2026-12-06', rank: 120000 },
                { date: '2026-11-06', rank: 123456 },
              ],
            }),
            { status: 200 }
          )
        }
        if (input.includes('chromeuxreport.googleapis.com')) {
          return new Response(
            JSON.stringify({
              record: {
                metrics: {
                  form_factors: { fractions: { phone: 0.65, desktop: 0.32, tablet: 0.03 } },
                  largest_contentful_paint: { percentiles: { p75: 2300 } },
                  interaction_to_next_paint: { percentiles: { p75: 130 } },
                  cumulative_layout_shift: { percentiles: { p75: '0.04' } },
                },
              },
            }),
            { status: 200 }
          )
        }
        return new Response('{}', { status: 404 })
      },
    })

    const res = await provider.getDomainMetrics('https://www.jdmileslogistics.com/')
    expect(res.organicTraffic.connected).toBe(true)
    expect(res.organicTraffic.source).toBe('google_search_console')
    expect(res.organicTraffic.clicks).toBe(412)
    expect(res.organicTraffic.impressions).toBe(9800)
    expect(res.organicTraffic.topQueries[0]?.query).toBe('jd miles logistics')
    expect(res.domainAuthority.connected).toBe(true)
    expect(res.domainAuthority.source).toBe('openpagerank')
    expect(res.domainAuthority.pageRankDecimal).toBe(3.8)
    expect(res.backlinks.connected).toBe(true)
    expect(res.backlinks.source).toBe('openpagerank')
    expect(res.backlinks.referringDomains).toBe(84)
    expect(res.globalPopularity.source).toBe('tranco')
    expect(res.globalPopularity.trancoRank).toBe(120000)
    expect(res.globalPopularity.rankDelta30d).toBe(3456)
    expect(res.cruxFieldTraffic.source).toBe('crux_api')
    expect(res.cruxFieldTraffic.hasFieldData).toBe(true)
    expect(res.cruxFieldTraffic.formFactors.phone).toBe(0.65)
    expect(res.cruxFieldTraffic.p75LcpMs).toBe(2300)
    expect(res.backlinks.totalBacklinks).toBeNull()
  })

  it('marks MockSeoMetricsProvider explicitly as mock', async () => {
    const mock = new MockSeoMetricsProvider()
    const res = await mock.getDomainMetrics('https://example.com/')
    expect(res.organicTraffic.source).toBe('mock')
    expect(res.backlinks.totalBacklinks).toBeNull()
  })
})
