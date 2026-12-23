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
  type NormalizedMessageStatus,
  type ProviderMode,
  type SeededContact,
  type SeededConversation,
  type SeededMessage,
  type SendMessageRequest,
  type SendMessageResult,
  type WhatsAppMediaMetadata,
} from './types'
export { MockMessagingProvider } from './mock'
export { RealMessagingProvider } from './real'
export {
  verifyMetaWebhookChallenge,
  verifyMetaWebhookSignature,
  type WebhookChallengeResult,
  type WebhookSignatureResult,
} from './webhook'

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
