import { NextResponse } from 'next/server'
import { getMessagingProvider } from '../../../../integrations/meta'
import { listUserOrgs } from '../../../../lib/orgs'
import { createServerSupabaseClient } from '../../../../lib/supabase/server'
import {
  CHANNEL_PROVIDERS,
  type ChannelProvider,
  CONVERSATION_STATUSES,
  type ConversationStatus,
} from '../../../../modules/inbox/schema'
import {
  listInboxConversations,
  listOrgMembersForAssignment,
} from '../../../../modules/inbox/service'

export async function GET(request: Request) {
  try {
    const supabase = await createServerSupabaseClient()
    const {
      data: { user },
      error: authErr,
    } = await supabase.auth.getUser()

    if (authErr || !user) {
      return NextResponse.json({ ok: false, error: 'Unauthorized' }, { status: 401 })
    }

    const orgs = await listUserOrgs(supabase)
    if (orgs.length === 0) {
      return NextResponse.json({ ok: false, error: 'No organization found' }, { status: 403 })
    }

    const url = new URL(request.url)
    const requestedOrgId = url.searchParams.get('orgId')
    const org = requestedOrgId ? orgs.find((o) => o.id === requestedOrgId) : orgs[0]
    if (!org) {
      return NextResponse.json({ ok: false, error: 'Forbidden organization' }, { status: 403 })
    }

    const rawProvider = url.searchParams.get('provider')
    const providerFilter =
      rawProvider && CHANNEL_PROVIDERS.includes(rawProvider as ChannelProvider)
        ? (rawProvider as ChannelProvider)
        : undefined

    const rawStatus = url.searchParams.get('status')
    const statusFilter =
      rawStatus && CONVERSATION_STATUSES.includes(rawStatus as ConversationStatus)
        ? (rawStatus as ConversationStatus)
        : undefined

    const assignedTo = url.searchParams.get('assignedTo')?.trim() || undefined
    const tag = url.searchParams.get('tag')?.trim() || undefined
    const search = url.searchParams.get('q')?.trim() || undefined

    const [conversations, members] = await Promise.all([
      listInboxConversations(supabase, org.id, {
        provider: providerFilter,
        status: statusFilter,
        assignedTo,
        tag,
        search,
      }),
      listOrgMembersForAssignment(supabase, org.id),
    ])

    const messagingProvider = getMessagingProvider()
    return NextResponse.json({
      ok: true,
      mode: messagingProvider.mode,
      devMode: messagingProvider.devMode,
      currentUserId: user.id,
      conversations,
      members,
    })
  } catch (err) {
    const message = err instanceof Error ? err.message : 'Failed to list inbox conversations'
    return NextResponse.json({ ok: false, error: message }, { status: 500 })
  }
}
