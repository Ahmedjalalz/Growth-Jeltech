export type JobStatus = 'queued' | 'running' | 'succeeded' | 'failed'

export interface JobRow {
  id: string
  org_id: string
  type: string
  payload: Record<string, unknown>
  status: JobStatus
  attempts: number
  max_attempts: number
  idempotency_key: string | null
  run_at: string
  locked_at: string | null
  locked_by: string | null
  last_error: string | null
  created_at: string
  updated_at: string
}

export interface EnqueueJobInput {
  orgId: string
  type: string
  payload?: Record<string, unknown>
  idempotencyKey?: string
  runAt?: Date
  maxAttempts?: number
}

export type JobHandler = (job: JobRow) => Promise<void>

export interface BatchRunResult {
  workerId: string
  claimed: number
  succeeded: number
  retried: number
  failed: number
}
