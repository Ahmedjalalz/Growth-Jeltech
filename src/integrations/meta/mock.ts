import { z } from 'zod'
import type { ChannelProvider } from '../../modules/inbox/schema'
import {
  assertMessagingWindow,
  type MessagingChannelDescriptor,
  type MessagingProvider,
  type MessageTemplate,
  type NormalizedInboundMessage,
  type NormalizedMessageStatus,
  type SeededConversation,
  type SendMessageRequest,
  type SendMessageResult,
  UnknownTemplateError,
} from './types'

const HOUR_MS = 60 * 60 * 1000
const MINUTE_MS = 60 * 1000

const MOCK_CHANNELS: MessagingChannelDescriptor[] = [
  {
    provider: 'whatsapp',
    displayName: 'Amphibya Demo WhatsApp',
    externalAccountId: 'mock-wa-phone-001',
    phoneOrHandle: '+1 555 010 0101',
    status: 'connected',
    isMock: true,
    config: { devMode: true, notice: 'Synthetic mock channel — no real messages sent.' },
  },
  {
    provider: 'instagram',
    displayName: 'Amphibya Demo Instagram',
    externalAccountId: 'mock-ig-page-001',
    phoneOrHandle: '@amphibya.demo',
    status: 'connected',
    isMock: true,
    config: { devMode: true, notice: 'Synthetic mock channel — no real messages sent.' },
  },
  {
    provider: 'messenger',
    displayName: 'Amphibya Demo Messenger',
    externalAccountId: 'mock-fb-page-001',
    phoneOrHandle: 'Amphibya Demo Page',
    status: 'connected',
    isMock: true,
    config: { devMode: true, notice: 'Synthetic mock channel — no real messages sent.' },
  },
]

const MOCK_WHATSAPP_TEMPLATES: MessageTemplate[] = [
  {
    name: 'quote_followup',
    language: 'en_US',
    category: 'utility',
    bodyPreview: 'Hi {{1}}, your quote #{{2}} is ready. Reply anytime if you have questions.',
    variableCount: 2,
  },
  {
    name: 'appointment_reminder',
    language: 'en_US',
    category: 'utility',
    bodyPreview: 'Reminder: your consultation is scheduled for {{1}} at {{2}}.',
    variableCount: 2,
  },
  {
    name: 'welcome_back',
    language: 'en_US',
    category: 'marketing',
    bodyPreview: 'Hi {{1}}, we have open slots this week. Would you like us to reserve one?',
    variableCount: 1,
  },
]

const mockWebhookEventSchema = z.object({
  provider: z.enum(['whatsapp', 'instagram', 'messenger']),
  channelExternalAccountId: z.string().min(1),
  externalMessageId: z.string().min(1),
  senderExternalId: z.string().min(1),
  senderName: z.string().optional(),
  messageType: z
    .enum(['text', 'image', 'audio', 'video', 'document', 'template', 'interactive', 'unknown'])
    .default('text'),
  body: z.string().optional(),
  mediaUrl: z.string().url().optional(),
  mediaMimeType: z.string().optional(),
  sentAt: z.string().optional(),
})

const mockWebhookPayloadSchema = z.object({
  events: z.array(mockWebhookEventSchema),
})

function isoOffset(now: Date, offsetMs: number): string {
  return new Date(now.getTime() + offsetMs).toISOString()
}

export interface MockMessagingProviderOptions {
  nowFn?: () => Date
}

/**
 * Deterministic mock Meta messaging provider for offline demos and automated tests.
 * Uses synthetic contacts/IDs only (no real PII).
 */
export class MockMessagingProvider implements MessagingProvider {
  readonly mode = 'mock' as const
  readonly devMode = true
  private readonly nowFn: () => Date
  private sendSequence = 0

  constructor(options: MockMessagingProviderOptions = {}) {
    this.nowFn = options.nowFn ?? (() => new Date())
  }

  async listChannels(): Promise<MessagingChannelDescriptor[]> {
    return MOCK_CHANNELS.map((channel) => ({
      ...channel,
      config: { ...channel.config },
    }))
  }

