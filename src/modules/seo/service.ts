import crypto from 'node:crypto'
import type { SupabaseClient } from '@supabase/supabase-js'
import {
  getPageSpeedProvider,
  type CoreWebVitalsResult,
  type PageSpeedProvider,
  type PageSpeedStrategy,
} from '../../integrations/pagespeed'
import { generateStructured, type AiProvider } from '../../lib/ai'
import { getServerEnv } from '../../lib/env'
import { enqueueJob } from '../../lib/jobs'
import { safeFetch, validatePublicUrl, type SafeFetchOptions } from '../../lib/net/safe-fetch'
import { analyzeCrawledSite } from './analyzer'
import { buildBacklinkTargetUrls } from './backlink-links'
import {
  checkLlmsTxtExists,
  checkSitemapExists,
  extractH1Texts,
  extractMetaContent,
  extractTitle,
  runDeterministicChecks,
  type DeterministicChecksResult,
} from './checks'
import { normalizeCrawlUrl } from './crawler'
import { SEO_CRAWL_CHUNK_JOB_TYPE } from './jobs'
import {
  buildBacklinkOutreachPrompt,
  buildDeterministicMockArticle,
  buildDeterministicMockBacklinks,
  buildDeterministicMockKeywords,
  buildDeterministicMockReport,
  buildKeywordResearchPrompt,
  buildSeoArticlePrompt,
  buildSeoReportPrompt,
  SEO_ARTICLE_PROMPT_ID,
  SEO_BACKLINKS_PROMPT_ID,
  SEO_KEYWORDS_PROMPT_ID,
  SEO_REPORT_PROMPT_ID,
  SEO_REPORT_SYSTEM_INSTRUCTION,
} from './prompts'
import {
  backlinkOpportunitiesInputSchema,
  backlinkOpportunityOutputSchema,
  createSeoAuditInputSchema,
  generateSeoArticleInputSchema,
  keywordClusterOutputSchema,
  keywordResearchInputSchema,
  seoArticleOutputSchema,
  seoArticleRecordSchema,
  seoAuditSchema,
  seoBacklinkOpportunityRecordSchema,
  seoFindingSchema,
  seoKeywordResearchRecordSchema,
  seoPageSchema,
  seoReportSchema,
  type BacklinkOpportunitiesInput,
  type CreateSeoAuditInput,
  type GenerateSeoArticleInput,
  type KeywordResearchInput,
  type SeoArticleRecord,
  type SeoAuditRecord,
  type SeoBacklinkOpportunityRecord,
  type SeoFindingRecord,
  type SeoKeywordResearchRecord,
  type SeoPageRecord,
  type SeoReport,
} from './schema'
import { buildArticleJsonLd, buildHeadSnippet, normalizeArticleSlug } from './snippet'

function normalizeSeedUrl(rawInput: string): { seedUrl: string; origin: string } {
  const trimmed = rawInput.trim()
  const withScheme = /^https?:\/\//i.test(trimmed) ? trimmed : `https://${trimmed}`
  const validated = validatePublicUrl(withScheme)
  const normalized = normalizeCrawlUrl(validated.toString())
  if (!normalized) {
    throw new Error('Invalid seed URL')
  }
  return {
    seedUrl: normalized,
    origin: validated.origin,
  }
}

/**
 * Creates a new SEO audit for an org and enqueues its first crawl chunk job.
 */
export async function startSeoAudit(
  supabase: SupabaseClient,
  orgId: string,
  input: CreateSeoAuditInput
): Promise<{ audit: SeoAuditRecord; jobId: string }> {
  const parsed = createSeoAuditInputSchema.parse(input)
  const { seedUrl, origin } = normalizeSeedUrl(parsed.url)

  const { data: row, error } = await supabase
    .from('seo_audits')
    .insert({
      org_id: orgId,
      seed_url: seedUrl,
      normalized_origin: origin,
      status: 'queued',
      pages_crawled: 0,
      max_pages: parsed.maxPages,
      frontier_urls: [seedUrl],
      visited_urls: [],
    })
    .select('*')
    .single()

  if (error || !row) {
    throw error ?? new Error('Failed to create SEO audit')
  }

  const audit = seoAuditSchema.parse(row)

  const { jobId } = await enqueueJob(
    {
      orgId,
      type: SEO_CRAWL_CHUNK_JOB_TYPE,
      payload: { auditId: audit.id, chunkIndex: 0 },
      idempotencyKey: `seo-crawl:${audit.id}:chunk:0`,
    },
    supabase
  )

  return { audit, jobId }
}

