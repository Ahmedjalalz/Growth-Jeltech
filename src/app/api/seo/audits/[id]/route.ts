import { NextResponse } from 'next/server'
import { z } from 'zod'
import { listUserOrgs } from '../../../../../lib/orgs'
import { createServerSupabaseClient } from '../../../../../lib/supabase/server'
import { analyzeCrawledSite } from '../../../../../modules/seo/analyzer'
import { getSeoAuditWithPages } from '../../../../../modules/seo/service'

const uuidSchema = z.string().uuid()

export async function GET(
  request: Request,
  context: { params: Promise<{ id: string }> }
) {
  try {
    const { id } = await context.params
    if (!uuidSchema.safeParse(id).success) {
      return NextResponse.json({ ok: false, error: 'Invalid audit ID' }, { status: 400 })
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

    const result = await getSeoAuditWithPages(supabase, org.id, id)
    if (!result) {
      return NextResponse.json({ ok: false, error: 'SEO audit not found' }, { status: 404 })
    }

    const siteExplorer = analyzeCrawledSite(result.audit, result.pages)
    return NextResponse.json({ ok: true, ...result, siteExplorer })
  } catch (err) {
    const message = err instanceof Error ? err.message : 'Failed to load SEO audit'
    return NextResponse.json({ ok: false, error: message }, { status: 500 })
  }
}
