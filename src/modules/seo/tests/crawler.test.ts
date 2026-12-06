import type { SupabaseClient } from '@supabase/supabase-js'
import { describe, expect, it } from 'vitest'
import type { LookupFn } from '../../../lib/net/safe-fetch'
import { extractLinksFromHtml, processCrawlChunk } from '../crawler'
import { handleSeoCrawlChunkJob } from '../jobs'
import { isUrlAllowedByRobots, parseRobotsTxt } from '../robots'
import type { SeoAuditRecord } from '../schema'

const publicLookup: LookupFn = async () => [{ address: '93.184.216.34', family: 4 }]

function createMockCrawlSupabase(initialAudit: SeoAuditRecord) {
  let audit: SeoAuditRecord = { ...initialAudit }
  const pages = new Map<string, Record<string, unknown>>()
  const jobs: Array<Record<string, unknown>> = []

  const client = {
    from(table: string) {
      if (table === 'seo_audits') {
        return {
          select: () => ({
            eq: () => ({
              eq: () => ({
                single: async () => ({ data: audit, error: null }),
              }),
            }),
          }),
          update: (patch: Partial<SeoAuditRecord>) => ({
            eq: () => ({
              eq: async () => {
                audit = { ...audit, ...patch, updated_at: new Date().toISOString() }
                return { error: null }
              },
            }),
          }),
        }
      }

      if (table === 'seo_pages') {
        return {
          upsert: async (row: Record<string, unknown>) => {
            pages.set(String(row.url), row)
            return { error: null }
          },
        }
      }

      if (table === 'jobs') {
        return {
          select: () => ({
            eq: () => ({
              eq: () => ({
                maybeSingle: async () => ({ data: null, error: null }),
              }),
            }),
          }),
          insert: (row: Record<string, unknown>) => ({
            select: () => ({
              single: async () => {
                const id = `job-${jobs.length + 1}`
                jobs.push({ id, ...row })
                return { data: { id }, error: null }
              },
            }),
          }),
        }
      }

      throw new Error(`Unexpected table ${table}`)
    },
  } as unknown as SupabaseClient

  return {
    client,
    getAudit: () => audit,
    getPages: () => Array.from(pages.values()),
    getJobs: () => jobs,
  }
}

describe('robots.txt parser and link extractor', () => {
  it('respects Allow/Disallow rules and User-agent specificity', () => {
    const raw = `
User-agent: *
Disallow: /admin/
Disallow: /private
Allow: /private/public-info

Sitemap: https://example.com/sitemap.xml
`
    const rules = parseRobotsTxt(raw)
    expect(rules.sitemaps).toEqual(['https://example.com/sitemap.xml'])
    expect(isUrlAllowedByRobots('https://example.com/', rules)).toBe(true)
    expect(isUrlAllowedByRobots('https://example.com/admin/users', rules)).toBe(false)
    expect(isUrlAllowedByRobots('https://example.com/private/secret', rules)).toBe(false)
    expect(isUrlAllowedByRobots('https://example.com/private/public-info', rules)).toBe(true)
  })

  it('extracts only same-origin HTML links and ignores assets/external links', () => {
    const html = `
      <a href="/about">About</a>
      <a href="https://example.com/pricing#plans">Pricing</a>
      <a href="https://other.com/out">External</a>
      <a href="/brochure.pdf">PDF</a>
      <a href="mailto:hi@example.com">Email</a>
    `
    const links = extractLinksFromHtml(html, 'https://example.com/', 'https://example.com')
    expect(links).toEqual(['https://example.com/about', 'https://example.com/pricing'])
  })
})

describe('chunked SEO crawler', () => {
  it('crawls in chunks, respects robots.txt, caps at max_pages, and enqueues next chunk', async () => {
    const now = new Date().toISOString()
    const auditId = '11111111-1111-4111-8111-111111111111'
    const orgId = '22222222-2222-4222-8222-222222222222'

    const mock = createMockCrawlSupabase({
      id: auditId,
      org_id: orgId,
      seed_url: 'https://example.com/',
      normalized_origin: 'https://example.com',
      status: 'queued',
      pages_crawled: 0,
      max_pages: 7,
      frontier_urls: ['https://example.com/'],
      visited_urls: [],
      robots_txt_raw: null,
      score: null,
      checks_summary: {},
      core_web_vitals: null,
      report_json: null,
      report_input_hash: null,
      report_generated_at: null,
      error_message: null,
      started_at: null,
      completed_at: null,
      created_at: now,
      updated_at: now,
    })

    const fetchFn = async (input: string) => {
      if (input.endsWith('/robots.txt')) {
        return new Response('User-agent: *\nDisallow: /secret\n', { status: 200 })
      }
      if (input === 'https://example.com/') {
        const links = Array.from({ length: 12 }, (_, i) => `<a href="/p${i}">P${i}</a>`).join('')
        return new Response(`<html><body><a href="/secret">Secret</a>${links}</body></html>`, {
          status: 200,
          headers: { 'content-type': 'text/html' },
        })
      }
      return new Response(`<html><body>Page ${input}</body></html>`, {
        status: 200,
        headers: { 'content-type': 'text/html' },
      })
    }

    const chunk1 = await handleSeoCrawlChunkJob(
      { org_id: orgId, payload: { auditId, chunkIndex: 0 } },
      { client: mock.client, crawlOptions: { chunkSize: 5, fetchOptions: { lookupFn: publicLookup, fetchFn } } }
    )

    expect(chunk1.done).toBe(false)
    expect(chunk1.totalPagesCrawled).toBe(5)
    expect(mock.getAudit().status).toBe('crawling')
    expect(mock.getJobs()).toHaveLength(1)
    expect(mock.getJobs()[0]?.idempotency_key).toBe(`seo-crawl:${auditId}:chunk:1`)

    const chunk2 = await processCrawlChunk(mock.client, mock.getAudit(), {
      chunkSize: 5,
      fetchOptions: { lookupFn: publicLookup, fetchFn },
    })

    expect(chunk2.done).toBe(true)
    expect(chunk2.totalPagesCrawled).toBe(7)
    expect(mock.getAudit().status).toBe('completed')
    expect(mock.getPages().some((p) => String(p.url).includes('/secret'))).toBe(false)
  })
})