/**
 * Lists recent SEO audits for an organization.
 */
export async function listSeoAudits(
  supabase: SupabaseClient,
  orgId: string,
  limit = 20
): Promise<SeoAuditRecord[]> {
  const { data, error } = await supabase
    .from('seo_audits')
    .select('*')
    .eq('org_id', orgId)
    .order('created_at', { ascending: false })
    .limit(limit)

  if (error) throw error
  return (data ?? []).map((row) => seoAuditSchema.parse(row))
}

/**
 * Fetches a single SEO audit, its crawled pages, and deterministic findings for an organization.
 */
export async function getSeoAuditWithPages(
  supabase: SupabaseClient,
  orgId: string,
  auditId: string
): Promise<{
  audit: SeoAuditRecord
  pages: SeoPageRecord[]
  findings: SeoFindingRecord[]
} | null> {
  const { data: auditRow, error: auditErr } = await supabase
    .from('seo_audits')
    .select('*')
    .eq('id', auditId)
    .eq('org_id', orgId)
    .maybeSingle()

  if (auditErr) throw auditErr
  if (!auditRow) return null

  const { data: pageRows, error: pagesErr } = await supabase
    .from('seo_pages')
    .select('*')
    .eq('audit_id', auditId)
    .eq('org_id', orgId)
    .order('created_at', { ascending: true })

  if (pagesErr) throw pagesErr

  const { data: findingRows, error: findingsErr } = await supabase
    .from('seo_findings')
    .select('*')
    .eq('audit_id', auditId)
    .eq('org_id', orgId)
    .order('created_at', { ascending: true })

  if (findingsErr) throw findingsErr

  return {
    audit: seoAuditSchema.parse(auditRow),
    pages: (pageRows ?? []).map((row) => seoPageSchema.parse(row)),
    findings: (findingRows ?? []).map((row) => seoFindingSchema.parse(row)),
  }
}

/**
 * Runs deterministic SEO checks for a completed audit, replacing any prior findings
 * and updating `seo_audits.score` and `seo_audits.checks_summary`.
 */
export async function runDeterministicChecksForAudit(
  supabase: SupabaseClient,
  orgId: string,
  auditId: string,
  fetchOptions: SafeFetchOptions = {}
): Promise<DeterministicChecksResult> {
  const { data: auditRow, error: auditErr } = await supabase
    .from('seo_audits')
    .select('*')
    .eq('id', auditId)
    .eq('org_id', orgId)
    .single()

  if (auditErr || !auditRow) {
    throw auditErr ?? new Error(`SEO audit "${auditId}" not found`)
  }

  const audit = seoAuditSchema.parse(auditRow)

  const { data: pageRows, error: pagesErr } = await supabase
    .from('seo_pages')
    .select('*')
    .eq('audit_id', auditId)
    .eq('org_id', orgId)
    .order('created_at', { ascending: true })

  if (pagesErr) throw pagesErr

  const pages = (pageRows ?? []).map((row) => seoPageSchema.parse(row))
  const [hasSitemap, hasLlmsTxt] = await Promise.all([
    checkSitemapExists(audit.normalized_origin, fetchOptions),
    checkLlmsTxtExists(audit.normalized_origin, fetchOptions),
  ])
  const result = runDeterministicChecks({ audit, pages, hasSitemap, hasLlmsTxt })

  const { error: delErr } = await supabase
    .from('seo_findings')
    .delete()
    .eq('audit_id', auditId)
    .eq('org_id', orgId)

  if (delErr) throw delErr

  if (result.findings.length > 0) {
    const { error: insErr } = await supabase.from('seo_findings').insert(
      result.findings.map((f) => ({
        org_id: orgId,
        audit_id: auditId,
        page_id: f.page_id,
        check_key: f.check_key,
        severity: f.severity,
        title: f.title,
        details: f.details,
      }))
    )
    if (insErr) throw insErr
  }

  const { error: updErr } = await supabase
    .from('seo_audits')
    .update({
      score: result.score,
      checks_summary: result.summary,
    })
    .eq('id', auditId)
    .eq('org_id', orgId)

  if (updErr) throw updErr

  return result
}

