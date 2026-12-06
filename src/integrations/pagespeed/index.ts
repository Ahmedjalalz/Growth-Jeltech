import { getServerEnv } from '../../lib/env'
import { MockPageSpeedProvider } from './mock'
import { RealPageSpeedProvider } from './real'
import type { PageSpeedProvider } from './types'

export type { CoreWebVitalsResult, PageSpeedProvider, PageSpeedStrategy } from './types'
export { MockPageSpeedProvider } from './mock'
export { RealPageSpeedProvider } from './real'

/**
 * Returns the configured PageSpeed Insights provider (`mock` or `real`)
 * based on `USE_MOCK_PROVIDERS`.
 */
export function getPageSpeedProvider(): PageSpeedProvider {
  const env = getServerEnv()
  if (env.USE_MOCK_PROVIDERS) {
    return new MockPageSpeedProvider()
  }
  return new RealPageSpeedProvider({ apiKey: env.PAGESPEED_API_KEY })
}
