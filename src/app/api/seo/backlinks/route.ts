import { NextResponse } from 'next/server'
import { z } from 'zod'
import { SafeFetchError } from '../../../../lib/net/safe-fetch'
import { listUserOrgs } from '../../../../lib/orgs'
import { createServerSupabaseClient } from '../../../../lib/supabase/server'
import { backlinkOpportunitiesInputSchema } from '../../../../modules/seo/schema'
import {
  generateBacklinkOpportunities,
  listBacklinkOpportunities,
} from '../../../../modules/seo/service'

const postBodySchema = backlinkOpportunitiesInputSchema.extend({
  orgId: z.string().uuid().optional(),
})

async function resolveOrgContext(requestedOrgId?: string | null) {
  const supabase = await createServerSupabaseClient()
  const {
    data: { user },
    error: authErr,
  } = await supabase.auth.getUser()

  if (authErr || !user) {
    return { error: NextResponse.json({ ok: false, error: 'Unauthorized' }, { status: 401 }) }
  }

  const orgs = await listUserOrgs(supabase)
  if (orgs.length === 0) {
    return { error: NextResponse.json({ ok: false, error: 'No organization found' }, { status: 403 }) }
  }

  const org = requestedOrgId ? orgs.find((o) => o.id === requestedOrgId) : orgs[0]
  if (!org) {
    return { error: NextResponse.json({ ok: false, error: 'Forbidden organization' }, { status: 403 }) }
  }

  return { supabase, org }
}

export async function GET(request: Request) {
  try {
    const url = new URL(request.url)
    const ctx = await resolveOrgContext(url.searchParams.get('orgId'))
    if ('error' in ctx) return ctx.error

    const items = await listBacklinkOpportunities(ctx.supabase, ctx.org.id)
    return NextResponse.json({ ok: true, items })
  } catch (err) {
    const message = err instanceof Error ? err.message : 'Failed to list backlink opportunities'
    return NextResponse.json({ ok: false, error: message }, { status: 500 })
  }
}

export async function POST(request: Request) {
  try {
    const raw = await request.json().catch(() => null)
    const parsed = postBodySchema.safeParse(raw)
    if (!parsed.success) {
      return NextResponse.json(
        { ok: false, error: parsed.error.issues[0]?.message ?? 'Invalid request body' },
        { status: 400 }
      )
    }

    const ctx = await resolveOrgContext(parsed.data.orgId)
    if ('error' in ctx) return ctx.error

    const { record, cached, websiteContextUsed } = await generateBacklinkOpportunities(
      ctx.supabase,
      ctx.org.id,
      {
        businessName: parsed.data.businessName,
        niche: parsed.data.niche,
        location: parsed.data.location,
        siteUrl: parsed.data.siteUrl,
        auditId: parsed.data.auditId,
        force: parsed.data.force,
      }
    )

    return NextResponse.json(
      { ok: true, record, cached, websiteContextUsed },
      { status: cached ? 200 : 201 }
    )
  } catch (err) {
    if (err instanceof SafeFetchError) {
      return NextResponse.json({ ok: false, error: err.message, code: err.code }, { status: 400 })
    }
    const message = err instanceof Error ? err.message : 'Failed to generate backlink opportunities'
    return NextResponse.json({ ok: false, error: message }, { status: 500 })
  }
}