/**
 * Fetches Core Web Vitals via the configured PageSpeed provider and stores them on `seo_audits`.
 */
export async function runPageSpeedForAudit(
  supabase: SupabaseClient,
  orgId: string,
  auditId: string,
  options?: { strategy?: PageSpeedStrategy; provider?: PageSpeedProvider }
): Promise<CoreWebVitalsResult> {
  const { data: auditRow, error: auditErr } = await supabase
    .from('seo_audits')
    .select('id, seed_url')
    .eq('id', auditId)
    .eq('org_id', orgId)
    .single()

  if (auditErr || !auditRow) {
    throw auditErr ?? new Error(`SEO audit "${auditId}" not found`)
  }

  const provider = options?.provider ?? getPageSpeedProvider()
  const cwv = await provider.analyzeUrl(
    String(auditRow.seed_url),
    options?.strategy ?? 'mobile'
  )

  const { error: updErr } = await supabase
    .from('seo_audits')
    .update({ core_web_vitals: cwv })
    .eq('id', auditId)
    .eq('org_id', orgId)

  if (updErr) throw updErr

  return cwv
}

/**
 * Computes a deterministic SHA-256 hash of an audit's findings & metrics for LLM report caching.
 */
export function computeSeoReportInputHash(input: {
  score: number | null
  coreWebVitals: unknown
  findings: Array<Pick<SeoFindingRecord, 'check_key' | 'severity' | 'title'>>
}): string {
  const normalizedFindings = input.findings
    .map((f) => `${f.severity}|${f.check_key}|${f.title}`)
    .sort()
  const payload = JSON.stringify({
    promptId: SEO_REPORT_PROMPT_ID,
    providerMode: getServerEnv().USE_MOCK_PROVIDERS ? 'mock' : 'live',
    score: input.score,
    coreWebVitals: input.coreWebVitals ?? null,
    findings: normalizedFindings,
  })
  return crypto.createHash('sha256').update(payload).digest('hex')
}

/**
 * Generates (or returns cached) structured LLM SEO report for an audit.
 */
export async function generateSeoReportForAudit(
  supabase: SupabaseClient,
  orgId: string,
  auditId: string,
  options?: { force?: boolean; aiProvider?: AiProvider }
): Promise<{ report: SeoReport; cached: boolean; inputHash: string }> {
  const { data: auditRow, error: auditErr } = await supabase
    .from('seo_audits')
    .select('*')
    .eq('id', auditId)
    .eq('org_id', orgId)
    .single()

  if (auditErr || !auditRow) {
    throw auditErr ?? new Error(`SEO audit "${auditId}" not found`)
  }

  const audit = seoAuditSchema.parse(auditRow)

  const { data: findingRows, error: findingsErr } = await supabase
    .from('seo_findings')
    .select('*')
    .eq('audit_id', auditId)
    .eq('org_id', orgId)
    .order('created_at', { ascending: true })

  if (findingsErr) throw findingsErr

  const findings = (findingRows ?? []).map((row) => seoFindingSchema.parse(row))
  const inputHash = computeSeoReportInputHash({
    score: audit.score,
    coreWebVitals: audit.core_web_vitals,
    findings,
  })

  if (!options?.force && audit.report_json && audit.report_input_hash === inputHash) {
    return {
      report: audit.report_json,
      cached: true,
      inputHash,
    }
  }

  const promptInput = {
    seedUrl: audit.seed_url,
    pagesCrawled: audit.pages_crawled,
    score: audit.score,
    coreWebVitals: audit.core_web_vitals,
    findings,
  }

  const report = await generateStructured(
    seoReportSchema,
    buildSeoReportPrompt(promptInput),
    {
      orgId,
      promptId: SEO_REPORT_PROMPT_ID,
      systemInstruction: SEO_REPORT_SYSTEM_INSTRUCTION,
      mockResponse: buildDeterministicMockReport(promptInput),
      provider: options?.aiProvider,
    }
  )

  const { error: updErr } = await supabase
    .from('seo_audits')
    .update({
      report_json: report,
      report_input_hash: inputHash,
      report_generated_at: new Date().toISOString(),
    })
    .eq('id', auditId)
    .eq('org_id', orgId)

  if (updErr) throw updErr

  return { report, cached: false, inputHash }
}

