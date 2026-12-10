import { NextResponse } from 'next/server'
import { getSeoMetricsProvider } from '../../../../integrations/seo-metrics'
import { validatePublicUrl } from '../../../../lib/net/safe-fetch'
import { listUserOrgs } from '../../../../lib/orgs'
import { createServerSupabaseClient } from '../../../../lib/supabase/server'
import { countSitemapUrls } from '../../../../modules/seo/checks'
import { parseRobotsTxt } from '../../../../modules/seo/robots'

export async function GET(request: Request) {
  try {
    const url = new URL(request.url)
    const requestedOrgId = url.searchParams.get('orgId')
    const rawSiteUrl = url.searchParams.get('siteUrl')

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

    // Resolve latest audit for crawled link stats & fallback siteUrl
    const { data: latestAudit } = await supabase
      .from('seo_audits')
      .select('id, seed_url, normalized_origin, robots_txt_raw, pages_crawled')
      .eq('org_id', org.id)
      .order('created_at', { ascending: false })
      .limit(1)
      .maybeSingle()

    const targetUrl = rawSiteUrl?.trim() || (latestAudit?.seed_url as string | undefined)
    if (!targetUrl) {
      return NextResponse.json({
        ok: true,
        metrics: null,
        crawledStats: { pagesCrawled: 0, discoveredLinks: 0, sitemapUrlCount: 0 },
      })
    }

    const validated = validatePublicUrl(
      /^https?:\/\//i.test(targetUrl) ? targetUrl : `https://${targetUrl}`
    )

    let discoveredLinks = 0
    if (latestAudit?.id) {
      const { data: pageRows } = await supabase
        .from('seo_pages')
        .select('links_found')
        .eq('audit_id', latestAudit.id)
        .eq('org_id', org.id)

      const uniqueLinks = new Set<string>()
      for (const row of pageRows ?? []) {
        if (Array.isArray(row.links_found)) {
          for (const l of row.links_found) {
            if (typeof l === 'string') uniqueLinks.add(l)
          }
        }
      }
      discoveredLinks = uniqueLinks.size
    }

    const provider = getSeoMetricsProvider()
    const declaredSitemaps =
      typeof latestAudit?.robots_txt_raw === 'string'
        ? parseRobotsTxt(latestAudit.robots_txt_raw).sitemaps
        : []

    const [metrics, sitemapUrlCount] = await Promise.all([
      provider.getDomainMetrics(validated.toString()),
      countSitemapUrls(validated.origin, declaredSitemaps),
    ])

    return NextResponse.json({
      ok: true,
      metrics,
      crawledStats: {
        pagesCrawled: (latestAudit?.pages_crawled as number | undefined) ?? 0,
        discoveredLinks,
        sitemapUrlCount,
      },
    })
  } catch (err) {
    const message = err instanceof Error ? err.message : 'Failed to load domain metrics'
    return NextResponse.json({ ok: false, error: message }, { status: 500 })
  }
}
