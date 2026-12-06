import { z } from 'zod'

export const SEO_AUDIT_STATUSES = ['queued', 'crawling', 'completed', 'failed'] as const
export type SeoAuditStatus = (typeof SEO_AUDIT_STATUSES)[number]

export const SEO_FINDING_SEVERITIES = ['critical', 'warning', 'info'] as const
export type SeoFindingSeverity = (typeof SEO_FINDING_SEVERITIES)[number]

export const coreWebVitalsSchema = z.object({
  url: z.string(),
  strategy: z.enum(['mobile', 'desktop']),
  source: z.enum(['pagespeed_api', 'mock']),
  performanceScore: z.number().int().min(0).max(100).nullable(),
  seoScore: z.number().int().min(0).max(100).nullable(),
  lcpMs: z.number().nullable(),
  cls: z.number().nullable(),
  inpMs: z.number().nullable(),
  fcpMs: z.number().nullable(),
  ttfbMs: z.number().nullable(),
  fieldTrafficCategory: z.enum(['FAST', 'AVERAGE', 'SLOW', 'NONE']).optional(),
  fetchedAt: z.string(),
})
export type CoreWebVitalsRecord = z.infer<typeof coreWebVitalsSchema>

export const MAX_CRAWL_PAGES = 25
export const DEFAULT_CHUNK_SIZE = 5

export const createSeoAuditInputSchema = z.object({
  url: z.string().trim().min(1, 'Website URL is required').max(2048),
  maxPages: z.number().int().min(1).max(MAX_CRAWL_PAGES).default(MAX_CRAWL_PAGES),
})
export type CreateSeoAuditInput = z.infer<typeof createSeoAuditInputSchema>

export const seoCrawlChunkPayloadSchema = z.object({
  auditId: z.string().uuid(),
  chunkIndex: z.number().int().min(0).default(0),
})
export type SeoCrawlChunkPayload = z.infer<typeof seoCrawlChunkPayloadSchema>

export const seoReportFixSchema = z.object({
  title: z.string().min(1),
  checkKey: z.string().min(1),
  impact: z.enum(['high', 'medium', 'low']),
  effort: z.enum(['low', 'medium', 'high']),
  explanation: z.string().min(1),
  recommendedAction: z.string().min(1),
  affectedUrls: z.array(z.string()).max(10).default([]),
})

export const seoReportSchema = z.object({
  executiveSummary: z.string().min(1),
  overallPriority: z.enum(['high', 'medium', 'low']),
  prioritizedFixes: z.array(seoReportFixSchema).max(20),
  quickWins: z.array(z.string()).max(10).default([]),
})
export type SeoReport = z.infer<typeof seoReportSchema>

export const seoAuditSchema = z.object({
  id: z.string().uuid(),
  org_id: z.string().uuid(),
  seed_url: z.string(),
  normalized_origin: z.string(),
  status: z.enum(SEO_AUDIT_STATUSES),
  pages_crawled: z.number().int().nonnegative(),
  max_pages: z.number().int().min(1).max(MAX_CRAWL_PAGES),
  frontier_urls: z.array(z.string()),
  visited_urls: z.array(z.string()),
  robots_txt_raw: z.string().nullable(),
  score: z.number().int().min(0).max(100).nullable().optional().default(null),
  checks_summary: z.record(z.string(), z.unknown()).optional().default({}),
  core_web_vitals: coreWebVitalsSchema.nullable().optional().default(null),
  report_json: seoReportSchema.nullable().optional().default(null),
  report_input_hash: z.string().nullable().optional().default(null),
  report_generated_at: z.string().nullable().optional().default(null),
  error_message: z.string().nullable(),
  started_at: z.string().nullable(),
  completed_at: z.string().nullable(),
  created_at: z.string(),
  updated_at: z.string(),
})
export type SeoAuditRecord = z.infer<typeof seoAuditSchema>

