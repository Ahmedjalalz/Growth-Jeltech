import {
  countImagesWithoutAlt,
  extractAttr,
  extractCanonicalUrl,
  extractH1Texts,
  extractMetaContent,
  extractTitle,
  extractVisibleWordCount,
} from './checks'
import { normalizeCrawlUrl } from './crawler'
import type { SeoAuditRecord, SeoPageRecord } from './schema'

const STOP_WORDS = new Set([
  'about', 'above', 'after', 'again', 'against', 'all', 'also', 'always', 'among', 'and',
  'any', 'are', 'aren', 'around', 'back', 'because', 'been', 'before', 'being', 'below',
  'between', 'both', 'but', 'can', 'cannot', 'could', 'did', 'didn', 'does', 'doesn',
  'doing', 'don', 'down', 'during', 'each', 'else', 'even', 'ever', 'every', 'few',
  'first', 'for', 'from', 'further', 'get', 'gets', 'getting', 'give', 'goes', 'going',
  'good', 'got', 'great', 'had', 'has', 'have', 'having', 'help', 'her', 'here', 'hers',
  'herself', 'high', 'him', 'himself', 'his', 'home', 'how', 'however', 'http', 'https',
  'into', 'its', 'itself', 'just', 'keep', 'know', 'large', 'last', 'learn', 'least',
  'less', 'let', 'like', 'made', 'make', 'makes', 'many', 'may', 'more', 'most', 'much',
  'must', 'need', 'new', 'next', 'not', 'now', 'off', 'often', 'once', 'one', 'only',
  'open', 'other', 'others', 'our', 'ours', 'ourselves', 'out', 'over', 'own', 'page',
  'part', 'per', 'please', 'read', 'really', 'right', 'said', 'same', 'see', 'seen',
  'she', 'should', 'since', 'site', 'some', 'still', 'such', 'take', 'than', 'that',
  'the', 'their', 'theirs', 'them', 'themselves', 'then', 'there', 'these', 'they',
  'this', 'those', 'though', 'three', 'through', 'time', 'today', 'too', 'two', 'under',
  'until', 'use', 'used', 'using', 'very', 'view', 'want', 'was', 'way', 'web', 'website',
  'well', 'were', 'what', 'when', 'where', 'which', 'while', 'who', 'whom', 'why',
  'will', 'with', 'within', 'without', 'work', 'world', 'would', 'you', 'your', 'yours',
  'yourself', 'www', 'com', 'org', 'net', 'html', 'php', 'asp', 'aspx', 'jsp',
])

export interface PageExplorerRow {
  id: string
  url: string
  statusCode: number | null
  fetchMs: number
  byteSize: number
  wordCount: number
  title: string | null
  titleLength: number
  metaDescriptionLength: number
  h1Count: number
  canonicalUrl: string | null
  imagesMissingAlt: number
  schemaTypes: string[]
  inboundInternalLinks: number
  outboundInternalLinks: number
  externalLinksCount: number
}

export interface ExternalLinkTarget {
  domain: string
  url: string
  nofollow: boolean
  sourcePagesCount: number
}

export interface ExtractedSiteKeyword {
  term: string
  occurrences: number
  pagesCount: number
  inTitle: boolean
  inH1: boolean
  wordLength: number
}

export interface SiteExplorerReport {
  summary: {
    totalPages: number
    healthy2xxPages: number
    brokenPages: number
    avgWordCount: number
    avgFetchMs: number
    totalInternalLinks: number
    uniqueExternalDomains: number
    orphanPagesCount: number
    duplicateTitleGroupsCount: number
    duplicateMetaGroupsCount: number
  }
  pages: PageExplorerRow[]
  topKeywords: ExtractedSiteKeyword[]
  externalTargets: ExternalLinkTarget[]
  duplicateTitles: Array<{ value: string; urls: string[] }>
  duplicateMetas: Array<{ value: string; urls: string[] }>
  orphanPages: string[]
}

function extractSchemaTypes(html: string): string[] {
  const types = new Set<string>()
  const scriptRegex =
    /<script\b[^>]*type\s*=\s*(?:"application\/ld\+json"|'application\/ld\+json'|application\/ld\+json)[^>]*>([\s\S]*?)<\/script>/gi
  let match: RegExpExecArray | null

  while ((match = scriptRegex.exec(html)) !== null) {
    try {
      const parsed = JSON.parse(match[1].trim()) as unknown
      collectJsonLdTypes(parsed, types)
    } catch {
      // Skip invalid JSON-LD
    }
  }
  return Array.from(types)
}

