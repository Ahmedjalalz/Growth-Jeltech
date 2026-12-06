import { getServerEnv } from '../../lib/env'
import type { FetchFn } from '../../lib/net/safe-fetch'
import type { DomainMetricsResult, SeoMetricsProvider, TopSearchQuery } from './types'

interface GscRow {
  keys?: string[]
  clicks?: number
  impressions?: number
  ctr?: number
  position?: number
}

interface GscResponse {
  rows?: GscRow[]
  error?: { message?: string }
}

interface OpenPageRankBulkResponse {
  results?: Array<{
    domain?: string
    open_page_rank?: number
    rank?: number | string | null
    referring_domains?: number
  }>
}

export interface RealSeoMetricsOptions {
  gscClientId?: string
  gscClientSecret?: string
  gscRefreshToken?: string
  openPageRankApiKey?: string
  googleApiKey?: string
  fetchFn?: FetchFn
}

function formatDateIso(date: Date): string {
  return date.toISOString().slice(0, 10)
}

/**
 * Truthful SEO metrics provider using Google Search Console (real organic clicks/impressions)
 * and Open PageRank (real Common Crawl domain rank) when configured. Never fabricates numbers.
 */
export class RealSeoMetricsProvider implements SeoMetricsProvider {
  private readonly gscClientId?: string
  private readonly gscClientSecret?: string
  private readonly gscRefreshToken?: string
  private readonly openPageRankApiKey?: string
  private readonly googleApiKey?: string
  private readonly fetchFn: FetchFn

  constructor(options: RealSeoMetricsOptions = {}) {
    const env = getServerEnv()
    this.gscClientId = options.gscClientId ?? env.GOOGLE_GSC_CLIENT_ID
    this.gscClientSecret = options.gscClientSecret ?? env.GOOGLE_GSC_CLIENT_SECRET
    this.gscRefreshToken = options.gscRefreshToken ?? env.GOOGLE_GSC_REFRESH_TOKEN
    this.openPageRankApiKey = options.openPageRankApiKey ?? env.OPENPAGERANK_API_KEY
    this.googleApiKey = options.googleApiKey ?? env.PAGESPEED_API_KEY
    this.fetchFn = options.fetchFn ?? ((input, init) => fetch(input, init))
  }

  private async getGscAccessToken(): Promise<string | null> {
    if (!this.gscClientId || !this.gscClientSecret || !this.gscRefreshToken) {
      return null
    }
    const body = new URLSearchParams({
      client_id: this.gscClientId,
      client_secret: this.gscClientSecret,
      refresh_token: this.gscRefreshToken,
      grant_type: 'refresh_token',
    })
    const res = await this.fetchFn('https://oauth2.googleapis.com/token', {
      method: 'POST',
      headers: { 'content-type': 'application/x-www-form-urlencoded' },
      body: body.toString(),
      signal: AbortSignal.timeout(10_000),
    })
    if (!res.ok) return null
    const json = (await res.json().catch(() => null)) as { access_token?: string } | null
    return json?.access_token ?? null
  }

  private async queryGsc(
    accessToken: string,
    propertyId: string,
    startDate: string,
    endDate: string,
    dimensions?: string[],
    rowLimit = 10
  ): Promise<GscResponse | null> {
    const url = `https://www.googleapis.com/webmasters/v3/sites/${encodeURIComponent(propertyId)}/searchAnalytics/query`
    const res = await this.fetchFn(url, {
      method: 'POST',
      headers: {
        authorization: `Bearer ${accessToken}`,
        'content-type': 'application/json',
      },
      body: JSON.stringify({
        startDate,
        endDate,
        dimensions,
        rowLimit,
      }),
      signal: AbortSignal.timeout(10_000),
    })
    if (!res.ok) return null
    return (await res.json().catch(() => null)) as GscResponse | null
  }

