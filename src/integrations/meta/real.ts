import { z } from 'zod'
import { getServerEnv } from '../../lib/env'
import type { ChannelProvider, MessageDeliveryStatus, MessageType } from '../../modules/inbox/schema'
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
  type WhatsAppMediaMetadata,
} from './types'

const GRAPH_BASE_URL = 'https://graph.facebook.com'
const DEFAULT_TIMEOUT_MS = 10_000
const DEFAULT_MAX_RETRIES = 2
const DEFAULT_RETRY_DELAY_MS = 250
const SAFE_PATH_SEGMENT = /^[A-Za-z0-9._-]+$/

type FetchFn = typeof fetch

const sendApiResponseSchema = z.object({
  messages: z
    .array(
      z.object({
        id: z.string().min(1),
      })
    )
    .min(1),
})

const mediaMetadataResponseSchema = z.object({
  id: z.string().min(1),
  url: z.string().url(),
  mime_type: z.string().optional(),
  sha256: z.string().optional(),
  file_size: z.number().int().nonnegative().optional(),
})

const graphErrorResponseSchema = z.object({
  error: z
    .object({
      message: z.string().optional(),
      code: z.number().optional(),
    })
    .optional(),
})

const waWebhookMediaSchema = z.object({
  id: z.string().optional(),
  mime_type: z.string().optional(),
  caption: z.string().optional(),
  filename: z.string().optional(),
})

const waWebhookMessageSchema = z.object({
  from: z.string().min(1),
  id: z.string().min(1),
  timestamp: z.string().optional(),
  type: z.string().default('unknown'),
  text: z.object({ body: z.string() }).optional(),
  image: waWebhookMediaSchema.optional(),
  audio: waWebhookMediaSchema.optional(),
  video: waWebhookMediaSchema.optional(),
  document: waWebhookMediaSchema.optional(),
  interactive: z
    .object({
      button_reply: z.object({ title: z.string() }).optional(),
      list_reply: z.object({ title: z.string() }).optional(),
    })
    .optional(),
})

const waWebhookStatusSchema = z.object({
  id: z.string().min(1),
  status: z.enum(['sent', 'delivered', 'read', 'failed']),
  timestamp: z.string().optional(),
  recipient_id: z.string().optional(),
  errors: z
    .array(
      z.object({
        code: z.number().optional(),
        title: z.string().optional(),
        message: z.string().optional(),
      })
    )
    .optional(),
})

const waWebhookPayloadSchema = z.object({
  object: z.literal('whatsapp_business_account'),
  entry: z.array(
    z.object({
      id: z.string().optional(),
      changes: z.array(
        z.object({
          field: z.string().optional(),
          value: z.object({
            messaging_product: z.literal('whatsapp').optional(),
            metadata: z
              .object({
                display_phone_number: z.string().optional(),
                phone_number_id: z.string().min(1),
              })
              .optional(),
            contacts: z
              .array(
                z.object({
                  wa_id: z.string().min(1),
                  profile: z.object({ name: z.string().optional() }).optional(),
                })
              )
              .optional(),
            messages: z.array(waWebhookMessageSchema).optional(),
            statuses: z.array(waWebhookStatusSchema).optional(),
          }),
        })
      ),
    })
  ),
})

function unixSecondsToIso(rawTimestamp?: string): string {
  if (rawTimestamp && /^\d+$/.test(rawTimestamp)) {
    const ms = Number(rawTimestamp) * 1000
    if (Number.isFinite(ms)) return new Date(ms).toISOString()
  }
  return new Date().toISOString()
}

function normalizeMessageType(rawType: string): MessageType {
  switch (rawType) {
    case 'text':
    case 'image':
    case 'audio':
    case 'video':
    case 'document':
    case 'template':
    case 'interactive':
      return rawType
    default:
      return 'unknown'
  }
}