function collectJsonLdTypes(node: unknown, out: Set<string>): void {
  if (!node || typeof node !== 'object') return
  if (Array.isArray(node)) {
    for (const item of node) collectJsonLdTypes(item, out)
    return
  }
  const obj = node as Record<string, unknown>
  const t = obj['@type']
  if (typeof t === 'string' && t.trim()) {
    out.add(t.trim())
  } else if (Array.isArray(t)) {
    for (const item of t) {
      if (typeof item === 'string' && item.trim()) out.add(item.trim())
    }
  }
  if (Array.isArray(obj['@graph'])) {
    collectJsonLdTypes(obj['@graph'], out)
  }
}

function extractExternalLinks(
  html: string,
  pageUrl: string,
  allowedOrigin: string
): Array<{ domain: string; url: string; nofollow: boolean }> {
  const results: Array<{ domain: string; url: string; nofollow: boolean }> = []
  const anchorRegex = /<a\b([^>]*)>/gi
  let match: RegExpExecArray | null

  while ((match = anchorRegex.exec(html)) !== null) {
    const attrs = match[1] ?? ''
    const href = extractAttr(`<a ${attrs}>`, 'href')
    if (!href || /^(mailto:|tel:|javascript:|data:|#)/i.test(href)) continue

    const normalized = normalizeCrawlUrl(href, pageUrl)
    if (!normalized) continue

    try {
      const parsed = new URL(normalized)
      if (parsed.origin === allowedOrigin) continue
      const rel = (extractAttr(`<a ${attrs}>`, 'rel') ?? '').toLowerCase()
      results.push({
        domain: parsed.hostname.replace(/^www\./i, ''),
        url: normalized,
        nofollow: rel.split(/\s+/).includes('nofollow'),
      })
    } catch {
      continue
    }
  }

  return results
}

function tokenizeVisibleText(html: string): string[] {
  const visible = html
    .replace(/<script\b[^>]*>[\s\S]*?<\/script>/gi, ' ')
    .replace(/<style\b[^>]*>[\s\S]*?<\/style>/gi, ' ')
    .replace(/<noscript\b[^>]*>[\s\S]*?<\/noscript>/gi, ' ')
    .replace(/<[^>]+>/g, ' ')
    .toLowerCase()

  const rawTokens = visible.match(/[a-z][a-z0-9]{2,}/g) ?? []
  return rawTokens.filter((t) => !STOP_WORDS.has(t) && !/^\d+$/.test(t))
}

/**
 * Produces an Ahrefs/Semrush-style deterministic Site Explorer report from real crawled pages.
 */
export function analyzeCrawledSite(
  audit: Pick<SeoAuditRecord, 'seed_url' | 'normalized_origin'>,
  pages: SeoPageRecord[]
): SiteExplorerReport {
  const inboundCounts = new Map<string, number>()
  const externalMap = new Map<
    string,
    { domain: string; url: string; nofollow: boolean; pages: Set<string> }
  >()
  const titleGroups = new Map<string, string[]>()
  const metaGroups = new Map<string, string[]>()

  const keywordStats = new Map<
    string,
    { occurrences: number; pages: Set<string>; inTitle: boolean; inH1: boolean; wordLength: number }
  >()

  // First pass: count inbound internal links across crawled pages
  for (const page of pages) {
    for (const target of page.links_found) {
      if (target !== page.url) {
        inboundCounts.set(target, (inboundCounts.get(target) ?? 0) + 1)
      }
    }
  }

  const explorerPages: PageExplorerRow[] = []
  let healthy2xxPages = 0
  let brokenPages = 0
  let totalWords = 0
  let totalFetchMs = 0
  let totalInternalLinks = 0

  for (const page of pages) {
    const isHealthy =
      !page.error_message && page.status_code !== null && page.status_code >= 200 && page.status_code < 300
    if (isHealthy) healthy2xxPages += 1
    else brokenPages += 1

    totalFetchMs += page.fetch_ms
    totalInternalLinks += page.links_found.length

    const html = page.html_snapshot ?? ''
    const title = html ? extractTitle(html) : null
    const metaDesc = html ? extractMetaContent(html, 'description') : null
    const h1s = html ? extractH1Texts(html) : []
    const canonicalUrl = html ? extractCanonicalUrl(html) : null
    const wordCount = html ? extractVisibleWordCount(html) : 0
    const imgStats = html ? countImagesWithoutAlt(html) : { totalImages: 0, missingAlt: 0 }
    const schemaTypes = html ? extractSchemaTypes(html) : []
    const extLinks = html ? extractExternalLinks(html, page.url, audit.normalized_origin) : []

    totalWords += wordCount

    if (title) {
      const key = title.trim().toLowerCase()
      const arr = titleGroups.get(key) ?? []
      arr.push(page.url)
      titleGroups.set(key, arr)
    }

    if (metaDesc) {
      const key = metaDesc.trim().toLowerCase()
      const arr = metaGroups.get(key) ?? []
      arr.push(page.url)
      metaGroups.set(key, arr)
    }

    const uniqueExternalUrlsOnPage = new Set<string>()
    for (const ext of extLinks) {
      uniqueExternalUrlsOnPage.add(ext.url)
      const existing = externalMap.get(ext.url)
      if (!existing) {
        externalMap.set(ext.url, {
          domain: ext.domain,
          url: ext.url,
          nofollow: ext.nofollow,
          pages: new Set([page.url]),
        })
      } else {
        existing.pages.add(page.url)
        existing.nofollow = existing.nofollow && ext.nofollow
      }
    }

    if (html && isHealthy) {
      const titleLower = (title ?? '').toLowerCase()
      const h1Lower = h1s.join(' ').toLowerCase()
      const tokens = tokenizeVisibleText(html)

      const recordTerm = (term: string, wordLength: number) => {
        const entry = keywordStats.get(term)
        if (!entry) {
          keywordStats.set(term, {
            occurrences: 1,
            pages: new Set([page.url]),
            inTitle: titleLower.includes(term),
            inH1: h1Lower.includes(term),
            wordLength,
          })
        } else {
          entry.occurrences += 1
          entry.pages.add(page.url)
        }
      }

      for (let i = 0; i < tokens.length; i++) {
        recordTerm(tokens[i], 1)
        if (i + 1 < tokens.length) {
          recordTerm(`${tokens[i]} ${tokens[i + 1]}`, 2)
        }
        if (i + 2 < tokens.length) {
          recordTerm(`${tokens[i]} ${tokens[i + 1]} ${tokens[i + 2]}`, 3)
        }
      }
    }

    explorerPages.push({
      id: page.id,
      url: page.url,
      statusCode: page.status_code,
      fetchMs: page.fetch_ms,
      byteSize: page.byte_size,
      wordCount,
      title,
      titleLength: title?.length ?? 0,
      metaDescriptionLength: metaDesc?.length ?? 0,
      h1Count: h1s.length,
      canonicalUrl,
      imagesMissingAlt: imgStats.missingAlt,
      schemaTypes,
      inboundInternalLinks: inboundCounts.get(page.url) ?? 0,
      outboundInternalLinks: page.links_found.length,
      externalLinksCount: uniqueExternalUrlsOnPage.size,
    })
  }

  const duplicateTitles = Array.from(titleGroups.entries())
    .filter(([, urls]) => urls.length > 1)
    .map(([value, urls]) => ({ value, urls }))

  const duplicateMetas = Array.from(metaGroups.entries())
    .filter(([, urls]) => urls.length > 1)
    .map(([value, urls]) => ({ value, urls }))

  const orphanPages = explorerPages
    .filter((p) => p.url !== audit.seed_url && p.inboundInternalLinks === 0)
    .map((p) => p.url)

  const topKeywords: ExtractedSiteKeyword[] = Array.from(keywordStats.entries())
    .filter(([, s]) => (s.wordLength === 1 ? s.occurrences >= 3 : s.occurrences >= 2))
    .map(([term, s]) => ({
      term,
      occurrences: s.occurrences,
      pagesCount: s.pages.size,
      inTitle: s.inTitle,
      inH1: s.inH1,
      wordLength: s.wordLength,
    }))
    .sort((a, b) => {
      // Prefer multi-word keywords & broad page coverage
      const scoreA = a.occurrences * (a.wordLength > 1 ? 1.8 : 1) + a.pagesCount * 2
      const scoreB = b.occurrences * (b.wordLength > 1 ? 1.8 : 1) + b.pagesCount * 2
      return scoreB - scoreA
    })
    .slice(0, 30)

  const externalTargets: ExternalLinkTarget[] = Array.from(externalMap.values())
    .map((e) => ({
      domain: e.domain,
      url: e.url,
      nofollow: e.nofollow,
      sourcePagesCount: e.pages.size,
    }))
    .sort((a, b) => b.sourcePagesCount - a.sourcePagesCount)
    .slice(0, 40)

  const uniqueExternalDomains = new Set(externalTargets.map((e) => e.domain)).size

  return {
    summary: {
      totalPages: pages.length,
      healthy2xxPages,
      brokenPages,
      avgWordCount: pages.length > 0 ? Math.round(totalWords / pages.length) : 0,
      avgFetchMs: pages.length > 0 ? Math.round(totalFetchMs / pages.length) : 0,
      totalInternalLinks,
      uniqueExternalDomains,
      orphanPagesCount: orphanPages.length,
      duplicateTitleGroupsCount: duplicateTitles.length,
      duplicateMetaGroupsCount: duplicateMetas.length,
    },
    pages: explorerPages,
    topKeywords,
    externalTargets,
    duplicateTitles,
    duplicateMetas,
    orphanPages,
  }
}

export interface CompetitorSiteComparison {
  primary: {
    auditId: string
    origin: string
    score: number | null
    pagesCrawled: number
    avgWordCount: number
    avgFetchMs: number
    schemaPagesPct: number
    topKeywords: ExtractedSiteKeyword[]
  }
  competitor: {
    auditId: string
    origin: string
    score: number | null
    pagesCrawled: number
    avgWordCount: number
    avgFetchMs: number
    schemaPagesPct: number
    topKeywords: ExtractedSiteKeyword[]
  }
  sharedKeywords: string[]
  competitorOnlyKeywords: ExtractedSiteKeyword[]
  primaryOnlyKeywords: ExtractedSiteKeyword[]
}

/**
 * Compares two audited sites (e.g., yours vs. a competitor) across technical metrics and extracted keywords.
 */
export function compareTwoSites(
  primaryAudit: Pick<SeoAuditRecord, 'id' | 'seed_url' | 'normalized_origin' | 'score' | 'pages_crawled'>,
  primaryPages: SeoPageRecord[],
  competitorAudit: Pick<SeoAuditRecord, 'id' | 'seed_url' | 'normalized_origin' | 'score' | 'pages_crawled'>,
  competitorPages: SeoPageRecord[]
): CompetitorSiteComparison {
  const primaryReport = analyzeCrawledSite(primaryAudit, primaryPages)
  const compReport = analyzeCrawledSite(competitorAudit, competitorPages)

  const schemaPct = (rows: PageExplorerRow[]) => {
    if (rows.length === 0) return 0
    const withSchema = rows.filter((r) => r.schemaTypes.length > 0).length
    return Math.round((withSchema / rows.length) * 100)
  }

  const primaryTerms = new Set(primaryReport.topKeywords.map((k) => k.term))
  const compTerms = new Set(compReport.topKeywords.map((k) => k.term))

  const sharedKeywords = Array.from(primaryTerms).filter((t) => compTerms.has(t))
  const competitorOnlyKeywords = compReport.topKeywords.filter((k) => !primaryTerms.has(k.term))
  const primaryOnlyKeywords = primaryReport.topKeywords.filter((k) => !compTerms.has(k.term))

  return {
    primary: {
      auditId: primaryAudit.id,
      origin: primaryAudit.normalized_origin,
      score: primaryAudit.score,
      pagesCrawled: primaryAudit.pages_crawled,
      avgWordCount: primaryReport.summary.avgWordCount,
      avgFetchMs: primaryReport.summary.avgFetchMs,
      schemaPagesPct: schemaPct(primaryReport.pages),
      topKeywords: primaryReport.topKeywords,
    },
    competitor: {
      auditId: competitorAudit.id,
      origin: competitorAudit.normalized_origin,
      score: competitorAudit.score,
      pagesCrawled: competitorAudit.pages_crawled,
      avgWordCount: compReport.summary.avgWordCount,
      avgFetchMs: compReport.summary.avgFetchMs,
      schemaPagesPct: schemaPct(compReport.pages),
      topKeywords: compReport.topKeywords,
    },
    sharedKeywords,
    competitorOnlyKeywords,
    primaryOnlyKeywords,
  }
}
