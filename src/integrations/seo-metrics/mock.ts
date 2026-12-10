import type { DomainMetricsResult, SeoMetricsProvider } from './types'

/**
 * Deterministic mock metrics provider used only when `USE_MOCK_PROVIDERS=true`.
 */
export class MockSeoMetricsProvider implements SeoMetricsProvider {
  async getDomainMetrics(siteUrl: string): Promise<DomainMetricsResult> {
    const domain = new URL(siteUrl).hostname.replace(/^www\./i, '')
    return {
      domain,
      siteUrl,
      organicTraffic: {
        connected: true,
        source: 'mock',
        periodDays: 28,
        clicks: 1240,
        impressions: 28400,
        ctr: 0.0437,
        avgPosition: 14.2,
        topQueries: [
          { query: `${domain} services`, clicks: 310, impressions: 4200, ctr: 0.0738, position: 4.1 },
          { query: `freight logistics quote`, clicks: 195, impressions: 5100, ctr: 0.0382, position: 8.6 },
        ],
        note: 'Mock demo data (set USE_MOCK_PROVIDERS=false and connect Google Search Console for real traffic).',
      },
      backlinks: {
        connected: false,
        source: 'mock',
        totalBacklinks: null,
        referringDomains: null,
        note: 'Backlink totals require a paid backlink index (e.g. Semrush/Ahrefs); not fabricated.',
      },
      domainAuthority: {
        connected: true,
        source: 'mock',
        pageRankDecimal: 3.4,
        globalRank: '1850000',
      },
      globalPopularity: {
        source: 'mock',
        trancoRank: 245800,
        rankDelta30d: 12400,
        inTop1M: true,
      },
      cruxFieldTraffic: {
        source: 'mock',
        hasFieldData: true,
        formFactors: { phone: 0.64, desktop: 0.33, tablet: 0.03 },
        p75LcpMs: 2400,
        p75InpMs: 140,
        p75Cls: 0.05,
      },
      fetchedAt: new Date().toISOString(),
    }
  }
}