function buildWhatsAppSendPayload(input: SendMessageRequest): Record<string, unknown> {
  const isTemplate = Boolean(input.templateName) || input.messageType === 'template'
  if (isTemplate) {
    if (!input.templateName?.trim()) {
      throw new Error('Template messages require templateName.')
    }
    const template: Record<string, unknown> = {
      name: input.templateName.trim(),
      language: { code: input.templateLanguage ?? 'en_US' },
    }
    if (input.templateVariables && input.templateVariables.length > 0) {
      template.components = [
        {
          type: 'body',
          parameters: input.templateVariables.map((value) => ({
            type: 'text',
            text: value,
          })),
        },
      ]
    }
    return {
      messaging_product: 'whatsapp',
      recipient_type: 'individual',
      to: input.externalRecipientId,
      type: 'template',
      template,
    }
  }

  if (input.messageType === 'text') {
    if (!input.body?.trim()) {
      throw new Error('Text messages require a non-empty body.')
    }
    return {
      messaging_product: 'whatsapp',
      recipient_type: 'individual',
      to: input.externalRecipientId,
      type: 'text',
      text: {
        preview_url: true,
        body: input.body,
      },
    }
  }

  if (
    input.messageType === 'image' ||
    input.messageType === 'document' ||
    input.messageType === 'audio' ||
    input.messageType === 'video'
  ) {
    const mediaPayload: Record<string, unknown> = {}
    if (input.mediaId?.trim()) {
      mediaPayload.id = input.mediaId.trim()
    } else if (input.mediaUrl?.trim()) {
      mediaPayload.link = input.mediaUrl.trim()
    } else {
      throw new Error(`WhatsApp ${input.messageType} message requires mediaId or mediaUrl.`)
    }
    if (input.body?.trim() && input.messageType !== 'audio') {
      mediaPayload.caption = input.body.trim()
    }
    return {
      messaging_product: 'whatsapp',
      recipient_type: 'individual',
      to: input.externalRecipientId,
      type: input.messageType,
      [input.messageType]: mediaPayload,
    }
  }

  throw new Error(`Unsupported WhatsApp outbound messageType: ${input.messageType}`)
}

function assertSafePathSegment(value: string, label: string): string {
  const trimmed = value.trim()
  if (!trimmed || !SAFE_PATH_SEGMENT.test(trimmed)) {
    throw new Error(`Invalid Meta ${label}.`)
  }
  return trimmed
}

function sleep(ms: number): Promise<void> {
  if (ms <= 0) return Promise.resolve()
  return new Promise((resolve) => setTimeout(resolve, ms))
}

export interface RealMessagingProviderOptions {
  graphVersion?: string
  accessToken?: string
  phoneNumberId?: string
  fetchFn?: FetchFn
  timeoutMs?: number
  maxRetries?: number
  retryDelayMs?: number
}

/**
 * Live Meta Graph API messaging provider.
 * WhatsApp Cloud API send/webhook/media metadata are wired for `META_GRAPH_VERSION`.
 * Messenger and Instagram DM calls remain deferred to P4-5.
 */
export class RealMessagingProvider implements MessagingProvider {
  readonly mode = 'dev_live' as const
  readonly devMode = true
  readonly graphVersion: string
  private readonly accessToken?: string
  private readonly defaultPhoneNumberId?: string
  private readonly fetchFn: FetchFn
  private readonly timeoutMs: number
  private readonly maxRetries: number
  private readonly retryDelayMs: number

  constructor(options: RealMessagingProviderOptions = {}) {
    const env = getServerEnv()
    this.graphVersion = options.graphVersion ?? env.META_GRAPH_VERSION
    this.accessToken = options.accessToken ?? env.WHATSAPP_ACCESS_TOKEN
    this.defaultPhoneNumberId = options.phoneNumberId ?? env.WHATSAPP_PHONE_NUMBER_ID
    this.fetchFn = options.fetchFn ?? ((input, init) => fetch(input, init))
    this.timeoutMs = options.timeoutMs ?? DEFAULT_TIMEOUT_MS
    this.maxRetries = options.maxRetries ?? DEFAULT_MAX_RETRIES
    this.retryDelayMs = options.retryDelayMs ?? DEFAULT_RETRY_DELAY_MS
  }

