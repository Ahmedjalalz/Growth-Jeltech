'use client'

import React, { useCallback, useEffect, useMemo, useState } from 'react'
import Link from 'next/link'
import {
  AlertTriangle,
  ArrowLeft,
  CheckCheck,
  Clock,
  Info,
  MessageSquare,
  Plus,
  RefreshCw,
  Search,
  Send,
  Sparkles,
  Tag,
  User,
  X,
} from 'lucide-react'
import {
  isWithinMessagingWindow,
  type MessageTemplate,
} from '../../../integrations/meta/types'
import { createBrowserSupabaseClient, isSupabaseConfigured } from '../../../lib/supabase/client'
import { ContactTimelinePanel, type DemoSubmissionSource } from './ContactTimelinePanel'
import { buildMockReplyDraftAndScore } from '../prompts'
import {
  type AiReplyDraftOutput,
  CHANNEL_PROVIDERS,
  type ChannelProvider,
  CONVERSATION_STATUSES,
  type ConversationStatus,
  type Message,
} from '../schema'
import type { InboxConversationSummary, OrgMemberOption } from '../service'

export interface InboxWorkspaceProps {
  orgId: string
  orgTimezone?: string
  isLiveAuthenticated: boolean
  initialDemoItems?: InboxConversationSummary[]
  initialDemoMessages?: Record<string, Message[]>
  demoSubmissions?: DemoSubmissionSource[]
  onUnreadCountChange?: (count: number) => void
}