export interface SeoAuditComparison {
  currentAudit: SeoAuditRecord
  previousAudit: SeoAuditRecord | null
  scoreDelta: number | null
  performanceScoreDelta: number | null
  lcpMsDelta: number | null
  resolvedFindings: Array<{ checkKey: string; severity: string; title: string }>
  newFindings: Array<{ checkKey: string; severity: string; title: string }>
}

/**
 * Compares an audit against a prior audit (specified or most recent completed for the same origin).
 */
export async function compareSeoAudits(
  supabase: SupabaseClient,
  orgId: string,
  currentAuditId: string,
  previousAuditId?: string
): Promise<SeoAuditComparison | null> {
  const currentData = await getSeoAuditWithPages(supabase, orgId, currentAuditId)
  if (!currentData) return null

  let previousAudit: SeoAuditRecord | null = null
  let previousFindings: SeoFindingRecord[] = []

  if (previousAuditId) {
    const prevData = await getSeoAuditWithPages(supabase, orgId, previousAuditId)
    if (prevData) {
      previousAudit = prevData.audit
      previousFindings = prevData.findings
    }
  } else {
    const { data: prevRows, error: prevErr } = await supabase
      .from('seo_audits')
      .select('*')
      .eq('org_id', orgId)
      .eq('normalized_origin', currentData.audit.normalized_origin)
      .eq('status', 'completed')
      .neq('id', currentAuditId)
      .lt('created_at', currentData.audit.created_at)
      .order('created_at', { ascending: false })
      .limit(1)

    if (prevErr) throw prevErr
    if (prevRows && prevRows.length > 0) {
      const prevData = await getSeoAuditWithPages(
        supabase,
        orgId,
        String(prevRows[0].id)
      )
      if (prevData) {
        previousAudit = prevData.audit
        previousFindings = prevData.findings
      }
    }
  }

  if (!previousAudit) {
    return {
      currentAudit: currentData.audit,
      previousAudit: null,
      scoreDelta: null,
      performanceScoreDelta: null,
      lcpMsDelta: null,
      resolvedFindings: [],
      newFindings: [],
    }
  }

  const scoreDelta =
    currentData.audit.score !== null && previousAudit.score !== null
      ? currentData.audit.score - previousAudit.score
      : null

  const curPerf = currentData.audit.core_web_vitals?.performanceScore ?? null
  const prevPerf = previousAudit.core_web_vitals?.performanceScore ?? null
  const performanceScoreDelta =
    curPerf !== null && prevPerf !== null ? curPerf - prevPerf : null

  const curLcp = currentData.audit.core_web_vitals?.lcpMs ?? null
  const prevLcp = previousAudit.core_web_vitals?.lcpMs ?? null
  const lcpMsDelta = curLcp !== null && prevLcp !== null ? curLcp - prevLcp : null

  const toSignature = (f: SeoFindingRecord) => `${f.severity}::${f.check_key}::${f.title}`
  const curSigs = new Map<string, { checkKey: string; severity: string; title: string }>()
  for (const f of currentData.findings) {
    curSigs.set(toSignature(f), {
      checkKey: f.check_key,
      severity: f.severity,
      title: f.title,
    })
  }

  const prevSigs = new Map<string, { checkKey: string; severity: string; title: string }>()
  for (const f of previousFindings) {
    prevSigs.set(toSignature(f), {
      checkKey: f.check_key,
      severity: f.severity,
      title: f.title,
    })
  }

  const resolvedFindings = Array.from(prevSigs.entries())
    .filter(([sig]) => !curSigs.has(sig))
    .map(([, val]) => val)

  const newFindings = Array.from(curSigs.entries())
    .filter(([sig]) => !prevSigs.has(sig))
    .map(([, val]) => val)

  return {
    currentAudit: currentData.audit,
    previousAudit,
    scoreDelta,
    performanceScoreDelta,
    lcpMsDelta,
    resolvedFindings,
    newFindings,
  }
}

function countWords(markdown: string): number {
  const cleaned = markdown.trim()
  if (!cleaned) return 0
  return cleaned.split(/\s+/).length
}

/**
 * Generates an SEO article with metadata, JSON-LD, and copy-ready `<head>` snippet,
 * persisting the result to `seo_articles`.
 */
