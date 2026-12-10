import type { SupabaseClient } from '@supabase/supabase-js'
import { describe, expect, it } from 'vitest'
import { MockAiProvider } from '../../../lib/ai/mock'
import { buildDeterministicMockArticle } from '../prompts'
import { generateSeoArticle } from '../service'
import { buildArticleJsonLd, buildHeadSnippet, normalizeArticleSlug } from '../snippet'

const orgId = '22222222-2222-4222-8222-222222222222'
const auditId = '11111111-1111-4111-8111-111111111111'

describe('SEO snippet & JSON-LD builder', () => {
  it('normalizes slugs and escapes HTML/JSON-LD safely', () => {
    expect(normalizeArticleSlug('https://example.com/My Post!!')).toBe('/my-post')
    expect(normalizeArticleSlug('eco-moving')).toBe('/eco-moving')

    const mockArticle = buildDeterministicMockArticle({
      topic: 'Moving "Safely" & Fast',
      targetKeyword: 'eco moving',
      businessName: 'Paul Movers',
    })

    const jsonLd = buildArticleJsonLd({
      article: {
        ...mockArticle,
        schemaHeadline: 'Test </script><script>alert(1)</script>',
      },
      canonicalUrl: 'https://paulmovers.com/blog/eco-moving',
      publisherName: 'Paul Movers',
    })

    const snippet = buildHeadSnippet({
      title: 'Moving "Safely" & Fast',
      metaDescription: 'Best <eco> moving guide "2026"',
      canonicalUrl: 'https://paulmovers.com/blog/eco-moving',
      jsonLd,
    })

    expect(snippet).toContain('<title>Moving "Safely" &amp; Fast</title>')
    expect(snippet).toContain('content="Best &lt;eco&gt; moving guide &quot;2026&quot;"')
    expect(snippet).toContain('<link rel="canonical" href="https://paulmovers.com/blog/eco-moving" />')
    expect(snippet).not.toContain('</script><script>')
    expect(snippet).toContain('<\\/script>')
  })
})

describe('generateSeoArticle service', () => {
  it('generates article, JSON-LD, head snippet, and persists to seo_articles', async () => {
    const now = new Date().toISOString()
    let insertedRow: Record<string, unknown> | null = null

    const mockClient = {
      from(table: string) {
        if (table === 'seo_audits') {
          return {
            select: () => ({
              eq: () => ({
                eq: () => ({
                  maybeSingle: async () => ({
                    data: {
                      normalized_origin: 'https://paulmovers.com',
                      report_json: null,
                    },
                    error: null,
                  }),
                }),
              }),
            }),
          }
        }
        if (table === 'seo_articles') {
          return {
            insert: (row: Record<string, unknown>) => {
              insertedRow = {
                id: '55555555-5555-4555-8555-555555555555',
                created_at: now,
                updated_at: now,
                ...row,
              }
              return {
                select: () => ({
                  single: async () => ({ data: insertedRow, error: null }),
                }),
              }
            },
          }
        }
        throw new Error(`Unexpected table ${table}`)
      },
    } as unknown as SupabaseClient

    const mockOut = buildDeterministicMockArticle({
      topic: 'Eco-Friendly Moving Boxes',
      targetKeyword: 'eco-friendly moving boxes',
      businessName: 'Paul Movers',
    })

    const record = await generateSeoArticle(
      mockClient,
      orgId,
      {
        topic: 'Eco-Friendly Moving Boxes',
        auditId,
        businessName: 'Paul Movers',
      },
      { aiProvider: new MockAiProvider(mockOut) }
    )

    expect(record.org_id).toBe(orgId)
    expect(record.audit_id).toBe(auditId)
    expect(record.slug).toBe('/blog/eco-friendly-moving-boxes')
    expect(record.word_count).toBeGreaterThan(50)
    expect(record.head_snippet).toContain('<link rel="canonical" href="https://paulmovers.com/blog/eco-friendly-moving-boxes" />')
    expect(record.head_snippet).toContain('application/ld+json')
    expect((record.json_ld as { '@context'?: string })['@context']).toBe('https://schema.org')
  })
})