  private notImplementedError(providerOrAction: string): Error {
    return new Error(
      `Meta live messaging (${providerOrAction}) for Graph API ${this.graphVersion} is not wired yet. ` +
        `Keep USE_MOCK_PROVIDERS=true until P4-5 (Messenger & Instagram) is completed.`
    )
  }

  private requireAccessToken(): string {
    const token = this.accessToken?.trim()
    if (!token) {
      throw new Error('Missing WHATSAPP_ACCESS_TOKEN for live WhatsApp Cloud API calls.')
    }
    return token
  }

  private async fetchWithRetry(url: string, init: RequestInit): Promise<Response> {
    let lastError: Error | null = null

    for (let attempt = 0; attempt <= this.maxRetries; attempt += 1) {
      try {
        const res = await this.fetchFn(url, {
          ...init,
          signal: AbortSignal.timeout(this.timeoutMs),
        })

        const retryable = res.status === 429 || res.status >= 500
        if (!retryable || attempt === this.maxRetries) {
          return res
        }

        await sleep(this.retryDelayMs * Math.pow(2, attempt))
      } catch (err) {
        lastError = err instanceof Error ? err : new Error('Meta Graph API request failed')
        if (attempt === this.maxRetries) {
          throw lastError
        }
        await sleep(this.retryDelayMs * Math.pow(2, attempt))
      }
    }

    throw lastError ?? new Error('Meta Graph API request failed after retries')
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
    if (input.provider !== 'whatsapp') {
      throw this.notImplementedError(`sendMessage:${input.provider}`)
    }

    // Enforce the 24-hour WhatsApp window before any credential check or network request.
    assertMessagingWindow(input)

    const token = this.requireAccessToken()
    const phoneNumberId = assertSafePathSegment(
      input.channelExternalAccountId || this.defaultPhoneNumberId || '',
      'phone_number_id'
    )
    const body = buildWhatsAppSendPayload(input)
    const endpoint = `${GRAPH_BASE_URL}/${this.graphVersion}/${phoneNumberId}/messages`

    const res = await this.fetchWithRetry(endpoint, {
      method: 'POST',
      headers: {
        authorization: `Bearer ${token}`,
        'content-type': 'application/json',
      },
      body: JSON.stringify(body),
    })

    const json: unknown = await res.json().catch(() => null)
    if (!res.ok) {
      const errParsed = graphErrorResponseSchema.safeParse(json)
      const detail = errParsed.success ? errParsed.data.error?.message : undefined
      throw new Error(
        `WhatsApp Cloud API send failed (${res.status})${detail ? `: ${detail}` : ''}`
      )
    }

    const parsed = sendApiResponseSchema.safeParse(json)
    if (!parsed.success) {
      throw new Error('WhatsApp Cloud API response did not include messages[0].id.')
    }

    const usedTemplate = Boolean(input.templateName) || input.messageType === 'template'
    return {
      externalMessageId: parsed.data.messages[0].id,
      provider: 'whatsapp',
      deliveryStatus: 'sent',
      sentAt: new Date().toISOString(),
      isMock: false,
      devMode: true,
      usedTemplate,
    }
  }