  private async fetchOpenPageRank(domain: string): Promise<{
    connected: boolean
    pageRankDecimal: number | null
    globalRank: string | null
    referringDomains: number | null
  }> {
    if (!this.openPageRankApiKey) {
      return {
        connected: false,
        pageRankDecimal: null,
        globalRank: null,
        referringDomains: null,
      }
    }
    try {
      const res = await this.fetchFn('https://openpagerank.keywordseverywhere.com/v1/domains/bulk', {
        method: 'POST',
        headers: {
          authorization: `Bearer ${this.openPageRankApiKey}`,
          'content-type': 'application/json',
        },
        body: JSON.stringify({ domains: [domain], include_history: false }),
        signal: AbortSignal.timeout(8_000),
      })
      if (!res.ok) {
        return {
          connected: false,
          pageRankDecimal: null,
          globalRank: null,
          referringDomains: null,
        }
      }
      const json = (await res.json().catch(() => null)) as OpenPageRankBulkResponse | null
      const item = json?.results?.[0]
      if (!item || typeof item.open_page_rank !== 'number') {
        return {
          connected: false,
          pageRankDecimal: null,
          globalRank: null,
          referringDomains: null,
        }
      }
      return {
        connected: true,
        pageRankDecimal: item.open_page_rank,
        globalRank:
          item.rank !== undefined && item.rank !== null ? String(item.rank) : null,
        referringDomains:
          typeof item.referring_domains === 'number' ? item.referring_domains : null,
      }
    } catch {
      return {
        connected: false,
        pageRankDecimal: null,
        globalRank: null,
        referringDomains: null,
      }
    }
  }

  async getDomainMetrics(siteUrl: string): Promise<DomainMetricsResult> {
    const parsed = new URL(siteUrl)
    const domain = parsed.hostname.replace(/^www\./i, '')
    const originUrl = `${parsed.origin}/`

    const end = new Date()
    const start = new Date(end.getTime() - 28 * 24 * 60 * 60 * 1000)
    const startDate = formatDateIso(start)
    const endDate = formatDateIso(end)

    let organicTraffic: DomainMetricsResult['organicTraffic'] = {
      connected: false,
      source: 'unconnected',
      periodDays: 28,
      clicks: null,
      impressions: null,
      ctr: null,
      avgPosition: null,
      topQueries: [],
      note: 'Connect Google Search Console (GOOGLE_GSC_CLIENT_ID/SECRET/REFRESH_TOKEN) for real organic clicks & impressions.',
    }

    const token = await this.getGscAccessToken()
    if (token) {
      const candidates = [originUrl, `sc-domain:${domain}`]
      for (const prop of candidates) {
        const totals = await this.queryGsc(token, prop, startDate, endDate, undefined, 1)
        if (totals?.rows) {
          const row = totals.rows[0]
          const queriesRes = await this.queryGsc(token, prop, startDate, endDate, ['query'], 10)
          const topQueries: TopSearchQuery[] = (queriesRes?.rows ?? []).map((q) => ({
            query: q.keys?.[0] ?? '',
            clicks: Math.round(q.clicks ?? 0),
            impressions: Math.round(q.impressions ?? 0),
            ctr: q.ctr ?? 0,
            position: Math.round((q.position ?? 0) * 10) / 10,
          }))

          organicTraffic = {
            connected: true,
            source: 'google_search_console',
            periodDays: 28,
            clicks: Math.round(row?.clicks ?? 0),
            impressions: Math.round(row?.impressions ?? 0),
            ctr: row?.ctr ?? 0,
            avgPosition: typeof row?.position === 'number' ? Math.round(row.position * 10) / 10 : null,
            topQueries,
          }
          break
        }
      }
    }

    const [opr, tranco, crux] = await Promise.all([
      this.fetchOpenPageRank(domain),
      this.fetchTrancoRank(domain),
      this.fetchCruxFieldData(parsed.origin),
    ])

    return {
      domain,
      siteUrl: originUrl,
      organicTraffic,
      backlinks: {
        connected: opr.connected && opr.referringDomains !== null,
        source: opr.connected && opr.referringDomains !== null ? 'openpagerank' : 'unconnected',
        totalBacklinks: null,
        referringDomains: opr.referringDomains,
        note:
          opr.connected && opr.referringDomains !== null
            ? `Common Crawl referring domains via OpenPageRank (Authority ${opr.pageRankDecimal}/10)`
            : 'Add free OPENPAGERANK_API_KEY (openpagerank.keywordseverywhere.com) for referring domains.',
      },
      domainAuthority: {
        connected: opr.connected,
        source: opr.connected ? 'openpagerank' : 'unconnected',
        pageRankDecimal: opr.pageRankDecimal,
        globalRank: opr.globalRank,
      },
      globalPopularity: tranco,
      cruxFieldTraffic: crux,
      fetchedAt: new Date().toISOString(),
    }
  }