export async function generateSeoArticle(
  supabase: SupabaseClient,
  orgId: string,
  input: GenerateSeoArticleInput,
  options?: { aiProvider?: AiProvider }
): Promise<SeoArticleRecord> {
  const parsed = generateSeoArticleInputSchema.parse(input)
  const targetKeyword = parsed.targetKeyword ?? parsed.topic
  let siteOrigin = parsed.siteOrigin
  let contentGapHints: string[] = []

  if (parsed.auditId) {
    const { data: auditRow } = await supabase
      .from('seo_audits')
      .select('normalized_origin, report_json')
      .eq('id', parsed.auditId)
      .eq('org_id', orgId)
      .maybeSingle()

    if (auditRow) {
      if (!siteOrigin && typeof auditRow.normalized_origin === 'string') {
        siteOrigin = auditRow.normalized_origin
      }
      const reportParsed = seoReportSchema.safeParse(auditRow.report_json)
      if (reportParsed.success) {
        contentGapHints = reportParsed.data.prioritizedFixes.map((f) => f.title)
      }
    }
  }

  const promptInput = {
    topic: parsed.topic,
    targetKeyword,
    businessName: parsed.businessName,
    siteOrigin,
    contentGapHints,
  }

  const output = await generateStructured(
    seoArticleOutputSchema,
    buildSeoArticlePrompt(promptInput),
    {
      orgId,
      promptId: SEO_ARTICLE_PROMPT_ID,
      systemInstruction:
        'You are an expert SEO content writer. Return ONLY valid JSON matching the requested schema.',
      mockResponse: buildDeterministicMockArticle(promptInput),
      provider: options?.aiProvider,
    }
  )

  const slug = normalizeArticleSlug(output.slug)
  const baseOrigin = (siteOrigin ?? 'https://example.com').replace(/\/+$/, '')
  const canonicalUrl = `${baseOrigin}${slug}`
  const jsonLd = buildArticleJsonLd({
    article: output,
    canonicalUrl,
    publisherName: parsed.businessName,
  })
  const headSnippet = buildHeadSnippet({
    title: output.title,
    metaDescription: output.metaDescription,
    canonicalUrl,
    jsonLd,
  })
  const wordCount = countWords(output.contentMarkdown)

  const { data: inserted, error } = await supabase
    .from('seo_articles')
    .insert({
      org_id: orgId,
      audit_id: parsed.auditId ?? null,
      topic: parsed.topic,
      target_keyword: targetKeyword,
      slug,
      title: output.title,
      meta_description: output.metaDescription,
      content_markdown: output.contentMarkdown,
      word_count: wordCount,
      json_ld: jsonLd,
      head_snippet: headSnippet,
    })
    .select('*')
    .single()

  if (error || !inserted) {
    throw error ?? new Error('Failed to save generated SEO article')
  }

  return seoArticleRecordSchema.parse(inserted)
}

/**
 * Lists generated SEO articles for an organization.
 */
export async function listSeoArticles(
  supabase: SupabaseClient,
  orgId: string,
  limit = 20
): Promise<SeoArticleRecord[]> {
  const { data, error } = await supabase
    .from('seo_articles')
    .select('*')
    .eq('org_id', orgId)
    .order('created_at', { ascending: false })
    .limit(limit)

  if (error) throw error
  return (data ?? []).map((row) => seoArticleRecordSchema.parse(row))
}

export function computeKeywordInputHash(input: {
  seedTopic: string
  websiteUrl?: string
  location?: string
}): string {
  const payload = JSON.stringify({
    promptId: SEO_KEYWORDS_PROMPT_ID,
    providerMode: getServerEnv().USE_MOCK_PROVIDERS ? 'mock' : 'live',
    seedTopic: input.seedTopic.trim().toLowerCase(),
    websiteUrl: input.websiteUrl?.trim().toLowerCase() ?? null,
    location: input.location?.trim().toLowerCase() ?? null,
  })
  return crypto.createHash('sha256').update(payload).digest('hex')
}

interface WebsiteKeywordContext {
  websiteUrl: string
  domain: string
  siteTitles: string[]
  siteH1s: string[]
  siteDescription: string | null
  siteKeywords: string[]
}