export const seoPageSchema = z.object({
  id: z.string().uuid(),
  org_id: z.string().uuid(),
  audit_id: z.string().uuid(),
  url: z.string(),
  status_code: z.number().int().nullable(),
  content_type: z.string().nullable(),
  byte_size: z.number().int().nonnegative(),
  fetch_ms: z.number().int().nonnegative(),
  links_found: z.array(z.string()),
  html_snapshot: z.string().nullable(),
  error_message: z.string().nullable(),
  created_at: z.string(),
  updated_at: z.string(),
})
export type SeoPageRecord = z.infer<typeof seoPageSchema>

export const seoFindingSchema = z.object({
  id: z.string().uuid(),
  org_id: z.string().uuid(),
  audit_id: z.string().uuid(),
  page_id: z.string().uuid().nullable(),
  check_key: z.string(),
  severity: z.enum(SEO_FINDING_SEVERITIES),
  title: z.string(),
  details: z.record(z.string(), z.unknown()),
  created_at: z.string(),
  updated_at: z.string(),
})
export type SeoFindingRecord = z.infer<typeof seoFindingSchema>

export const generateSeoArticleInputSchema = z.object({
  topic: z.string().trim().min(2, 'Topic is required').max(240),
  targetKeyword: z.string().trim().min(1).max(140).optional(),
  auditId: z.string().uuid().optional(),
  businessName: z.string().trim().min(1).max(120).optional(),
  siteOrigin: z.string().url().optional(),
})
export type GenerateSeoArticleInput = z.infer<typeof generateSeoArticleInputSchema>

export const seoArticleOutputSchema = z.object({
  title: z.string().min(1).max(160),
  metaDescription: z.string().min(1).max(320),
  slug: z.string().min(1).max(200),
  contentMarkdown: z.string().min(50),
  schemaHeadline: z.string().min(1).max(160),
  schemaDescription: z.string().min(1).max(320),
  faqItems: z
    .array(
      z.object({
        question: z.string().min(1),
        answer: z.string().min(1),
      })
    )
    .max(5)
    .default([]),
})
export type SeoArticleOutput = z.infer<typeof seoArticleOutputSchema>

export const seoArticleRecordSchema = z.object({
  id: z.string().uuid(),
  org_id: z.string().uuid(),
  audit_id: z.string().uuid().nullable(),
  topic: z.string(),
  target_keyword: z.string(),
  slug: z.string(),
  title: z.string(),
  meta_description: z.string(),
  content_markdown: z.string(),
  word_count: z.number().int().nonnegative(),
  json_ld: z.record(z.string(), z.unknown()),
  head_snippet: z.string(),
  created_at: z.string(),
  updated_at: z.string(),
})
export type SeoArticleRecord = z.infer<typeof seoArticleRecordSchema>

export const KEYWORD_INTENTS = [
  'informational',
  'commercial',
  'transactional',
  'navigational',
] as const
export type KeywordIntent = (typeof KEYWORD_INTENTS)[number]

export const keywordResearchInputSchema = z
  .object({
    seedTopic: z.string().trim().max(200).optional(),
    websiteUrl: z.string().trim().max(2048).optional(),
    location: z.string().trim().min(1).max(120).optional(),
    auditId: z.string().uuid().optional(),
    force: z.boolean().optional(),
  })
  .superRefine((val, ctx) => {
    const hasTopic = Boolean(val.seedTopic && val.seedTopic.trim().length >= 2)
    const hasUrl = Boolean(val.websiteUrl && val.websiteUrl.trim().length >= 3)
    const hasAudit = Boolean(val.auditId)
    if (!hasTopic && !hasUrl && !hasAudit) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        message: 'Provide a seed topic or a website URL to research keywords.',
        path: ['seedTopic'],
      })
    }
  })
export type KeywordResearchInput = z.infer<typeof keywordResearchInputSchema>

export const keywordItemSchema = z.object({
  term: z.string().min(1).max(160),
  intent: z.enum(KEYWORD_INTENTS),
  estimatedMonthlyVolume: z.number().int().nonnegative(),
  volumeLabel: z.string().min(1).optional(),
  difficulty: z.enum(['low', 'medium', 'high']),
})

