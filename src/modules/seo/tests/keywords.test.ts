import type { SupabaseClient } from '@supabase/supabase-js'
import { describe, expect, it, vi } from 'vitest'
import type { AiProvider } from '../../../lib/ai'
import { generateKeywordResearch } from '../service'

const orgId = '22222222-2222-4222-8222-222222222222'

describe('SEO keyword research service', () => {
  it('generates clusters + intent, enforces "(estimated)" volume labels, and caches by input hash', async () => {
    const now = new Date().toISOString()
    let savedRecord: Record<string, unknown> | null = null

    const mockClient = {
      from(table: string) {
        if (table !== 'seo_keyword_research') throw new Error(`Unexpected table ${table}`)
        return {
          select: () => ({
            eq: () => ({
              eq: () => ({
                order: () => ({
                  limit: () => ({
                    maybeSingle: async () => ({ data: savedRecord, error: null }),
                  }),
                }),
              }),
            }),
          }),
          insert: (row: Record<string, unknown>) => {
            savedRecord = {
              id: '66666666-6666-4666-8666-666666666666',
              created_at: now,
              updated_at: now,
              ...row,
            }
            return {
              select: () => ({
                single: async () => ({ data: savedRecord, error: null }),
              }),
            }
          },
        }
      },
    } as unknown as SupabaseClient

    const generateSpy = vi.fn<AiProvider['generateJson']>(async () => ({
      model: 'mock-model',
      inputTokens: 80,
      outputTokens: 110,
      text: JSON.stringify({
        clusters: [
          {
            clusterName: 'Moving Services',
            primaryIntent: 'transactional',
            keywords: [
              {
                term: 'house movers auckland',
                intent: 'transactional',
                estimatedMonthlyVolume: 880,
                // Omit volumeLabel to verify code enforces "(estimated)"
                difficulty: 'medium',
              },
            ],
          },
        ],
      }),
    }))

    const first = await generateKeywordResearch(
      mockClient,
      orgId,
      { seedTopic: 'house movers', location: 'Auckland' },
      { aiProvider: { name: 'mock', generateJson: generateSpy } }
    )

    expect(first.cached).toBe(false)
    expect(first.record.volume_source).toBe('estimated')
    expect(first.record.clusters[0]?.keywords[0]?.volumeLabel).toBe('880/mo (estimated)')
    expect(generateSpy).toHaveBeenCalledTimes(1)

    const second = await generateKeywordResearch(
      mockClient,
      orgId,
      { seedTopic: 'house movers', location: 'Auckland' },
      { aiProvider: { name: 'mock', generateJson: generateSpy } }
    )

    expect(second.cached).toBe(true)
    expect(generateSpy).toHaveBeenCalledTimes(1)
  })

  it('extracts context from a live websiteUrl when seedTopic is omitted', async () => {
    const now = new Date().toISOString()
    let savedRecord: Record<string, unknown> | null = null

    const mockClient = {
      from(table: string) {
        if (table === 'seo_audits') {
          return {
            select: () => ({
              eq: () => ({
                eq: () => ({
                  eq: () => ({
                    order: () => ({
                      limit: () => ({
                        maybeSingle: async () => ({ data: null, error: null }),
                      }),
                    }),
                  }),
                }),
              }),
            }),
          }
        }
        if (table === 'seo_keyword_research') {
          return {
            select: () => ({
              eq: () => ({
                eq: () => ({
                  order: () => ({
                    limit: () => ({
                      maybeSingle: async () => ({ data: savedRecord, error: null }),
                    }),
                  }),
                }),
              }),
            }),
            insert: (row: Record<string, unknown>) => {
              savedRecord = {
                id: '66666666-6666-4666-8666-666666666667',
                created_at: now,
                updated_at: now,
                ...row,
              }
              return {
                select: () => ({
                  single: async () => ({ data: savedRecord, error: null }),
                }),
              }
            },
          }
        }
        throw new Error(`Unexpected table ${table}`)
      },
    } as unknown as SupabaseClient

    let capturedPrompt = ''
    const generateSpy = vi.fn<AiProvider['generateJson']>(async (req) => {
      capturedPrompt = req.prompt
      return {
        model: 'mock-model',
        inputTokens: 90,
        outputTokens: 120,
        text: JSON.stringify({
          clusters: [
            {
              clusterName: 'Refrigerated Freight',
              primaryIntent: 'commercial',
              keywords: [
                {
                  term: 'cold chain trucking services',
                  intent: 'commercial',
                  estimatedMonthlyVolume: 540,
                  difficulty: 'medium',
                },
              ],
            },
          ],
        }),
      }
    })

    const res = await generateKeywordResearch(
      mockClient,
      orgId,
      { websiteUrl: 'https://jdmileslogistics.com/' },
      {
        aiProvider: { name: 'mock', generateJson: generateSpy },
        fetchOptions: {
          lookupFn: async () => [{ address: '93.184.216.34', family: 4 }],
          fetchFn: async () =>
            new Response(
              `<html>
                <head>
                  <title>JD Miles Logistics — Cold Chain &amp; Freight Dispatch</title>
                  <meta name="description" content="Nationwide cold chain trucking and freight dispatch." />
                </head>
                <body>
                  <h1>Cold Chain Freight Dispatch</h1>
                  <p>Cold chain trucking, cold chain trucking, and dedicated carrier dispatch across the US.</p>
                </body>
              </html>`,
              { status: 200, headers: { 'content-type': 'text/html' } }
            ),
        },
      }
    )

    expect(res.cached).toBe(false)
    expect(res.websiteContextUsed?.siteTitles[0]).toContain('JD Miles Logistics')
    expect(capturedPrompt).toContain('cold chain trucking')
    expect(res.record.clusters[0]?.keywords[0]?.volumeLabel).toBe('540/mo (estimated)')
  })
})
