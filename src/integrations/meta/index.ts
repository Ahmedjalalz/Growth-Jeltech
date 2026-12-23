import { getServerEnv } from '../../lib/env'
import { MockMessagingProvider } from './mock'
import { RealMessagingProvider } from './real'
import type { MessagingProvider } from './types'

export {
  assertMessagingWindow,
  isWithinMessagingWindow,
  MessagingWindowClosedError,
  UnknownTemplateError,
  WHATSAPP_WINDOW_HOURS,
  WHATSAPP_WINDOW_MS,
  type MessagingChannelDescriptor,
  type MessagingProvider,
  type MessageTemplate,
  type NormalizedInboundMessage,
  type ProviderMode,
  type SeededContact,
  type SeededConversation,
  type SeededMessage,
  type SendMessageRequest,
  type SendMessageResult,
} from './types'
export { MockMessagingProvider } from './mock'
export { RealMessagingProvider } from './real'

/**
 * Returns the configured Meta messaging provider (`mock` or `dev_live`)
 * based on `USE_MOCK_PROVIDERS`.
 */
export function getMessagingProvider(): MessagingProvider {
  const env = getServerEnv()
  if (env.USE_MOCK_PROVIDERS) {
    return new MockMessagingProvider()
  }
  return new RealMessagingProvider({ graphVersion: env.META_GRAPH_VERSION })
}
