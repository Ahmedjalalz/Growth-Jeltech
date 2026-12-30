import { NextResponse } from 'next/server'
import { z } from 'zod'
import { listUserOrgs } from '../../../../../../lib/orgs'
import { createServerSupabaseClient } from '../../../../../../lib/supabase/server'
import { getContactTimeline } from '../../../../../../modules/inbox/service'

const uuidSchema = z.string().uuid()

export async function GET(
  request: Request,
  context: { params: Promise<{ id: string }> }
) {
  try {
    const { id } = await context.params
    if (!uuidSchema.safeParse(id).success) {
      return NextResponse.json({ ok: false, error: 'Invalid contact ID' }, { status: 400 })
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

    const url = new URL(request.url)
    const requestedOrgId = url.searchParams.get('orgId')
    const org = requestedOrgId ? orgs.find((o) => o.id === requestedOrgId) : orgs[0]
    if (!org) {
      return NextResponse.json({ ok: false, error: 'Forbidden organization' }, { status: 403 })
    }

    const timeline = await getContactTimeline(supabase, org.id, id)
    if (!timeline) {
      return NextResponse.json({ ok: false, error: 'Contact not found' }, { status: 404 })
    }

    return NextResponse.json({ ok: true, ...timeline })
  } catch (err) {
    const message = err instanceof Error ? err.message : 'Failed to load contact timeline'
    return NextResponse.json({ ok: false, error: message }, { status: 500 })
  }
}
