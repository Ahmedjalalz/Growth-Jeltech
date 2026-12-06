import { NextResponse } from 'next/server'
import { z } from 'zod'
import { listUserOrgs } from '../../../../../../lib/orgs'
import { createServerSupabaseClient } from '../../../../../../lib/supabase/server'
import { generateSeoReportForAudit } from '../../../../../../modules/seo/service'

const uuidSchema = z.string().uuid()
const bodySchema = z.object({
  orgId: z.string().uuid().optional(),
  force: z.boolean().optional(),
})

export async function POST(
  request: Request,
  context: { params: Promise<{ id: string }> }
) {
  try {
    const { id } = await context.params
    if (!uuidSchema.safeParse(id).success) {
      return NextResponse.json({ ok: false, error: 'Invalid audit ID' }, { status: 400 })
    }

    const rawBody = await request.json().catch(() => ({}))
    const parsed = bodySchema.safeParse(rawBody)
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

    const result = await generateSeoReportForAudit(supabase, org.id, id, {
      force: parsed.data.force,
    })

    return NextResponse.json({ ok: true, ...result })
  } catch (err) {
    const message = err instanceof Error ? err.message : 'Failed to generate SEO report'
    return NextResponse.json({ ok: false, error: message }, { status: 500 })
  }
}
