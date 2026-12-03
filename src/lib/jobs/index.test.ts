import type { SupabaseClient } from '@supabase/supabase-js'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { POST as runJobsPost } from '../../app/api/jobs/run/route'
import * as jobsModule from './index'
import { enqueueJob, runJobBatch, type JobHandler, type JobRow } from './index'

function makeMockJob(overrides: Partial<JobRow> = {}): JobRow {
  return {
    id: 'job-1',
    org_id: 'org-1',
    type: 'system.noop',
    payload: {},
    status: 'running',
    attempts: 1,
    max_attempts: 3,
    idempotency_key: null,
    run_at: new Date().toISOString(),
    locked_at: new Date().toISOString(),
    locked_by: 'worker-test',
    last_error: null,
    created_at: new Date().toISOString(),
    updated_at: new Date().toISOString(),
    ...overrides,
  }
}

describe('jobs system', () => {
  const originalEnv = { ...process.env }

  afterEach(() => {
    process.env = { ...originalEnv }
    vi.restoreAllMocks()
  })

  it('deduplicates enqueueJob when idempotencyKey already exists', async () => {
    const insertSpy = vi.fn()
    const mockClient = {
      from: () => ({
        select: () => ({
          eq: () => ({
            eq: () => ({
              maybeSingle: async () => ({ data: { id: 'existing-job-99' }, error: null }),
            }),
          }),
        }),
        insert: insertSpy,
      }),
    } as unknown as SupabaseClient

    const res = await enqueueJob(
      { orgId: 'org-1', type: 'seo.audit', idempotencyKey: 'audit-123' },
      mockClient
    )

    expect(res).toEqual({ jobId: 'existing-job-99', deduplicated: true })
    expect(insertSpy).not.toHaveBeenCalled()
  })

  it('runs claimed jobs, retries transient failures, and fails exhausted jobs', async () => {
    const updates: Array<{ id: string; patch: Record<string, unknown> }> = []
    const claimed: JobRow[] = [
      makeMockJob({ id: 'job-ok', type: 'demo.ok', attempts: 1, max_attempts: 3 }),
      makeMockJob({ id: 'job-retry', type: 'demo.fail', attempts: 1, max_attempts: 3 }),
      makeMockJob({ id: 'job-dead', type: 'demo.fail', attempts: 3, max_attempts: 3 }),
    ]

    const mockClient = {
      rpc: async () => ({ data: claimed, error: null }),
      from: () => ({
        update: (patch: Record<string, unknown>) => ({
          eq: async (_col: string, id: string) => {
            updates.push({ id, patch })
            return { error: null }
          },
        }),
      }),
    } as unknown as SupabaseClient

    const registry = new Map<string, JobHandler>([
      ['demo.ok', async () => {}],
      [
        'demo.fail',
        async () => {
          throw new Error('upstream timeout')
        },
      ],
    ])

    const summary = await runJobBatch({
      workerId: 'worker-1',
      client: mockClient,
      handlerRegistry: registry,
    })

    expect(summary).toEqual({
      workerId: 'worker-1',
      claimed: 3,
      succeeded: 1,
      retried: 1,
      failed: 1,
    })

    expect(updates.find((u) => u.id === 'job-ok')?.patch.status).toBe('succeeded')
    expect(updates.find((u) => u.id === 'job-retry')?.patch.status).toBe('queued')
    expect(updates.find((u) => u.id === 'job-dead')?.patch.status).toBe('failed')
  })

  it('enforces CRON_SECRET on POST /api/jobs/run', async () => {
    process.env.CRON_SECRET = 'super-secret-cron-token'

    const unauthReq = new Request('http://localhost:3000/api/jobs/run', {
      method: 'POST',
    })
    const unauthRes = await runJobsPost(unauthReq)
    expect(unauthRes.status).toBe(401)

    vi.spyOn(jobsModule, 'runJobBatch').mockResolvedValue({
      workerId: 'worker-cron',
      claimed: 2,
      succeeded: 2,
      retried: 0,
      failed: 0,
    })

    const authReq = new Request('http://localhost:3000/api/jobs/run', {
      method: 'POST',
      headers: {
        authorization: 'Bearer super-secret-cron-token',
        'content-type': 'application/json',
      },
      body: JSON.stringify({ limit: 5 }),
    })
    const authRes = await runJobsPost(authReq)
    expect(authRes.status).toBe(200)
    const json = (await authRes.json()) as { ok: boolean; claimed: number }
    expect(json).toMatchObject({ ok: true, claimed: 2 })
  })
})
