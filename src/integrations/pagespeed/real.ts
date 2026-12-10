import { getServerEnv } from '../../lib/env'
import { assertSafeHost, validatePublicUrl, type FetchFn, type LookupFn } from '../../lib/net/safe-fetch'
import type { CoreWebVitalsResult, PageSpeedProvider, PageSpeedStrategy } from './types'

const PAGESPEED_ENDPOINT = 'https://www.googleapis.com/pagespeedonline/v5/runPagespeed'
const DEFAULT_TIMEOUT_MS = 15_000

interface LighthouseAuditItem {
  numericValue?: number
}

interface PageSpeedApiResponse {
  loadingExperience?: {
    overall_category?: string
  }
  originLoadingExperience?: {
    overall_category?: string
  }
  lighthouseResult?: {
    finalUrl?: string
    categories?: {
      performance?: { score?: number | null }
      seo?: { score?: number | null }
    }
    audits?: Record<string, LighthouseAuditItem | undefined>
  }
  error?: {
    message?: string
  }
}

function toScore100(raw: number | null | undefined): number | null {
  if (typeof raw !== 'number' || Number.isNaN(raw)) return null
  return Math.round(raw * 100)
}

function toRoundedNumber(raw: number | undefined, decimals = 0): number | null {
  if (typeof raw !== 'number' || Number.isNaN(raw)) return null
  const factor = Math.pow(10, decimals)
  return Math.round(raw * factor) / factor
}

export interface RealPageSpeedOptions {
  apiKey?: string
  timeoutMs?: number
  fetchFn?: FetchFn
  lookupFn?: LookupFn
}

/**
 * Live Google PageSpeed Insights v5 API provider.
 */
export class RealPageSpeedProvider implements PageSpeedProvider {
  private readonly apiKey?: string
  private readonly timeoutMs: number
  private readonly fetchFn: FetchFn
  private readonly lookupFn?: LookupFn

  constructor(options: RealPageSpeedOptions = {}) {
    this.apiKey = options.apiKey ?? getServerEnv().PAGESPEED_API_KEY
    this.timeoutMs = options.timeoutMs ?? DEFAULT_TIMEOUT_MS
    this.fetchFn = options.fetchFn ?? ((input, init) => fetch(input, init))
    this.lookupFn = options.lookupFn
  }

  async analyzeUrl(
    url: string,
    strategy: PageSpeedStrategy = 'mobile'
  ): Promise<CoreWebVitalsResult> {
    const parsed = validatePublicUrl(url)
    await assertSafeHost(parsed.hostname, this.lookupFn)

    const apiUrl = new URL(PAGESPEED_ENDPOINT)
    apiUrl.searchParams.set('url', parsed.toString())
    apiUrl.searchParams.set('strategy', strategy)
    apiUrl.searchParams.append('category', 'performance')
    apiUrl.searchParams.append('category', 'seo')
    if (this.apiKey) {
      apiUrl.searchParams.set('key', this.apiKey)
    }

    const res = await this.fetchFn(apiUrl.toString(), {
      method: 'GET',
      signal: AbortSignal.timeout(this.timeoutMs),
      headers: { accept: 'application/json' },
    })

    const json = (await res.json().catch(() => null)) as PageSpeedApiResponse | null
    if (!res.ok) {
      const msg = json?.error?.message ?? `PageSpeed API failed with status ${res.status}`
      throw new Error(msg)
    }

    const lh = json?.lighthouseResult
    const audits = lh?.audits ?? {}
    const rawCat =
      json?.originLoadingExperience?.overall_category ??
      json?.loadingExperience?.overall_category
    const fieldTrafficCategory: CoreWebVitalsResult['fieldTrafficCategory'] =
      rawCat === 'FAST' || rawCat === 'AVERAGE' || rawCat === 'SLOW' || rawCat === 'NONE'
        ? rawCat
        : 'NONE'

    return {
      url: lh?.finalUrl ?? parsed.toString(),
      strategy,
      source: 'pagespeed_api',
      performanceScore: toScore100(lh?.categories?.performance?.score),
      seoScore: toScore100(lh?.categories?.seo?.score),
      lcpMs: toRoundedNumber(audits['largest-contentful-paint']?.numericValue, 0),
      cls: toRoundedNumber(audits['cumulative-layout-shift']?.numericValue, 3),
      inpMs: toRoundedNumber(
        audits['interaction-to-next-paint']?.numericValue ??
          audits['max-potential-fid']?.numericValue,
        0
      ),
      fcpMs: toRoundedNumber(audits['first-contentful-paint']?.numericValue, 0),
      ttfbMs: toRoundedNumber(audits['server-response-time']?.numericValue, 0),
      fieldTrafficCategory,
      fetchedAt: new Date().toISOString(),
    }
  }
}
