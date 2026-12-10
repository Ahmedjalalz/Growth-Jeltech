import type { SupabaseClient } from '@supabase/supabase-js'
import { safeFetch, SafeFetchError, type SafeFetchOptions } from '../../lib/net/safe-fetch'
import { isUrlAllowedByRobots, parseRobotsTxt } from './robots'
import { DEFAULT_CHUNK_SIZE, type SeoAuditRecord } from './schema'

const NON_HTML_EXTENSIONS = new Set([
  '.jpg',
  '.jpeg',
  '.png',
  '.gif',
  '.webp',
  '.svg',
  '.ico',
  '.pdf',
  '.zip',
  '.gz',
  '.tar',
  '.mp4',
  '.mp3',
  '.woff',
  '.woff2',
  '.ttf',
  '.eot',
  '.css',
  '.js',
  '.mjs',
  '.json',
  '.xml',
])

const MAX_HTML_SNAPSHOT_CHARS = 200_000
const MAX_FRONTIER_SIZE = 100
const ROBOTS_MAX_BYTES = 262_144 // 256 KB
const ROBOTS_TIMEOUT_MS = 5_000
const DEFAULT_CHUNK_BUDGET_MS = 20_000

/**
 * Normalizes a URL for crawl deduplication (strips fragments, enforces http/https).
 */
export function normalizeCrawlUrl(rawUrl: string, baseUrl?: string): string | null {
  try {
    const parsed = baseUrl ? new URL(rawUrl, baseUrl) : new URL(rawUrl)
    if (parsed.protocol !== 'http:' && parsed.protocol !== 'https:') {
      return null
    }
    parsed.hash = ''
    return parsed.toString()
  } catch {
    return null
  }
}

function hasNonHtmlExtension(urlString: string): boolean {
  try {
    const pathname = new URL(urlString).pathname.toLowerCase()
    const lastDot = pathname.lastIndexOf('.')
    if (lastDot < 0) return false
    const ext = pathname.slice(lastDot)
    return NON_HTML_EXTENSIONS.has(ext)
  } catch {
    return false
  }
}

/**
 * Extracts normalized, same-origin HTML candidate links from an HTML document.
 */
export function extractLinksFromHtml(html: string, pageUrl: string, allowedOrigin: string): string[] {
  const seen = new Set<string>()
  const links: string[] = []
  const hrefRegex = /<a\b[^>]*\bhref\s*=\s*(?:"([^"]*)"|'([^']*)'|([^\s>]+))/gi

  let match: RegExpExecArray | null
  while ((match = hrefRegex.exec(html)) !== null) {
    const rawHref = (match[1] ?? match[2] ?? match[3] ?? '').trim()
    if (!rawHref || rawHref.startsWith('#')) continue
    if (/^(mailto:|tel:|javascript:|data:)/i.test(rawHref)) continue

    const normalized = normalizeCrawlUrl(rawHref, pageUrl)
    if (!normalized) continue

    try {
      if (new URL(normalized).origin !== allowedOrigin) continue
    } catch {
      continue
    }

    if (hasNonHtmlExtension(normalized)) continue
    if (seen.has(normalized)) continue

    seen.add(normalized)
    links.push(normalized)
  }

  return links
}

export interface CrawlChunkOptions {
  chunkSize?: number
  chunkBudgetMs?: number
  fetchOptions?: SafeFetchOptions
}

export interface CrawlChunkResult {
  done: boolean
  pagesProcessedInChunk: number
  totalPagesCrawled: number
}

/**
 * Processes one chunk of an SEO crawl audit (up to `chunkSize` pages and `chunkBudgetMs` ms),
 * persisting `seo_pages` and updating `seo_audits` frontier/visited state.
 */