  async listSeededConversations(now: Date = this.nowFn()): Promise<SeededConversation[]> {
    const waOpenInbound = isoOffset(now, -2 * HOUR_MS)
    const waClosedInbound = isoOffset(now, -38 * HOUR_MS)
    const igInbound = isoOffset(now, -40 * MINUTE_MS)
    const fbInbound = isoOffset(now, -6 * HOUR_MS)

    return [
      {
        key: 'wa-open-24h',
        provider: 'whatsapp',
        channelExternalAccountId: 'mock-wa-phone-001',
        contact: {
          key: 'contact-wa-open',
          name: 'Amina Tariq (Mock)',
          phone: '+1 555 010 1001',
          whatsappId: '15550101001',
          tags: ['hot-lead', 'quote-requested'],
          leadScore: 86,
          metadata: { source: 'mock_seed', windowState: 'open' },
        },
        status: 'open',
        unreadCount: 1,
        tags: ['whatsapp', '24h-open'],
        lastMessageSnippet: 'Can your team handle a 2-bedroom move this Saturday morning?',
        lastMessageAt: waOpenInbound,
        lastInboundAt: waOpenInbound,
        aiDraftReply:
          'Hi Amina! Yes, we have a Saturday morning slot available. Want me to send a fixed quote estimate?',
        metadata: { mockScenario: 'inside_24h_window' },
        messages: [
          {
            externalMessageId: 'mock-wamid-open-001',
            direction: 'inbound',
            senderType: 'contact',
            messageType: 'text',
            body: 'Hello, I saw your local search listing.',
            deliveryStatus: 'received',
            sentAt: isoOffset(now, -2 * HOUR_MS - 10 * MINUTE_MS),
            rawPayload: { mock: true },
          },
          {
            externalMessageId: 'mock-wamid-open-002',
            direction: 'outbound',
            senderType: 'agent',
            messageType: 'text',
            body: 'Hi Amina! How can we help you today?',
            deliveryStatus: 'read',
            sentAt: isoOffset(now, -2 * HOUR_MS - 5 * MINUTE_MS),
            rawPayload: { mock: true },
          },
          {
            externalMessageId: 'mock-wamid-open-003',
            direction: 'inbound',
            senderType: 'contact',
            messageType: 'text',
            body: 'Can your team handle a 2-bedroom move this Saturday morning?',
            deliveryStatus: 'received',
            sentAt: waOpenInbound,
            rawPayload: { mock: true },
          },
        ],
      },
      {
        key: 'wa-closed-24h',
        provider: 'whatsapp',
        channelExternalAccountId: 'mock-wa-phone-001',
        contact: {
          key: 'contact-wa-closed',
          name: 'Bilal Ahmed (Mock)',
          phone: '+1 555 010 1002',
          whatsappId: '15550101002',
          tags: ['follow-up', 'template-required'],
          leadScore: 64,
          metadata: { source: 'mock_seed', windowState: 'closed' },
        },
        status: 'pending',
        unreadCount: 0,
        tags: ['whatsapp', '24h-expired'],
        lastMessageSnippet: 'Thanks, please send over the updated quote when ready.',
        lastMessageAt: waClosedInbound,
        lastInboundAt: waClosedInbound,
        metadata: { mockScenario: 'outside_24h_window' },
        messages: [
          {
            externalMessageId: 'mock-wamid-closed-001',
            direction: 'inbound',
            senderType: 'contact',
            messageType: 'text',
            body: 'Thanks, please send over the updated quote when ready.',
            deliveryStatus: 'received',
            sentAt: waClosedInbound,
            rawPayload: { mock: true },
          },
        ],
      },
      {
        key: 'ig-dm-inquiry',
        provider: 'instagram',
        channelExternalAccountId: 'mock-ig-page-001',
        contact: {
          key: 'contact-ig-001',
          name: 'Zara Malik (Mock)',
          handle: '@zara.demo',
          instagramId: 'mock-igsid-2001',
          tags: ['instagram', 'new-inquiry'],
          leadScore: 78,
          metadata: { source: 'mock_seed' },
        },
        status: 'open',
        unreadCount: 2,
        tags: ['instagram'],
        lastMessageSnippet: 'Shared a photo of the items to be packed.',
        lastMessageAt: igInbound,
        lastInboundAt: igInbound,
        aiDraftReply:
          'Thanks for sending the photo, Zara! Based on what we see, a standard van crew is ideal.',
        metadata: { mockScenario: 'instagram_media_dm' },
        messages: [
          {
            externalMessageId: 'mock-igmid-001',
            direction: 'inbound',
            senderType: 'contact',
            messageType: 'text',
            body: 'Do you also pack fragile kitchen items?',
            deliveryStatus: 'received',
            sentAt: isoOffset(now, -45 * MINUTE_MS),
            rawPayload: { mock: true },
          },
          {
            externalMessageId: 'mock-igmid-002',
            direction: 'inbound',
            senderType: 'contact',
            messageType: 'image',
            body: 'Shared a photo of the items to be packed.',
            mediaUrl: 'https://example.com/mock-media/packing-preview.jpg',
            mediaMimeType: 'image/jpeg',
            deliveryStatus: 'received',
            sentAt: igInbound,
            rawPayload: { mock: true },
          },
        ],
      },
      {
        key: 'fb-messenger-booking',
        provider: 'messenger',
        channelExternalAccountId: 'mock-fb-page-001',
        contact: {
          key: 'contact-fb-001',
          name: 'Omar Farooq (Mock)',
          email: 'omar.demo@example.com',
          messengerId: 'mock-psid-3001',
          tags: ['messenger', 'booking'],
          leadScore: 72,
          metadata: { source: 'mock_seed' },
        },
        status: 'open',
        unreadCount: 0,
        tags: ['messenger'],
        lastMessageSnippet: 'Booking link sent — awaiting time slot confirmation.',
        lastMessageAt: isoOffset(now, -5 * HOUR_MS),
        lastInboundAt: fbInbound,
        metadata: { mockScenario: 'messenger_thread' },
        messages: [
          {
            externalMessageId: 'mock-fbmid-001',
            direction: 'inbound',
            senderType: 'contact',
            messageType: 'text',
            body: 'Can I book a quick site survey next Tuesday?',
            deliveryStatus: 'received',
            sentAt: fbInbound,
            rawPayload: { mock: true },
          },
          {
            externalMessageId: 'mock-fbmid-002',
            direction: 'outbound',
            senderType: 'agent',
            messageType: 'text',
            body: 'Booking link sent — awaiting time slot confirmation.',
            deliveryStatus: 'delivered',
            sentAt: isoOffset(now, -5 * HOUR_MS),
            rawPayload: { mock: true },
          },
        ],
      },
    ]
  }

