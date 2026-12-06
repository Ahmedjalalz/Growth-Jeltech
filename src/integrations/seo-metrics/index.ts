import { getServerEnv } from '../../lib/env'
import { MockSeoMetricsProvider } from './mock'
import { RealSeoMetricsProvider } from './real'
import type { SeoMetricsProvider } from './types'

export type { DomainMetricsResult, SeoMetricsProvider, TopSearchQuery } from './types'
export { MockSeoMetricsProvider } from './mock'
export { RealSeoMetricsProvider } from './real'

/**
 * Returns the configured SEO domain metrics provider (`mock` or `real`)
 * based on `USE_MOCK_PROVIDERS`.
 */
export function getSeoMetricsProvider(): SeoMetricsProvider {
  const env = getServerEnv()
  if (env.USE_MOCK_PROVIDERS) {
    return new MockSeoMetricsProvider()
  }
  return new RealSeoMetricsProvider()
}
