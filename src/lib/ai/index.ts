import { z } from 'zod'
import { getServerEnv } from '../env'
import { GeminiAiProvider } from './gemini'
import { logAiRun } from './logger'
import { MockAiProvider } from './mock'
import type { AiProvider, GenerateStructuredOptions } from './types'

export type { AiProvider, AiRawResult, AiRunRecord, GenerateStructuredOptions } from './types'

function stripCodeFences(raw: string): string {
  const trimmed = raw.trim()
  if (trimmed.startsWith('```')) {
    return trimmed
      .replace(/^```(?:json)?\s*/i, '')
      .replace(/\s*```$/, '')
      .trim()
  }
  return trimmed
}

function selectProvider<T>(options: GenerateStructuredOptions<T>): AiProvider {
  if (options.provider) {
    return options.provider
  }
  const env = getServerEnv()
  if (env.USE_MOCK_PROVIDERS) {
    return new MockAiProvider(options.mockResponse)
  }
  return new GeminiAiProvider()
}

/**
 * Generates structured JSON from the configured LLM provider, validates it against
 * a `zod` schema, retries once on parse/validation failure, and logs telemetry to `ai_runs`.
 */
export async function generateStructured<TSchema extends z.ZodType>(
  schema: TSchema,
  prompt: string,
  options: GenerateStructuredOptions<z.infer<TSchema>>
): Promise<z.infer<TSchema>> {
  if (typeof window !== 'undefined') {
    throw new Error('generateStructured() must only be called on the server.')
  }

  const env = getServerEnv()
  const provider = selectProvider(options)
  const startedAt = Date.now()

  let totalInputTokens = 0
  let totalOutputTokens = 0
  let lastModel = env.GEMINI_MODEL
  let lastErrorMessage = 'Unknown AI error'

  for (let attempt = 1; attempt <= 2; attempt++) {
    const activePrompt =
      attempt === 1
        ? prompt
        : `${prompt}\n\nYour previous response failed JSON/schema validation (${lastErrorMessage}). Return ONLY valid JSON matching the required schema.`

    try {
      const result = await provider.generateJson({
        prompt: activePrompt,
        systemInstruction: options.systemInstruction,
      })

      lastModel = result.model
      totalInputTokens += result.inputTokens
      totalOutputTokens += result.outputTokens

      const cleaned = stripCodeFences(result.text)
      const parsedJson: unknown = JSON.parse(cleaned)
      const validated = schema.safeParse(parsedJson)

      if (!validated.success) {
        const issues = validated.error.issues
          .map((i) => `${i.path.join('.') || 'root'}: ${i.message}`)
          .join('; ')
        throw new Error(`Schema validation failed: ${issues}`)
      }

      await logAiRun({
        orgId: options.orgId,
        promptId: options.promptId,
        model: lastModel,
        inputTokens: totalInputTokens,
        outputTokens: totalOutputTokens,
        latencyMs: Date.now() - startedAt,
        ok: true,
      })

      return validated.data
    } catch (err) {
      lastErrorMessage = err instanceof Error ? err.message : String(err)
      if (attempt === 2) {
        await logAiRun({
          orgId: options.orgId,
          promptId: options.promptId,
          model: lastModel,
          inputTokens: totalInputTokens,
          outputTokens: totalOutputTokens,
          latencyMs: Date.now() - startedAt,
          ok: false,
          errorMessage: lastErrorMessage,
        })
        throw new Error(`generateStructured(${options.promptId}) failed: ${lastErrorMessage}`)
      }
    }
  }

  throw new Error(`generateStructured(${options.promptId}) failed: ${lastErrorMessage}`)
}
