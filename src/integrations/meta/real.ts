import { getServerEnv } from '../../lib/env'
import type { ChannelProvider } from '../../modules/inbox/schema'
import type {
  MessagingChannelDescriptor,
  MessagingProvider,
  MessageTemplate,
  NormalizedInboundMessage,
  SeededConversation,
  SendMessageRequest,
  SendMessageResult,
} from './types'

export interface RealMessagingProviderOptions {
  graphVersion?: string
}

/**
 * Live Meta Graph API messaging provider skeleton.
 * Graph API requests and webhook parsing are intentionally wired in P4-3 (WhatsApp)
 * and P4-5 (Messenger & Instagram) after verifying official Meta docs for `META_GRAPH_VERSION`.
 */
export class RealMessagingProvider implements MessagingProvider {
  readonly mode = 'dev_live' as const
  readonly devMode = true
  readonly graphVersion: string

  constructor(options: RealMessagingProviderOptions = {}) {
    this.graphVersion = options.graphVersion ?? getServerEnv().META_GRAPH_VERSION
  }

  private notImplementedError(providerOrAction: string): Error {
    return new Error(
      `Meta live messaging (${providerOrAction}) for Graph API ${this.graphVersion} is not wired yet. ` +
        `Keep USE_MOCK_PROVIDERS=true until P4-3 (WhatsApp) / P4-5 (Messenger & Instagram) are completed.`
    )
  }

  async listChannels(): Promise<MessagingChannelDescriptor[]> {
    throw this.notImplementedError('listChannels')
  }

  async listSeededConversations(): Promise<SeededConversation[]> {
    return []
  }

  async listTemplates(provider: ChannelProvider): Promise<MessageTemplate[]> {
    throw this.notImplementedError(`listTemplates:${provider}`)
  }

  async sendMessage(input: SendMessageRequest): Promise<SendMessageResult> {
    throw this.notImplementedError(`sendMessage:${input.provider}`)
  }

  parseWebhookPayload(payload: unknown): NormalizedInboundMessage[] {
    void payload
    throw this.notImplementedError('parseWebhookPayload')
  }
}
