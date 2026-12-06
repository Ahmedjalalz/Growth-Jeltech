import { NextResponse } from 'next/server'
import { z } from 'zod'
import { listUserOrgs } from '../../../../lib/orgs'
import { createServerSupabaseClient } from '../../../../lib/supabase/server'
import { compareTwoSites } from '../../../../modules/seo/analyzer'
import { getSeoAuditWithPages } from '../../../../modules/seo/service'

const uuidSchema = z.string().uuid()

export async function GET(request: Request) {
  try {
    const url = new URL(request.url)
    const primaryAuditId = url.searchParams.get('primaryAuditId')
    const competitorAuditId = url.searchParams.get('competitorAuditId')
    const requestedOrgId = url.searchParams.get('orgId')

    if (
      !primaryAuditId ||
      !competitorAuditId ||
      !uuidSchema.safeParse(primaryAuditId).success ||
      !uuidSchema.safeParse(competitorAuditId).success
    ) {
      return NextResponse.json(
        { ok: false, error: 'Valid primaryAuditId and competitorAuditId are required' },
        { status: 400 }
      )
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

    const [primaryData, competitorData] = await Promise.all([
      getSeoAuditWithPages(supabase, org.id, primaryAuditId),
      getSeoAuditWithPages(supabase, org.id, competitorAuditId),
    ])

    if (!primaryData || !competitorData) {
      return NextResponse.json({ ok: false, error: 'One or both audits not found' }, { status: 404 })
    }

    const comparison = compareTwoSites(
      primaryData.audit,
      primaryData.pages,
      competitorData.audit,
      competitorData.pages
    )

    return NextResponse.json({ ok: true, comparison })
  } catch (err) {
    const message = err instanceof Error ? err.message : 'Failed to compare competitor sites'
    return NextResponse.json({ ok: false, error: message }, { status: 500 })
  }
}
