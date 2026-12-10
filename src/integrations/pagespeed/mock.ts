import { validatePublicUrl } from '../../lib/net/safe-fetch'
import type { CoreWebVitalsResult, PageSpeedProvider, PageSpeedStrategy } from './types'

/**
 * Deterministic mock PageSpeed provider for demos and CI when USE_MOCK_PROVIDERS=true.
 */
export class MockPageSpeedProvider implements PageSpeedProvider {
  async analyzeUrl(
    url: string,
    strategy: PageSpeedStrategy = 'mobile'
  ): Promise<CoreWebVitalsResult> {
    const validated = validatePublicUrl(url)
    const isDesktop = strategy === 'desktop'

    return {
      url: validated.toString(),
      strategy,
      source: 'mock',
      performanceScore: isDesktop ? 92 : 78,
      seoScore: 91,
      lcpMs: isDesktop ? 1450 : 2650,
      cls: 0.04,
      inpMs: isDesktop ? 95 : 165,
      fcpMs: isDesktop ? 820 : 1520,
      ttfbMs: isDesktop ? 210 : 280,
      fieldTrafficCategory: 'AVERAGE',
      fetchedAt: new Date().toISOString(),
    }
  }
}
