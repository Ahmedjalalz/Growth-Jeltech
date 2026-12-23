import type {
  ChannelProvider,
  ChannelStatus,
  ConversationStatus,
  MessageDeliveryStatus,
  MessageDirection,
  MessageSenderType,
  MessageType,
} from '../../modules/inbox/schema'

export const WHATSAPP_WINDOW_HOURS = 24
export const WHATSAPP_WINDOW_MS = WHATSAPP_WINDOW_HOURS * 60 * 60 * 1000

export type ProviderMode = 'mock' | 'dev_live'

export interface MessagingChannelDescriptor {
  provider: ChannelProvider
  displayName: string
  externalAccountId: string
  phoneOrHandle: string
  status: ChannelStatus
  isMock: boolean
  config: Record<string, unknown>
}

export interface MessageTemplate {
  name: string
  language: string
  category: 'utility' | 'marketing' | 'authentication'
  bodyPreview: string
  variableCount: number
}

export interface SeededContact {
  key: string
  name: string
  email?: string
  phone?: string
  whatsappId?: string
  instagramId?: string
  messengerId?: string
  handle?: string
  tags: string[]
  leadScore: number
  metadata: Record<string, unknown>
}

export interface SeededMessage {
  externalMessageId: string
  direction: MessageDirection
  senderType: MessageSenderType
  messageType: MessageType
  body?: string
  mediaUrl?: string
  mediaMimeType?: string
  templateName?: string
  deliveryStatus: MessageDeliveryStatus
  sentAt: string
  rawPayload: Record<string, unknown>
}

export interface SeededConversation {
  key: string
  provider: ChannelProvider
  channelExternalAccountId: string
  contact: SeededContact
  status: ConversationStatus
  unreadCount: number
  tags: string[]
  lastMessageSnippet: string
  lastMessageAt: string
  lastInboundAt: string | null
  aiDraftReply?: string
  metadata: Record<string, unknown>
  messages: SeededMessage[]
}

export interface SendMessageRequest {
  provider: ChannelProvider
  channelExternalAccountId: string
  externalRecipientId: string
  messageType: MessageType
  body?: string
  mediaUrl?: string
  mediaMimeType?: string
  mediaId?: string
  templateName?: string
  templateLanguage?: string
  templateVariables?: string[]
  /** Required to enforce the 24-hour WhatsApp free-form reply window. */
  lastInboundAt?: string | null
}

export interface SendMessageResult {
  externalMessageId: string
  provider: ChannelProvider
  deliveryStatus: MessageDeliveryStatus
  sentAt: string
  isMock: boolean
  devMode: boolean
  usedTemplate: boolean
}

export interface NormalizedInboundMessage {
  provider: ChannelProvider
  channelExternalAccountId: string
  externalMessageId: string
  senderExternalId: string
  senderName?: string
  messageType: MessageType
  body?: string
  mediaUrl?: string
  mediaMimeType?: string
  mediaId?: string
  sentAt: string
  rawPayload: Record<string, unknown>
}

export interface NormalizedMessageStatus {
  provider: ChannelProvider
  channelExternalAccountId: string
  externalMessageId: string
  deliveryStatus: MessageDeliveryStatus
  recipientExternalId?: string
  errorMessage?: string
  timestamp: string
  rawPayload: Record<string, unknown>
}

export interface WhatsAppMediaMetadata {
  id: string
  url: string
  mimeType?: string
  sha256?: string
  fileSize?: number
}

export interface MessagingProvider {
  readonly mode: ProviderMode
  readonly devMode: boolean
  listChannels(): Promise<MessagingChannelDescriptor[]>
  listSeededConversations(now?: Date): Promise<SeededConversation[]>
  listTemplates(provider: ChannelProvider): Promise<MessageTemplate[]>
  sendMessage(input: SendMessageRequest): Promise<SendMessageResult>
  parseWebhookPayload(payload: unknown): NormalizedInboundMessage[]
  parseWebhookStatuses?(payload: unknown): NormalizedMessageStatus[]
  getMediaMetadata?(mediaId: string, phoneNumberId?: string): Promise<WhatsAppMediaMetadata>
}

export class MessagingWindowClosedError extends Error {
  readonly code = 'WINDOW_CLOSED_TEMPLATE_REQUIRED'
  readonly provider: ChannelProvider

  constructor(provider: ChannelProvider, message?: string) {
    super(
      message ??
        `The ${WHATSAPP_WINDOW_HOURS}-hour customer service window is closed for ${provider}. Send an approved template message instead.`
    )
    this.name = 'MessagingWindowClosedError'
    this.provider = provider
  }
}

export class UnknownTemplateError extends Error {
  readonly code = 'UNKNOWN_TEMPLATE'
  readonly templateName: string

  constructor(templateName: string) {
    super(`Template "${templateName}" is not in the approved templates list.`)
    this.name = 'UnknownTemplateError'
    this.templateName = templateName
  }
}

/**
 * Checks whether a free-form reply is inside the 24-hour customer service window.
 */
export function isWithinMessagingWindow(
  lastInboundAt: string | Date | null | undefined,
  now: Date = new Date()
): boolean {
  if (!lastInboundAt) return false
  const inboundMs =
    lastInboundAt instanceof Date ? lastInboundAt.getTime() : Date.parse(lastInboundAt)
  if (!Number.isFinite(inboundMs)) return false
  const elapsedMs = now.getTime() - inboundMs
  return elapsedMs >= 0 && elapsedMs <= WHATSAPP_WINDOW_MS
}

/**
 * Enforces the WhatsApp 24-hour customer service window unless sending an approved template.
 */
export function assertMessagingWindow(
  input: Pick<SendMessageRequest, 'provider' | 'lastInboundAt' | 'templateName' | 'messageType'>,
  now: Date = new Date()
): void {
  if (input.provider !== 'whatsapp') return
  const isTemplate = Boolean(input.templateName) || input.messageType === 'template'
  if (isTemplate) return
  if (!isWithinMessagingWindow(input.lastInboundAt, now)) {
    throw new MessagingWindowClosedError(input.provider)
  }
}
