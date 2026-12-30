'use client'

import React, { useMemo, useState } from 'react'
import type { BusinessProfile, FormSubmission, UnifiedLeadConversation } from '../data/mockData'
import { isSupabaseConfigured } from '../lib/supabase/client'
import type { ChannelProvider, ConversationStatus, Message } from '../modules/inbox/schema'
import type { InboxConversationSummary } from '../modules/inbox/service'
import type { DemoSubmissionSource } from '../modules/inbox/ui/ContactTimelinePanel'
import { InboxWorkspace } from '../modules/inbox/ui/InboxWorkspace'

interface UnifiedLeadsInboxProps {
  currentProfile?: BusinessProfile
  userEmail?: string | null
  leads: UnifiedLeadConversation[]
  submissions?: FormSubmission[]
  onUpdateLeads?: (leads: UnifiedLeadConversation[]) => void
  onUnreadCountChange?: (count: number) => void
}

function mapProvider(channel: UnifiedLeadConversation['channel']): ChannelProvider {
  if (channel === 'WhatsApp') return 'whatsapp'
  if (channel === 'Instagram') return 'instagram'
  return 'messenger'
}

function mapStatus(status: UnifiedLeadConversation['status']): ConversationStatus {
  if (status === 'Closed' || status === 'Booked') return 'resolved'
  if (status === 'Quoted' || status === 'AI Responded') return 'pending'
  return 'open'
}