  async getMediaMetadata(
    mediaId: string,
    phoneNumberId?: string
  ): Promise<WhatsAppMediaMetadata> {
    const token = this.requireAccessToken()
    const safeMediaId = assertSafePathSegment(mediaId, 'media_id')
    const url = new URL(`${GRAPH_BASE_URL}/${this.graphVersion}/${safeMediaId}`)
    if (phoneNumberId?.trim()) {
      url.searchParams.set(
        'phone_number_id',
        assertSafePathSegment(phoneNumberId, 'phone_number_id')
      )
    }

    const res = await this.fetchWithRetry(url.toString(), {
      method: 'GET',
      headers: {
        authorization: `Bearer ${token}`,
      },
    })

    const json: unknown = await res.json().catch(() => null)
    if (!res.ok) {
      const errParsed = graphErrorResponseSchema.safeParse(json)
      const detail = errParsed.success ? errParsed.data.error?.message : undefined
      throw new Error(
        `WhatsApp media lookup failed (${res.status})${detail ? `: ${detail}` : ''}`
      )
    }

    const parsed = mediaMetadataResponseSchema.safeParse(json)
    if (!parsed.success) {
      throw new Error('WhatsApp media metadata response was invalid.')
    }

    return {
      id: parsed.data.id,
      url: parsed.data.url,
      mimeType: parsed.data.mime_type,
      sha256: parsed.data.sha256,
      fileSize: parsed.data.file_size,
    }
  }

  parseWebhookPayload(payload: unknown): NormalizedInboundMessage[] {
    const parsed = waWebhookPayloadSchema.safeParse(payload)
    if (!parsed.success) return []

    const messages: NormalizedInboundMessage[] = []
    for (const entry of parsed.data.entry) {
      for (const change of entry.changes) {
        const value = change.value
        const phoneNumberId = value.metadata?.phone_number_id
        if (!phoneNumberId || !value.messages?.length) continue

        const contactNames = new Map<string, string>()
        for (const contact of value.contacts ?? []) {
          if (contact.profile?.name) {
            contactNames.set(contact.wa_id, contact.profile.name)
          }
        }

        for (const msg of value.messages) {
          const messageType = normalizeMessageType(msg.type)
          const media = msg.image ?? msg.audio ?? msg.video ?? msg.document
          const body =
            msg.text?.body ??
            media?.caption ??
            msg.interactive?.button_reply?.title ??
            msg.interactive?.list_reply?.title ??
            media?.filename

          messages.push({
            provider: 'whatsapp',
            channelExternalAccountId: phoneNumberId,
            externalMessageId: msg.id,
            senderExternalId: msg.from,
            senderName: contactNames.get(msg.from),
            messageType,
            body,
            mediaId: media?.id,
            mediaMimeType: media?.mime_type,
            sentAt: unixSecondsToIso(msg.timestamp),
            // Store minimal sanitized metadata rather than dumping raw personal payload blobs.
            rawPayload: {
              type: msg.type,
              timestamp: msg.timestamp ?? null,
              mediaId: media?.id ?? null,
            },
          })
        }
      }
    }

    return messages
  }

  parseWebhookStatuses(payload: unknown): NormalizedMessageStatus[] {
    const parsed = waWebhookPayloadSchema.safeParse(payload)
    if (!parsed.success) return []

    const statuses: NormalizedMessageStatus[] = []
    for (const entry of parsed.data.entry) {
      for (const change of entry.changes) {
        const value = change.value
        const phoneNumberId = value.metadata?.phone_number_id
        if (!phoneNumberId || !value.statuses?.length) continue

        for (const statusItem of value.statuses) {
          const firstError = statusItem.errors?.[0]
          const errorMessage = firstError?.title ?? firstError?.message
          const deliveryStatus: MessageDeliveryStatus = statusItem.status

          statuses.push({
            provider: 'whatsapp',
            channelExternalAccountId: phoneNumberId,
            externalMessageId: statusItem.id,
            deliveryStatus,
            recipientExternalId: statusItem.recipient_id,
            errorMessage,
            timestamp: unixSecondsToIso(statusItem.timestamp),
            rawPayload: {
              status: statusItem.status,
              timestamp: statusItem.timestamp ?? null,
              errorCode: firstError?.code ?? null,
            },
          })
        }
      }
    }

    return statuses
  }
}
