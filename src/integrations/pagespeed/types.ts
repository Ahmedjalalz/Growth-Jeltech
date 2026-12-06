export type PageSpeedStrategy = 'mobile' | 'desktop'

export interface CoreWebVitalsResult {
  url: string
  strategy: PageSpeedStrategy
  source: 'pagespeed_api' | 'mock'
  performanceScore: number | null
  seoScore: number | null
  lcpMs: number | null
  cls: number | null
  inpMs: number | null
  fcpMs: number | null
  ttfbMs: number | null
  fieldTrafficCategory?: 'FAST' | 'AVERAGE' | 'SLOW' | 'NONE'
  fetchedAt: string
}

export interface PageSpeedProvider {
  analyzeUrl(url: string, strategy?: PageSpeedStrategy): Promise<CoreWebVitalsResult>
}
