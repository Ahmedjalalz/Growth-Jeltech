import type { SupabaseClient } from '@supabase/supabase-js'
import { z } from 'zod'
import {
  assertMessagingWindow,
  type MessagingProvider,
  type MessageTemplate,
  type SendMessageResult,
} from '../../integrations/meta'
import {
  CHANNEL_PUBLIC_COLUMNS,
  type Channel,
  type ChannelProvider,
  type Conversation,
  type Message,
  type MessageDeliveryStatus,
  MESSAGE_TYPES,
} from './schema'

const DELIVERY_RANK: Record<MessageDeliveryStatus, number> = {
  queued: 0,
  sent: 1,
  delivered: 2,
  read: 3,
  failed: 4,
  received: 5,
}

const httpUrlSchema = z
  .string()
  .url()
  .refine((url) => /^https?:\/\//i.test(url), 'URL must use http or https')

export const sendReplyInputSchema = z.object({
  message_type: z.enum(MESSAGE_TYPES).default('text'),
  body: z.string().trim().max(4096).optional(),
  media_url: httpUrlSchema.optional(),
  media_mime_type: z.string().trim().min(1).max(120).optional(),
  media_id: z.string().trim().min(1).max(200).optional(),
  template_name: z.string().trim().min(1).max(160).optional(),
  template_language: z.string().trim().min(2).max(20).optional(),
  template_variables: z.array(z.string().max(500)).max(20).optional(),
})

export type SendReplyInput = z.infer<typeof sendReplyInputSchema>

export interface WebhookProcessSummary {
  receivedMessages: number
  insertedMessages: number
  duplicateMessages: number
  statusUpdates: number
  ignoredEvents: number
}

export class InboxNotFoundError extends Error {
  constructor(message: string) {
    super(message)
    this.name = 'InboxNotFoundError'
  }
}

export class InboxValidationError extends Error {
  constructor(message: string) {
    super(message)
    this.name = 'InboxValidationError'
  }
}

function buildSnippet(
  messageType: string,
  body?: string | null,
  templateName?: string | null
): string {
  const trimmed = body?.trim()
  if (trimmed) return trimmed.slice(0, 160)
  if (templateName) return `[Template: ${templateName}]`
  return `[${messageType}]`
}

function isUniqueViolation(error: { code?: string } | null | undefined): boolean {
  return error?.code === '23505'
}

function isLaterTimestamp(candidateIso: string, existingIso: string | null): boolean {
  if (!existingIso) return true
  const candidate = Date.parse(candidateIso)
  const existing = Date.parse(existingIso)
  if (!Number.isFinite(candidate)) return false
  if (!Number.isFinite(existing)) return true
  return candidate >= existing
}

function shouldAdvanceDeliveryStatus(
  current: MessageDeliveryStatus,
  next: MessageDeliveryStatus
): boolean {
  if (current === next) return false
  if (next === 'failed' && current !== 'read') return true
  return DELIVERY_RANK[next] > DELIVERY_RANK[current]
}

interface ChannelLookupRow {
  id: string
  org_id: string
  provider: ChannelProvider
  external_account_id: string
}

interface ContactLookupRow {
  id: string
  whatsapp_id: string | null
  phone: string | null
  instagram_id: string | null
  messenger_id: string | null
}

async function findChannelByExternalAccount(
  adminSupabase: SupabaseClient,
  provider: ChannelProvider,
  externalAccountId: string
): Promise<ChannelLookupRow | null> {
  const { data, error } = await adminSupabase
    .from('channels')
    .select('id, org_id, provider, external_account_id')
    .eq('provider', provider)
    .eq('external_account_id', externalAccountId)
    .maybeSingle()

  if (error) throw new Error(`Failed to look up channel: ${error.message}`)
  return (data as ChannelLookupRow | null) ?? null
}

async function findOrCreateWhatsAppContact(
  adminSupabase: SupabaseClient,
  orgId: string,
  whatsappId: string,
  name?: string
): Promise<string> {
  const { data: existing, error: selectErr } = await adminSupabase
    .from('contacts')
    .select('id')
    .eq('org_id', orgId)
    .eq('whatsapp_id', whatsappId)
    .maybeSingle()

  if (selectErr) throw new Error(`Failed to look up contact: ${selectErr.message}`)
  if (existing?.id) return existing.id as string

  const { data: inserted, error: insertErr } = await adminSupabase
    .from('contacts')
    .insert({
      org_id: orgId,
      whatsapp_id: whatsappId,
      phone: whatsappId,
      name: name?.trim() || whatsappId,
      tags: [],
      metadata: { source: 'whatsapp_webhook' },
    })
    .select('id')
    .single()

  if (!insertErr && inserted?.id) {
    return inserted.id as string
  }

  // Handle concurrent webhook delivery hitting unique (org_id, whatsapp_id).
  if (isUniqueViolation(insertErr)) {
    const { data: retry, error: retryErr } = await adminSupabase
      .from('contacts')
      .select('id')
      .eq('org_id', orgId)
      .eq('whatsapp_id', whatsappId)
      .single()
    if (retryErr || !retry?.id) {
      throw new Error(`Failed to reload contact after conflict: ${retryErr?.message ?? 'missing'}`)
    }
    return retry.id as string
  }

  throw new Error(`Failed to create contact: ${insertErr?.message ?? 'unknown error'}`)
}

async function upsertInboundConversation(
  adminSupabase: SupabaseClient,
  params: {
    orgId: string
    channelId: string
    contactId: string
    provider: ChannelProvider
    snippet: string
    sentAt: string
  }
): Promise<string> {
  const { data: existing, error: selectErr } = await adminSupabase
    .from('conversations')
    .select('id, unread_count, last_message_at, last_inbound_at')
    .eq('org_id', params.orgId)
    .eq('channel_id', params.channelId)
    .eq('contact_id', params.contactId)
    .maybeSingle()

  if (selectErr) throw new Error(`Failed to look up conversation: ${selectErr.message}`)

  if (existing?.id) {
    const patch: Record<string, unknown> = {
      status: 'open',
      unread_count: (typeof existing.unread_count === 'number' ? existing.unread_count : 0) + 1,
    }
    if (isLaterTimestamp(params.sentAt, existing.last_message_at as string | null)) {
      patch.last_message_snippet = params.snippet
      patch.last_message_at = params.sentAt
    }
    if (isLaterTimestamp(params.sentAt, existing.last_inbound_at as string | null)) {
      patch.last_inbound_at = params.sentAt
    }

    const { error: updateErr } = await adminSupabase
      .from('conversations')
      .update(patch)
      .eq('id', existing.id as string)
      .eq('org_id', params.orgId)

    if (updateErr) throw new Error(`Failed to update conversation: ${updateErr.message}`)
    return existing.id as string
  }

  const { data: inserted, error: insertErr } = await adminSupabase
    .from('conversations')
    .insert({
      org_id: params.orgId,
      channel_id: params.channelId,
      contact_id: params.contactId,
      provider: params.provider,
      status: 'open',
      unread_count: 1,
      tags: [],
      last_message_snippet: params.snippet,
      last_message_at: params.sentAt,
      last_inbound_at: params.sentAt,
      metadata: {},
    })
    .select('id')
    .single()

  if (!insertErr && inserted?.id) {
    return inserted.id as string
  }

  if (isUniqueViolation(insertErr)) {
    const { data: retry, error: retryErr } = await adminSupabase
      .from('conversations')
      .select('id')
      .eq('org_id', params.orgId)
      .eq('channel_id', params.channelId)
      .eq('contact_id', params.contactId)
      .single()
    if (retryErr || !retry?.id) {
      throw new Error(
        `Failed to reload conversation after conflict: ${retryErr?.message ?? 'missing'}`
      )
    }
    return retry.id as string
  }

  throw new Error(`Failed to create conversation: ${insertErr?.message ?? 'unknown error'}`)
}

/**
 * Processes verified Meta WhatsApp webhook events (`messages` and `statuses`) idempotently.
 * Must only be called with a server-side admin client AFTER `X-Hub-Signature-256` verification.
 * Note: Meta media download URLs expire in 5 minutes, so inbound media persists `mediaId` in
 * `raw_payload` for on-demand lookup/archival rather than storing expiring URLs.
 */
export async function processWhatsAppWebhookEvents(
  adminSupabase: SupabaseClient,
  payload: unknown,
  provider: MessagingProvider
): Promise<WebhookProcessSummary> {
  const inboundMessages = provider.parseWebhookPayload(payload)
  const statusEvents = provider.parseWebhookStatuses?.(payload) ?? []

  const summary: WebhookProcessSummary = {
    receivedMessages: inboundMessages.length,
    insertedMessages: 0,
    duplicateMessages: 0,
    statusUpdates: 0,
    ignoredEvents: 0,
  }

  for (const msg of inboundMessages) {
    const channel = await findChannelByExternalAccount(
      adminSupabase,
      msg.provider,
      msg.channelExternalAccountId
    )
    if (!channel) {
      summary.ignoredEvents += 1
      continue
    }

    const { data: dupCheck, error: dupErr } = await adminSupabase
      .from('messages')
      .select('id')
      .eq('org_id', channel.org_id)
      .eq('external_message_id', msg.externalMessageId)
      .maybeSingle()

    if (dupErr) throw new Error(`Failed to check message deduplication: ${dupErr.message}`)
    if (dupCheck?.id) {
      summary.duplicateMessages += 1
      continue
    }

    const contactId = await findOrCreateWhatsAppContact(
      adminSupabase,
      channel.org_id,
      msg.senderExternalId,
      msg.senderName
    )
    const snippet = buildSnippet(msg.messageType, msg.body)
    const conversationId = await upsertInboundConversation(adminSupabase, {
      orgId: channel.org_id,
      channelId: channel.id,
      contactId,
      provider: msg.provider,
      snippet,
      sentAt: msg.sentAt,
    })

    const { error: msgInsertErr } = await adminSupabase.from('messages').insert({
      org_id: channel.org_id,
      conversation_id: conversationId,
      channel_id: channel.id,
      direction: 'inbound',
      sender_type: 'contact',
      external_message_id: msg.externalMessageId,
      message_type: msg.messageType,
      body: msg.body ?? null,
      media_url: msg.mediaUrl ?? null,
      media_mime_type: msg.mediaMimeType ?? null,
      delivery_status: 'received',
      raw_payload: msg.rawPayload,
      sent_at: msg.sentAt,
    })

    if (msgInsertErr) {
      if (isUniqueViolation(msgInsertErr)) {
        summary.duplicateMessages += 1
        continue
      }
      throw new Error(`Failed to persist inbound message: ${msgInsertErr.message}`)
    }

    summary.insertedMessages += 1
  }

  for (const statusEvent of statusEvents) {
    const channel = await findChannelByExternalAccount(
      adminSupabase,
      statusEvent.provider,
      statusEvent.channelExternalAccountId
    )
    if (!channel) {
      summary.ignoredEvents += 1
      continue
    }

    const { data: existingMsg, error: findErr } = await adminSupabase
      .from('messages')
      .select('id, delivery_status')
      .eq('org_id', channel.org_id)
      .eq('external_message_id', statusEvent.externalMessageId)
      .maybeSingle()

    if (findErr) throw new Error(`Failed to find message for status update: ${findErr.message}`)
    if (!existingMsg?.id) {
      summary.ignoredEvents += 1
      continue
    }

    const currentStatus = existingMsg.delivery_status as MessageDeliveryStatus
    if (!shouldAdvanceDeliveryStatus(currentStatus, statusEvent.deliveryStatus)) {
      continue
    }

    const { error: updateErr } = await adminSupabase
      .from('messages')
      .update({
        delivery_status: statusEvent.deliveryStatus,
        error_message:
          statusEvent.deliveryStatus === 'failed' ? (statusEvent.errorMessage ?? 'Delivery failed') : null,
      })
      .eq('id', existingMsg.id as string)
      .eq('org_id', channel.org_id)

    if (updateErr) throw new Error(`Failed to update message status: ${updateErr.message}`)
    summary.statusUpdates += 1
  }

  return summary
}

/**
 * Sends an outbound reply inside an authenticated org conversation.
 * Enforces the WhatsApp 24-hour customer service window in the service layer before calling Meta.
 */
export async function sendConversationReply(
  supabase: SupabaseClient,
  orgId: string,
  userId: string,
  conversationId: string,
  input: SendReplyInput,
  provider: MessagingProvider
): Promise<{ message: Message; result: SendMessageResult }> {
  const { data: convData, error: convErr } = await supabase
    .from('conversations')
    .select(
      'id, org_id, channel_id, contact_id, provider, status, assigned_to, unread_count, tags, last_message_snippet, last_message_at, last_inbound_at, ai_draft_reply, metadata, created_at, updated_at'
    )
    .eq('id', conversationId)
    .eq('org_id', orgId)
    .maybeSingle()

  if (convErr) throw new Error(`Failed to load conversation: ${convErr.message}`)
  if (!convData) throw new InboxNotFoundError('Conversation not found.')
  const conversation = convData as Conversation

  const { data: channelData, error: chErr } = await supabase
    .from('channels')
    .select(CHANNEL_PUBLIC_COLUMNS)
    .eq('id', conversation.channel_id)
    .eq('org_id', orgId)
    .maybeSingle()

  if (chErr) throw new Error(`Failed to load channel: ${chErr.message}`)
  if (!channelData) throw new InboxNotFoundError('Channel not found.')
  const channel = channelData as Channel

  const { data: contactData, error: ctErr } = await supabase
    .from('contacts')
    .select('id, whatsapp_id, phone, instagram_id, messenger_id')
    .eq('id', conversation.contact_id)
    .eq('org_id', orgId)
    .maybeSingle()

  if (ctErr) throw new Error(`Failed to load contact: ${ctErr.message}`)
  if (!contactData) throw new InboxNotFoundError('Contact not found.')
  const contact = contactData as ContactLookupRow

  const isTemplate = Boolean(input.template_name) || input.message_type === 'template'
  if (isTemplate && !input.template_name?.trim()) {
    throw new InboxValidationError('Template messages require template_name.')
  }
  if (!isTemplate && input.message_type === 'text' && !input.body?.trim()) {
    throw new InboxValidationError('Text messages require a non-empty body.')
  }

  // Enforce the 24-hour WhatsApp window in the service layer for both mock and live providers.
  assertMessagingWindow({
    provider: channel.provider,
    lastInboundAt: conversation.last_inbound_at,
    templateName: input.template_name,
    messageType: isTemplate ? 'template' : input.message_type,
  })

  const externalRecipientId =
    channel.provider === 'whatsapp'
      ? (contact.whatsapp_id ?? contact.phone)
      : channel.provider === 'instagram'
        ? contact.instagram_id
        : contact.messenger_id

  if (!externalRecipientId) {
    throw new InboxValidationError(
      `Contact is missing an external identifier for ${channel.provider}.`
    )
  }

  const sendResult = await provider.sendMessage({
    provider: channel.provider,
    channelExternalAccountId: channel.external_account_id,
    externalRecipientId,
    messageType: isTemplate ? 'template' : input.message_type,
    body: input.body,
    mediaUrl: input.media_url,
    mediaMimeType: input.media_mime_type,
    mediaId: input.media_id,
    templateName: input.template_name,
    templateLanguage: input.template_language,
    templateVariables: input.template_variables,
    lastInboundAt: conversation.last_inbound_at,
  })

  const snippet = buildSnippet(
    isTemplate ? 'template' : input.message_type,
    input.body,
    input.template_name
  )

  const { data: messageData, error: msgErr } = await supabase
    .from('messages')
    .insert({
      org_id: orgId,
      conversation_id: conversation.id,
      channel_id: channel.id,
      direction: 'outbound',
      sender_type: isTemplate ? 'template' : 'agent',
      sender_user_id: userId,
      external_message_id: sendResult.externalMessageId,
      message_type: isTemplate ? 'template' : input.message_type,
      body: input.body ?? null,
      media_url: input.media_url ?? null,
      media_mime_type: input.media_mime_type ?? null,
      template_name: input.template_name ?? null,
      delivery_status: sendResult.deliveryStatus,
      raw_payload: {
        isMock: sendResult.isMock,
        usedTemplate: sendResult.usedTemplate,
      },
      sent_at: sendResult.sentAt,
    })
    .select(
      'id, org_id, conversation_id, channel_id, direction, sender_type, sender_user_id, external_message_id, message_type, body, media_url, media_mime_type, template_name, delivery_status, error_message, raw_payload, sent_at, created_at, updated_at'
    )
    .single()

  if (msgErr || !messageData) {
    throw new Error(`Message was sent to provider but failed to save: ${msgErr?.message ?? 'missing'}`)
  }

  await supabase
    .from('conversations')
    .update({
      last_message_snippet: snippet,
      last_message_at: sendResult.sentAt,
    })
    .eq('id', conversation.id)
    .eq('org_id', orgId)

  return {
    message: messageData as Message,
    result: sendResult,
  }
}

export async function listApprovedTemplates(
  provider: MessagingProvider,
  channelProvider: ChannelProvider
): Promise<MessageTemplate[]> {
  return provider.listTemplates(channelProvider)
}
