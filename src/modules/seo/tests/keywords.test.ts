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
})