async function extractWebsiteKeywordContext(
  supabase: SupabaseClient,
  orgId: string,
  params: { auditId?: string; websiteUrl?: string },
  fetchOptions?: SafeFetchOptions
): Promise<WebsiteKeywordContext | null> {
  if (!params.websiteUrl && !params.auditId) return null

  const normalizedTarget = params.websiteUrl ? normalizeSeedUrl(params.websiteUrl) : null

  // Try matching existing crawled audit pages first
  let matchedAudit: { id: string; seed_url: string; normalized_origin: string } | null = null
  if (params.auditId) {
    const { data } = await supabase
      .from('seo_audits')
      .select('id, seed_url, normalized_origin')
      .eq('id', params.auditId)
      .eq('org_id', orgId)
      .maybeSingle()
    if (
      data &&
      (!normalizedTarget || data.normalized_origin === normalizedTarget.origin)
    ) {
      matchedAudit = data as { id: string; seed_url: string; normalized_origin: string }
    }
  } else if (normalizedTarget) {
    const { data } = await supabase
      .from('seo_audits')
      .select('id, seed_url, normalized_origin')
      .eq('org_id', orgId)
      .eq('normalized_origin', normalizedTarget.origin)
      .eq('status', 'completed')
      .order('created_at', { ascending: false })
      .limit(1)
      .maybeSingle()
    if (data) {
      matchedAudit = data as { id: string; seed_url: string; normalized_origin: string }
    }
  }

  if (matchedAudit) {
    const { data: pageRows } = await supabase
      .from('seo_pages')
      .select('*')
      .eq('audit_id', matchedAudit.id)
      .eq('org_id', orgId)
      .limit(15)

    const pages = (pageRows ?? []).map((r) => seoPageSchema.parse(r))
    if (pages.length > 0) {
      const report = analyzeCrawledSite(matchedAudit, pages)
      const siteTitles = pages
        .map((p) => (p.html_snapshot ? extractTitle(p.html_snapshot) : null))
        .filter((t): t is string => Boolean(t))
      const siteH1s = pages
        .flatMap((p) => (p.html_snapshot ? extractH1Texts(p.html_snapshot) : []))
        .filter(Boolean)
      const siteDescription =
        pages[0]?.html_snapshot ? extractMetaContent(pages[0].html_snapshot, 'description') : null
      const domain = new URL(matchedAudit.seed_url).hostname.replace(/^www\./i, '')
      return {
        websiteUrl: normalizedTarget?.seedUrl ?? matchedAudit.seed_url,
        domain,
        siteTitles: Array.from(new Set(siteTitles)).slice(0, 6),
        siteH1s: Array.from(new Set(siteH1s)).slice(0, 6),
        siteDescription,
        siteKeywords: report.topKeywords.slice(0, 15).map((k) => k.term),
      }
    }
  }

  if (!normalizedTarget) return null

  const res = await safeFetch(normalizedTarget.seedUrl, {
    maxBytes: 524_288,
    timeoutMs: 8_000,
    maxRedirects: 3,
    ...fetchOptions,
  })
  const nowIso = new Date().toISOString()
  const syntheticPage = seoPageSchema.parse({
    id: '00000000-0000-4000-8000-000000000001',
    org_id: orgId,
    audit_id: '00000000-0000-4000-8000-000000000002',
    url: res.finalUrl,
    status_code: res.status,
    content_type: res.contentType,
    byte_size: res.byteSize,
    fetch_ms: res.durationMs,
    links_found: [],
    html_snapshot: res.body.slice(0, 150_000),
    error_message: null,
    created_at: nowIso,
    updated_at: nowIso,
  })

  const report = analyzeCrawledSite(
    { seed_url: res.finalUrl, normalized_origin: normalizedTarget.origin },
    [syntheticPage]
  )
  const title = extractTitle(res.body)
  const h1s = extractH1Texts(res.body)
  const description = extractMetaContent(res.body, 'description')
  const domain = new URL(res.finalUrl).hostname.replace(/^www\./i, '')

  return {
    websiteUrl: res.finalUrl,
    domain,
    siteTitles: title ? [title] : [],
    siteH1s: h1s.slice(0, 6),
    siteDescription: description,
    siteKeywords: report.topKeywords.slice(0, 15).map((k) => k.term),
  }
}

/**
 * Generates (or returns cached) keyword clusters + intent, optionally grounded in a live website URL,
 * and enforces `"estimated"` volume labels.
 */