  async listTemplates(provider: ChannelProvider): Promise<MessageTemplate[]> {
    if (provider === 'whatsapp') {
      return MOCK_WHATSAPP_TEMPLATES.map((tpl) => ({ ...tpl }))
    }
    return []
  }

  async sendMessage(input: SendMessageRequest): Promise<SendMessageResult> {
    const now = this.nowFn()
    assertMessagingWindow(input, now)

    const isTemplate = Boolean(input.templateName) || input.messageType === 'template'
    if (input.provider === 'whatsapp' && isTemplate) {
      const name = input.templateName ?? ''
      const exists = MOCK_WHATSAPP_TEMPLATES.some((tpl) => tpl.name === name)
      if (!exists) {
        throw new UnknownTemplateError(name)
      }
    }

    if (!isTemplate && !input.body?.trim() && !input.mediaUrl) {
      throw new Error('Message requires either a text body or mediaUrl.')
    }

    this.sendSequence += 1
    const prefix = input.provider === 'whatsapp' ? 'wamid' : input.provider === 'instagram' ? 'igmid' : 'fbmid'

    return {
      externalMessageId: `mock-${prefix}-out-${this.sendSequence}`,
      provider: input.provider,
      deliveryStatus: 'sent',
      sentAt: now.toISOString(),
      isMock: true,
      devMode: true,
      usedTemplate: isTemplate,
    }
  }

  parseWebhookPayload(payload: unknown): NormalizedInboundMessage[] {
    const parsed = mockWebhookPayloadSchema.safeParse(payload)
    if (!parsed.success) return []

    const fallbackSentAt = this.nowFn().toISOString()
    return parsed.data.events.map((event) => ({
      provider: event.provider,
      channelExternalAccountId: event.channelExternalAccountId,
      externalMessageId: event.externalMessageId,
      senderExternalId: event.senderExternalId,
      senderName: event.senderName,
      messageType: event.messageType,
      body: event.body,
      mediaUrl: event.mediaUrl,
      mediaMimeType: event.mediaMimeType,
      sentAt: event.sentAt ?? fallbackSentAt,
      rawPayload: { mock: true, event },
    }))
  }

  parseWebhookStatuses(payload: unknown): NormalizedMessageStatus[] {
    const schema = z.object({
      statuses: z.array(
        z.object({
          provider: z.enum(['whatsapp', 'instagram', 'messenger']),
          channelExternalAccountId: z.string().min(1),
          externalMessageId: z.string().min(1),
          deliveryStatus: z.enum(['queued', 'sent', 'delivered', 'read', 'failed', 'received']),
          recipientExternalId: z.string().optional(),
          errorMessage: z.string().optional(),
          timestamp: z.string().optional(),
        })
      ),
    })

    const parsed = schema.safeParse(payload)
    if (!parsed.success) return []

    const fallbackTs = this.nowFn().toISOString()
    return parsed.data.statuses.map((item) => ({
      provider: item.provider,
      channelExternalAccountId: item.channelExternalAccountId,
      externalMessageId: item.externalMessageId,
      deliveryStatus: item.deliveryStatus,
      recipientExternalId: item.recipientExternalId,
      errorMessage: item.errorMessage,
      timestamp: item.timestamp ?? fallbackTs,
      rawPayload: { mock: true, status: item.deliveryStatus },
    }))
  }
}