export const UnifiedLeadsInbox: React.FC<UnifiedLeadsInboxProps> = ({
  currentProfile,
  userEmail = null,
  leads,
  submissions = [],
  onUnreadCountChange,
}) => {
  const isLiveAuthenticated = Boolean(userEmail) && isSupabaseConfigured()
  const orgId = currentProfile?.id ?? 'demo-org'

  const [baseNow] = useState(() => Date.now())

  const { demoItems, demoMessages } = useMemo(() => {
    const items: InboxConversationSummary[] = []
    const messagesMap: Record<string, Message[]> = {}

    leads.forEach((lead, index) => {
      const provider = mapProvider(lead.channel)
      const channelId = `demo-ch-${provider}`
      const contactId = `demo-ct-${lead.id}`
      // Make the first WhatsApp demo thread inside 24h; older threads demonstrate recency cleanly.
      const lastInboundIso = new Date(
        baseNow - (index + 1) * 45 * 60 * 1000
      ).toISOString()

      items.push({
        conversation: {
          id: lead.id,
          org_id: orgId,
          channel_id: channelId,
          contact_id: contactId,
          provider,
          status: mapStatus(lead.status),
          assigned_to: null,
          unread_count: lead.unread ? 1 : 0,
          tags: [provider],
          last_message_snippet: lead.lastMessageSnippet,
          last_message_at: lastInboundIso,
          last_inbound_at: lastInboundIso,
          ai_draft_reply: null,
          metadata: { adSource: lead.adSource, estimatedValue: lead.estimatedValue },
          created_at: lastInboundIso,
          updated_at: lastInboundIso,
        },
        contact: {
          id: contactId,
          org_id: orgId,
          name: lead.contactName,
          email: null,
          phone: provider === 'whatsapp' ? lead.contactPhoneOrHandle : null,
          whatsapp_id: provider === 'whatsapp' ? lead.contactPhoneOrHandle : null,
          instagram_id: provider === 'instagram' ? lead.contactPhoneOrHandle : null,
          messenger_id: provider === 'messenger' ? lead.contactPhoneOrHandle : null,
          handle: provider !== 'whatsapp' ? lead.contactPhoneOrHandle : null,
          tags: [lead.status.toLowerCase().replace(/\s+/g, '-')],
          lead_score: lead.unread ? 84 : 68,
          metadata: {},
          created_at: lastInboundIso,
          updated_at: lastInboundIso,
        },
        channel: {
          id: channelId,
          org_id: orgId,
          provider,
          display_name: `${lead.channel} Demo Channel`,
          external_account_id: `demo-${provider}`,
          phone_or_handle: lead.contactPhoneOrHandle,
          status: 'connected',
          is_mock: true,
          config: {},
          created_at: lastInboundIso,
          updated_at: lastInboundIso,
        },
      })

      messagesMap[lead.id] = lead.messages.map((msg, msgIdx) => {
        const sentIso = new Date(
          baseNow - (lead.messages.length - msgIdx) * 10 * 60 * 1000
        ).toISOString()
        const isInbound = msg.sender === 'customer'
        return {
          id: `${lead.id}-${msg.id}`,
          org_id: orgId,
          conversation_id: lead.id,
          channel_id: channelId,
          direction: isInbound ? 'inbound' : 'outbound',
          sender_type: isInbound ? 'contact' : 'agent',
          sender_user_id: null,
          external_message_id: null,
          message_type: 'text',
          body: msg.text,
          media_url: null,
          media_mime_type: null,
          template_name: null,
          delivery_status: isInbound ? 'received' : 'delivered',
          error_message: null,
          raw_payload: { demo: true },
          sent_at: sentIso,
          created_at: sentIso,
          updated_at: sentIso,
        }
      })
    })

    // Append one synthetic WhatsApp thread older than 24h so template fallback is demo-ready.
    const expiredIso = new Date(baseNow - 38 * 60 * 60 * 1000).toISOString()
    const expiredId = 'demo-wa-expired'
    const expiredChannelId = 'demo-ch-whatsapp'
    const expiredContactId = 'demo-ct-wa-expired'
    items.push({
      conversation: {
        id: expiredId,
        org_id: orgId,
        channel_id: expiredChannelId,
        contact_id: expiredContactId,
        provider: 'whatsapp',
        status: 'pending',
        assigned_to: null,
        unread_count: 0,
        tags: ['whatsapp', '24h-expired'],
        last_message_snippet: 'Thanks, please send the updated quote when ready.',
        last_message_at: expiredIso,
        last_inbound_at: expiredIso,
        ai_draft_reply: null,
        metadata: { mockScenario: 'outside_24h_window' },
        created_at: expiredIso,
        updated_at: expiredIso,
      },
      contact: {
        id: expiredContactId,
        org_id: orgId,
        name: 'Bilal Ahmed (Mock)',
        email: null,
        phone: '+1 555 010 1002',
        whatsapp_id: '15550101002',
        instagram_id: null,
        messenger_id: null,
        handle: null,
        tags: ['follow-up', 'template-required'],
        lead_score: 64,
        metadata: { source: 'demo_preview' },
        created_at: expiredIso,
        updated_at: expiredIso,
      },
      channel: {
        id: expiredChannelId,
        org_id: orgId,
        provider: 'whatsapp',
        display_name: 'WhatsApp Demo Channel',
        external_account_id: 'demo-whatsapp',
        phone_or_handle: '+1 555 010 0101',
        status: 'connected',
        is_mock: true,
        config: {},
        created_at: expiredIso,
        updated_at: expiredIso,
      },
    })
    messagesMap[expiredId] = [
      {
        id: 'demo-wa-expired-m1',
        org_id: orgId,
        conversation_id: expiredId,
        channel_id: expiredChannelId,
        direction: 'inbound',
        sender_type: 'contact',
        sender_user_id: null,
        external_message_id: null,
        message_type: 'text',
        body: 'Thanks, please send the updated quote when ready.',
        media_url: null,
        media_mime_type: null,
        template_name: null,
        delivery_status: 'received',
        error_message: null,
        raw_payload: { demo: true },
        sent_at: expiredIso,
        created_at: expiredIso,
        updated_at: expiredIso,
      },
    ]

    return { demoItems: items, demoMessages: messagesMap }
  }, [leads, orgId, baseNow])

  const demoSubmissions: DemoSubmissionSource[] = useMemo(() => {
    return submissions.map((sub, idx) => {
      const digits = Number(sub.estimatedQuote.replace(/[^\d.]/g, ''))
      return {
        id: sub.id,
        formId: sub.formName,
        customerName: sub.customerName,
        customerEmail: sub.customerEmail,
        customerPhone: null,
        estimatedQuoteMinor: Number.isFinite(digits) && digits > 0 ? Math.round(digits * 100) : null,
        currencyCode: sub.estimatedQuote.includes('NZD') ? 'NZD' : 'USD',
        status: sub.status,
        source: 'hosted',
        createdAt: new Date(baseNow - (idx + 2) * 30 * 60 * 1000).toISOString(),
      }
    })
  }, [submissions, baseNow])

  return (
    <InboxWorkspace
      key={`${orgId}-${isLiveAuthenticated ? 'live' : 'demo'}`}
      orgId={orgId}
      isLiveAuthenticated={isLiveAuthenticated}
      initialDemoItems={demoItems}
      initialDemoMessages={demoMessages}
      demoSubmissions={demoSubmissions}
      onUnreadCountChange={onUnreadCountChange}
    />
  )
}