  private async fetchTrancoRank(
    domain: string
  ): Promise<DomainMetricsResult['globalPopularity']> {
    try {
      const res = await this.fetchFn(
        `https://tranco-list.eu/api/ranks/domain/${encodeURIComponent(domain)}`,
        { method: 'GET', signal: AbortSignal.timeout(6_000) }
      )
      if (!res.ok) {
        return { source: 'unavailable', trancoRank: null, rankDelta30d: null, inTop1M: false }
      }
      const json = (await res.json().catch(() => null)) as {
        ranks?: Array<{ rank?: number }>
      } | null
      const validRanks = (json?.ranks ?? [])
        .map((r) => r.rank)
        .filter((r): r is number => typeof r === 'number')
      if (validRanks.length > 0) {
        const latestRank = validRanks[0]
        const oldestRank = validRanks[validRanks.length - 1]
        // Positive delta means the domain moved up (smaller rank number)
        const rankDelta30d = validRanks.length > 1 ? oldestRank - latestRank : null
        return { source: 'tranco', trancoRank: latestRank, rankDelta30d, inTop1M: true }
      }
      return { source: 'tranco', trancoRank: null, rankDelta30d: null, inTop1M: false }
    } catch {
      return { source: 'unavailable', trancoRank: null, rankDelta30d: null, inTop1M: false }
    }
  }

  private async fetchCruxFieldData(
    origin: string
  ): Promise<DomainMetricsResult['cruxFieldTraffic']> {
    if (!this.googleApiKey) {
      return {
        source: 'unconnected',
        hasFieldData: false,
        formFactors: { phone: null, desktop: null, tablet: null },
        p75LcpMs: null,
        p75InpMs: null,
        p75Cls: null,
      }
    }
    try {
      const endpoint = `https://chromeuxreport.googleapis.com/v1/records:queryRecord?key=${encodeURIComponent(this.googleApiKey)}`
      const res = await this.fetchFn(endpoint, {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({ origin }),
        signal: AbortSignal.timeout(8_000),
      })
      if (!res.ok) {
        return {
          source: 'crux_api',
          hasFieldData: false,
          formFactors: { phone: null, desktop: null, tablet: null },
          p75LcpMs: null,
          p75InpMs: null,
          p75Cls: null,
        }
      }
      const json = (await res.json().catch(() => null)) as {
        record?: {
          metrics?: {
            form_factors?: { fractions?: { phone?: number; desktop?: number; tablet?: number } }
            largest_contentful_paint?: { percentiles?: { p75?: number } }
            interaction_to_next_paint?: { percentiles?: { p75?: number } }
            cumulative_layout_shift?: { percentiles?: { p75?: string | number } }
          }
        }
      } | null

      const metrics = json?.record?.metrics
      const fractions = metrics?.form_factors?.fractions
      const clsRaw = metrics?.cumulative_layout_shift?.percentiles?.p75

      return {
        source: 'crux_api',
        hasFieldData: Boolean(metrics),
        formFactors: {
          phone: typeof fractions?.phone === 'number' ? fractions.phone : null,
          desktop: typeof fractions?.desktop === 'number' ? fractions.desktop : null,
          tablet: typeof fractions?.tablet === 'number' ? fractions.tablet : null,
        },
        p75LcpMs:
          typeof metrics?.largest_contentful_paint?.percentiles?.p75 === 'number'
            ? metrics.largest_contentful_paint.percentiles.p75
            : null,
        p75InpMs:
          typeof metrics?.interaction_to_next_paint?.percentiles?.p75 === 'number'
            ? metrics.interaction_to_next_paint.percentiles.p75
            : null,
        p75Cls:
          clsRaw !== undefined && clsRaw !== null && !Number.isNaN(Number(clsRaw))
            ? Number(clsRaw)
            : null,
      }
    } catch {
      return {
        source: 'crux_api',
        hasFieldData: false,
        formFactors: { phone: null, desktop: null, tablet: null },
        p75LcpMs: null,
        p75InpMs: null,
        p75Cls: null,
      }
    }
  }
}
