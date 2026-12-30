import { createHash } from 'node:crypto'
import type { SupabaseClient } from '@supabase/supabase-js'
import { z } from 'zod'
import { generateStructured, type AiProvider } from '../../lib/ai'
import {
  assertMessagingWindow,
  isWithinMessagingWindow,
  type MessagingProvider,
  type MessageTemplate,
  type SendMessageResult,
} from '../../integrations/meta'
import {
  buildContactTimeline,
  normalizeEmail,
  resolveSubmissionMatchReason,
  type TimelineEvent,
  type TimelineSubmissionItem,
} from './timeline'
import {
  buildMockReplyDraftAndScore,
  buildReplyDraftAndScorePrompt,
  INBOX_REPLY_ASSIST_PROMPT_ID,
  INBOX_REPLY_ASSIST_SYSTEM_INSTRUCTION,
  redactPii,
} from './prompts'
import {
  aiReplyDraftOutputSchema,
  type AiReplyDraftOutput,
  CHANNEL_PUBLIC_COLUMNS,
  type Channel,
  type ChannelProvider,
  type Contact,
  type Conversation,
  type ConversationStatus,
  type Message,
  type MessageDeliveryStatus,
  MESSAGE_TYPES,
  updateConversationInputSchema,
  type UpdateConversationInput,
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

async function findOrCreateContactByProvider(
  adminSupabase: SupabaseClient,
  orgId: string,
  provider: ChannelProvider,
  externalId: string,
  name?: string
): Promise<string> {
  const idColumn =
    provider === 'whatsapp'
      ? 'whatsapp_id'
      : provider === 'instagram'
        ? 'instagram_id'
        : 'messenger_id'

  const { data: existing, error: selectErr } = await adminSupabase
    .from('contacts')
    .select('id')
    .eq('org_id', orgId)
    .eq(idColumn, externalId)
    .maybeSingle()

  if (selectErr) throw new Error(`Failed to look up contact: ${selectErr.message}`)
  if (existing?.id) return existing.id as string

  const insertRow: Record<string, unknown> = {
    org_id: orgId,
    [idColumn]: externalId,
    ...(provider === 'whatsapp' ? { phone: externalId } : {}),
    name: name?.trim() || externalId,
    tags: [],
    metadata: { source: `${provider}_webhook` },
  }

  const { data: inserted, error: insertErr } = await adminSupabase
    .from('contacts')
    .insert(insertRow)
    .select('id')
    .single()

  if (!insertErr && inserted?.id) {
    return inserted.id as string
  }

  // Handle concurrent webhook delivery hitting unique (org_id, <provider>_id).
  if (isUniqueViolation(insertErr)) {
    const { data: retry, error: retryErr } = await adminSupabase
      .from('contacts')
      .select('id')
      .eq('org_id', orgId)
      .eq(idColumn, externalId)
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
 * Processes verified Meta webhook events (`whatsapp_business_account`, `page`, `instagram`)
 * idempotently. Must only be called with a server-side admin client AFTER `X-Hub-Signature-256`
 * verification.
 */
export async function processMetaWebhookEvents(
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

    const contactId = await findOrCreateContactByProvider(
      adminSupabase,
      channel.org_id,
      msg.provider,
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

export interface ConversationAiAssistOptions {
  force?: boolean
  aiProvider?: AiProvider
}

export interface ConversationAiAssistResult {
  draft: AiReplyDraftOutput
  cached: boolean
  conversation: Conversation
  contact: Contact
}

const cachedAiAssistSchema = z.object({
  inputHash: z.string(),
  draft: aiReplyDraftOutputSchema,
  generatedAt: z.string(),
})

function computeAssistInputHash(input: {
  provider: ChannelProvider
  windowOpen: boolean
  existingTags: string[]
  messages: Array<{ direction: string; body: string | null; messageType: string; sentAt: string }>
}): string {
  const normalized = {
    promptId: INBOX_REPLY_ASSIST_PROMPT_ID,
    provider: input.provider,
    windowOpen: input.windowOpen,
    existingTags: [...input.existingTags].sort(),
    messages: input.messages.slice(-12).map((m) => ({
      direction: m.direction,
      type: m.messageType,
      text: redactPii(m.body?.trim() ?? ''),
      sentAt: m.sentAt,
    })),
  }
  return createHash('sha256').update(JSON.stringify(normalized)).digest('hex')
}

/**
 * Generates a suggest-only AI reply draft and estimated lead score for a conversation.
 * Redacts PII before calling `generateStructured`, caches by input hash in `conversations.metadata`,
 * and NEVER sends or inserts an outbound message.
 */
export async function generateConversationAiAssist(
  supabase: SupabaseClient,
  orgId: string,
  conversationId: string,
  options: ConversationAiAssistOptions = {}
): Promise<ConversationAiAssistResult> {
  const thread = await getConversationThread(supabase, orgId, conversationId)
  if (!thread) throw new InboxNotFoundError('Conversation not found.')

  const windowOpen =
    thread.conversation.provider !== 'whatsapp' ||
    isWithinMessagingWindow(thread.conversation.last_inbound_at)

  const promptInput = {
    provider: thread.conversation.provider,
    windowOpen,
    existingTags: normalizeTags([...thread.contact.tags, ...thread.conversation.tags]),
    messages: thread.messages.map((m) => ({
      direction: m.direction,
      body: m.body,
      messageType: m.message_type,
      sentAt: m.sent_at,
    })),
  }

  const inputHash = computeAssistInputHash(promptInput)
  const existingMeta =
    thread.conversation.metadata && typeof thread.conversation.metadata === 'object'
      ? (thread.conversation.metadata as Record<string, unknown>)
      : {}

  if (!options.force && existingMeta.ai_assist) {
    const cachedParsed = cachedAiAssistSchema.safeParse(existingMeta.ai_assist)
    if (cachedParsed.success && cachedParsed.data.inputHash === inputHash) {
      return {
        draft: cachedParsed.data.draft,
        cached: true,
        conversation: thread.conversation,
        contact: thread.contact,
      }
    }
  }

  const prompt = buildReplyDraftAndScorePrompt(promptInput)
  const mockResponse = buildMockReplyDraftAndScore(promptInput)

  const draft = await generateStructured(aiReplyDraftOutputSchema, prompt, {
    orgId,
    promptId: INBOX_REPLY_ASSIST_PROMPT_ID,
    systemInstruction: INBOX_REPLY_ASSIST_SYSTEM_INSTRUCTION,
    mockResponse,
    provider: options.aiProvider,
  })

  const generatedAt = new Date().toISOString()
  const nextMetadata: Record<string, unknown> = {
    ...existingMeta,
    ai_assist: {
      inputHash,
      draft,
      generatedAt,
    },
  }

  const { data: updatedConv, error: convErr } = await supabase
    .from('conversations')
    .update({
      ai_draft_reply: draft.draftReply,
      metadata: nextMetadata,
    })
    .eq('id', conversationId)
    .eq('org_id', orgId)
    .select(CONVERSATION_COLUMNS)
    .single()

  if (convErr || !updatedConv) {
    throw new Error(`Failed to save AI draft reply: ${convErr?.message ?? 'missing'}`)
  }

  const { data: updatedCt, error: ctErr } = await supabase
    .from('contacts')
    .update({ lead_score: draft.leadScore })
    .eq('id', thread.contact.id)
    .eq('org_id', orgId)
    .select(CONTACT_COLUMNS)
    .single()

  if (ctErr || !updatedCt) {
    throw new Error(`Failed to save estimated lead score: ${ctErr?.message ?? 'missing'}`)
  }

  return {
    draft,
    cached: false,
    conversation: updatedConv as Conversation,
    contact: updatedCt as Contact,
  }
}

/** Backwards-compatible alias for `processMetaWebhookEvents`. */
export const processWhatsAppWebhookEvents = processMetaWebhookEvents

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

export interface ConversationListFilters {
  provider?: ChannelProvider
  status?: ConversationStatus
  assignedTo?: string | 'unassigned'
  tag?: string
  search?: string
}

export interface InboxConversationSummary {
  conversation: Conversation
  contact: Contact
  channel: Channel
}

export interface InboxThread {
  conversation: Conversation
  contact: Contact
  channel: Channel
  messages: Message[]
}

export interface OrgMemberOption {
  userId: string
  role: 'owner' | 'admin' | 'member'
}

export interface SeedInboxSummary {
  channelsCreated: number
  contactsCreated: number
  conversationsCreated: number
  messagesCreated: number
}

const CONVERSATION_COLUMNS =
  'id, org_id, channel_id, contact_id, provider, status, assigned_to, unread_count, tags, last_message_snippet, last_message_at, last_inbound_at, ai_draft_reply, metadata, created_at, updated_at' as const
const CONTACT_COLUMNS =
  'id, org_id, name, email, phone, whatsapp_id, instagram_id, messenger_id, handle, tags, lead_score, metadata, created_at, updated_at' as const
const MESSAGE_COLUMNS =
  'id, org_id, conversation_id, channel_id, direction, sender_type, sender_user_id, external_message_id, message_type, body, media_url, media_mime_type, template_name, delivery_status, error_message, raw_payload, sent_at, created_at, updated_at' as const

export function normalizeTags(tags: string[]): string[] {
  const seen = new Set<string>()
  const result: string[] = []
  for (const raw of tags) {
    const clean = raw.trim().slice(0, 50)
    if (!clean) continue
    const key = clean.toLowerCase()
    if (seen.has(key)) continue
    seen.add(key)
    result.push(clean)
    if (result.length >= 25) break
  }
  return result
}

function matchesSearch(item: InboxConversationSummary, query: string): boolean {
  const q = query.trim().toLowerCase()
  if (!q) return true

  const haystack = [
    item.contact.name,
    item.contact.email,
    item.contact.phone,
    item.contact.handle,
    item.contact.whatsapp_id,
    item.contact.instagram_id,
    item.contact.messenger_id,
    item.conversation.last_message_snippet,
    item.channel.display_name,
    ...item.conversation.tags,
    ...item.contact.tags,
  ]
    .filter((v): v is string => typeof v === 'string' && v.length > 0)
    .join(' ')
    .toLowerCase()

  return haystack.includes(q)
}

/**
 * Lists org conversations joined with contact and non-secret channel metadata.
 * Explicit queries ensure `channels.access_token_encrypted` is never selected.
 */
export async function listInboxConversations(
  supabase: SupabaseClient,
  orgId: string,
  filters: ConversationListFilters = {}
): Promise<InboxConversationSummary[]> {
  let query = supabase
    .from('conversations')
    .select(CONVERSATION_COLUMNS)
    .eq('org_id', orgId)
    .order('last_message_at', { ascending: false, nullsFirst: false })

  if (filters.provider) {
    query = query.eq('provider', filters.provider)
  }
  if (filters.status) {
    query = query.eq('status', filters.status)
  }
  if (filters.assignedTo && filters.assignedTo !== 'unassigned') {
    query = query.eq('assigned_to', filters.assignedTo)
  }

  const { data: convRows, error: convErr } = await query
  if (convErr) throw new Error(`Failed to list conversations: ${convErr.message}`)

  let conversations = (convRows ?? []) as Conversation[]
  if (filters.assignedTo === 'unassigned') {
    conversations = conversations.filter((c) => !c.assigned_to)
  }
  if (conversations.length === 0) return []

  const contactIds = Array.from(new Set(conversations.map((c) => c.contact_id)))
  const channelIds = Array.from(new Set(conversations.map((c) => c.channel_id)))

  const [{ data: contactRows, error: ctErr }, { data: channelRows, error: chErr }] =
    await Promise.all([
      supabase.from('contacts').select(CONTACT_COLUMNS).eq('org_id', orgId).in('id', contactIds),
      supabase
        .from('channels')
        .select(CHANNEL_PUBLIC_COLUMNS)
        .eq('org_id', orgId)
        .in('id', channelIds),
    ])

  if (ctErr) throw new Error(`Failed to load contacts: ${ctErr.message}`)
  if (chErr) throw new Error(`Failed to load channels: ${chErr.message}`)

  const contactMap = new Map<string, Contact>()
  for (const ct of (contactRows ?? []) as Contact[]) {
    contactMap.set(ct.id, ct)
  }

  const channelMap = new Map<string, Channel>()
  for (const ch of (channelRows ?? []) as Channel[]) {
    channelMap.set(ch.id, ch)
  }

  const tagFilter = filters.tag?.trim().toLowerCase()
  const searchQuery = filters.search ?? ''

  const summaries: InboxConversationSummary[] = []
  for (const conversation of conversations) {
    const contact = contactMap.get(conversation.contact_id)
    const channel = channelMap.get(conversation.channel_id)
    if (!contact || !channel) continue

    const item: InboxConversationSummary = { conversation, contact, channel }
    if (tagFilter) {
      const hasTag = [...conversation.tags, ...contact.tags].some(
        (t) => t.toLowerCase() === tagFilter
      )
      if (!hasTag) continue
    }
    if (!matchesSearch(item, searchQuery)) continue

    summaries.push(item)
  }

  return summaries
}

/**
 * Loads a single org conversation thread with contact, non-secret channel metadata, and messages.
 */
export async function getConversationThread(
  supabase: SupabaseClient,
  orgId: string,
  conversationId: string
): Promise<InboxThread | null> {
  const { data: convData, error: convErr } = await supabase
    .from('conversations')
    .select(CONVERSATION_COLUMNS)
    .eq('id', conversationId)
    .eq('org_id', orgId)
    .maybeSingle()

  if (convErr) throw new Error(`Failed to load conversation: ${convErr.message}`)
  if (!convData) return null
  const conversation = convData as Conversation

  const [
    { data: contactData, error: ctErr },
    { data: channelData, error: chErr },
    { data: messageRows, error: msgErr },
  ] = await Promise.all([
    supabase
      .from('contacts')
      .select(CONTACT_COLUMNS)
      .eq('id', conversation.contact_id)
      .eq('org_id', orgId)
      .maybeSingle(),
    supabase
      .from('channels')
      .select(CHANNEL_PUBLIC_COLUMNS)
      .eq('id', conversation.channel_id)
      .eq('org_id', orgId)
      .maybeSingle(),
    supabase
      .from('messages')
      .select(MESSAGE_COLUMNS)
      .eq('conversation_id', conversation.id)
      .eq('org_id', orgId)
      .order('sent_at', { ascending: true }),
  ])

  if (ctErr) throw new Error(`Failed to load contact: ${ctErr.message}`)
  if (chErr) throw new Error(`Failed to load channel: ${chErr.message}`)
  if (msgErr) throw new Error(`Failed to load messages: ${msgErr.message}`)
  if (!contactData || !channelData) return null

  return {
    conversation,
    contact: contactData as Contact,
    channel: channelData as Channel,
    messages: (messageRows ?? []) as Message[],
  }
}

/**
 * Updates conversation status, assignment, unread count, or tags within an org.
 */
export async function updateConversationMeta(
  supabase: SupabaseClient,
  orgId: string,
  conversationId: string,
  input: UpdateConversationInput
): Promise<Conversation> {
  const parsed = updateConversationInputSchema.parse(input)
  const patch: Record<string, unknown> = {}

  if (parsed.status !== undefined) patch.status = parsed.status
  if (parsed.assigned_to !== undefined) patch.assigned_to = parsed.assigned_to
  if (parsed.unread_count !== undefined) patch.unread_count = parsed.unread_count
  if (parsed.tags !== undefined) patch.tags = normalizeTags(parsed.tags)
  if (parsed.ai_draft_reply !== undefined) patch.ai_draft_reply = parsed.ai_draft_reply

  if (Object.keys(patch).length === 0) {
    throw new InboxValidationError('No conversation fields provided to update.')
  }

  const { data, error } = await supabase
    .from('conversations')
    .update(patch)
    .eq('id', conversationId)
    .eq('org_id', orgId)
    .select(CONVERSATION_COLUMNS)
    .maybeSingle()

  if (error) throw new Error(`Failed to update conversation: ${error.message}`)
  if (!data) throw new InboxNotFoundError('Conversation not found.')
  return data as Conversation
}

/**
 * Replaces normalized lead tags on an org contact.
 */
export async function updateContactTags(
  supabase: SupabaseClient,
  orgId: string,
  contactId: string,
  tags: string[]
): Promise<Contact> {
  const normalized = normalizeTags(tags)
  const { data, error } = await supabase
    .from('contacts')
    .update({ tags: normalized })
    .eq('id', contactId)
    .eq('org_id', orgId)
    .select(CONTACT_COLUMNS)
    .maybeSingle()

  if (error) throw new Error(`Failed to update contact tags: ${error.message}`)
  if (!data) throw new InboxNotFoundError('Contact not found.')
  return data as Contact
}

/**
 * Lists org member IDs and roles for the conversation assignment dropdown.
 */
export async function listOrgMembersForAssignment(
  supabase: SupabaseClient,
  orgId: string
): Promise<OrgMemberOption[]> {
  const { data, error } = await supabase
    .from('org_members')
    .select('user_id, role')
    .eq('org_id', orgId)

  if (error) throw new Error(`Failed to load organization members: ${error.message}`)
  return ((data ?? []) as Array<{ user_id: string; role: 'owner' | 'admin' | 'member' }>).map(
    (row) => ({
      userId: row.user_id,
      role: row.role,
    })
  )
}

/**
 * Idempotently seeds synthetic mock inbox channels, contacts, conversations, and messages
 * into an authenticated org when running in mock mode.
 */
export async function seedMockInboxForOrg(
  supabase: SupabaseClient,
  orgId: string,
  provider: MessagingProvider,
  now: Date = new Date()
): Promise<SeedInboxSummary> {
  if (provider.mode !== 'mock') {
    throw new InboxValidationError('Demo inbox seeding is only available when mock providers are active.')
  }

  const summary: SeedInboxSummary = {
    channelsCreated: 0,
    contactsCreated: 0,
    conversationsCreated: 0,
    messagesCreated: 0,
  }

  const channelIdByExt = new Map<string, string>()
  const descriptors = await provider.listChannels()

  for (const ch of descriptors) {
    const { data: existing, error: selErr } = await supabase
      .from('channels')
      .select('id')
      .eq('org_id', orgId)
      .eq('provider', ch.provider)
      .eq('external_account_id', ch.externalAccountId)
      .maybeSingle()

    if (selErr) throw new Error(`Failed to check channel: ${selErr.message}`)
    if (existing?.id) {
      channelIdByExt.set(ch.externalAccountId, existing.id as string)
      continue
    }

    const { data: created, error: insErr } = await supabase
      .from('channels')
      .insert({
        org_id: orgId,
        provider: ch.provider,
        display_name: ch.displayName,
        external_account_id: ch.externalAccountId,
        phone_or_handle: ch.phoneOrHandle,
        status: ch.status,
        is_mock: true,
        config: ch.config,
      })
      .select('id')
      .single()

    if (insErr || !created?.id) {
      throw new Error(`Failed to seed channel: ${insErr?.message ?? 'unknown error'}`)
    }
    channelIdByExt.set(ch.externalAccountId, created.id as string)
    summary.channelsCreated += 1
  }

  const seeded = await provider.listSeededConversations(now)
  for (const item of seeded) {
    const channelId = channelIdByExt.get(item.channelExternalAccountId)
    if (!channelId) continue

    const extLookupCol = item.contact.whatsappId
      ? 'whatsapp_id'
      : item.contact.instagramId
        ? 'instagram_id'
        : 'messenger_id'
    const extLookupVal =
      item.contact.whatsappId ?? item.contact.instagramId ?? item.contact.messengerId ?? ''

    let contactId = ''
    if (extLookupVal) {
      const { data: existingCt } = await supabase
        .from('contacts')
        .select('id')
        .eq('org_id', orgId)
        .eq(extLookupCol, extLookupVal)
        .maybeSingle()
      if (existingCt?.id) {
        contactId = existingCt.id as string
      }
    }

    if (!contactId) {
      const { data: createdCt, error: ctErr } = await supabase
        .from('contacts')
        .insert({
          org_id: orgId,
          name: item.contact.name,
          email: item.contact.email ?? null,
          phone: item.contact.phone ?? null,
          whatsapp_id: item.contact.whatsappId ?? null,
          instagram_id: item.contact.instagramId ?? null,
          messenger_id: item.contact.messengerId ?? null,
          handle: item.contact.handle ?? null,
          tags: item.contact.tags,
          lead_score: item.contact.leadScore,
          metadata: item.contact.metadata,
        })
        .select('id')
        .single()

      if (ctErr || !createdCt?.id) {
        throw new Error(`Failed to seed contact: ${ctErr?.message ?? 'unknown error'}`)
      }
      contactId = createdCt.id as string
      summary.contactsCreated += 1
    }

    let conversationId = ''
    const { data: existingConv } = await supabase
      .from('conversations')
      .select('id')
      .eq('org_id', orgId)
      .eq('channel_id', channelId)
      .eq('contact_id', contactId)
      .maybeSingle()

    if (existingConv?.id) {
      conversationId = existingConv.id as string
    } else {
      const { data: createdConv, error: convErr } = await supabase
        .from('conversations')
        .insert({
          org_id: orgId,
          channel_id: channelId,
          contact_id: contactId,
          provider: item.provider,
          status: item.status,
          unread_count: item.unreadCount,
          tags: item.tags,
          last_message_snippet: item.lastMessageSnippet,
          last_message_at: item.lastMessageAt,
          last_inbound_at: item.lastInboundAt,
          ai_draft_reply: item.aiDraftReply ?? null,
          metadata: item.metadata,
        })
        .select('id')
        .single()

      if (convErr || !createdConv?.id) {
        throw new Error(`Failed to seed conversation: ${convErr?.message ?? 'unknown error'}`)
      }
      conversationId = createdConv.id as string
      summary.conversationsCreated += 1
    }

    for (const msg of item.messages) {
      const { data: existingMsg } = await supabase
        .from('messages')
        .select('id')
        .eq('org_id', orgId)
        .eq('external_message_id', msg.externalMessageId)
        .maybeSingle()

      if (existingMsg?.id) continue

      const { error: msgErr } = await supabase.from('messages').insert({
        org_id: orgId,
        conversation_id: conversationId,
        channel_id: channelId,
        direction: msg.direction,
        sender_type: msg.senderType,
        external_message_id: msg.externalMessageId,
        message_type: msg.messageType,
        body: msg.body ?? null,
        media_url: msg.mediaUrl ?? null,
        media_mime_type: msg.mediaMimeType ?? null,
        template_name: msg.templateName ?? null,
        delivery_status: msg.deliveryStatus,
        raw_payload: msg.rawPayload,
        sent_at: msg.sentAt,
      })

      if (msgErr && !isUniqueViolation(msgErr)) {
        throw new Error(`Failed to seed message: ${msgErr.message}`)
      }
      if (!msgErr) summary.messagesCreated += 1
    }
  }

  return summary
}

export const updateContactIdentitySchema = z.object({
  name: z.string().trim().min(1).max(140).nullable().optional(),
  email: z.string().trim().email().nullable().optional(),
  phone: z.string().trim().min(4).max(40).nullable().optional(),
})

export type UpdateContactIdentityInput = z.infer<typeof updateContactIdentitySchema>

export interface ContactTimelineResult {
  contact: Contact
  events: TimelineEvent[]
  matchedSubmissions: TimelineSubmissionItem[]
  linkedBookingsCount: number
}

interface RawFormSubmissionRow {
  id: string
  org_id: string
  form_id: string
  customer_name: string | null
  customer_email: string | null
  customer_phone: string | null
  estimated_quote_minor: number | null
  currency_code: string
  status: string
  source: string
  created_at: string
}

/**
 * Updates editable contact identity fields (name, normalized email, phone) so
 * handle-only social leads can be linked to form submissions (and future bookings).
 */
export async function updateContactIdentity(
  supabase: SupabaseClient,
  orgId: string,
  contactId: string,
  input: UpdateContactIdentityInput
): Promise<Contact> {
  const parsed = updateContactIdentitySchema.parse(input)
  const patch: Record<string, unknown> = {}

  if (parsed.name !== undefined) patch.name = parsed.name
  if (parsed.email !== undefined) patch.email = normalizeEmail(parsed.email)
  if (parsed.phone !== undefined) patch.phone = parsed.phone?.trim() || null

  if (Object.keys(patch).length === 0) {
    throw new InboxValidationError('No contact fields provided to update.')
  }

  const { data, error } = await supabase
    .from('contacts')
    .update(patch)
    .eq('id', contactId)
    .eq('org_id', orgId)
    .select(CONTACT_COLUMNS)
    .maybeSingle()

  if (error) throw new Error(`Failed to update contact: ${error.message}`)
  if (!data) throw new InboxNotFoundError('Contact not found.')
  return data as Contact
}

/**
 * Builds a unified chronological timeline for a single org contact by combining:
 * - all messages across that contact's conversations in `orgId`
 * - matching `form_submissions` in `orgId` (by normalized email, phone, or manual link)
 * - reserved `booking` slot (returns empty until Booking module P6-1 ships)
 */
export async function getContactTimeline(
  supabase: SupabaseClient,
  orgId: string,
  contactId: string
): Promise<ContactTimelineResult | null> {
  const { data: contactData, error: ctErr } = await supabase
    .from('contacts')
    .select(CONTACT_COLUMNS)
    .eq('id', contactId)
    .eq('org_id', orgId)
    .maybeSingle()

  if (ctErr) throw new Error(`Failed to load contact: ${ctErr.message}`)
  if (!contactData) return null
  const contact = contactData as Contact

  const [{ data: convRows, error: convErr }, { data: subRows, error: subErr }] =
    await Promise.all([
      supabase
        .from('conversations')
        .select('id, provider')
        .eq('org_id', orgId)
        .eq('contact_id', contact.id),
      supabase
        .from('form_submissions')
        .select(
          'id, org_id, form_id, customer_name, customer_email, customer_phone, estimated_quote_minor, currency_code, status, source, created_at'
        )
        .eq('org_id', orgId)
        .order('created_at', { ascending: false }),
    ])

  if (convErr) throw new Error(`Failed to load contact conversations: ${convErr.message}`)
  if (subErr) throw new Error(`Failed to load form submissions: ${subErr.message}`)

  const providerByConvId = new Map<string, ChannelProvider>()
  const convIds: string[] = []
  for (const row of (convRows ?? []) as Array<{ id: string; provider: ChannelProvider }>) {
    providerByConvId.set(row.id, row.provider)
    convIds.push(row.id)
  }

  let messages: Array<Message & { provider: ChannelProvider | null }> = []
  if (convIds.length > 0) {
    const { data: msgRows, error: msgErr } = await supabase
      .from('messages')
      .select(MESSAGE_COLUMNS)
      .eq('org_id', orgId)
      .in('conversation_id', convIds)
      .order('sent_at', { ascending: false })

    if (msgErr) throw new Error(`Failed to load contact messages: ${msgErr.message}`)
    messages = ((msgRows ?? []) as Message[]).map((msg) => ({
      ...msg,
      provider: providerByConvId.get(msg.conversation_id) ?? null,
    }))
  }

  const rawLinked = (contact.metadata as Record<string, unknown> | null)?.linked_submission_ids
  const linkedSubmissionIds = Array.isArray(rawLinked)
    ? rawLinked.filter((v): v is string => typeof v === 'string')
    : []

  const matchedSubmissions: TimelineSubmissionItem[] = []
  for (const sub of (subRows ?? []) as RawFormSubmissionRow[]) {
    const matchedBy = resolveSubmissionMatchReason(
      {
        email: contact.email,
        phone: contact.phone,
        whatsapp_id: contact.whatsapp_id,
        linkedSubmissionIds,
      },
      sub
    )
    if (!matchedBy) continue
    matchedSubmissions.push({
      id: sub.id,
      formId: sub.form_id,
      customerName: sub.customer_name,
      customerEmail: sub.customer_email,
      customerPhone: sub.customer_phone,
      estimatedQuoteMinor: sub.estimated_quote_minor,
      currencyCode: sub.currency_code,
      status: sub.status,
      source: sub.source,
      createdAt: sub.created_at,
      matchedBy,
    })
  }

  const events = buildContactTimeline({
    messages,
    submissions: matchedSubmissions,
    bookings: [],
  })

  return {
    contact,
    events,
    matchedSubmissions,
    linkedBookingsCount: 0,
  }
}
