import { NextResponse } from 'next/server'
import { z } from 'zod'
import { listUserOrgs } from '../../../../../lib/orgs'
import { createServerSupabaseClient } from '../../../../../lib/supabase/server'
import { compareSeoAudits } from '../../../../../modules/seo/service'

const uuidSchema = z.string().uuid()

export async function GET(request: Request) {
  try {
    const url = new URL(request.url)
    const currentId = url.searchParams.get('currentId')
    const previousId = url.searchParams.get('previousId') ?? undefined
    const requestedOrgId = url.searchParams.get('orgId')

    if (!currentId || !uuidSchema.safeParse(currentId).success) {
      return NextResponse.json({ ok: false, error: 'Valid currentId is required' }, { status: 400 })
    }
    if (previousId && !uuidSchema.safeParse(previousId).success) {
      return NextResponse.json({ ok: false, error: 'Invalid previousId' }, { status: 400 })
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

    const org = requestedOrgId ? orgs.find((o) => o.id === requestedOrgId) : orgs[0]
    if (!org) {
      return NextResponse.json({ ok: false, error: 'Forbidden organization' }, { status: 403 })
    }

    const comparison = await compareSeoAudits(supabase, org.id, currentId, previousId)
    if (!comparison) {
      return NextResponse.json({ ok: false, error: 'SEO audit not found' }, { status: 404 })
    }

    return NextResponse.json({ ok: true, comparison })
  } catch (err) {
    const message = err instanceof Error ? err.message : 'Failed to compare SEO audits'
    return NextResponse.json({ ok: false, error: message }, { status: 500 })
  }
}