export async function generateKeywordResearch(
  supabase: SupabaseClient,
  orgId: string,
  input: KeywordResearchInput,
  options?: { aiProvider?: AiProvider; fetchOptions?: SafeFetchOptions }
): Promise<{
  record: SeoKeywordResearchRecord
  cached: boolean
  websiteContextUsed: WebsiteKeywordContext | null
}> {
  const parsed = keywordResearchInputSchema.parse(input)
  const websiteContext = await extractWebsiteKeywordContext(
    supabase,
    orgId,
    { auditId: parsed.auditId, websiteUrl: parsed.websiteUrl },
    options?.fetchOptions
  )

  const effectiveSeedTopic = (
    parsed.seedTopic?.trim() ||
    websiteContext?.siteKeywords[0] ||
    websiteContext?.siteTitles[0] ||
    websiteContext?.domain ||
    'business services'
  ).slice(0, 200)

  const inputHash = computeKeywordInputHash({
    seedTopic: effectiveSeedTopic,
    websiteUrl: websiteContext?.websiteUrl,
    location: parsed.location,
  })

  if (!parsed.force) {
    const { data: existing, error: lookupErr } = await supabase
      .from('seo_keyword_research')
      .select('*')
      .eq('org_id', orgId)
      .eq('input_hash', inputHash)
      .order('created_at', { ascending: false })
      .limit(1)
      .maybeSingle()

    if (lookupErr) throw lookupErr
    if (existing) {
      return {
        record: seoKeywordResearchRecordSchema.parse(existing),
        cached: true,
        websiteContextUsed: websiteContext,
      }
    }
  }

  const promptInput = {
    seedTopic: effectiveSeedTopic,
    location: parsed.location,
    websiteUrl: websiteContext?.websiteUrl,
    siteTitles: websiteContext?.siteTitles,
    siteH1s: websiteContext?.siteH1s,
    siteDescription: websiteContext?.siteDescription,
    siteKeywords: websiteContext?.siteKeywords,
  }

  const output = await generateStructured(
    keywordClusterOutputSchema,
    buildKeywordResearchPrompt(promptInput),
    {
      orgId,
      promptId: SEO_KEYWORDS_PROMPT_ID,
      systemInstruction:
        'You are an SEO keyword strategist. Return ONLY valid JSON matching the requested schema. Always label estimated volumes.',
      mockResponse: buildDeterministicMockKeywords(promptInput),
      provider: options?.aiProvider,
    }
  )

  const labeledClusters = output.clusters.map((cluster) => ({
    ...cluster,
    keywords: cluster.keywords.map((kw) => ({
      ...kw,
      volumeLabel:
        kw.volumeLabel && kw.volumeLabel.toLowerCase().includes('estimated')
          ? kw.volumeLabel
          : `${kw.estimatedMonthlyVolume}/mo (estimated)`,
    })),
  }))

  const { data: inserted, error } = await supabase
    .from('seo_keyword_research')
    .insert({
      org_id: orgId,
      audit_id: parsed.auditId ?? null,
      seed_topic: effectiveSeedTopic,
      location: parsed.location ?? null,
      input_hash: inputHash,
      volume_source: 'estimated',
      clusters: labeledClusters,
    })
    .select('*')
    .single()

  if (error || !inserted) {
    throw error ?? new Error('Failed to save keyword research')
  }

  return {
    record: seoKeywordResearchRecordSchema.parse(inserted),
    cached: false,
    websiteContextUsed: websiteContext,
  }
}

/**
 * Lists keyword research runs for an organization.
 */
export async function listKeywordResearch(
  supabase: SupabaseClient,
  orgId: string,
  limit = 20
): Promise<SeoKeywordResearchRecord[]> {
  const { data, error } = await supabase
    .from('seo_keyword_research')
    .select('*')
    .eq('org_id', orgId)
    .order('created_at', { ascending: false })
    .limit(limit)

  if (error) throw error
  return (data ?? []).map((row) => seoKeywordResearchRecordSchema.parse(row))
}

export function computeBacklinkInputHash(input: {
  businessName: string
  niche: string
  siteUrl?: string
  location?: string
}): string {
  const payload = JSON.stringify({
    promptId: SEO_BACKLINKS_PROMPT_ID,
    providerMode: getServerEnv().USE_MOCK_PROVIDERS ? 'mock' : 'live',
    businessName: input.businessName.trim().toLowerCase(),
    niche: input.niche.trim().toLowerCase(),
    siteUrl: input.siteUrl?.trim().toLowerCase() ?? null,
    location: input.location?.trim().toLowerCase() ?? null,
  })
  return crypto.createHash('sha256').update(payload).digest('hex')
}

