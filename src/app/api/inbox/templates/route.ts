import { NextResponse } from 'next/server'
import { getMessagingProvider } from '../../../../integrations/meta'
import { listUserOrgs } from '../../../../lib/orgs'
import { createServerSupabaseClient } from '../../../../lib/supabase/server'
import { CHANNEL_PROVIDERS, type ChannelProvider } from '../../../../modules/inbox/schema'
import { listApprovedTemplates } from '../../../../modules/inbox/service'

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
    const rawProvider = url.searchParams.get('provider') ?? 'whatsapp'
    const channelProvider = CHANNEL_PROVIDERS.includes(rawProvider as ChannelProvider)
      ? (rawProvider as ChannelProvider)
      : null

    if (!channelProvider) {
      return NextResponse.json({ ok: false, error: 'Invalid provider' }, { status: 400 })
    }

    const provider = getMessagingProvider()
    const templates = await listApprovedTemplates(provider, channelProvider)
    return NextResponse.json({
      ok: true,
      mode: provider.mode,
      devMode: provider.devMode,
      templates,
    })
  } catch (err) {
    const message = err instanceof Error ? err.message : 'Failed to load templates'
    return NextResponse.json({ ok: false, error: message }, { status: 500 })
  }
}
