import { NextResponse } from 'next/server'
import { z } from 'zod'
import { getMessagingProvider } from '../../../../integrations/meta'
import { listUserOrgs } from '../../../../lib/orgs'
import { createServerSupabaseClient } from '../../../../lib/supabase/server'
import { InboxValidationError, seedMockInboxForOrg } from '../../../../modules/inbox/service'

const postBodySchema = z.object({
  orgId: z.string().uuid().optional(),
})

export async function POST(request: Request) {
  try {
    const provider = getMessagingProvider()
    if (provider.mode !== 'mock') {
      return NextResponse.json(
        { ok: false, error: 'Demo inbox seeding is disabled when live providers are active.' },
        { status: 403 }
      )
    }

    const raw = await request.json().catch(() => ({}))
    const parsed = postBodySchema.safeParse(raw)
    if (!parsed.success) {
      return NextResponse.json({ ok: false, error: 'Invalid request body' }, { status: 400 })
    }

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

    const org = parsed.data.orgId ? orgs.find((o) => o.id === parsed.data.orgId) : orgs[0]
    if (!org) {
      return NextResponse.json({ ok: false, error: 'Forbidden organization' }, { status: 403 })
    }

    const summary = await seedMockInboxForOrg(supabase, org.id, provider)
    return NextResponse.json({ ok: true, summary })
  } catch (err) {
    if (err instanceof InboxValidationError) {
      return NextResponse.json({ ok: false, error: err.message }, { status: 400 })
    }
    const message = err instanceof Error ? err.message : 'Failed to seed demo inbox'
    return NextResponse.json({ ok: false, error: message }, { status: 500 })
  }
}
