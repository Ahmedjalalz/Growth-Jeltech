import { afterEach, describe, expect, it, vi } from 'vitest'
import { z } from 'zod'
import * as logger from './logger'
import { generateStructured } from './index'
import type { AiProvider } from './types'

const sampleSchema = z.object({
  summary: z.string().min(1),
  score: z.number().min(0).max(100),
})

describe('generateStructured', () => {
  const originalEnv = { ...process.env }

  afterEach(() => {
    process.env = { ...originalEnv }
    vi.restoreAllMocks()
  })

  it('uses the mock provider when USE_MOCK_PROVIDERS=true and logs success', async () => {
    process.env.USE_MOCK_PROVIDERS = 'true'
    const logSpy = vi.spyOn(logger, 'logAiRun').mockResolvedValue()

    const result = await generateStructured(sampleSchema, 'Audit example.com', {
      orgId: '00000000-0000-0000-0000-000000000001',
      promptId: 'seo.audit.v1',
      mockResponse: { summary: 'Looks good', score: 88 },
    })

    expect(result).toEqual({ summary: 'Looks good', score: 88 })
    expect(logSpy).toHaveBeenCalledTimes(1)
    expect(logSpy).toHaveBeenCalledWith(
      expect.objectContaining({
        orgId: '00000000-0000-0000-0000-000000000001',
        promptId: 'seo.audit.v1',
        ok: true,
      })
    )
  })

  it('strips markdown code fences and validates JSON output', async () => {
    const logSpy = vi.spyOn(logger, 'logAiRun').mockResolvedValue()
    const fencedProvider: AiProvider = {
      name: 'test-fenced',
      async generateJson() {
        return {
          text: '```json\n{"summary":"Fenced JSON","score":92}\n```',
          model: 'test-model',
          inputTokens: 10,
          outputTokens: 12,
        }
      },
    }

    const result = await generateStructured(sampleSchema, 'Test', {
      orgId: 'org-1',
      promptId: 'test.v1',
      provider: fencedProvider,
    })

    expect(result).toEqual({ summary: 'Fenced JSON', score: 92 })
    expect(logSpy).toHaveBeenCalledWith(
      expect.objectContaining({ ok: true, inputTokens: 10, outputTokens: 12 })
    )
  })

  it('retries once on parse/schema failure and succeeds on second attempt', async () => {
    const logSpy = vi.spyOn(logger, 'logAiRun').mockResolvedValue()
    let calls = 0
    const flakyProvider: AiProvider = {
      name: 'test-flaky',
      async generateJson() {
        calls++
        if (calls === 1) {
          return {
            text: '{bad json',
            model: 'test-model',
            inputTokens: 5,
            outputTokens: 3,
          }
        }
        return {
          text: '{"summary":"Recovered","score":75}',
          model: 'test-model',
          inputTokens: 8,
          outputTokens: 10,
        }
      },
    }

    const result = await generateStructured(sampleSchema, 'Test retry', {
      orgId: 'org-1',
      promptId: 'retry.v1',
      provider: flakyProvider,
    })

    expect(calls).toBe(2)
    expect(result).toEqual({ summary: 'Recovered', score: 75 })
    expect(logSpy).toHaveBeenCalledWith(
      expect.objectContaining({
        ok: true,
        inputTokens: 13,
        outputTokens: 13,
      })
    )
  })

  it('logs ok:false and throws when both attempts fail validation', async () => {
    const logSpy = vi.spyOn(logger, 'logAiRun').mockResolvedValue()
    const badProvider: AiProvider = {
      name: 'test-bad',
      async generateJson() {
        return {
          text: '{"summary":"","score":999}',
          model: 'test-model',
          inputTokens: 4,
          outputTokens: 4,
        }
      },
    }

    await expect(
      generateStructured(sampleSchema, 'Test failure', {
        orgId: 'org-1',
        promptId: 'fail.v1',
        provider: badProvider,
      })
    ).rejects.toThrow(/generateStructured\(fail\.v1\) failed/)

    expect(logSpy).toHaveBeenCalledWith(
      expect.objectContaining({
        orgId: 'org-1',
        promptId: 'fail.v1',
        ok: false,
      })
    )
  })
})
