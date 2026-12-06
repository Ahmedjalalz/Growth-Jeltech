export interface TopSearchQuery {
  query: string
  clicks: number
  impressions: number
  ctr: number
  position: number
}

export interface DomainMetricsResult {
  domain: string
  siteUrl: string
  organicTraffic: {
    connected: boolean
    source: 'google_search_console' | 'mock' | 'unconnected'
    periodDays: number
    clicks: number | null
    impressions: number | null
    ctr: number | null
    avgPosition: number | null
    topQueries: TopSearchQuery[]
    note?: string
  }
  backlinks: {
    connected: boolean
    source: 'openpagerank' | 'unconnected' | 'mock'
    totalBacklinks: number | null
    referringDomains: number | null
    note: string
  }
  domainAuthority: {
    connected: boolean
    source: 'openpagerank' | 'mock' | 'unconnected'
    pageRankDecimal: number | null
    globalRank: string | null
  }
  globalPopularity: {
    source: 'tranco' | 'mock' | 'unavailable'
    trancoRank: number | null
    rankDelta30d: number | null
    inTop1M: boolean
  }
  cruxFieldTraffic: {
    source: 'crux_api' | 'mock' | 'unconnected'
    hasFieldData: boolean
    formFactors: {
      phone: number | null
      desktop: number | null
      tablet: number | null
    }
    p75LcpMs: number | null
    p75InpMs: number | null
    p75Cls: number | null
  }
  fetchedAt: string
}

export interface SeoMetricsProvider {
  getDomainMetrics(siteUrl: string): Promise<DomainMetricsResult>
}
