import { getServerEnv } from '../env'
import { createAdminSupabaseClient } from '../supabase/admin'
import type { AiRunRecord } from './types'

/**
 * Persists an LLM invocation record to `ai_runs`.
 * Gracefully no-ops when Supabase server credentials are not configured (e.g. unit tests).
 */
export async function logAiRun(record: AiRunRecord): Promise<void> {
  try {
    const env = getServerEnv()
    if (!env.NEXT_PUBLIC_SUPABASE_URL || !env.SUPABASE_SERVICE_ROLE_KEY) {
      return
    }

    const admin = createAdminSupabaseClient()
    const { error } = await admin.from('ai_runs').insert({
      org_id: record.orgId,
      prompt_id: record.promptId,
      model: record.model,
      input_tokens: record.inputTokens,
      output_tokens: record.outputTokens,
      latency_ms: record.latencyMs,
      ok: record.ok,
      error_message: record.errorMessage ?? null,
    })

    if (error) {
      console.error('[ai_runs] failed to log run:', error.message)
    }
  } catch (err) {
    console.error(
      '[ai_runs] logging error:',
      err instanceof Error ? err.message : 'unknown error'
    )
  }
}