export async function processCrawlChunk(
  supabase: SupabaseClient,
  audit: SeoAuditRecord,
  options: CrawlChunkOptions = {}
): Promise<CrawlChunkResult> {
  const chunkSize = options.chunkSize ?? DEFAULT_CHUNK_SIZE
  const chunkBudgetMs = options.chunkBudgetMs ?? DEFAULT_CHUNK_BUDGET_MS
  const fetchOptions = options.fetchOptions ?? {}
  const chunkStart = Date.now()

  let robotsRaw = audit.robots_txt_raw
  if (robotsRaw === null && audit.pages_crawled === 0) {
    try {
      const robotsRes = await safeFetch(`${audit.normalized_origin}/robots.txt`, {
        ...fetchOptions,
        maxBytes: ROBOTS_MAX_BYTES,
        timeoutMs: ROBOTS_TIMEOUT_MS,
        maxRedirects: 2,
      })
      robotsRaw = robotsRes.status >= 200 && robotsRes.status < 300 ? robotsRes.body : ''
    } catch {
      robotsRaw = ''
    }
  }

  const robotsRules = parseRobotsTxt(robotsRaw ?? '')
  const frontier = [...audit.frontier_urls]
  const visitedSet = new Set<string>(audit.visited_urls)
  let pagesCrawled = audit.pages_crawled
  let pagesProcessedInChunk = 0

  while (
    frontier.length > 0 &&
    pagesCrawled < audit.max_pages &&
    pagesProcessedInChunk < chunkSize &&
    Date.now() - chunkStart < chunkBudgetMs
  ) {
    const nextUrl = frontier.shift()!
    if (visitedSet.has(nextUrl)) continue
    visitedSet.add(nextUrl)

    if (!isUrlAllowedByRobots(nextUrl, robotsRules)) {
      continue
    }

    let statusCode: number | null = null
    let contentType: string | null = null
    let byteSize = 0
    let fetchMs = 0
    let linksFound: string[] = []
    let htmlSnapshot: string | null = null
    let errorMessage: string | null = null

    try {
      const res = await safeFetch(nextUrl, {
        maxBytes: 1_048_576,
        timeoutMs: 8_000,
        maxRedirects: 3,
        ...fetchOptions,
      })
      statusCode = res.status
      contentType = res.contentType
      byteSize = res.byteSize
      fetchMs = res.durationMs

      const isHtml = !contentType || contentType.toLowerCase().includes('text/html')
      if (isHtml) {
        htmlSnapshot = res.body.slice(0, MAX_HTML_SNAPSHOT_CHARS)
        linksFound = extractLinksFromHtml(res.body, res.finalUrl, audit.normalized_origin)

        for (const discovered of linksFound) {
          if (
            !visitedSet.has(discovered) &&
            !frontier.includes(discovered) &&
            frontier.length < MAX_FRONTIER_SIZE
          ) {
            frontier.push(discovered)
          }
        }
      }
    } catch (err) {
      errorMessage =
        err instanceof SafeFetchError
          ? `${err.code}: ${err.message}`
          : err instanceof Error
            ? err.message
            : 'Failed to fetch URL'
    }

    const { error: pageErr } = await supabase.from('seo_pages').upsert(
      {
        org_id: audit.org_id,
        audit_id: audit.id,
        url: nextUrl,
        status_code: statusCode,
        content_type: contentType,
        byte_size: byteSize,
        fetch_ms: fetchMs,
        links_found: linksFound,
        html_snapshot: htmlSnapshot,
        error_message: errorMessage,
      },
      { onConflict: 'audit_id,url' }
    )

    if (pageErr) {
      throw pageErr
    }

    pagesCrawled += 1
    pagesProcessedInChunk += 1
  }

  const done = frontier.length === 0 || pagesCrawled >= audit.max_pages
  const nowIso = new Date().toISOString()

  const { error: updateErr } = await supabase
    .from('seo_audits')
    .update({
      status: done ? 'completed' : 'crawling',
      pages_crawled: pagesCrawled,
      frontier_urls: frontier,
      visited_urls: Array.from(visitedSet),
      robots_txt_raw: robotsRaw,
      started_at: audit.started_at ?? nowIso,
      completed_at: done ? nowIso : null,
      error_message: null,
    })
    .eq('id', audit.id)
    .eq('org_id', audit.org_id)

  if (updateErr) {
    throw updateErr
  }

  return {
    done,
    pagesProcessedInChunk,
    totalPagesCrawled: pagesCrawled,
  }
}