const DEMO_TEMPLATES: MessageTemplate[] = [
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

const PROVIDER_LABELS: Record<ChannelProvider, string> = {
  whatsapp: 'WhatsApp',
  instagram: 'Instagram',
  messenger: 'Messenger',
}

const PROVIDER_BADGE_STYLES: Record<ChannelProvider, string> = {
  whatsapp: 'bg-emerald-50 text-emerald-800 border-emerald-200',
  instagram: 'bg-purple-50 text-purple-800 border-purple-200',
  messenger: 'bg-blue-50 text-blue-800 border-blue-200',
}

const STATUS_LABELS: Record<ConversationStatus, string> = {
  open: 'Open',
  pending: 'Pending',
  resolved: 'Resolved',
  archived: 'Archived',
}

const STATUS_BADGE_STYLES: Record<ConversationStatus, string> = {
  open: 'text-amber-800 bg-amber-50 border-amber-200',
  pending: 'text-blue-800 bg-blue-50 border-blue-200',
  resolved: 'text-emerald-800 bg-emerald-50 border-emerald-200',
  archived: 'text-slate-600 bg-slate-100 border-slate-200',
}

function formatOrgTime(iso: string | null | undefined, timeZone: string): string {
  if (!iso) return ''
  const date = new Date(iso)
  if (Number.isNaN(date.getTime())) return ''
  try {
    return new Intl.DateTimeFormat('en-US', {
      timeZone,
      month: 'short',
      day: 'numeric',
      hour: '2-digit',
      minute: '2-digit',
    }).format(date)
  } catch {
    return date.toISOString().slice(0, 16).replace('T', ' ')
  }
}

function getInitials(name: string | null | undefined): string {
  const source = (name?.trim() || 'Lead')
    .split(/\s+/)
    .map((part) => part.replace(/[^a-zA-Z0-9]/g, ''))
    .filter((part) => part.length > 0)
  if (source.length === 0) return 'LD'
  return source
    .map((part) => part[0] ?? '')
    .join('')
    .toUpperCase()
    .slice(0, 2)
}

function getContactDisplayName(item: InboxConversationSummary): string {
  return (
    item.contact.name?.trim() ||
    item.contact.handle?.trim() ||
    item.contact.phone?.trim() ||
    item.contact.email?.trim() ||
    'Unknown Contact'
  )
}

function getContactSubtitle(item: InboxConversationSummary): string {
  return (
    item.contact.phone ||
    item.contact.handle ||
    item.contact.email ||
    item.contact.whatsapp_id ||
    item.contact.instagram_id ||
    item.contact.messenger_id ||
    ''
  )
}

function formatMemberLabel(member: OrgMemberOption, currentUserId: string | null): string {
  if (currentUserId && member.userId === currentUserId) {
    return `You (${member.role})`
  }
  return `Member ${member.userId.slice(0, 6)} (${member.role})`
}

function renderTemplatePreview(template: MessageTemplate, vars: string[]): string {
  return template.bodyPreview.replace(/\{\{(\d+)\}\}/g, (_, indexStr: string) => {
    const idx = Number(indexStr) - 1
    return vars[idx]?.trim() || `{{${indexStr}}}`
  })
}

export const InboxWorkspace: React.FC<InboxWorkspaceProps> = ({
  orgId,
  orgTimezone = 'Asia/Karachi',
  isLiveAuthenticated,
  initialDemoItems = [],
  initialDemoMessages = {},
  demoSubmissions = [],
  onUnreadCountChange,
}) => {
  const [items, setItems] = useState<InboxConversationSummary[]>(
    isLiveAuthenticated ? [] : initialDemoItems
  )
  const [messagesByConv, setMessagesByConv] = useState<Record<string, Message[]>>(
    isLiveAuthenticated ? {} : initialDemoMessages
  )
  const [members, setMembers] = useState<OrgMemberOption[]>(() =>
    isLiveAuthenticated
      ? []
      : [
          { userId: 'demo-user-me', role: 'owner' },
          { userId: 'demo-user-sales', role: 'member' },
        ]
  )
  const [currentUserId, setCurrentUserId] = useState<string | null>(() =>
    isLiveAuthenticated ? null : 'demo-user-me'
  )
  const [providerMode, setProviderMode] = useState<'mock' | 'dev_live'>('mock')
  const [devMode, setDevMode] = useState(true)

  const [selectedId, setSelectedId] = useState<string>(
    isLiveAuthenticated ? '' : (initialDemoItems[0]?.conversation.id ?? '')
  )
  const [threadView, setThreadView] = useState<'chat' | 'timeline'>('chat')
  const [mobileShowThread, setMobileShowThread] = useState(false)

  // Filters
  const [searchQuery, setSearchQuery] = useState('')
  const [channelFilter, setChannelFilter] = useState<'ALL' | ChannelProvider>('ALL')
  const [statusFilter, setStatusFilter] = useState<'ALL' | ConversationStatus>('ALL')
  const [assigneeFilter, setAssigneeFilter] = useState<string>('ALL')

  // Loading & error state
  const [loadingList, setLoadingList] = useState(isLiveAuthenticated)
  const [loadingThread, setLoadingThread] = useState(false)
  const [sending, setSending] = useState(false)
  const [draftingAi, setDraftingAi] = useState(false)
  const [savingMeta, setSavingMeta] = useState(false)
  const [seeding, setSeeding] = useState(false)
  const [errorMsg, setErrorMsg] = useState<string | null>(null)
  const [actionNotice, setActionNotice] = useState<string | null>(null)

  // Composer & tag inputs
  const [replyText, setReplyText] = useState('')
  const [tagDraft, setTagDraft] = useState('')
  const [templates, setTemplates] = useState<MessageTemplate[]>(DEMO_TEMPLATES)
  const [selectedTemplateName, setSelectedTemplateName] = useState<string>(
    DEMO_TEMPLATES[0]?.name ?? ''
  )
  const [templateVars, setTemplateVars] = useState<string[]>([])

  // Update unread badge upstream
  useEffect(() => {
    if (!onUnreadCountChange) return
    const unreadTotal = items.filter(
      (item) => item.conversation.unread_count > 0 || item.conversation.status === 'open'
    ).length
    onUnreadCountChange(unreadTotal)
  }, [items, onUnreadCountChange])

  const fetchConversationsList = useCallback(async () => {
    const params = new URLSearchParams({ orgId })
    const res = await fetch(`/api/inbox/conversations?${params.toString()}`)
    const data = (await res.json().catch(() => null)) as {
      ok?: boolean
      error?: string
      mode?: 'mock' | 'dev_live'
      devMode?: boolean
      currentUserId?: string
      conversations?: InboxConversationSummary[]
      members?: OrgMemberOption[]
    } | null

    if (!res.ok || !data?.ok) {
      throw new Error(data?.error ?? 'Failed to load conversations')
    }
    return data
  }, [orgId])

  const loadConversations = useCallback(async () => {
    if (!isLiveAuthenticated) return
    setLoadingList(true)
    setErrorMsg(null)
    try {
      const data = await fetchConversationsList()
      const list = data.conversations ?? []
      setItems(list)
      setMembers(data.members ?? [])
      setCurrentUserId(data.currentUserId ?? null)
      if (data.mode) setProviderMode(data.mode)
      if (typeof data.devMode === 'boolean') setDevMode(data.devMode)
      setSelectedId((prev) =>
        prev && list.some((item) => item.conversation.id === prev)
          ? prev
          : (list[0]?.conversation.id ?? '')
      )
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Could not load inbox conversations.')
    } finally {
      setLoadingList(false)
    }
  }, [isLiveAuthenticated, fetchConversationsList])

  const fetchThreadData = useCallback(
    async (conversationId: string) => {
      const params = new URLSearchParams({ orgId })
      const res = await fetch(`/api/inbox/conversations/${conversationId}?${params.toString()}`)
      const data = (await res.json().catch(() => null)) as {
        ok?: boolean
        error?: string
        messages?: Message[]
        conversation?: InboxConversationSummary['conversation']
        contact?: InboxConversationSummary['contact']
        channel?: InboxConversationSummary['channel']
      } | null

      if (!res.ok || !data?.ok) {
        throw new Error(data?.error ?? 'Failed to load conversation thread')
      }
      return data
    },
    [orgId]
  )

  const loadThread = useCallback(
    async (conversationId: string) => {
      if (!isLiveAuthenticated || !conversationId) return
      setLoadingThread(true)
      try {
        const data = await fetchThreadData(conversationId)
        setMessagesByConv((prev) => ({
          ...prev,
          [conversationId]: data.messages ?? [],
        }))

        if (data.conversation && data.contact && data.channel) {
          setItems((prev) =>
            prev.map((item) =>
              item.conversation.id === conversationId
                ? {
                    conversation: data.conversation!,
                    contact: data.contact!,
                    channel: data.channel!,
                  }
                : item
            )
          )
        }
      } catch (err) {
        setErrorMsg(err instanceof Error ? err.message : 'Could not load conversation thread.')
      } finally {
        setLoadingThread(false)
      }
    },
    [isLiveAuthenticated, fetchThreadData]
  )

  // Initial live load + templates
  useEffect(() => {
    if (!isLiveAuthenticated) return
    let cancelled = false

    const init = async () => {
      try {
        const data = await fetchConversationsList()
        if (cancelled) return
        const list = data.conversations ?? []
        setItems(list)
        setMembers(data.members ?? [])
        setCurrentUserId(data.currentUserId ?? null)
        if (data.mode) setProviderMode(data.mode)
        if (typeof data.devMode === 'boolean') setDevMode(data.devMode)
        setSelectedId((prev) =>
          prev && list.some((item) => item.conversation.id === prev)
            ? prev
            : (list[0]?.conversation.id ?? '')
        )
      } catch (err) {
        if (!cancelled) {
          setErrorMsg(err instanceof Error ? err.message : 'Could not load inbox conversations.')
        }
      } finally {
        if (!cancelled) setLoadingList(false)
      }
    }

    const fetchTemplates = async () => {
      try {
        const res = await fetch('/api/inbox/templates?provider=whatsapp')
        const data = (await res.json().catch(() => null)) as {
          ok?: boolean
          templates?: MessageTemplate[]
        } | null
        if (!cancelled && res.ok && data?.ok && Array.isArray(data.templates)) {
          setTemplates(data.templates)
          if (data.templates[0]) {
            setSelectedTemplateName(data.templates[0].name)
          }
        }
      } catch {
        // Non-blocking: template picker falls back cleanly.
      }
    }

    void init()
    void fetchTemplates()
    return () => {
      cancelled = true
    }
  }, [isLiveAuthenticated, fetchConversationsList])

  // Load messages when selected thread changes
  useEffect(() => {
    if (!isLiveAuthenticated || !selectedId) return
    let cancelled = false

    const run = async () => {
      try {
        const data = await fetchThreadData(selectedId)
        if (cancelled) return
        setMessagesByConv((prev) => ({
          ...prev,
          [selectedId]: data.messages ?? [],
        }))

        if (data.conversation && data.contact && data.channel) {
          setItems((prev) =>
            prev.map((item) =>
              item.conversation.id === selectedId
                ? {
                    conversation: data.conversation!,
                    contact: data.contact!,
                    channel: data.channel!,
                  }
                : item
            )
          )
        }
      } catch (err) {
        if (!cancelled) {
          setErrorMsg(err instanceof Error ? err.message : 'Could not load conversation thread.')
        }
      } finally {
        if (!cancelled) setLoadingThread(false)
      }
    }

    void run()
    return () => {
      cancelled = true
    }
  }, [isLiveAuthenticated, selectedId, fetchThreadData])

  // Subscribe to Supabase Realtime for live inbox updates
  useEffect(() => {
    if (!isLiveAuthenticated || !isSupabaseConfigured()) return
    const supabase = createBrowserSupabaseClient()
    const channel = supabase
      .channel(`inbox-org-${orgId}`)
      .on(
        'postgres_changes',
        {
          event: '*',
          schema: 'public',
          table: 'conversations',
          filter: `org_id=eq.${orgId}`,
        },
        () => {
          void loadConversations()
        }
      )
      .on(
        'postgres_changes',
        {
          event: 'INSERT',
          schema: 'public',
          table: 'messages',
          filter: `org_id=eq.${orgId}`,
        },
        (payload) => {
          const convId = (payload.new as { conversation_id?: string } | null)?.conversation_id
          if (convId && convId === selectedId) {
            void loadThread(convId)
          }
          void loadConversations()
        }
      )
      .subscribe()

    return () => {
      void supabase.removeChannel(channel)
    }
  }, [isLiveAuthenticated, orgId, selectedId, loadConversations, loadThread])

  const filteredItems = useMemo(() => {
    const q = searchQuery.trim().toLowerCase()
    return items.filter((item) => {
      if (channelFilter !== 'ALL' && item.conversation.provider !== channelFilter) return false
      if (statusFilter !== 'ALL' && item.conversation.status !== statusFilter) return false
      if (assigneeFilter === 'UNASSIGNED' && item.conversation.assigned_to) return false
      if (
        assigneeFilter !== 'ALL' &&
        assigneeFilter !== 'UNASSIGNED' &&
        item.conversation.assigned_to !== assigneeFilter
      ) {
        return false
      }
      if (!q) return true
      const haystack = [
        item.contact.name,
        item.contact.email,
        item.contact.phone,
        item.contact.handle,
        item.conversation.last_message_snippet,
        ...item.conversation.tags,
        ...item.contact.tags,
      ]
        .filter((v): v is string => typeof v === 'string' && v.length > 0)
        .join(' ')
        .toLowerCase()
      return haystack.includes(q)
    })
  }, [items, searchQuery, channelFilter, statusFilter, assigneeFilter])

  const selectedItem =
    items.find((item) => item.conversation.id === selectedId) ?? filteredItems[0] ?? null
  const activeMessages = selectedItem ? (messagesByConv[selectedItem.conversation.id] ?? []) : []

  const isWhatsApp = selectedItem?.conversation.provider === 'whatsapp'
  const windowOpen = !isWhatsApp
    ? true
    : isWithinMessagingWindow(selectedItem?.conversation.last_inbound_at)
  const selectedTemplate = templates.find((t) => t.name === selectedTemplateName) ?? templates[0]

  const patchConversation = async (
    conversationId: string,
    patch: {
      status?: ConversationStatus
      assigned_to?: string | null
      unread_count?: number
      tags?: string[]
      contact_tags?: string[]
    }
  ) => {
    setSavingMeta(true)
    setErrorMsg(null)
    try {
      if (!isLiveAuthenticated) {
        setItems((prev) =>
          prev.map((item) => {
            if (item.conversation.id !== conversationId) return item
            return {
              ...item,
              conversation: {
                ...item.conversation,
                ...(patch.status !== undefined ? { status: patch.status } : {}),
                ...(patch.assigned_to !== undefined ? { assigned_to: patch.assigned_to } : {}),
                ...(patch.unread_count !== undefined ? { unread_count: patch.unread_count } : {}),
                ...(patch.tags !== undefined ? { tags: patch.tags } : {}),
              },
              contact: {
                ...item.contact,
                ...(patch.contact_tags !== undefined ? { tags: patch.contact_tags } : {}),
              },
            }
          })
        )
        return
      }

      const res = await fetch(`/api/inbox/conversations/${conversationId}`, {
        method: 'PATCH',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({ orgId, ...patch }),
      })
      const data = (await res.json().catch(() => null)) as {
        ok?: boolean
        error?: string
        conversation?: InboxConversationSummary['conversation']
        contact?: InboxConversationSummary['contact']
      } | null
      if (!res.ok || !data?.ok) {
        throw new Error(data?.error ?? 'Failed to update conversation')
      }

      setItems((prev) =>
        prev.map((item) => {
          if (item.conversation.id !== conversationId) return item
          return {
            ...item,
            conversation: data.conversation ?? item.conversation,
            contact: data.contact ?? item.contact,
          }
        })
      )
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Update failed.')
    } finally {
      setSavingMeta(false)
    }
  }

  const handleSelectConversation = (item: InboxConversationSummary) => {
    setSelectedId(item.conversation.id)
    setMobileShowThread(true)
    setActionNotice(null)
    if (item.conversation.unread_count > 0) {
      void patchConversation(item.conversation.id, { unread_count: 0 })
    }
  }

  const handleAddTag = async (e: React.FormEvent) => {
    e.preventDefault()
    if (!selectedItem) return
    const trimmed = tagDraft.trim().slice(0, 50)
    if (!trimmed) return
    const existing = selectedItem.contact.tags
    if (existing.some((t) => t.toLowerCase() === trimmed.toLowerCase())) {
      setTagDraft('')
      return
    }
    const nextTags = [...existing, trimmed]
    setTagDraft('')
    await patchConversation(selectedItem.conversation.id, { contact_tags: nextTags })
  }

  const handleRemoveTag = async (tagToRemove: string) => {
    if (!selectedItem) return
    const nextTags = selectedItem.contact.tags.filter((t) => t !== tagToRemove)
    await patchConversation(selectedItem.conversation.id, { contact_tags: nextTags })
  }

  const handleSendReply = async (e?: React.FormEvent) => {
    e?.preventDefault()
    if (!selectedItem || sending) return
    setErrorMsg(null)
    setActionNotice(null)

    const useTemplate = isWhatsApp && !windowOpen
    if (useTemplate && !selectedTemplate) {
      setErrorMsg('No approved WhatsApp templates available to send outside the 24-hour window.')
      return
    }
    if (!useTemplate && !replyText.trim()) return

    setSending(true)
    try {
      const sentBody = useTemplate
        ? renderTemplatePreview(selectedTemplate!, templateVars)
        : replyText.trim()

      if (!isLiveAuthenticated) {
        const nowIso = new Date().toISOString()
        const newMessage: Message = {
          id: `demo-msg-${Date.now()}`,
          org_id: orgId,
          conversation_id: selectedItem.conversation.id,
          channel_id: selectedItem.channel.id,
          direction: 'outbound',
          sender_type: useTemplate ? 'template' : 'agent',
          sender_user_id: currentUserId,
          external_message_id: null,
          message_type: useTemplate ? 'template' : 'text',
          body: sentBody,
          media_url: null,
          media_mime_type: null,
          template_name: useTemplate ? selectedTemplate!.name : null,
          delivery_status: 'sent',
          error_message: null,
          raw_payload: { demo: true },
          sent_at: nowIso,
          created_at: nowIso,
          updated_at: nowIso,
        }
        setMessagesByConv((prev) => ({
          ...prev,
          [selectedItem.conversation.id]: [...(prev[selectedItem.conversation.id] ?? []), newMessage],
        }))
        setItems((prev) =>
          prev.map((item) =>
            item.conversation.id === selectedItem.conversation.id
              ? {
                  ...item,
                  conversation: {
                    ...item.conversation,
                    unread_count: 0,
                    last_message_snippet: useTemplate
                      ? `[Template: ${selectedTemplate!.name}]`
                      : sentBody,
                    last_message_at: nowIso,
                  },
                }
              : item
          )
        )
        setReplyText('')
        setTemplateVars([])
        setActionNotice(useTemplate ? 'Template reply sent (demo mode).' : 'Reply sent (demo mode).')
        return
      }

      const bodyPayload = useTemplate
        ? {
            orgId,
            message_type: 'template',
            template_name: selectedTemplate!.name,
            template_language: selectedTemplate!.language,
            template_variables: templateVars.slice(0, selectedTemplate!.variableCount),
            body: sentBody,
          }
        : {
            orgId,
            message_type: 'text',
            body: sentBody,
          }

      const res = await fetch(`/api/inbox/conversations/${selectedItem.conversation.id}/messages`, {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify(bodyPayload),
      })
      const data = (await res.json().catch(() => null)) as {
        ok?: boolean
        error?: string
        code?: string
        message?: Message
      } | null

      if (!res.ok || !data?.ok || !data.message) {
        throw new Error(data?.error ?? 'Failed to send reply')
      }

      setMessagesByConv((prev) => ({
        ...prev,
        [selectedItem.conversation.id]: [
          ...(prev[selectedItem.conversation.id] ?? []),
          data.message!,
        ],
      }))
      setItems((prev) =>
        prev.map((item) =>
          item.conversation.id === selectedItem.conversation.id
            ? {
                ...item,
                conversation: {
                  ...item.conversation,
                  last_message_snippet: useTemplate
                    ? `[Template: ${selectedTemplate!.name}]`
                    : sentBody,
                  last_message_at: data.message!.sent_at,
                },
              }
            : item
        )
      )
      setReplyText('')
      setTemplateVars([])
      setActionNotice(useTemplate ? 'Template message sent.' : 'Reply sent.')
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Failed to send reply.')
    } finally {
      setSending(false)
    }
  }

  const handleSeedDemoData = async () => {
    setSeeding(true)
    setErrorMsg(null)
    try {
      const res = await fetch('/api/inbox/seed', {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({ orgId }),
      })
      const data = (await res.json().catch(() => null)) as { ok?: boolean; error?: string } | null
      if (!res.ok || !data?.ok) {
        throw new Error(data?.error ?? 'Could not seed demo conversations')
      }
      setActionNotice('Loaded synthetic demo conversations.')
      await loadConversations()
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Could not load demo conversations.')
    } finally {
      setSeeding(false)
    }
  }

  const activeAiAssist: AiReplyDraftOutput | null = useMemo(() => {
    if (!selectedItem) return null
    const meta = selectedItem.conversation.metadata as Record<string, unknown> | null
    const assist = meta?.ai_assist as { draft?: AiReplyDraftOutput } | undefined
    return assist?.draft ?? null
  }, [selectedItem])

  const handleGenerateAiDraft = async (force = false) => {
    if (!selectedItem || draftingAi) return
    setDraftingAi(true)
    setErrorMsg(null)
    setActionNotice(null)

    try {
      if (!isLiveAuthenticated) {
        const draft = buildMockReplyDraftAndScore({
          provider: selectedItem.conversation.provider,
          windowOpen,
          existingTags: [...selectedItem.contact.tags, ...selectedItem.conversation.tags],
          messages: activeMessages.map((m) => ({
            direction: m.direction,
            body: m.body,
            messageType: m.message_type,
            sentAt: m.sent_at,
          })),
        })
        const nowIso = new Date().toISOString()
        setItems((prev) =>
          prev.map((item) =>
            item.conversation.id === selectedItem.conversation.id
              ? {
                  ...item,
                  conversation: {
                    ...item.conversation,
                    ai_draft_reply: draft.draftReply,
                    metadata: {
                      ...item.conversation.metadata,
                      ai_assist: { inputHash: 'demo', draft, generatedAt: nowIso },
                    },
                  },
                  contact: {
                    ...item.contact,
                    lead_score: draft.leadScore,
                  },
                }
              : item
          )
        )
        setActionNotice('AI draft & estimated score ready (demo mode) — review before sending.')
        return
      }

      const res = await fetch(`/api/inbox/conversations/${selectedItem.conversation.id}/draft`, {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({ orgId, force }),
      })
      const data = (await res.json().catch(() => null)) as {
        ok?: boolean
        error?: string
        cached?: boolean
        conversation?: InboxConversationSummary['conversation']
        contact?: InboxConversationSummary['contact']
      } | null
      if (!res.ok || !data?.ok) {
        throw new Error(data?.error ?? 'Failed to generate AI draft')
      }

      setItems((prev) =>
        prev.map((item) =>
          item.conversation.id === selectedItem.conversation.id
            ? {
                ...item,
                conversation: data.conversation ?? item.conversation,
                contact: data.contact ?? item.contact,
              }
            : item
        )
      )
      setActionNotice(
        data.cached
          ? 'Loaded cached AI draft & estimated score — review before sending.'
          : 'AI draft & estimated score ready — review before sending.'
      )
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Failed to generate AI draft.')
    } finally {
      setDraftingAi(false)
    }
  }

  const handleApplySuggestedTag = async (tag: string) => {
    if (!selectedItem) return
    if (selectedItem.contact.tags.some((t) => t.toLowerCase() === tag.toLowerCase())) return
    await patchConversation(selectedItem.conversation.id, {
      contact_tags: [...selectedItem.contact.tags, tag],
    })
  }

  return (
    <div className="space-y-4 max-w-7xl mx-auto py-2">
      {/* Header */}
      <div className="clean-card p-5 sm:p-6 bg-white space-y-4">
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4">
          <div className="space-y-1">
            <div className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-md bg-slate-100 border border-slate-200 text-slate-700 text-xs font-semibold">
              <MessageSquare className="w-3.5 h-3.5 text-emerald-600" />
              <span>UNIFIED LEADS INBOX</span>
            </div>
            <h2 className="text-xl sm:text-2xl font-bold text-slate-900 tracking-tight">
              Customer Conversations
            </h2>
            <p className="text-xs sm:text-sm text-slate-600">
              WhatsApp Business, Instagram DMs, and Messenger in one multi-tenant workspace.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            {/* Channel Pills */}
            <div
              className="flex items-center gap-1 bg-slate-100 p-1 rounded-lg border border-slate-200"
              role="group"
              aria-label="Filter by channel"
            >
              {(['ALL', ...CHANNEL_PROVIDERS] as const).map((ch) => (
                <button
                  key={ch}
                  type="button"
                  onClick={() => setChannelFilter(ch)}
                  className={`px-2.5 py-1.5 rounded-md text-xs font-medium transition-all cursor-pointer ${
                    channelFilter === ch
                      ? 'bg-white text-slate-900 shadow-2xs font-semibold'
                      : 'text-slate-600 hover:text-slate-900'
                  }`}
                >
                  {ch === 'ALL' ? 'All' : PROVIDER_LABELS[ch]}
                </button>
              ))}
            </div>

            {isLiveAuthenticated && (
              <button
                type="button"
                onClick={() => void loadConversations()}
                disabled={loadingList}
                aria-label="Refresh conversations"
                className="px-3 py-2 rounded-lg border border-slate-200 bg-white hover:bg-slate-50 text-xs font-medium text-slate-700 flex items-center gap-1.5 cursor-pointer disabled:opacity-50"
              >
                <RefreshCw className={`w-3.5 h-3.5 ${loadingList ? 'animate-spin' : ''}`} />
                <span className="hidden sm:inline">Refresh</span>
              </button>
            )}
          </div>
        </div>

        {/* Dev / Mock Mode Notice */}
        {(devMode || !isLiveAuthenticated) && (
          <div
            role="status"
            className={`flex flex-col sm:flex-row sm:items-center justify-between gap-2 px-3.5 py-2.5 rounded-lg border text-xs ${
              !isLiveAuthenticated
                ? 'bg-blue-50/70 border-blue-200 text-blue-900'
                : 'bg-amber-50 border-amber-200 text-amber-900'
            }`}
          >
            <div className="flex items-center gap-2">
              <Info
                className={`w-4 h-4 shrink-0 ${
                  !isLiveAuthenticated ? 'text-blue-600' : 'text-amber-700'
                }`}
              />
              <span>
                <strong>
                  {isLiveAuthenticated && providerMode === 'dev_live'
                    ? 'Development Mode'
                    : 'Demo / Mock Mode'}
                  :
                </strong>{' '}
                {!isLiveAuthenticated
                  ? 'Showing local synthetic conversations. Sign in to connect your live organization inbox with Supabase Realtime.'
                  : providerMode === 'mock'
                    ? 'USE_MOCK_PROVIDERS is active — replies are simulated safely without sending real Meta messages.'
                    : 'Connected to Meta in development mode — only test numbers/accounts with app roles can receive messages.'}
              </span>
            </div>
            {!isLiveAuthenticated && (
              <Link
                href="/login"
                className="shrink-0 inline-flex items-center justify-center px-3 py-1 rounded-md bg-blue-600 hover:bg-blue-700 text-white font-medium text-xs transition-colors"
              >
                Sign In →
              </Link>
            )}
          </div>
        )}

        {/* Filter Bar */}
        <div className="grid grid-cols-1 md:grid-cols-12 gap-2.5">
          <div className="md:col-span-5 relative">
            <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
            <input
              type="search"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              aria-label="Search conversations"
              placeholder="Search name, phone, or message..."
              className="w-full pl-9 pr-8 py-2 rounded-lg bg-slate-50 border border-slate-200 text-xs sm:text-sm text-slate-900 placeholder-slate-400 focus:outline-none focus:border-slate-900 focus:bg-white"
            />
            {searchQuery && (
              <button
                type="button"
                onClick={() => setSearchQuery('')}
                aria-label="Clear search"
                className="absolute right-2.5 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-700 cursor-pointer"
              >
                <X className="w-3.5 h-3.5" />
              </button>
            )}
          </div>

          <div className="md:col-span-4 flex items-center gap-1.5">
            <label htmlFor="inbox-status-filter" className="sr-only">
              Filter by status
            </label>
            <select
              id="inbox-status-filter"
              value={statusFilter}
              onChange={(e) => setStatusFilter(e.target.value as 'ALL' | ConversationStatus)}
              className="w-full px-3 py-2 rounded-lg bg-slate-50 border border-slate-200 text-xs sm:text-sm text-slate-700 focus:outline-none focus:border-slate-900"
            >
              <option value="ALL">All Statuses</option>
              {CONVERSATION_STATUSES.map((st) => (
                <option key={st} value={st}>
                  {STATUS_LABELS[st]}
                </option>
              ))}
            </select>
          </div>

          <div className="md:col-span-3 flex items-center gap-1.5">
            <label htmlFor="inbox-assignee-filter" className="sr-only">
              Filter by assignee
            </label>
            <select
              id="inbox-assignee-filter"
              value={assigneeFilter}
              onChange={(e) => setAssigneeFilter(e.target.value)}
              className="w-full px-3 py-2 rounded-lg bg-slate-50 border border-slate-200 text-xs sm:text-sm text-slate-700 focus:outline-none focus:border-slate-900"
            >
              <option value="ALL">All Assignees</option>
              <option value="UNASSIGNED">Unassigned</option>
              {members.map((m) => (
                <option key={m.userId} value={m.userId}>
                  {formatMemberLabel(m, currentUserId)}
                </option>
              ))}
            </select>
          </div>
        </div>

        {errorMsg && (
          <div
            role="alert"
            className="flex items-center justify-between gap-2 px-3 py-2 rounded-lg bg-red-50 border border-red-200 text-red-800 text-xs"
          >
            <span>{errorMsg}</span>
            <button
              type="button"
              onClick={() => setErrorMsg(null)}
              aria-label="Dismiss error"
              className="text-red-600 hover:text-red-900 cursor-pointer"
            >
              <X className="w-3.5 h-3.5" />
            </button>
          </div>
        )}
      </div>

      {/* Main 2-Column Workspace */}
      <div className="clean-card overflow-hidden grid grid-cols-1 md:grid-cols-12 min-h-[640px] bg-white">
        {/* Conversation List */}
        <section
          aria-label="Conversation list"
          className={`md:col-span-4 border-r border-slate-200 flex flex-col bg-slate-50/50 ${
            mobileShowThread ? 'hidden md:flex' : 'flex'
          }`}
        >
          <div className="p-3.5 border-b border-slate-200 flex items-center justify-between">
            <span className="text-xs font-semibold text-slate-700 uppercase tracking-wider">
              Conversations ({filteredItems.length})
            </span>
            <span className="text-[10px] text-emerald-800 font-mono bg-emerald-50 px-2 py-0.5 rounded border border-emerald-200 font-medium">
              {isLiveAuthenticated ? 'Live Sync' : 'Demo Preview'}
            </span>
          </div>

          <div className="divide-y divide-slate-100 overflow-y-auto flex-1">
            {loadingList ? (
              <div className="p-6 space-y-3">
                {[0, 1, 2].map((i) => (
                  <div key={i} className="h-16 rounded-lg bg-slate-200/70 animate-pulse" />
                ))}
              </div>
            ) : filteredItems.length === 0 ? (
              <div className="p-8 text-center space-y-3">
                <p className="text-xs text-slate-500">
                  {items.length === 0
                    ? 'No conversations yet for this organization.'
                    : 'No conversations match your current filters.'}
                </p>
                {isLiveAuthenticated && items.length === 0 && providerMode === 'mock' && (
                  <button
                    type="button"
                    onClick={() => void handleSeedDemoData()}
                    disabled={seeding}
                    className="px-3.5 py-2 rounded-lg bg-slate-900 hover:bg-slate-800 text-white text-xs font-medium cursor-pointer disabled:opacity-50"
                  >
                    {seeding ? 'Loading...' : 'Load Demo Conversations'}
                  </button>
                )}
              </div>
            ) : (
              filteredItems.map((item) => {
                const isSelected = item.conversation.id === selectedItem?.conversation.id
                const name = getContactDisplayName(item)
                const unread = item.conversation.unread_count
                return (
                  <button
                    key={item.conversation.id}
                    type="button"
                    onClick={() => handleSelectConversation(item)}
                    className={`w-full text-left p-3.5 transition-all cursor-pointer flex items-start gap-3 ${
                      isSelected
                        ? 'bg-white border-l-2 border-slate-900 shadow-2xs'
                        : 'hover:bg-slate-100/70'
                    }`}
                  >
                    <div className="w-9 h-9 rounded-full bg-slate-900 text-white flex items-center justify-center font-bold text-xs shrink-0">
                      {getInitials(name)}
                    </div>

                    <div className="flex-1 min-w-0 space-y-1">
                      <div className="flex items-center justify-between gap-2">
                        <span className="text-xs font-semibold text-slate-900 truncate">
                          {name}
                        </span>
                        <span className="text-[10px] text-slate-400 shrink-0 font-mono">
                          {formatOrgTime(item.conversation.last_message_at, orgTimezone)}
                        </span>
                      </div>

                      <p className="text-xs text-slate-500 line-clamp-1">
                        {item.conversation.last_message_snippet || 'No messages yet'}
                      </p>

                      <div className="flex items-center justify-between gap-2">
                        <div className="flex items-center gap-1.5 flex-wrap">
                          <span
                            className={`text-[10px] px-2 py-0.5 rounded border font-medium ${
                              PROVIDER_BADGE_STYLES[item.conversation.provider]
                            }`}
                          >
                            {PROVIDER_LABELS[item.conversation.provider]}
                          </span>
                          <span
                            className={`text-[10px] px-1.5 py-0.5 rounded border font-medium ${
                              STATUS_BADGE_STYLES[item.conversation.status]
                            }`}
                          >
                            {STATUS_LABELS[item.conversation.status]}
                          </span>
                        </div>

                        {unread > 0 && (
                          <span
                            aria-label={`${unread} unread`}
                            className="min-w-[18px] h-[18px] px-1 rounded-full bg-slate-900 text-white text-[10px] font-bold flex items-center justify-center"
                          >
                            {unread}
                          </span>
                        )}
                      </div>

                      {item.contact.tags.length > 0 && (
                        <div className="flex items-center gap-1 flex-wrap pt-0.5">
                          {item.contact.tags.slice(0, 3).map((tag) => (
                            <span
                              key={tag}
                              className="text-[10px] px-1.5 py-0.5 rounded bg-slate-100 text-slate-600"
                            >
                              #{tag}
                            </span>
                          ))}
                        </div>
                      )}
                    </div>
                  </button>
                )
              })
            )}
          </div>
        </section>

        {/* Thread Detail */}
        <section
          aria-label="Conversation thread"
          className={`md:col-span-8 flex flex-col justify-between bg-white ${
            mobileShowThread ? 'flex' : 'hidden md:flex'
          }`}
        >
          {selectedItem ? (
            <>
              {/* Thread Header & Controls */}
              <div className="p-4 border-b border-slate-200 space-y-3 bg-white">
                <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-3">
                  <div className="flex items-start gap-3 min-w-0 flex-1">
                    <button
                      type="button"
                      onClick={() => setMobileShowThread(false)}
                      aria-label="Back to conversations"
                      className="md:hidden p-1.5 rounded-lg border border-slate-200 text-slate-600 hover:bg-slate-50 cursor-pointer"
                    >
                      <ArrowLeft className="w-4 h-4" />
                    </button>

                    <div className="w-10 h-10 rounded-full bg-slate-900 text-white flex items-center justify-center font-bold text-xs shrink-0">
                      {getInitials(getContactDisplayName(selectedItem))}
                    </div>

                    <div className="min-w-0">
                      <div className="text-sm font-bold text-slate-900 flex items-center gap-2 flex-wrap">
                        <span className="truncate">{getContactDisplayName(selectedItem)}</span>
                        {selectedItem.contact.lead_score !== null && (
                          <span className="whitespace-nowrap shrink-0 text-[10px] font-mono px-2 py-0.5 rounded-full bg-blue-50 text-blue-800 border border-blue-200">
                            Score {selectedItem.contact.lead_score} (est.)
                          </span>
                        )}
                      </div>
                      <div className="text-xs text-slate-500 flex items-center gap-2 flex-wrap mt-0.5">
                        <span className="font-medium text-slate-700">
                          {PROVIDER_LABELS[selectedItem.conversation.provider]}
                        </span>
                        {getContactSubtitle(selectedItem) && (
                          <>
                            <span>·</span>
                            <span className="font-mono">{getContactSubtitle(selectedItem)}</span>
                          </>
                        )}
                        {isWhatsApp && (
                          <span
                            className={`inline-flex items-center gap-1 text-[10px] px-2 py-0.5 rounded border font-medium ${
                              windowOpen
                                ? 'bg-emerald-50 text-emerald-800 border-emerald-200'
                                : 'bg-amber-50 text-amber-800 border-amber-200'
                            }`}
                          >
                            <Clock className="w-3 h-3" />
                            {windowOpen ? '24h Window Open' : 'Template Required (>24h)'}
                          </span>
                        )}
                      </div>
                    </div>
                  </div>

                  {/* Status + Assignment */}
                  <div className="flex items-center gap-2 flex-wrap sm:flex-nowrap shrink-0">
                    <div>
                      <label htmlFor="thread-status-select" className="sr-only">
                        Conversation status
                      </label>
                      <select
                        id="thread-status-select"
                        aria-label="Conversation status"
                        value={selectedItem.conversation.status}
                        disabled={savingMeta}
                        onChange={(e) =>
                          void patchConversation(selectedItem.conversation.id, {
                            status: e.target.value as ConversationStatus,
                          })
                        }
                        className="px-2.5 py-1.5 rounded-lg bg-slate-50 border border-slate-200 text-xs font-medium text-slate-800 focus:outline-none focus:border-slate-900"
                      >
                        {CONVERSATION_STATUSES.map((st) => (
                          <option key={st} value={st}>
                            {STATUS_LABELS[st]}
                          </option>
                        ))}
                      </select>
                    </div>

                    <div>
                      <label htmlFor="thread-assignee-select" className="sr-only">
                        Assign conversation
                      </label>
                      <select
                        id="thread-assignee-select"
                        aria-label="Assign conversation"
                        value={selectedItem.conversation.assigned_to ?? ''}
                        disabled={savingMeta}
                        onChange={(e) =>
                          void patchConversation(selectedItem.conversation.id, {
                            assigned_to: e.target.value || null,
                          })
                        }
                        className="px-2.5 py-1.5 rounded-lg bg-slate-50 border border-slate-200 text-xs font-medium text-slate-800 focus:outline-none focus:border-slate-900"
                      >
                        <option value="">Unassigned</option>
                        {members.map((m) => (
                          <option key={m.userId} value={m.userId}>
                            {formatMemberLabel(m, currentUserId)}
                          </option>
                        ))}
                      </select>
                    </div>
                  </div>
                </div>

                {/* Lead Tags */}
                <div className="flex flex-wrap items-center gap-1.5">
                  <Tag className="w-3.5 h-3.5 text-slate-400 mr-0.5" />
                  {selectedItem.contact.tags.map((tag) => (
                    <span
                      key={tag}
                      className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-slate-100 border border-slate-200 text-slate-700 text-[11px] font-medium"
                    >
                      {tag}
                      <button
                        type="button"
                        onClick={() => void handleRemoveTag(tag)}
                        aria-label={`Remove tag ${tag}`}
                        className="text-slate-400 hover:text-slate-800 cursor-pointer"
                      >
                        <X className="w-3 h-3" />
                      </button>
                    </span>
                  ))}
                  <form onSubmit={(e) => void handleAddTag(e)} className="inline-flex items-center gap-1">
                    <input
                      type="text"
                      value={tagDraft}
                      onChange={(e) => setTagDraft(e.target.value)}
                      aria-label="Add lead tag"
                      placeholder="Add tag..."
                      className="w-28 px-2 py-0.5 rounded-md bg-slate-50 border border-slate-200 text-[11px] text-slate-800 focus:outline-none focus:border-slate-900"
                    />
                    <button
                      type="submit"
                      aria-label="Save lead tag"
                      className="p-1 rounded-md border border-slate-200 bg-white hover:bg-slate-50 text-slate-700 cursor-pointer"
                    >
                      <Plus className="w-3 h-3" />
                    </button>
                  </form>

                  <div
                    role="group"
                    aria-label="Thread view mode"
                    className="ml-auto flex items-center gap-0.5 bg-slate-100 p-0.5 rounded-lg border border-slate-200"
                  >
                    <button
                      type="button"
                      onClick={() => setThreadView('chat')}
                      className={`px-2.5 py-1 rounded-md text-[11px] font-medium cursor-pointer transition-all ${
                        threadView === 'chat'
                          ? 'bg-white text-slate-900 shadow-2xs font-semibold'
                          : 'text-slate-600 hover:text-slate-900'
                      }`}
                    >
                      Chat
                    </button>
                    <button
                      type="button"
                      onClick={() => setThreadView('timeline')}
                      className={`px-2.5 py-1 rounded-md text-[11px] font-medium cursor-pointer transition-all ${
                        threadView === 'timeline'
                          ? 'bg-white text-slate-900 shadow-2xs font-semibold'
                          : 'text-slate-600 hover:text-slate-900'
                      }`}
                    >
                      Timeline
                    </button>
                  </div>
                </div>
              </div>

              {threadView === 'timeline' ? (
                <ContactTimelinePanel
                  key={selectedItem.contact.id}
                  orgId={orgId}
                  orgTimezone={orgTimezone}
                  isLiveAuthenticated={isLiveAuthenticated}
                  contact={selectedItem.contact}
                  messages={activeMessages}
                  demoSubmissions={demoSubmissions}
                  onContactUpdated={(updatedContact) => {
                    setItems((prev) =>
                      prev.map((item) =>
                        item.contact.id === updatedContact.id
                          ? { ...item, contact: updatedContact }
                          : item
                      )
                    )
                  }}
                />
              ) : (
                <>
              {/* Message Thread */}
              <div className="p-4 sm:p-5 space-y-4 overflow-y-auto flex-1 max-h-[420px] bg-slate-50/30">
                {loadingThread ? (
                  <div className="space-y-3">
                    <div className="h-12 w-2/3 rounded-xl bg-slate-200/70 animate-pulse" />
                    <div className="h-12 w-1/2 ml-auto rounded-xl bg-slate-200/70 animate-pulse" />
                  </div>
                ) : activeMessages.length === 0 ? (
                  <div className="py-12 text-center text-xs text-slate-400">
                    No messages in this conversation yet.
                  </div>
                ) : (
                  activeMessages.map((msg) => {
                    const isInbound = msg.direction === 'inbound'
                    const isTemplate = msg.sender_type === 'template' || msg.message_type === 'template'
                    return (
                      <div
                        key={msg.id}
                        className={`flex flex-col ${isInbound ? 'items-start' : 'items-end'}`}
                      >
                        <div className="flex items-center gap-1.5 mb-1 text-[11px] text-slate-400">
                          {isInbound && <User className="w-3 h-3" />}
                          <span>
                            {isInbound
                              ? getContactDisplayName(selectedItem)
                              : isTemplate
                                ? `Template (${msg.template_name ?? 'approved'})`
                                : 'You (Agent)'}
                          </span>
                          <span>·</span>
                          <span className="font-mono">{formatOrgTime(msg.sent_at, orgTimezone)}</span>
                          {!isInbound && (
                            <span className="inline-flex items-center gap-0.5 text-slate-500">
                              <CheckCheck className="w-3 h-3" />
                              {msg.delivery_status}
                            </span>
                          )}
                        </div>

                        <div
                          className={`max-w-[82%] p-3.5 rounded-xl text-xs sm:text-sm leading-relaxed ${
                            isInbound
                              ? 'bg-white text-slate-800 rounded-tl-xs border border-slate-200 shadow-2xs'
                              : isTemplate
                                ? 'bg-amber-50 text-amber-950 rounded-tr-xs border border-amber-200 shadow-2xs'
                                : 'bg-slate-900 text-white rounded-tr-xs shadow-2xs'
                          }`}
                        >
                          {msg.body || `[${msg.message_type}]`}
                        </div>
                      </div>
                    )
                  })
                )}
              </div>

              {/* Composer */}
              <div className="p-4 border-t border-slate-200 bg-white space-y-2.5">
                {actionNotice && (
                  <p role="status" className="text-[11px] text-emerald-700 font-medium">
                    {actionNotice}
                  </p>
                )}

                {/* Suggest-only AI Reply Draft & Estimated Lead Score */}
                <div className="space-y-2">
                  <div className="flex items-center justify-between gap-2 flex-wrap">
                    <div className="flex items-center gap-2 flex-wrap">
                      <button
                        type="button"
                        onClick={() => void handleGenerateAiDraft(false)}
                        disabled={draftingAi}
                        className="px-2.5 py-1 rounded-md bg-blue-50 hover:bg-blue-100 border border-blue-200 text-blue-800 text-xs font-medium flex items-center gap-1.5 cursor-pointer disabled:opacity-50"
                      >
                        <Sparkles className="w-3.5 h-3.5 text-blue-600" />
                        <span>{draftingAi ? 'Drafting...' : 'AI Draft & Score'}</span>
                      </button>

                      {selectedItem.conversation.ai_draft_reply && windowOpen && (
                        <button
                          type="button"
                          onClick={() => setReplyText(selectedItem.conversation.ai_draft_reply ?? '')}
                          className="px-2.5 py-1 rounded-md bg-slate-100 hover:bg-slate-200 border border-slate-200 text-slate-800 text-xs font-medium cursor-pointer"
                        >
                          Use Draft
                        </button>
                      )}
                    </div>

                    <span className="text-[10px] text-slate-500">
                      Suggest only · human sends · PII redacted · score is estimated
                    </span>
                  </div>

                  {activeAiAssist && (
                    <div className="rounded-lg bg-blue-50/70 border border-blue-200 p-2.5 space-y-1.5 text-xs">
                      <div className="flex items-center gap-2 flex-wrap">
                        <span className="font-semibold text-blue-900 uppercase text-[10px] px-1.5 py-0.5 rounded bg-white border border-blue-200">
                          {activeAiAssist.scoreTier} · {activeAiAssist.leadScore}/100 (est.)
                        </span>
                        <span className="text-blue-900/90">{activeAiAssist.rationale}</span>
                      </div>
                      {activeAiAssist.suggestedTags.length > 0 && (
                        <div className="flex items-center gap-1.5 flex-wrap">
                          <span className="text-[10px] text-blue-800/80">Suggested tags:</span>
                          {activeAiAssist.suggestedTags.map((tag) => {
                            const exists = selectedItem.contact.tags.some(
                              (t) => t.toLowerCase() === tag.toLowerCase()
                            )
                            return (
                              <button
                                key={tag}
                                type="button"
                                disabled={exists || savingMeta}
                                onClick={() => void handleApplySuggestedTag(tag)}
                                className={`text-[10px] px-1.5 py-0.5 rounded border ${
                                  exists
                                    ? 'bg-white/60 border-blue-100 text-blue-400 cursor-default'
                                    : 'bg-white border-blue-200 text-blue-800 hover:bg-blue-100 cursor-pointer'
                                }`}
                              >
                                {exists ? `#${tag}` : `+ ${tag}`}
                              </button>
                            )
                          })}
                        </div>
                      )}
                      {!windowOpen && (
                        <p className="text-[11px] text-amber-800">
                          Suggested copy (use as template inspiration — 24h window is closed): &ldquo;{activeAiAssist.draftReply}&rdquo;
                        </p>
                      )}
                    </div>
                  )}
                </div>

                {isWhatsApp && !windowOpen ? (
                  <form onSubmit={(e) => void handleSendReply(e)} className="space-y-2.5">
                    <div className="flex items-start gap-2 px-3 py-2 rounded-lg bg-amber-50 border border-amber-200 text-amber-900 text-xs">
                      <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5 text-amber-700" />
                      <span>
                        The 24-hour WhatsApp reply window is closed. Free-form replies are blocked —
                        choose an approved template message below to re-open the conversation.
                      </span>
                    </div>

                    <div className="space-y-2">
                      <div>
                        <label htmlFor="wa-template-select" className="sr-only">
                          Approved WhatsApp template
                        </label>
                        <select
                          id="wa-template-select"
                          value={selectedTemplateName}
                          onChange={(e) => {
                            setSelectedTemplateName(e.target.value)
                            setTemplateVars([])
                          }}
                          className="w-full px-3 py-2 rounded-lg bg-slate-50 border border-slate-300 text-xs sm:text-sm text-slate-800"
                        >
                          {templates.map((tpl) => (
                            <option key={tpl.name} value={tpl.name}>
                              {tpl.name} ({tpl.category})
                            </option>
                          ))}
                        </select>
                      </div>

                      {selectedTemplate && selectedTemplate.variableCount > 0 && (
                        <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                          {Array.from({ length: selectedTemplate.variableCount }).map((_, idx) => (
                            <input
                              key={idx}
                              type="text"
                              value={templateVars[idx] ?? ''}
                              onChange={(e) => {
                                const next = [...templateVars]
                                next[idx] = e.target.value
                                setTemplateVars(next)
                              }}
                              aria-label={`Template variable ${idx + 1}`}
                              placeholder={`Variable {{${idx + 1}}}`}
                              className="px-3 py-2 rounded-lg bg-slate-50 border border-slate-300 text-xs sm:text-sm text-slate-900"
                            />
                          ))}
                        </div>
                      )}
                    </div>

                    {selectedTemplate && (
                      <p className="text-xs text-slate-600 bg-slate-50 border border-slate-200 rounded-lg px-3 py-2">
                        Preview: {renderTemplatePreview(selectedTemplate, templateVars)}
                      </p>
                    )}

                    <div className="flex justify-end">
                      <button
                        type="submit"
                        disabled={sending || !selectedTemplate}
                        className="px-4 py-2 rounded-lg bg-slate-900 hover:bg-slate-800 text-white font-medium text-xs sm:text-sm flex items-center gap-1.5 cursor-pointer disabled:opacity-50"
                      >
                        <Send className="w-3.5 h-3.5" />
                        <span>{sending ? 'Sending...' : 'Send Template'}</span>
                      </button>
                    </div>
                  </form>
                ) : (
                  <form onSubmit={(e) => void handleSendReply(e)} className="flex gap-2">
                    <input
                      type="text"
                      value={replyText}
                      onChange={(e) => setReplyText(e.target.value)}
                      aria-label={`Reply to ${getContactDisplayName(selectedItem)}`}
                      placeholder={`Reply to ${getContactDisplayName(selectedItem)}...`}
                      className="flex-1 px-3.5 py-2.5 rounded-lg bg-slate-50 border border-slate-300 text-xs sm:text-sm text-slate-900 placeholder-slate-400 focus:outline-none focus:border-slate-900 focus:bg-white"
                    />
                    <button
                      type="submit"
                      disabled={sending || !replyText.trim()}
                      className="px-4 py-2.5 rounded-lg bg-slate-900 hover:bg-slate-800 text-white font-medium text-xs sm:text-sm transition-all flex items-center gap-1.5 cursor-pointer shadow-xs disabled:opacity-50"
                    >
                      <Send className="w-3.5 h-3.5 stroke-[2.2]" />
                      <span>{sending ? 'Sending...' : 'Send'}</span>
                    </button>
                  </form>
                )}
              </div>
                </>
              )}
            </>
          ) : (
            <div className="p-12 text-center text-xs text-slate-400 flex flex-col items-center justify-center flex-1">
              <MessageSquare className="w-8 h-8 text-slate-300 mb-2" />
              <p>Select a conversation to view messages and reply.</p>
            </div>
          )}
        </section>
      </div>
    </div>
  )
}