export const keywordClusterSchema = z.object({
  clusterName: z.string().min(1).max(120),
  primaryIntent: z.enum(KEYWORD_INTENTS),
  keywords: z.array(keywordItemSchema).min(1).max(12),
})

export const keywordClusterOutputSchema = z.object({
  clusters: z.array(keywordClusterSchema).min(1).max(8),
})
export type KeywordClusterOutput = z.infer<typeof keywordClusterOutputSchema>

export const seoKeywordResearchRecordSchema = z.object({
  id: z.string().uuid(),
  org_id: z.string().uuid(),
  audit_id: z.string().uuid().nullable(),
  seed_topic: z.string(),
  location: z.string().nullable(),
  input_hash: z.string(),
  volume_source: z.enum(['estimated', 'search_console']),
  clusters: z.array(keywordClusterSchema),
  created_at: z.string(),
  updated_at: z.string(),
})
export type SeoKeywordResearchRecord = z.infer<typeof seoKeywordResearchRecordSchema>

export const BACKLINK_TARGET_TYPES = [
  'local_directory',
  'industry_association',
  'guest_post',
  'resource_page',
  'partner',
] as const
export type BacklinkTargetType = (typeof BACKLINK_TARGET_TYPES)[number]

export const backlinkOpportunitiesInputSchema = z
  .object({
    businessName: z.string().trim().min(1, 'Business name is required').max(140),
    niche: z.string().trim().max(160).optional(),
    location: z.string().trim().min(1).max(120).optional(),
    siteUrl: z.string().trim().max(2048).optional(),
    auditId: z.string().uuid().optional(),
    force: z.boolean().optional(),
  })
  .superRefine((val, ctx) => {
    const hasNiche = Boolean(val.niche && val.niche.trim().length >= 2)
    const hasSite = Boolean(val.siteUrl && val.siteUrl.trim().length >= 3)
    const hasAudit = Boolean(val.auditId)
    if (!hasNiche && !hasSite && !hasAudit) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        message: 'Provide a website URL or a niche/industry to find backlink opportunities.',
        path: ['niche'],
      })
    }
  })
export type BacklinkOpportunitiesInput = z.infer<typeof backlinkOpportunitiesInputSchema>

export const backlinkTargetUrlSchema = z.object({
  label: z.string().min(1).max(120),
  url: z.string().url(),
})

export const backlinkOpportunityItemSchema = z.object({
  targetType: z.enum(BACKLINK_TARGET_TYPES),
  opportunityTitle: z.string().min(1).max(160),
  targetAudience: z.string().min(1).max(200),
  relevanceReason: z.string().min(1).max(400),
  suggestedAnchorOrTopic: z.string().min(1).max(200),
  outreachSubject: z.string().min(1).max(160),
  outreachBody: z.string().min(20).max(2000),
  targetUrls: z.array(backlinkTargetUrlSchema).default([]),
  manualOnly: z.literal(true).default(true),
})

export const backlinkOpportunityOutputSchema = z.object({
  opportunities: z.array(backlinkOpportunityItemSchema).min(1).max(8),
})
export type BacklinkOpportunityOutput = z.infer<typeof backlinkOpportunityOutputSchema>

export const seoBacklinkOpportunityRecordSchema = z.object({
  id: z.string().uuid(),
  org_id: z.string().uuid(),
  audit_id: z.string().uuid().nullable(),
  business_name: z.string(),
  niche: z.string(),
  location: z.string().nullable(),
  input_hash: z.string(),
  status: z.enum(['draft', 'reviewed', 'archived']),
  opportunities: z.array(backlinkOpportunityItemSchema),
  created_at: z.string(),
  updated_at: z.string(),
})
export type SeoBacklinkOpportunityRecord = z.infer<typeof seoBacklinkOpportunityRecordSchema>
