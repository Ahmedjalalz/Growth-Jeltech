import { describe, expect, it } from 'vitest'
import { analyzeCrawledSite, compareTwoSites } from '../analyzer'
import type { SeoPageRecord } from '../schema'

const now = new Date().toISOString()
const orgId = '22222222-2222-4222-8222-222222222222'

function makePage(overrides: Partial<SeoPageRecord>): SeoPageRecord {
  return {
    id: '33333333-3333-4333-8333-333333333333',
    org_id: orgId,
    audit_id: '11111111-1111-4111-8111-111111111111',
    url: 'https://example.com/',
    status_code: 200,
    content_type: 'text/html',
    byte_size: 2048,
    fetch_ms: 120,
    links_found: [],
    html_snapshot: null,
    error_message: null,
    created_at: now,
    updated_at: now,
    ...overrides,
  }
}

describe('analyzeCrawledSite (Site Explorer)', () => {
  it('computes link graph, orphan pages, duplicate titles, external links, and extracted keywords', () => {
    const home = makePage({
      id: '33333333-3333-4333-8333-333333333331',
      url: 'https://example.com/',
      links_found: ['https://example.com/services'],
      html_snapshot: `
        <html>
          <head>
            <title>Freight Forwarding &amp; Logistics</title>
            <meta name="description" content="Global freight forwarding." />
            <script type="application/ld+json">{"@context":"https://schema.org","@type":"Organization"}</script>
          </head>
          <body>
            <h1>Freight Forwarding Solutions</h1>
            <p>Reliable freight forwarding and freight forwarding services for logistics teams. Customs brokerage and freight forwarding experts.</p>
            <a href="https://partner.org/guide" rel="nofollow">Partner</a>
          </body>
        </html>
      `,
    })

    const services = makePage({
      id: '33333333-3333-4333-8333-333333333332',
      url: 'https://example.com/services',
      links_found: [],
      html_snapshot: `
        <html>
          <head>
            <title>Freight Forwarding &amp; Logistics</title>
            <meta name="description" content="Global freight forwarding." />
          </head>
          <body>
            <h1>Freight Forwarding</h1>
            <p>Dedicated freight forwarding dispatch and logistics support.</p>
          </body>
        </html>
      `,
    })

    const orphan = makePage({
      id: '33333333-3333-4333-8333-333333333333',
      url: 'https://example.com/hidden',
      links_found: [],
      html_snapshot: '<html><head><title>Hidden Page</title></head><body><h1>Hidden</h1></body></html>',
    })

    const report = analyzeCrawledSite(
      { seed_url: 'https://example.com/', normalized_origin: 'https://example.com' },
      [home, services, orphan]
    )

    expect(report.summary.totalPages).toBe(3)
    expect(report.summary.orphanPagesCount).toBe(1)
    expect(report.orphanPages).toEqual(['https://example.com/hidden'])
    expect(report.summary.duplicateTitleGroupsCount).toBe(1)
    expect(report.summary.duplicateMetaGroupsCount).toBe(1)
    expect(report.externalTargets).toHaveLength(1)
    expect(report.externalTargets[0]?.domain).toBe('partner.org')
    expect(report.externalTargets[0]?.nofollow).toBe(true)

    const ff = report.topKeywords.find((k) => k.term === 'freight forwarding')
    expect(ff).toBeDefined()
    expect(ff?.inTitle).toBe(true)
    expect(ff?.inH1).toBe(true)
    expect(ff?.pagesCount).toBe(2)
  })
})

describe('compareTwoSites (Competitor Gap)', () => {
  it('finds shared keywords and competitor-only keyword gaps', () => {
    const primaryPages = [
      makePage({
        html_snapshot:
          '<html><body><p>freight dispatch freight dispatch logistics freight dispatch</p></body></html>',
      }),
    ]
    const compPages = [
      makePage({
        audit_id: '11111111-1111-4111-8111-111111111112',
        html_snapshot:
          '<html><body><p>freight dispatch freight dispatch cold chain cold chain cold chain</p></body></html>',
      }),
    ]

    const cmp = compareTwoSites(
      {
        id: '11111111-1111-4111-8111-111111111111',
        seed_url: 'https://mine.com/',
        normalized_origin: 'https://mine.com',
        score: 82,
        pages_crawled: 1,
      },
      primaryPages,
      {
        id: '11111111-1111-4111-8111-111111111112',
        seed_url: 'https://rival.com/',
        normalized_origin: 'https://rival.com',
        score: 90,
        pages_crawled: 1,
      },
      compPages
    )

    expect(cmp.sharedKeywords).toContain('freight dispatch')
    expect(cmp.competitorOnlyKeywords.some((k) => k.term === 'cold chain')).toBe(true)
  })
})
