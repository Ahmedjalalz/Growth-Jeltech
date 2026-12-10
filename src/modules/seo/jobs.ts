import type { SupabaseClient } from '@supabase/supabase-js'
import { enqueueJob, registerJobHandler } from '../../lib/jobs'
import { createAdminSupabaseClient } from '../../lib/supabase/admin'
import { processCrawlChunk, type CrawlChunkOptions } from './crawler'
import { seoAuditSchema, seoCrawlChunkPayloadSchema } from './schema'
import {
  generateSeoReportForAudit,
  runDeterministicChecksForAudit,
  runPageSpeedForAudit,
} from './service'

export const SEO_CRAWL_CHUNK_JOB_TYPE = 'seo.crawl_chunk'

/**
 * Executes a `seo.crawl_chunk` job and enqueues the next chunk if pages remain.
 */
export async function handleSeoCrawlChunkJob(
  job: { org_id: string; payload: Record<string, unknown> },
  deps?: { client?: SupabaseClient; crawlOptions?: CrawlChunkOptions }
): Promise<{ done: boolean; totalPagesCrawled: number }> {
  const payload = seoCrawlChunkPayloadSchema.parse(job.payload)
  const supabase = deps?.client ?? createAdminSupabaseClient()

  const { data: auditRow, error: fetchErr } = await supabase
    .from('seo_audits')
    .select('*')
    .eq('id', payload.auditId)
    .eq('org_id', job.org_id)
    .single()

  if (fetchErr || !auditRow) {
    throw fetchErr ?? new Error(`SEO audit "${payload.auditId}" not found`)
  }

  const audit = seoAuditSchema.parse(auditRow)
  if (audit.status === 'completed' || audit.status === 'failed') {
    return { done: true, totalPagesCrawled: audit.pages_crawled }
  }

  try {
    const result = await processCrawlChunk(supabase, audit, deps?.crawlOptions)

    if (!result.done) {
      await enqueueJob(
        {
          orgId: audit.org_id,
          type: SEO_CRAWL_CHUNK_JOB_TYPE,
          payload: {
            auditId: audit.id,
            chunkIndex: payload.chunkIndex + 1,
          },
          idempotencyKey: `seo-crawl:${audit.id}:chunk:${payload.chunkIndex + 1}`,
        },
        supabase
      )
    } else {
      await runDeterministicChecksForAudit(
        supabase,
        audit.org_id,
        audit.id,
        deps?.crawlOptions?.fetchOptions
      )
      try {
        await runPageSpeedForAudit(supabase, audit.org_id, audit.id)
      } catch {
        // Non-fatal: transient PageSpeed API errors should not fail the crawl
      }
      try {
        await generateSeoReportForAudit(supabase, audit.org_id, audit.id)
      } catch {
        // Non-fatal: LLM report can also be generated on demand via API
      }
    }

    return {
      done: result.done,
      totalPagesCrawled: result.totalPagesCrawled,
    }
  } catch (err) {
    const message = err instanceof Error ? err.message : String(err)
    await supabase
      .from('seo_audits')
      .update({
        status: 'failed',
        error_message: message.slice(0, 1000),
        completed_at: new Date().toISOString(),
      })
      .eq('id', audit.id)
      .eq('org_id', audit.org_id)
    throw err
  }
}

registerJobHandler(SEO_CRAWL_CHUNK_JOB_TYPE, async (job) => {
  await handleSeoCrawlChunkJob(job)
})
