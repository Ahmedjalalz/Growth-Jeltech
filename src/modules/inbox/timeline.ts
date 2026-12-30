import type { ChannelProvider, Message } from './schema'

export type TimelineMatchReason = 'email' | 'phone' | 'manual'

export interface TimelineSubmissionItem {
  id: string
  formId: string
  customerName: string | null
  customerEmail: string | null
  customerPhone: string | null
  estimatedQuoteMinor: number | null
  currencyCode: string
  status: string
  source: string
  createdAt: string
  matchedBy: TimelineMatchReason
}

export interface TimelineBookingItem {
  id: string
  serviceName: string
  status: string
  startsAt: string
  matchedBy: TimelineMatchReason
}

export type TimelineEvent =
  | {
      kind: 'message'
      id: string
      occurredAt: string
      direction: 'inbound' | 'outbound'
      provider: ChannelProvider | null
      messageType: string
      body: string
      deliveryStatus: string
      templateName: string | null
    }
  | {
      kind: 'form_submission'
      id: string
      occurredAt: string
      formId: string
      customerName: string | null
      status: string
      source: string
      quoteLabel: string | null
      matchedBy: TimelineMatchReason
    }
  | {
      kind: 'booking'
      id: string
      occurredAt: string
      serviceName: string
      status: string
      matchedBy: TimelineMatchReason
    }

export function normalizeEmail(email: string | null | undefined): string | null {
  const cleaned = email?.trim().toLowerCase() ?? ''
  return cleaned.length > 0 ? cleaned : null
}

export function normalizePhoneDigits(phone: string | null | undefined): string | null {
  const digits = (phone ?? '').replace(/\D+/g, '')
  return digits.length >= 6 ? digits : null
}

/**
 * Matches two phone numbers safely: exact digit equality, or trailing 10-digit equality
 * only when both numbers contain at least 10 digits (handles +country code vs local format).
 */
export function phonesMatch(a: string | null | undefined, b: string | null | undefined): boolean {
  const da = normalizePhoneDigits(a)
  const db = normalizePhoneDigits(b)
  if (!da || !db) return false
  if (da === db) return true
  if (da.length >= 10 && db.length >= 10) {
    return da.slice(-10) === db.slice(-10)
  }
  return false
}

export function formatMoneyMinor(
  amountMinor: number | null | undefined,
  currencyCode: string
): string | null {
  if (typeof amountMinor !== 'number' || !Number.isFinite(amountMinor)) return null
  const amount = amountMinor / 100
  const code = (currencyCode || 'USD').toUpperCase()
  try {
    return new Intl.NumberFormat('en-US', {
      style: 'currency',
      currency: code,
    }).format(amount)
  } catch {
    return `${code} ${amount.toFixed(2)}`
  }
}

export function resolveSubmissionMatchReason(
  contact: {
    email: string | null
    phone: string | null
    whatsapp_id: string | null
    linkedSubmissionIds?: string[]
  },
  submission: {
    id: string
    customer_email: string | null
    customer_phone: string | null
  }
): TimelineMatchReason | null {
  if (contact.linkedSubmissionIds?.includes(submission.id)) {
    return 'manual'
  }
  const contactEmail = normalizeEmail(contact.email)
  const subEmail = normalizeEmail(submission.customer_email)
  if (contactEmail && subEmail && contactEmail === subEmail) {
    return 'email'
  }
  if (
    phonesMatch(contact.phone, submission.customer_phone) ||
    phonesMatch(contact.whatsapp_id, submission.customer_phone)
  ) {
    return 'phone'
  }
  return null
}

/**
 * Merges messages, matched form submissions, and (future P6-1) bookings into a single
 * chronological timeline sorted newest-first.
 */
export function buildContactTimeline(input: {
  messages: Array<Message & { provider?: ChannelProvider | null }>
  submissions: TimelineSubmissionItem[]
  bookings?: TimelineBookingItem[]
}): TimelineEvent[] {
  const events: TimelineEvent[] = []

  for (const msg of input.messages) {
    events.push({
      kind: 'message',
      id: `msg-${msg.id}`,
      occurredAt: msg.sent_at,
      direction: msg.direction,
      provider: msg.provider ?? null,
      messageType: msg.message_type,
      body: msg.body?.trim() || `[${msg.message_type}]`,
      deliveryStatus: msg.delivery_status,
      templateName: msg.template_name,
    })
  }

  for (const sub of input.submissions) {
    events.push({
      kind: 'form_submission',
      id: `sub-${sub.id}`,
      occurredAt: sub.createdAt,
      formId: sub.formId,
      customerName: sub.customerName,
      status: sub.status,
      source: sub.source,
      quoteLabel: formatMoneyMinor(sub.estimatedQuoteMinor, sub.currencyCode),
      matchedBy: sub.matchedBy,
    })
  }

  for (const booking of input.bookings ?? []) {
    events.push({
      kind: 'booking',
      id: `bk-${booking.id}`,
      occurredAt: booking.startsAt,
      serviceName: booking.serviceName,
      status: booking.status,
      matchedBy: booking.matchedBy,
    })
  }

  return events.sort((a, b) => Date.parse(b.occurredAt) - Date.parse(a.occurredAt))
}