/**
 * Generates (or returns cached) white-hat backlink opportunities + verified target links + manual outreach email drafts.
 * Never performs automated posting or email sending.
 */
export async function generateBacklinkOpportunities(
  supabase: SupabaseClient,
  orgId: string,
  input: BacklinkOpportunitiesInput,
  options?: { aiProvider?: AiProvider; fetchOptions?: SafeFetchOptions }
): Promise<{
  record: SeoBacklinkOpportunityRecord
  cached: boolean
  websiteContextUsed: WebsiteKeywordContext | null
}> {
  const parsed = backlinkOpportunitiesInputSchema.parse(input)
  const websiteContext = await extractWebsiteKeywordContext(
    supabase,
    orgId,
    { auditId: parsed.auditId, websiteUrl: parsed.siteUrl },
    options?.fetchOptions
  )

  const effectiveNiche = (
    parsed.niche?.trim() ||
    websiteContext?.siteKeywords.slice(0, 2).join(', ') ||
    websiteContext?.siteTitles[0] ||
    'local business'
  ).slice(0, 160)

  const effectiveSiteUrl = websiteContext?.websiteUrl ?? parsed.siteUrl

  const inputHash = computeBacklinkInputHash({
    businessName: parsed.businessName,
    niche: effectiveNiche,
    siteUrl: effectiveSiteUrl,
    location: parsed.location,
  })

  if (!parsed.force) {
    const { data: existing, error: lookupErr } = await supabase
      .from('seo_backlink_opportunities')
      .select('*')
      .eq('org_id', orgId)
      .eq('input_hash', inputHash)
      .order('created_at', { ascending: false })
      .limit(1)
      .maybeSingle()

    if (lookupErr) throw lookupErr
    if (existing) {
      return {
        record: seoBacklinkOpportunityRecordSchema.parse(existing),
        cached: true,
        websiteContextUsed: websiteContext,
      }
    }
  }

  const promptInput = {
    businessName: parsed.businessName,
    niche: effectiveNiche,
    location: parsed.location,
    siteUrl: effectiveSiteUrl,
    siteTitles: websiteContext?.siteTitles,
    siteKeywords: websiteContext?.siteKeywords,
  }

  const output = await generateStructured(
    backlinkOpportunityOutputSchema,
    buildBacklinkOutreachPrompt(promptInput),
    {
      orgId,
      promptId: SEO_BACKLINKS_PROMPT_ID,
      systemInstruction:
        'You are a white-hat digital PR & SEO strategist. Return ONLY valid JSON matching the requested schema. Never suggest spam or automated link building.',
      mockResponse: buildDeterministicMockBacklinks(promptInput),
      provider: options?.aiProvider,
    }
  )

  const normalizedOpportunities = output.opportunities.map((opp) => ({
    ...opp,
    targetUrls:
      opp.targetUrls.length > 0
        ? opp.targetUrls
        : buildBacklinkTargetUrls(opp.targetType, effectiveNiche, parsed.location),
    manualOnly: true as const,
  }))

  const { data: inserted, error } = await supabase
    .from('seo_backlink_opportunities')
    .insert({
      org_id: orgId,
      audit_id: parsed.auditId ?? null,
      business_name: parsed.businessName,
      niche: effectiveNiche,
      location: parsed.location ?? null,
      input_hash: inputHash,
      status: 'draft',
      opportunities: normalizedOpportunities,
    })
    .select('*')
    .single()

  if (error || !inserted) {
    throw error ?? new Error('Failed to save backlink opportunities')
  }

  return {
    record: seoBacklinkOpportunityRecordSchema.parse(inserted),
    cached: false,
    websiteContextUsed: websiteContext,
  }
}

/**
 * Lists backlink opportunity sets for an organization.
 */
export async function listBacklinkOpportunities(
  supabase: SupabaseClient,
  orgId: string,
  limit = 20
): Promise<SeoBacklinkOpportunityRecord[]> {
  const { data, error } = await supabase
    .from('seo_backlink_opportunities')
    .select('*')
    .eq('org_id', orgId)
    .order('created_at', { ascending: false })
    .limit(limit)

  if (error) throw error
  return (data ?? []).map((row) => seoBacklinkOpportunityRecordSchema.parse(row))
}
