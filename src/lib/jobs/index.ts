import crypto from 'node:crypto'
import type { SupabaseClient } from '@supabase/supabase-js'
import { createAdminSupabaseClient } from '../supabase/admin'
import type { BatchRunResult, EnqueueJobInput, JobHandler, JobRow } from './types'

export type { BatchRunResult, EnqueueJobInput, JobHandler, JobRow, JobStatus } from './types'

const handlers = new Map<string, JobHandler>()

/**
 * Registers a handler for a specific job `type`.
 */
export function registerJobHandler(type: string, handler: JobHandler): void {
  handlers.set(type, handler)
}

/**
 * Built-in no-op handler useful for health checks and smoke tests.
 */
registerJobHandler('system.noop', async () => {
  // Intentionally empty
})

/**
 * Enqueues a background job idempotently when `idempotencyKey` is provided.
 */
export async function enqueueJob(
  input: EnqueueJobInput,
  client?: SupabaseClient
): Promise<{ jobId: string; deduplicated: boolean }> {
  const supabase = client ?? createAdminSupabaseClient()

  if (input.idempotencyKey) {
    const { data: existing, error: lookupErr } = await supabase
      .from('jobs')
      .select('id')
      .eq('org_id', input.orgId)
      .eq('idempotency_key', input.idempotencyKey)
      .maybeSingle()

    if (lookupErr) throw lookupErr
    if (existing?.id) {
      return { jobId: existing.id as string, deduplicated: true }
    }
  }

  const { data, error } = await supabase
    .from('jobs')
    .insert({
      org_id: input.orgId,
      type: input.type,
      payload: input.payload ?? {},
      status: 'queued',
      max_attempts: input.maxAttempts ?? 3,
      idempotency_key: input.idempotencyKey ?? null,
      run_at: (input.runAt ?? new Date()).toISOString(),
    })
    .select('id')
    .single()

  if (error || !data) {
    throw error ?? new Error('Failed to enqueue job')
  }

  return { jobId: data.id as string, deduplicated: false }
}

/**
 * Claims and executes a batch of due jobs using atomic `claim_jobs` locking.
 */
export async function runJobBatch(options?: {
  limit?: number
  workerId?: string
  client?: SupabaseClient
  handlerRegistry?: Map<string, JobHandler>
}): Promise<BatchRunResult> {
  const supabase = options?.client ?? createAdminSupabaseClient()
  const registry = options?.handlerRegistry ?? handlers
  const workerId = options?.workerId ?? `worker-${crypto.randomUUID().slice(0, 8)}`
  const limit = options?.limit ?? 10

  const { data: claimedRows, error: claimErr } = await supabase.rpc('claim_jobs', {
    p_worker_id: workerId,
    p_limit: limit,
  })

  if (claimErr) throw claimErr
  const jobs = (claimedRows ?? []) as JobRow[]

  let succeeded = 0
  let retried = 0
  let failed = 0

  for (const job of jobs) {
    const handler = registry.get(job.type)
    try {
      if (!handler) {
        throw new Error(`No job handler registered for type "${job.type}"`)
      }

      await handler(job)

      const { error: doneErr } = await supabase
        .from('jobs')
        .update({
          status: 'succeeded',
          locked_at: null,
          locked_by: null,
          last_error: null,
        })
        .eq('id', job.id)

      if (doneErr) throw doneErr
      succeeded++
    } catch (err) {
      const message = err instanceof Error ? err.message : String(err)
      const exhausted = job.attempts >= job.max_attempts
      const backoffSeconds = Math.min(300, Math.pow(2, job.attempts) * 15)
      const nextRunAt = new Date(Date.now() + backoffSeconds * 1000).toISOString()

      await supabase
        .from('jobs')
        .update({
          status: exhausted ? 'failed' : 'queued',
          run_at: exhausted ? job.run_at : nextRunAt,
          locked_at: null,
          locked_by: null,
          last_error: message.slice(0, 1000),
        })
        .eq('id', job.id)

      if (exhausted) {
        failed++
      } else {
        retried++
      }
    }
  }

  return {
    workerId,
    claimed: jobs.length,
    succeeded,
    retried,
    failed,
  }
}
