import { describe, expect, it } from 'vitest'
import {
  countImagesWithoutAlt,
  countSitemapUrls,
  extractCanonicalUrl,
  extractH1Texts,
  extractMetaContent,
  extractTitle,
  hasMobileViewport,
  hasValidSchemaOrg,
  runDeterministicChecks,
} from '../checks'
import type { SeoPageRecord } from '../schema'

const now = new Date().toISOString()
const orgId = '22222222-2222-4222-8222-222222222222'
const auditId = '11111111-1111-4111-8111-111111111111'

function makePage(overrides: Partial<SeoPageRecord>): SeoPageRecord {
  return {
    id: '33333333-3333-4333-8333-333333333333',
    org_id: orgId,
    audit_id: auditId,
    url: 'https://example.com/',
    status_code: 200,
    content_type: 'text/html',
    byte_size: 1024,
    fetch_ms: 42,
    links_found: [],
    html_snapshot: null,
    error_message: null,
    created_at: now,
    updated_at: now,
    ...overrides,
  }
}

describe('HTML extraction helpers', () => {
  it('extracts title, meta description, H1s, canonical, alt stats, schema.org, and viewport', () => {
    const html = `
      <!doctype html>
      <html>
        <head>
          <title>Amphibya Marketing Platform &amp; Tools</title>
          <meta content="width=device-width, initial-scale=1" name="viewport" />
          <meta name="description" content="AI-powered SEO audits, smart Meta ads, and unified customer messaging inbox for growing local businesses." />
          <link href="https://example.com/" rel="canonical" />
          <script type="application/ld+json">{"@context":"https://schema.org","@type":"Organization","name":"Amphibya"}</script>
        </head>
        <body>
          <h1>Grow Your Business Faster</h1>
          <img src="/hero.png" alt="Hero banner" />
          <img src="/icon.png" />
        </body>
      </html>
    `

    expect(extractTitle(html)).toBe('Amphibya Marketing Platform & Tools')
    expect(extractMetaContent(html, 'description')).toContain('AI-powered SEO audits')
    expect(extractH1Texts(html)).toEqual(['Grow Your Business Faster'])
    expect(extractCanonicalUrl(html)).toBe('https://example.com/')
    expect(countImagesWithoutAlt(html)).toEqual({ totalImages: 2, missingAlt: 1 })
    expect(hasValidSchemaOrg(html)).toEqual({
      hasJsonLd: true,
      hasMicrodata: false,
      invalidJsonLdCount: 0,
    })
    expect(hasMobileViewport(html)).toBe(true)
  })
})

describe('runDeterministicChecks', () => {
  it('scores a well-configured HTTPS site at 100 with zero findings', () => {
    const fillerWords = Array.from({ length: 320 }, (_, i) => `logistics${i}`).join(' ')
    const goodHtml = `
      <html>
        <head>
          <title>Amphibya — AI Marketing Assistant for SMBs</title>
          <meta name="description" content="Automate SEO audits, Meta ad optimization, and unified WhatsApp/Instagram leads in one simple dashboard." />
          <meta name="viewport" content="width=device-width, initial-scale=1" />
          <meta property="og:title" content="Amphibya — AI Marketing Assistant" />
          <meta property="og:description" content="Automate SEO audits, Meta ads, and unified leads." />
          <link rel="canonical" href="https://example.com/" />
          <script type="application/ld+json">{"@context":"https://schema.org","@type":"WebSite"}</script>
        </head>
        <body>
          <h1>Welcome to Amphibya</h1>
          <img src="/logo.png" alt="Amphibya logo" />
          <p>${fillerWords}</p>
        </body>
      </html>
    `

    const result = runDeterministicChecks({
      audit: {
        seed_url: 'https://example.com/',
        normalized_origin: 'https://example.com',
        robots_txt_raw: 'User-agent: *\nAllow: /\nSitemap: https://example.com/sitemap.xml\n',
      },
      pages: [makePage({ html_snapshot: goodHtml })],
      hasSitemap: true,
      hasLlmsTxt: true,
    })

    expect(result.score).toBe(100)
    expect(result.findings).toHaveLength(0)
  })

  it('flags HTTP, missing robots/sitemap, broken pages/links, and on-page SEO issues', () => {
    const flawedHtml = `
      <html>
        <head>
          <title>Hi</title>
          <script type="application/ld+json">{bad json</script>
        </head>
        <body>
          <h1>First H1</h1>
          <h1>Second H1</h1>
          <img src="/a.png" />
        </body>
      </html>
    `

    const homePage = makePage({
      id: '33333333-3333-4333-8333-333333333331',
      url: 'http://example.com/',
      links_found: ['http://example.com/missing'],
      html_snapshot: flawedHtml,
    })

    const brokenPage = makePage({
      id: '33333333-3333-4333-8333-333333333332',
      url: 'http://example.com/missing',
      status_code: 404,
      html_snapshot: null,
    })

    const result = runDeterministicChecks({
      audit: {
        seed_url: 'http://example.com/',
        normalized_origin: 'http://example.com',
        robots_txt_raw: 'User-agent: GPTBot\nDisallow: /\n',
      },
      pages: [homePage, brokenPage],
      hasSitemap: false,
      hasLlmsTxt: false,
    })

    const keys = new Set(result.findings.map((f) => f.check_key))
    expect(keys.has('https_enabled')).toBe(true)
    expect(keys.has('sitemap_xml')).toBe(true)
    expect(keys.has('llms_txt')).toBe(true)
    expect(keys.has('ai_crawlers')).toBe(true)
    expect(keys.has('broken_page')).toBe(true)
    expect(keys.has('broken_links')).toBe(true)
    expect(keys.has('title_length')).toBe(true)
    expect(keys.has('meta_description')).toBe(true)
    expect(keys.has('h1_count')).toBe(true)
    expect(keys.has('canonical_tag')).toBe(true)
    expect(keys.has('image_alt_text')).toBe(true)
    expect(keys.has('schema_org')).toBe(true)
    expect(keys.has('open_graph')).toBe(true)
    expect(keys.has('thin_content')).toBe(true)
    expect(keys.has('mobile_viewport')).toBe(true)
    expect(result.summary.byCategory.aiGeo).toBeGreaterThanOrEqual(2)
    expect(result.score).toBeLessThan(60)
  })

  it('counts real <loc> entries from sitemap.xml via countSitemapUrls', async () => {
    const count = await countSitemapUrls('https://example.com', [], {
      lookupFn: async () => [{ address: '93.184.216.34', family: 4 }],
      fetchFn: async () =>
        new Response(
          `<?xml version="1.0" encoding="UTF-8"?>
          <urlset>
            <url><loc>https://example.com/</loc></url>
            <url><loc>https://example.com/services</loc></url>
            <url><loc>https://example.com/contact</loc></url>
          </urlset>`,
          { status: 200 }
        ),
    })
    expect(count).toBe(3)
  })
})
