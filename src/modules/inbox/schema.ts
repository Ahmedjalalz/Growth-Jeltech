import { z } from 'zod'

export const CHANNEL_PROVIDERS = ['whatsapp', 'instagram', 'messenger'] as const
export const CHANNEL_STATUSES = ['connected', 'disconnected', 'error'] as const
export const CONVERSATION_STATUSES = ['open', 'pending', 'resolved', 'archived'] as const
export const MESSAGE_DIRECTIONS = ['inbound', 'outbound'] as const
export const MESSAGE_SENDER_TYPES = ['contact', 'agent', 'system', 'template'] as const
export const MESSAGE_TYPES = [
  'text',
  'image',
  'audio',
  'video',
  'document',
  'template',
  'interactive',
  'unknown',
] as const
export const MESSAGE_DELIVERY_STATUSES = [
  'queued',
  'sent',
  'delivered',
  'read',
  'failed',
  'received',
] as const

/**
 * Browser-safe column list for `public.channels`.
 * Deliberately excludes `access_token_encrypted` so tokens are never sent to clients.
 */
export const CHANNEL_PUBLIC_COLUMNS =
  'id, org_id, provider, display_name, external_account_id, phone_or_handle, status, is_mock, config, created_at, updated_at' as const

const httpUrlSchema = z
  .string()
  .url()
  .refine((url) => /^https?:\/\//i.test(url), 'URL must use http or https')

export const channelSchema = z.object({
  id: z.string().uuid(),
  org_id: z.string().uuid(),
  provider: z.enum(CHANNEL_PROVIDERS),
  display_name: z.string().trim().min(1).max(140),
  external_account_id: z.string().trim().min(1).max(160),
  phone_or_handle: z.string().nullable(),
  status: z.enum(CHANNEL_STATUSES),
  is_mock: z.boolean(),
  config: z.record(z.string(), z.unknown()).default({}),
  created_at: z.string(),
  updated_at: z.string(),
})

export const createChannelInputSchema = z.object({
  provider: z.enum(CHANNEL_PROVIDERS),
  display_name: z.string().trim().min(1).max(140),
  external_account_id: z.string().trim().min(1).max(160),
  phone_or_handle: z.string().trim().min(1).max(120).optional(),
  status: z.enum(CHANNEL_STATUSES).default('connected'),
  is_mock: z.boolean().default(false),
  config: z.record(z.string(), z.unknown()).default({}),
})

export const contactSchema = z.object({
  id: z.string().uuid(),
  org_id: z.string().uuid(),
  name: z.string().nullable(),
  email: z.string().nullable(),
  phone: z.string().nullable(),
  whatsapp_id: z.string().nullable(),
  instagram_id: z.string().nullable(),
  messenger_id: z.string().nullable(),
  handle: z.string().nullable(),
  tags: z.array(z.string()).default([]),
  lead_score: z.number().int().min(0).max(100).nullable(),
  metadata: z.record(z.string(), z.unknown()).default({}),
  created_at: z.string(),
  updated_at: z.string(),
})

export const createContactInputSchema = z.object({
  name: z.string().trim().min(1).max(140).optional(),
  email: z.string().trim().email().optional(),
  phone: z.string().trim().min(4).max(40).optional(),
  whatsapp_id: z.string().trim().min(1).max(160).optional(),
  instagram_id: z.string().trim().min(1).max(160).optional(),
  messenger_id: z.string().trim().min(1).max(160).optional(),
  handle: z.string().trim().min(1).max(120).optional(),
  tags: z.array(z.string().trim().min(1).max(50)).max(25).default([]),
  lead_score: z.number().int().min(0).max(100).optional(),
  metadata: z.record(z.string(), z.unknown()).default({}),
})

export const conversationSchema = z.object({
  id: z.string().uuid(),
  org_id: z.string().uuid(),
  channel_id: z.string().uuid(),
  contact_id: z.string().uuid(),
  provider: z.enum(CHANNEL_PROVIDERS),
  status: z.enum(CONVERSATION_STATUSES),
  assigned_to: z.string().uuid().nullable(),
  unread_count: z.number().int().min(0),
  tags: z.array(z.string()).default([]),
  last_message_snippet: z.string().nullable(),
  last_message_at: z.string().nullable(),
  last_inbound_at: z.string().nullable(),
  ai_draft_reply: z.string().nullable(),
  metadata: z.record(z.string(), z.unknown()).default({}),
  created_at: z.string(),
  updated_at: z.string(),
})

export const createConversationInputSchema = z.object({
  channel_id: z.string().uuid(),
  contact_id: z.string().uuid(),
  provider: z.enum(CHANNEL_PROVIDERS),
  status: z.enum(CONVERSATION_STATUSES).default('open'),
  assigned_to: z.string().uuid().optional(),
  tags: z.array(z.string().trim().min(1).max(50)).max(25).default([]),
  metadata: z.record(z.string(), z.unknown()).default({}),
})

export const updateConversationInputSchema = z.object({
  assigned_to: z.string().uuid().nullable().optional(),
  status: z.enum(CONVERSATION_STATUSES).optional(),
  unread_count: z.number().int().min(0).optional(),
  tags: z.array(z.string().trim().min(1).max(50)).max(25).optional(),
  ai_draft_reply: z.string().max(4096).nullable().optional(),
})

export const messageSchema = z.object({
  id: z.string().uuid(),
  org_id: z.string().uuid(),
  conversation_id: z.string().uuid(),
  channel_id: z.string().uuid(),
  direction: z.enum(MESSAGE_DIRECTIONS),
  sender_type: z.enum(MESSAGE_SENDER_TYPES),
  sender_user_id: z.string().uuid().nullable(),
  external_message_id: z.string().trim().min(1).max(200).nullable(),
  message_type: z.enum(MESSAGE_TYPES),
  body: z.string().nullable(),
  media_url: z.string().nullable(),
  media_mime_type: z.string().nullable(),
  template_name: z.string().nullable(),
  delivery_status: z.enum(MESSAGE_DELIVERY_STATUSES),
  error_message: z.string().nullable(),
  raw_payload: z.record(z.string(), z.unknown()).default({}),
  sent_at: z.string(),
  created_at: z.string(),
  updated_at: z.string(),
})

export const createMessageInputSchema = z.object({
  conversation_id: z.string().uuid(),
  channel_id: z.string().uuid(),
  direction: z.enum(MESSAGE_DIRECTIONS),
  sender_type: z.enum(MESSAGE_SENDER_TYPES),
  sender_user_id: z.string().uuid().optional(),
  external_message_id: z.string().trim().min(1).max(200).optional(),
  message_type: z.enum(MESSAGE_TYPES).default('text'),
  body: z.string().max(4096).optional(),
  media_url: httpUrlSchema.optional(),
  media_mime_type: z.string().trim().min(1).max(120).optional(),
  template_name: z.string().trim().min(1).max(160).optional(),
  delivery_status: z.enum(MESSAGE_DELIVERY_STATUSES).default('received'),
  error_message: z.string().max(1000).optional(),
  raw_payload: z.record(z.string(), z.unknown()).default({}),
  sent_at: z.string().optional(),
})

export const aiReplyDraftOutputSchema = z.object({
  draftReply: z.string().trim().min(1).max(1200),
  leadScore: z.number().int().min(0).max(100),
  scoreTier: z.enum(['hot', 'warm', 'cold']),
  rationale: z.string().trim().min(1).max(300),
  suggestedTags: z.array(z.string().trim().min(1).max(40)).max(5),
  isEstimated: z.literal(true),
})

export type ChannelProvider = (typeof CHANNEL_PROVIDERS)[number]
export type ChannelStatus = (typeof CHANNEL_STATUSES)[number]
export type ConversationStatus = (typeof CONVERSATION_STATUSES)[number]
export type MessageDirection = (typeof MESSAGE_DIRECTIONS)[number]
export type MessageSenderType = (typeof MESSAGE_SENDER_TYPES)[number]
export type MessageType = (typeof MESSAGE_TYPES)[number]
export type MessageDeliveryStatus = (typeof MESSAGE_DELIVERY_STATUSES)[number]

export type Channel = z.infer<typeof channelSchema>
export type CreateChannelInput = z.infer<typeof createChannelInputSchema>
export type Contact = z.infer<typeof contactSchema>
export type CreateContactInput = z.infer<typeof createContactInputSchema>
export type Conversation = z.infer<typeof conversationSchema>
export type CreateConversationInput = z.infer<typeof createConversationInputSchema>
export type UpdateConversationInput = z.infer<typeof updateConversationInputSchema>
export type Message = z.infer<typeof messageSchema>
export type CreateMessageInput = z.infer<typeof createMessageInputSchema>
export type AiReplyDraftOutput = z.infer<typeof aiReplyDraftOutputSchema>
