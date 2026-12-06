import { safeFetch, type SafeFetchOptions } from '../../lib/net/safe-fetch'
import { isUrlAllowedByRobots, parseRobotsTxt } from './robots'
import type { SeoAuditRecord, SeoFindingSeverity, SeoPageRecord } from './schema'

export interface NewSeoFinding {
  page_id: string | null
  check_key: string
  severity: SeoFindingSeverity
  title: string
  details: Record<string, unknown>
}

export interface DeterministicChecksResult {
  score: number
  summary: {
    pagesAnalyzed: number
    totalFindings: number
    critical: number
    warning: number
    info: number
    byCheck: Record<string, number>
    byCategory: {
      technical: number
      onPage: number
      schema: number
      aiGeo: number
    }
  }
  findings: NewSeoFinding[]
}

function decodeBasicEntities(value: string): string {
  return value
    .replace(/&amp;/gi, '&')
    .replace(/&lt;/gi, '<')
    .replace(/&gt;/gi, '>')
    .replace(/&quot;/gi, '"')
    .replace(/&#39;/gi, "'")
    .replace(/\s+/g, ' ')
    .trim()
}

export function extractAttr(tag: string, attrName: string): string | null {
  const regex = new RegExp(
    `\\b${attrName}\\s*=\\s*(?:"([^"]*)"|'([^']*)'|([^\\s>]+))`,
    'i'
  )
  const match = regex.exec(tag)
  if (!match) return null
  const raw = match[1] ?? match[2] ?? match[3] ?? ''
  return decodeBasicEntities(raw)
}

export function extractTitle(html: string): string | null {
  const match = /<title\b[^>]*>([\s\S]*?)<\/title>/i.exec(html)
  if (!match) return null
  const text = decodeBasicEntities(match[1].replace(/<[^>]+>/g, ' '))
  return text.length > 0 ? text : null
}

export function extractMetaContent(html: string, metaName: string): string | null {
  const target = metaName.toLowerCase()
  const metaRegex = /<meta\b[^>]*>/gi
  let match: RegExpExecArray | null
  while ((match = metaRegex.exec(html)) !== null) {
    const tag = match[0]
    const name = extractAttr(tag, 'name')?.toLowerCase()
    const prop = extractAttr(tag, 'property')?.toLowerCase()
    if (name === target || prop === target) {
      return extractAttr(tag, 'content')
    }
  }
  return null
}

export function extractH1Texts(html: string): string[] {
  const h1Regex = /<h1\b[^>]*>([\s\S]*?)<\/h1>/gi
  const results: string[] = []
  let match: RegExpExecArray | null
  while ((match = h1Regex.exec(html)) !== null) {
    const text = decodeBasicEntities(match[1].replace(/<[^>]+>/g, ' '))
    results.push(text)
  }
  return results
}

export function extractCanonicalUrl(html: string): string | null {
  const linkRegex = /<link\b[^>]*>/gi
  let match: RegExpExecArray | null
  while ((match = linkRegex.exec(html)) !== null) {
    const tag = match[0]
    const rel = extractAttr(tag, 'rel')?.toLowerCase()
    if (!rel) continue
    const tokens = rel.split(/\s+/)
    if (tokens.includes('canonical')) {
      return extractAttr(tag, 'href')
    }
  }
  return null
}

export function countImagesWithoutAlt(html: string): { totalImages: number; missingAlt: number } {
  const imgRegex = /<img\b[^>]*>/gi
  let totalImages = 0
  let missingAlt = 0
  let match: RegExpExecArray | null
  while ((match = imgRegex.exec(html)) !== null) {
    totalImages += 1
    const alt = extractAttr(match[0], 'alt')
    if (alt === null) {
      missingAlt += 1
    }
  }
  return { totalImages, missingAlt }
}

export function hasValidSchemaOrg(html: string): {
  hasJsonLd: boolean
  hasMicrodata: boolean
  invalidJsonLdCount: number
} {
  const scriptRegex = /<script\b[^>]*type\s*=\s*(?:"application\/ld\+json"|'application\/ld\+json'|application\/ld\+json)[^>]*>([\s\S]*?)<\/script>/gi
  let hasJsonLd = false
  let invalidJsonLdCount = 0
  let match: RegExpExecArray | null

  while ((match = scriptRegex.exec(html)) !== null) {
    const rawJson = match[1].trim()
    if (!rawJson) {
      invalidJsonLdCount += 1
      continue
    }
    try {
      JSON.parse(rawJson)
      hasJsonLd = true
    } catch {
      invalidJsonLdCount += 1
    }
  }

  const hasMicrodata = /\bitemtype\s*=\s*(?:"https?:\/\/schema\.org\/|'https?:\/\/schema\.org\/)/i.test(html)
  return { hasJsonLd, hasMicrodata, invalidJsonLdCount }
}

export function hasMobileViewport(html: string): boolean {
  const viewport = extractMetaContent(html, 'viewport')
  if (!viewport) return false
  return /width\s*=\s*device-width/i.test(viewport)
}

export function extractVisibleWordCount(html: string): number {
  const withoutScripts = html
    .replace(/<script\b[^>]*>[\s\S]*?<\/script>/gi, ' ')
    .replace(/<style\b[^>]*>[\s\S]*?<\/style>/gi, ' ')
    .replace(/<[^>]+>/g, ' ')
  const cleaned = decodeBasicEntities(withoutScripts)
  if (!cleaned) return 0
  return cleaned.split(/\s+/).length
}

/**
 * Checks whether `/llms.txt` is reachable for AI / GEO readiness.
 */
export async function checkLlmsTxtExists(
  normalizedOrigin: string,
  fetchOptions: SafeFetchOptions = {}
): Promise<boolean> {
  try {
    const res = await safeFetch(`${normalizedOrigin}/llms.txt`, {
      maxBytes: 131_072,
      timeoutMs: 5_000,
      maxRedirects: 2,
      ...fetchOptions,
    })
    return res.status >= 200 && res.status < 300 && res.body.trim().length > 0
  } catch {
    return false
  }
}

/**
 * Checks whether `/sitemap.xml` is reachable for the audit origin.
 */
export async function checkSitemapExists(
  normalizedOrigin: string,
  fetchOptions: SafeFetchOptions = {}
): Promise<boolean> {
  try {
    const res = await safeFetch(`${normalizedOrigin}/sitemap.xml`, {
      maxBytes: 262_144,
      timeoutMs: 5_000,
      maxRedirects: 2,
      ...fetchOptions,
    })
    return res.status >= 200 && res.status < 300 && res.body.trim().length > 0
  } catch {
    return false
  }
}

/**
 * Fetches `/sitemap.xml` (or declared sitemap URL) and counts real `<loc>` entries.
 */
export async function countSitemapUrls(
  normalizedOrigin: string,
  sitemapUrls: string[] = [],
  fetchOptions: SafeFetchOptions = {}
): Promise<number> {
  const candidates = sitemapUrls.length > 0 ? sitemapUrls.slice(0, 2) : [`${normalizedOrigin}/sitemap.xml`]
  for (const candidate of candidates) {
    try {
      const res = await safeFetch(candidate, {
        maxBytes: 524_288,
        timeoutMs: 4_000,
        maxRedirects: 2,
        ...fetchOptions,
      })
      if (res.status < 200 || res.status >= 300) continue
      const matches = res.body.match(/<loc>\s*([^<]+?)\s*<\/loc>/gi)
      if (matches && matches.length > 0) {
        return matches.length
      }
    } catch {
      continue
    }
  }
  return 0
}

/**
 * Runs deterministic SEO checks across an audit's configuration and crawled pages.
 */
export function runDeterministicChecks(input: {
  audit: Pick<SeoAuditRecord, 'seed_url' | 'normalized_origin' | 'robots_txt_raw'>
  pages: SeoPageRecord[]
  hasSitemap?: boolean
  hasLlmsTxt?: boolean
}): DeterministicChecksResult {
  const findings: NewSeoFinding[] = []
  const { audit, pages } = input

  // 1. HTTPS check
  if (!audit.seed_url.startsWith('https://')) {
    findings.push({
      page_id: null,
      check_key: 'https_enabled',
      severity: 'critical',
      title: 'Site is not served over HTTPS',
      details: { seedUrl: audit.seed_url },
    })
  }

  // 2. robots.txt & sitemap.xml checks
  const robotsRaw = audit.robots_txt_raw ?? ''
  const parsedRobots = parseRobotsTxt(robotsRaw)
  if (!robotsRaw.trim()) {
    findings.push({
      page_id: null,
      check_key: 'robots_txt',
      severity: 'warning',
      title: 'Missing or empty robots.txt',
      details: { origin: audit.normalized_origin },
    })
  } else if (!isUrlAllowedByRobots(`${audit.normalized_origin}/`, parsedRobots)) {
    findings.push({
      page_id: null,
      check_key: 'robots_txt',
      severity: 'critical',
      title: 'robots.txt blocks crawling of the root URL',
      details: { origin: audit.normalized_origin },
    })
  }

  const hasSitemapInRobots = parsedRobots.sitemaps.length > 0
  if (!hasSitemapInRobots && input.hasSitemap === false) {
    findings.push({
      page_id: null,
      check_key: 'sitemap_xml',
      severity: 'warning',
      title: 'No XML sitemap found at /sitemap.xml or declared in robots.txt',
      details: { origin: audit.normalized_origin },
    })
  }

  // 2b. AI / GEO Readiness: /llms.txt & AI crawler directives
  if (input.hasLlmsTxt === false) {
    findings.push({
      page_id: null,
      check_key: 'llms_txt',
      severity: 'info',
      title: 'No /llms.txt file found for AI answer-engine (GEO) readiness',
      details: { origin: audit.normalized_origin },
    })
  }

  const aiCrawlers = ['GPTBot', 'ClaudeBot', 'PerplexityBot', 'Google-Extended']
  const blockedAiBots = aiCrawlers.filter(
    (bot) => !isUrlAllowedByRobots(`${audit.normalized_origin}/`, parseRobotsTxt(robotsRaw, bot))
  )
  if (blockedAiBots.length > 0) {
    findings.push({
      page_id: null,
      check_key: 'ai_crawlers',
      severity: 'info',
      title: `robots.txt blocks AI crawlers: ${blockedAiBots.join(', ')}`,
      details: { origin: audit.normalized_origin, blockedAiBots },
    })
  }

  // Build map of broken crawled URLs for internal link checks
  const brokenUrls = new Set<string>()
  for (const page of pages) {
    if (page.error_message || (page.status_code !== null && page.status_code >= 400)) {
      brokenUrls.add(page.url)
    }
  }

  // 3. Per-page checks
  for (const page of pages) {
    if (page.error_message || (page.status_code !== null && page.status_code >= 400)) {
      findings.push({
        page_id: page.id,
        check_key: 'broken_page',
        severity: 'critical',
        title: `Page returned ${page.status_code ?? 'an error'}`,
        details: {
          url: page.url,
          statusCode: page.status_code,
          errorMessage: page.error_message,
        },
      })
      continue
    }

    if (!page.url.startsWith('https://') && audit.seed_url.startsWith('https://')) {
      findings.push({
        page_id: page.id,
        check_key: 'https_enabled',
        severity: 'warning',
        title: 'Internal page uses HTTP instead of HTTPS',
        details: { url: page.url },
      })
    }

    const brokenTargets = page.links_found.filter((link) => brokenUrls.has(link))
    if (brokenTargets.length > 0) {
      findings.push({
        page_id: page.id,
        check_key: 'broken_links',
        severity: 'warning',
        title: `Page links to ${brokenTargets.length} broken internal URL(s)`,
        details: { url: page.url, brokenTargets: brokenTargets.slice(0, 10) },
      })
    }

    const html = page.html_snapshot
    if (!html) continue

    // Title
    const title = extractTitle(html)
    if (!title) {
      findings.push({
        page_id: page.id,
        check_key: 'title_length',
        severity: 'critical',
        title: 'Missing <title> tag',
        details: { url: page.url },
      })
    } else if (title.length < 30 || title.length > 60) {
      findings.push({
        page_id: page.id,
        check_key: 'title_length',
        severity: 'warning',
        title:
          title.length < 30
            ? `Title tag is too short (${title.length} chars, recommended 30–60)`
            : `Title tag is too long (${title.length} chars, recommended 30–60)`,
        details: { url: page.url, length: title.length, title },
      })
    }

    // Meta description
    const metaDesc = extractMetaContent(html, 'description')
    if (!metaDesc) {
      findings.push({
        page_id: page.id,
        check_key: 'meta_description',
        severity: 'warning',
        title: 'Missing meta description',
        details: { url: page.url },
      })
    } else if (metaDesc.length < 70 || metaDesc.length > 160) {
      findings.push({
        page_id: page.id,
        check_key: 'meta_description',
        severity: 'info',
        title:
          metaDesc.length < 70
            ? `Meta description is short (${metaDesc.length} chars, recommended 70–160)`
            : `Meta description is long (${metaDesc.length} chars, recommended 70–160)`,
        details: { url: page.url, length: metaDesc.length },
      })
    }

    // H1s
    const h1s = extractH1Texts(html)
    if (h1s.length === 0) {
      findings.push({
        page_id: page.id,
        check_key: 'h1_count',
        severity: 'critical',
        title: 'Missing <h1> heading',
        details: { url: page.url },
      })
    } else if (h1s.length > 1) {
      findings.push({
        page_id: page.id,
        check_key: 'h1_count',
        severity: 'warning',
        title: `Multiple <h1> headings found (${h1s.length})`,
        details: { url: page.url, count: h1s.length },
      })
    }

    // Canonical
    const canonical = extractCanonicalUrl(html)
    if (!canonical) {
      findings.push({
        page_id: page.id,
        check_key: 'canonical_tag',
        severity: 'warning',
        title: 'Missing canonical link tag',
        details: { url: page.url },
      })
    } else {
      try {
        new URL(canonical, page.url)
      } catch {
        findings.push({
          page_id: page.id,
          check_key: 'canonical_tag',
          severity: 'warning',
          title: 'Invalid canonical URL',
          details: { url: page.url, canonical },
        })
      }
    }

    // Image alt text
    const imgStats = countImagesWithoutAlt(html)
    if (imgStats.missingAlt > 0) {
      findings.push({
        page_id: page.id,
        check_key: 'image_alt_text',
        severity: 'warning',
        title: `${imgStats.missingAlt} of ${imgStats.totalImages} image(s) missing alt attribute`,
        details: { url: page.url, ...imgStats },
      })
    }

    // Schema.org
    const schemaInfo = hasValidSchemaOrg(html)
    if (schemaInfo.invalidJsonLdCount > 0) {
      findings.push({
        page_id: page.id,
        check_key: 'schema_org',
        severity: 'warning',
        title: `Found ${schemaInfo.invalidJsonLdCount} invalid JSON-LD script block(s)`,
        details: { url: page.url, ...schemaInfo },
      })
    } else if (!schemaInfo.hasJsonLd && !schemaInfo.hasMicrodata) {
      findings.push({
        page_id: page.id,
        check_key: 'schema_org',
        severity: 'info',
        title: 'No Schema.org structured data detected',
        details: { url: page.url },
      })
    }

    // Mobile viewport
    if (!hasMobileViewport(html)) {
      findings.push({
        page_id: page.id,
        check_key: 'mobile_viewport',
        severity: 'critical',
        title: 'Missing mobile viewport meta tag (width=device-width)',
        details: { url: page.url },
      })
    }

    // Open Graph social/AI preview metadata
    const ogTitle = extractMetaContent(html, 'og:title')
    const ogDesc = extractMetaContent(html, 'og:description')
    if (!ogTitle || !ogDesc) {
      findings.push({
        page_id: page.id,
        check_key: 'open_graph',
        severity: 'warning',
        title: 'Missing Open Graph tags (og:title / og:description)',
        details: { url: page.url, hasOgTitle: Boolean(ogTitle), hasOgDescription: Boolean(ogDesc) },
      })
    }

    // Thin content / E-E-A-T depth
    const wordCount = extractVisibleWordCount(html)
    if (wordCount > 0 && wordCount < 300) {
      findings.push({
        page_id: page.id,
        check_key: 'thin_content',
        severity: 'info',
        title: `Thin page content (${wordCount} words, recommended >= 300)`,
        details: { url: page.url, wordCount },
      })
    }
  }

  let critical = 0
  let warning = 0
  let info = 0
  const byCheck: Record<string, number> = {}
  const byCategory = {
    technical: 0,
    onPage: 0,
    schema: 0,
    aiGeo: 0,
  }

  for (const f of findings) {
    if (f.severity === 'critical') critical += 1
    else if (f.severity === 'warning') warning += 1
    else info += 1
    byCheck[f.check_key] = (byCheck[f.check_key] ?? 0) + 1

    if (f.check_key === 'schema_org' || f.check_key === 'open_graph') {
      byCategory.schema += 1
    } else if (f.check_key === 'llms_txt' || f.check_key === 'ai_crawlers') {
      byCategory.aiGeo += 1
    } else if (
      f.check_key === 'title_length' ||
      f.check_key === 'meta_description' ||
      f.check_key === 'h1_count' ||
      f.check_key === 'image_alt_text' ||
      f.check_key === 'thin_content'
    ) {
      byCategory.onPage += 1
    } else {
      byCategory.technical += 1
    }
  }

  const pageDivisor = Math.max(1, pages.length)
  const penalty = Math.min(
    100,
    Math.round((critical * 12 + warning * 4 + info * 1) / Math.sqrt(pageDivisor))
  )
  const score = Math.max(0, 100 - penalty)

  return {
    score,
    summary: {
      pagesAnalyzed: pages.length,
      totalFindings: findings.length,
      critical,
      warning,
      info,
      byCheck,
      byCategory,
    },
    findings,
  }
}
