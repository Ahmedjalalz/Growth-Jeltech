import type { SupabaseClient } from '@supabase/supabase-js'
import { describe, expect, it, vi } from 'vitest'
import type { AiProvider } from '../../../lib/ai'
import { buildSeoReportPrompt } from '../prompts'
import type { SeoAuditRecord, SeoFindingRecord } from '../schema'
import {
  compareSeoAudits,
  computeSeoReportInputHash,
  generateSeoReportForAudit,
} from '../service'

const now = new Date().toISOString()
const orgId = '22222222-2222-4222-8222-222222222222'
const auditId1 = '11111111-1111-4111-8111-111111111111'
const auditId2 = '11111111-1111-4111-8111-111111111112'

function makeAudit(overrides: Partial<SeoAuditRecord>): SeoAuditRecord {
  return {
    id: auditId2,
    org_id: orgId,
    seed_url: 'https://example.com/',
    normalized_origin: 'https://example.com',
    status: 'completed',
    pages_crawled: 5,
    max_pages: 25,
    frontier_urls: [],
    visited_urls: ['https://example.com/'],
    robots_txt_raw: 'User-agent: *\nAllow: /\n',
    score: 85,
    checks_summary: {},
    core_web_vitals: null,
    report_json: null,
    report_input_hash: null,
    report_generated_at: null,
    error_message: null,
    started_at: now,
    completed_at: now,
    created_at: now,
    updated_at: now,
    ...overrides,
  }
}

function makeFinding(overrides: Partial<SeoFindingRecord>): SeoFindingRecord {
  return {
    id: '44444444-4444-4444-8444-444444444444',
    org_id: orgId,
    audit_id: auditId2,
    page_id: null,
    check_key: 'title_length',
    severity: 'warning',
    title: 'Title tag is too short',
    details: { url: 'https://example.com/' },
    created_at: now,
    updated_at: now,
    ...overrides,
  }
}

describe('SEO LLM report & caching', () => {
  it('truncates and structures facts in buildSeoReportPrompt', () => {
    const manyFindings = Array.from({ length: 40 }, (_, i) =>
      makeFinding({
        id: `44444444-4444-4444-8444-4444444444${String(i).padStart(2, '0')}`,
        check_key: `check_${i}`,
        title: `Issue ${i}`,
      })
    )
    const prompt = buildSeoReportPrompt({
      seedUrl: 'https://example.com/',
      pagesCrawled: 10,
      score: 72,
      coreWebVitals: null,
      findings: manyFindings,
    })

    expect(prompt).toContain('"deterministicScore":72')
    expect(prompt).not.toContain('check_30')
  })

  it('generates, validates, persists, and caches report by input hash', async () => {
    let audit = makeAudit({ id: auditId2, score: 74 })
    const findings = [makeFinding({ audit_id: auditId2 })]

    const mockClient = {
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
                  audit = { ...audit, ...patch }
                  return { error: null }
                },
              }),
            }),
          }
        }
        if (table === 'seo_findings') {
          return {
            select: () => ({
              eq: () => ({
                eq: () => ({
                  order: async () => ({ data: findings, error: null }),
                }),
              }),
            }),
          }
        }
        throw new Error(`Unexpected table ${table}`)
      },
    } as unknown as SupabaseClient

    const generateSpy = vi.fn<AiProvider['generateJson']>(async () => ({
      model: 'mock-model',
      inputTokens: 100,
      outputTokens: 120,
      text: JSON.stringify({
        executiveSummary: 'Fix the short title tag first.',
        overallPriority: 'medium',
        prioritizedFixes: [
          {
            title: 'Expand page title',
            checkKey: 'title_length',
            impact: 'medium',
            effort: 'low',
            explanation: 'Short titles miss keyword relevance.',
            recommendedAction: 'Write a 45-55 char title.',
            affectedUrls: ['https://example.com/'],
          },
        ],
        quickWins: ['Expand page title'],
      }),
    }))

    const first = await generateSeoReportForAudit(mockClient, orgId, auditId2, {
      aiProvider: { name: 'mock', generateJson: generateSpy },
    })
    expect(first.cached).toBe(false)
    expect(first.report.prioritizedFixes).toHaveLength(1)
    expect(generateSpy).toHaveBeenCalledTimes(1)

    const expectedHash = computeSeoReportInputHash({
      score: audit.score,
      coreWebVitals: audit.core_web_vitals,
      findings,
    })
    expect(audit.report_input_hash).toBe(expectedHash)

    // Second call with identical hash should hit cache and not invoke LLM
    const second = await generateSeoReportForAudit(mockClient, orgId, auditId2, {
      aiProvider: { name: 'mock', generateJson: generateSpy },
    })
    expect(second.cached).toBe(true)
    expect(generateSpy).toHaveBeenCalledTimes(1)
  })
})

