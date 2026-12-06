import { NextResponse } from 'next/server'
import { z } from 'zod'
import { listUserOrgs } from '../../../../../../lib/orgs'
import { createServerSupabaseClient } from '../../../../../../lib/supabase/server'
import { analyzeCrawledSite } from '../../../../../../modules/seo/analyzer'
import { processCrawlChunk } from '../../../../../../modules/seo/crawler'
import { seoAuditSchema } from '../../../../../../modules/seo/schema'
import {
  generateSeoReportForAudit,
  getSeoAuditWithPages,
  runDeterministicChecksForAudit,
  runPageSpeedForAudit,
} from '../../../../../../modules/seo/service'

const uuidSchema = z.string().uuid()
const bodySchema = z.object({
  orgId: z.string().uuid().optional(),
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

    const { data: auditRow, error: fetchErr } = await supabase
      .from('seo_audits')
      .select('*')
      .eq('id', id)
      .eq('org_id', org.id)
      .maybeSingle()

    if (fetchErr) throw fetchErr
    if (!auditRow) {
      return NextResponse.json({ ok: false, error: 'SEO audit not found' }, { status: 404 })
    }

    const audit = seoAuditSchema.parse(auditRow)
    let done = audit.status === 'completed' || audit.status === 'failed'

    if (!done) {
      const chunkResult = await processCrawlChunk(supabase, audit)
      done = chunkResult.done

      if (done) {
        await runDeterministicChecksForAudit(supabase, org.id, audit.id)
        try {
          await runPageSpeedForAudit(supabase, org.id, audit.id)
        } catch {
          // Non-fatal: transient PageSpeed errors should not fail the audit
        }
        try {
          await generateSeoReportForAudit(supabase, org.id, audit.id)
        } catch {
          // Non-fatal: report can also be generated on demand
        }
      }
    }

    const full = await getSeoAuditWithPages(supabase, org.id, audit.id)
    const activeAudit = full?.audit ?? audit
    const activePages = full?.pages ?? []
    const siteExplorer = analyzeCrawledSite(activeAudit, activePages)
    return NextResponse.json({
      ok: true,
      done,
      audit: activeAudit,
      pages: activePages,
      findings: full?.findings ?? [],
      siteExplorer,
    })
  } catch (err) {
    const message = err instanceof Error ? err.message : 'Failed to advance SEO crawl'
    return NextResponse.json({ ok: false, error: message }, { status: 500 })
  }
}