describe('SEO audit history comparison', () => {
  it('computes score delta, CWV delta, resolved findings, and new findings', async () => {
    const prevAudit = makeAudit({
      id: auditId1,
      score: 68,
      core_web_vitals: {
        url: 'https://example.com/',
        strategy: 'mobile',
        source: 'mock',
        performanceScore: 70,
        seoScore: 85,
        lcpMs: 3100,
        cls: 0.05,
        inpMs: 180,
        fcpMs: 1600,
        ttfbMs: 300,
        fetchedAt: now,
      },
      created_at: '2026-12-01T10:00:00.000Z',
    })

    const curAudit = makeAudit({
      id: auditId2,
      score: 88,
      core_web_vitals: {
        url: 'https://example.com/',
        strategy: 'mobile',
        source: 'mock',
        performanceScore: 84,
        seoScore: 95,
        lcpMs: 2200,
        cls: 0.02,
        inpMs: 120,
        fcpMs: 1200,
        ttfbMs: 220,
        fetchedAt: now,
      },
      created_at: '2026-12-06T10:00:00.000Z',
    })

    const prevFindings = [
      makeFinding({ audit_id: auditId1, check_key: 'h1_count', severity: 'critical', title: 'Missing H1' }),
      makeFinding({ audit_id: auditId1, check_key: 'title_length', severity: 'warning', title: 'Short title' }),
    ]
    const curFindings = [
      makeFinding({ audit_id: auditId2, check_key: 'title_length', severity: 'warning', title: 'Short title' }),
      makeFinding({ audit_id: auditId2, check_key: 'schema_org', severity: 'info', title: 'No Schema.org' }),
    ]

    const mockClient = {
      from(table: string) {
        if (table === 'seo_audits') {
          return {
            select: () => ({
              eq: (_col: string, val: string) => ({
                eq: () => ({
                  maybeSingle: async () => ({
                    data: val === auditId2 ? curAudit : prevAudit,
                    error: null,
                  }),
                }),
              }),
            }),
          }
        }
        if (table === 'seo_pages') {
          return {
            select: () => ({
              eq: () => ({
                eq: () => ({
                  order: async () => ({ data: [], error: null }),
                }),
              }),
            }),
          }
        }
        if (table === 'seo_findings') {
          return {
            select: () => ({
              eq: (_col: string, val: string) => ({
                eq: () => ({
                  order: async () => ({
                    data: val === auditId2 ? curFindings : prevFindings,
                    error: null,
                  }),
                }),
              }),
            }),
          }
        }
        throw new Error(`Unexpected table ${table}`)
      },
    } as unknown as SupabaseClient

    const cmp = await compareSeoAudits(mockClient, orgId, auditId2, auditId1)
    expect(cmp).not.toBeNull()
    expect(cmp?.scoreDelta).toBe(20)
    expect(cmp?.performanceScoreDelta).toBe(14)
    expect(cmp?.lcpMsDelta).toBe(-900)
    expect(cmp?.resolvedFindings).toEqual([
      { checkKey: 'h1_count', severity: 'critical', title: 'Missing H1' },
    ])
    expect(cmp?.newFindings).toEqual([
      { checkKey: 'schema_org', severity: 'info', title: 'No Schema.org' },
    ])
  })
})
