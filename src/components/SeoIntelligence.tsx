'use client'

import React, { useEffect, useMemo, useState } from 'react'
import {
  AlertCircle,
  ArrowLeftRight,
  Check,
  CheckCircle2,
  Copy,
  Download,
  ExternalLink,
  FileCode,
  Globe,
  Layers,
  Link2,
  RefreshCw,
  Search,
  Sparkles,
  TrendingUp,
  Zap,
} from 'lucide-react'
import confetti from 'canvas-confetti'
import type { BusinessProfile, KeywordItem, SeoIssue } from '../data/mockData'
import type { DomainMetricsResult } from '../integrations/seo-metrics/types'
import type { CompetitorSiteComparison, SiteExplorerReport } from '../modules/seo/analyzer'
import { buildBacklinkTargetUrls } from '../modules/seo/backlink-links'
import type {
  SeoArticleRecord,
  SeoAuditRecord,
  SeoBacklinkOpportunityRecord,
  SeoFindingRecord,
  SeoKeywordResearchRecord,
  SeoPageRecord,
} from '../modules/seo/schema'

interface SeoIntelligenceProps {
  currentProfile: BusinessProfile
  seoIssues: SeoIssue[]
  keywords: KeywordItem[]
  onFixIssue: (id: string) => void
}

const UUID_REGEX = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i

export const SeoIntelligence: React.FC<SeoIntelligenceProps> = ({
  currentProfile,
}) => {
  const isLiveOrg = UUID_REGEX.test(currentProfile.id)
  const orgId = currentProfile.id

  const [urlInput, setUrlInput] = useState(
    currentProfile.website && currentProfile.website !== 'https://example.com'
      ? currentProfile.website
      : ''
  )
  const [activeTab, setActiveTab] = useState<
    'audit' | 'explorer' | 'competitor' | 'articles' | 'keywords' | 'backlinks'
  >('audit')
  const [explorerSubTab, setExplorerSubTab] = useState<'pages' | 'keywords' | 'links'>('pages')
  const [findingFilter, setFindingFilter] = useState<'all' | 'critical' | 'warning' | 'info'>('all')

  // Live audit state
  const [audits, setAudits] = useState<SeoAuditRecord[]>([])
  const [activeAudit, setActiveAudit] = useState<SeoAuditRecord | null>(null)
  const [auditPages, setAuditPages] = useState<SeoPageRecord[]>([])
  const [auditFindings, setAuditFindings] = useState<SeoFindingRecord[]>([])
  const [siteExplorer, setSiteExplorer] = useState<SiteExplorerReport | null>(null)
  const [competitorUrlInput, setCompetitorUrlInput] = useState('')
  const [selectedCompetitorAuditId, setSelectedCompetitorAuditId] = useState('')
  const [competitorComparison, setCompetitorComparison] = useState<CompetitorSiteComparison | null>(null)
  const [isComparingCompetitor, setIsComparingCompetitor] = useState(false)
  const [competitorError, setCompetitorError] = useState<string | null>(null)
  const [isLoadingInitial, setIsLoadingInitial] = useState(false)
  const [isScanning, setIsScanning] = useState(false)
  const [scanProgress, setScanProgress] = useState(0)
  const [scanStep, setScanStep] = useState('')
  const [auditError, setAuditError] = useState<string | null>(null)
  const [compareState, setCompareState] = useState<{
    auditId: string
    comparison: {
      scoreDelta: number | null
      resolvedFindings: Array<{ checkKey: string; severity: string; title: string }>
      newFindings: Array<{ checkKey: string; severity: string; title: string }>
    }
  } | null>(null)

  // Articles state
  const [articles, setArticles] = useState<SeoArticleRecord[]>([])
  const [selectedArticle, setSelectedArticle] = useState<SeoArticleRecord | null>(null)
  const [articleTopic, setArticleTopic] = useState('')
  const [articleKeyword, setArticleKeyword] = useState('')
  const [isGeneratingArticle, setIsGeneratingArticle] = useState(false)
  const [articleError, setArticleError] = useState<string | null>(null)
  const [copiedKey, setCopiedKey] = useState<string | null>(null)

  // Keywords state
  const [keywordRuns, setKeywordRuns] = useState<SeoKeywordResearchRecord[]>([])
  const [seedTopic, setSeedTopic] = useState('')
  const [keywordWebsiteUrl, setKeywordWebsiteUrl] = useState('')
  const [keywordLocation, setKeywordLocation] = useState('')
  const [keywordSiteContext, setKeywordSiteContext] = useState<{
    websiteUrl: string
    siteTitles: string[]
    siteKeywords: string[]
  } | null>(null)
  const [isGeneratingKeywords, setIsGeneratingKeywords] = useState(false)
  const [keywordError, setKeywordError] = useState<string | null>(null)

  // Backlinks state
  const [backlinkRuns, setBacklinkRuns] = useState<SeoBacklinkOpportunityRecord[]>([])
  const [backlinkSiteUrl, setBacklinkSiteUrl] = useState('')
  const [backlinkNiche, setBacklinkNiche] = useState(
    currentProfile.category &&
      currentProfile.category !== 'General Business' &&
      !currentProfile.category.includes('·')
      ? currentProfile.category
      : ''
  )
  const [backlinkLocation, setBacklinkLocation] = useState('')
  const [isGeneratingBacklinks, setIsGeneratingBacklinks] = useState(false)
  const [backlinkError, setBacklinkError] = useState<string | null>(null)

  // Truthful Domain Metrics (GSC + OpenPageRank + Crawled Links)
  const [domainMetrics, setDomainMetrics] = useState<DomainMetricsResult | null>(null)
  const [crawledStats, setCrawledStats] = useState<{
    pagesCrawled: number
    discoveredLinks: number
  }>({ pagesCrawled: 0, discoveredLinks: 0 })

  const handleCopy = (key: string, text: string) => {
    void navigator.clipboard.writeText(text)
    setCopiedKey(key)
    setTimeout(() => setCopiedKey(null), 2000)
  }

  useEffect(() => {
    if (!isLiveOrg) return
    let cancelled = false

    async function loadAll() {
      setIsLoadingInitial(true)
      setAuditError(null)
      try {
        const [auditsRes, articlesRes, keywordsRes, backlinksRes, metricsRes] = await Promise.all([
          fetch(`/api/seo/audits?orgId=${encodeURIComponent(orgId)}`),
          fetch(`/api/seo/articles?orgId=${encodeURIComponent(orgId)}`),
          fetch(`/api/seo/keywords?orgId=${encodeURIComponent(orgId)}`),
          fetch(`/api/seo/backlinks?orgId=${encodeURIComponent(orgId)}`),
          fetch(`/api/seo/domain-metrics?orgId=${encodeURIComponent(orgId)}`),
        ])

        if (cancelled) return

        if (auditsRes.ok) {
          const data = (await auditsRes.json()) as { audits?: SeoAuditRecord[] }
          const list = data.audits ?? []
          setAudits(list)
          if (list.length > 0) {
            const latest = list[0]
            setUrlInput((prev) => prev || latest.seed_url)
            setKeywordWebsiteUrl((prev) => prev || latest.seed_url)
            setBacklinkSiteUrl((prev) => prev || latest.seed_url)
            const detailRes = await fetch(
              `/api/seo/audits/${encodeURIComponent(latest.id)}?orgId=${encodeURIComponent(orgId)}`
            )
            if (!cancelled && detailRes.ok) {
              const detail = (await detailRes.json()) as {
                audit: SeoAuditRecord
                pages: SeoPageRecord[]
                findings: SeoFindingRecord[]
                siteExplorer?: SiteExplorerReport
              }
              setActiveAudit(detail.audit)
              setAuditPages(detail.pages ?? [])
              setAuditFindings(detail.findings ?? [])
              setSiteExplorer(detail.siteExplorer ?? null)
            }
          } else {
            setActiveAudit(null)
            setAuditPages([])
            setAuditFindings([])
            setSiteExplorer(null)
          }
        }

        if (articlesRes.ok) {
          const data = (await articlesRes.json()) as { articles?: SeoArticleRecord[] }
          const list = data.articles ?? []
          setArticles(list)
          setSelectedArticle(list[0] ?? null)
        }

        if (keywordsRes.ok) {
          const data = (await keywordsRes.json()) as { items?: SeoKeywordResearchRecord[] }
          setKeywordRuns(data.items ?? [])
        }

        if (backlinksRes.ok) {
          const data = (await backlinksRes.json()) as { items?: SeoBacklinkOpportunityRecord[] }
          setBacklinkRuns(data.items ?? [])
        }

        if (metricsRes.ok) {
          const data = (await metricsRes.json()) as {
            metrics?: DomainMetricsResult | null
            crawledStats?: { pagesCrawled: number; discoveredLinks: number }
          }
          setDomainMetrics(data.metrics ?? null)
          if (data.crawledStats) setCrawledStats(data.crawledStats)
        }
      } catch (err) {
        if (!cancelled) {
          setAuditError(err instanceof Error ? err.message : 'Failed to load SEO data')
        }
      } finally {
        if (!cancelled) setIsLoadingInitial(false)
      }
    }

    void loadAll()
    return () => {
      cancelled = true
    }
  }, [isLiveOrg, orgId])

  const handleRunScan = async () => {
    if (!isLiveOrg) {
      setAuditError('Sign in and select an organization to run a live website audit.')
      return
    }
    const targetUrl = urlInput.trim()
    if (!targetUrl) {
      setAuditError('Please enter a website URL to scan.')
      return
    }

    setAuditError(null)
    setIsScanning(true)
    setScanProgress(10)
    setScanStep('Validating URL & initializing SSRF-safe crawler...')

    try {
      const startRes = await fetch('/api/seo/audits', {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({ orgId, url: targetUrl, maxPages: 25 }),
      })
      const startJson = (await startRes.json()) as {
        ok?: boolean
        error?: string
        audit?: SeoAuditRecord
      }
      if (!startRes.ok || !startJson.audit) {
        throw new Error(startJson.error ?? 'Failed to start SEO audit')
      }

      let currentAudit = startJson.audit
      setActiveAudit(currentAudit)
      setScanProgress(20)
      setScanStep('Crawling pages (respecting robots.txt)...')

      let done = false
      let safetyIterations = 0
      while (!done && safetyIterations < 10) {
        safetyIterations += 1
        const stepRes = await fetch(`/api/seo/audits/${encodeURIComponent(currentAudit.id)}/step`, {
          method: 'POST',
          headers: { 'content-type': 'application/json' },
          body: JSON.stringify({ orgId }),
        })
        const stepJson = (await stepRes.json()) as {
          ok?: boolean
          error?: string
          done?: boolean
          audit?: SeoAuditRecord
          pages?: SeoPageRecord[]
          findings?: SeoFindingRecord[]
          siteExplorer?: SiteExplorerReport
        }

        if (!stepRes.ok || !stepJson.audit) {
          throw new Error(stepJson.error ?? 'Crawl step failed')
        }

        currentAudit = stepJson.audit
        setActiveAudit(currentAudit)
        setAuditPages(stepJson.pages ?? [])
        setAuditFindings(stepJson.findings ?? [])
        if (stepJson.siteExplorer) setSiteExplorer(stepJson.siteExplorer)

        done = Boolean(stepJson.done)
        const pct = done
          ? 100
          : Math.min(90, 20 + Math.round((currentAudit.pages_crawled / currentAudit.max_pages) * 70))
        setScanProgress(pct)
        setScanStep(
          done
            ? 'Audit complete! Deterministic checks, PageSpeed & AI report ready.'
            : `Crawled ${currentAudit.pages_crawled} page(s)... running next chunk`
        )
      }

      setAudits((prev) => [currentAudit, ...prev.filter((a) => a.id !== currentAudit.id)])
      const mRes = await fetch(
        `/api/seo/domain-metrics?orgId=${encodeURIComponent(orgId)}&siteUrl=${encodeURIComponent(currentAudit.seed_url)}`
      )
      if (mRes.ok) {
        const mJson = (await mRes.json()) as {
          metrics?: DomainMetricsResult | null
          crawledStats?: { pagesCrawled: number; discoveredLinks: number }
        }
        setDomainMetrics(mJson.metrics ?? null)
        if (mJson.crawledStats) setCrawledStats(mJson.crawledStats)
      }
      confetti({ particleCount: 50, spread: 60, origin: { y: 0.7 } })
    } catch (err) {
      setAuditError(err instanceof Error ? err.message : 'SEO scan failed')
    } finally {
      setIsScanning(false)
    }
  }

  const handleSelectAudit = async (auditId: string) => {
    setAuditError(null)
    try {
      const res = await fetch(
        `/api/seo/audits/${encodeURIComponent(auditId)}?orgId=${encodeURIComponent(orgId)}`
      )
      const data = (await res.json()) as {
        ok?: boolean
        error?: string
        audit?: SeoAuditRecord
        pages?: SeoPageRecord[]
        findings?: SeoFindingRecord[]
        siteExplorer?: SiteExplorerReport
      }
      if (!res.ok || !data.audit) {
        throw new Error(data.error ?? 'Failed to load audit')
      }
      setActiveAudit(data.audit)
      setAuditPages(data.pages ?? [])
      setAuditFindings(data.findings ?? [])
      setSiteExplorer(data.siteExplorer ?? null)
    } catch (err) {
      setAuditError(err instanceof Error ? err.message : 'Failed to load audit')
    }
  }

  const handleGenerateArticle = async (e?: React.FormEvent) => {
    if (e) e.preventDefault()
    if (!isLiveOrg) return
    const topic = articleTopic.trim()
    if (!topic) {
      setArticleError('Enter a topic or select a content gap from your audit.')
      return
    }

    setArticleError(null)
    setIsGeneratingArticle(true)
    try {
      const res = await fetch('/api/seo/articles', {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({
          orgId,
          topic,
          targetKeyword: articleKeyword.trim() || topic,
          auditId: activeAudit?.id,
          businessName: currentProfile.name,
          siteOrigin: activeAudit?.normalized_origin,
        }),
      })
      const json = (await res.json()) as {
        ok?: boolean
        error?: string
        article?: SeoArticleRecord
      }
      if (!res.ok || !json.article) {
        throw new Error(json.error ?? 'Failed to generate article')
      }
      const created = json.article
      setArticles((prev) => [created, ...prev])
      setSelectedArticle(created)
      confetti({ particleCount: 45, spread: 55 })
    } catch (err) {
      setArticleError(err instanceof Error ? err.message : 'Article generation failed')
    } finally {
      setIsGeneratingArticle(false)
    }
  }

  const handleResearchKeywords = async (e: React.FormEvent) => {
    e.preventDefault()
    if (!isLiveOrg) return
    const topic = seedTopic.trim()
    const siteLink = keywordWebsiteUrl.trim()
    if (!topic && !siteLink) {
      setKeywordError('Enter a website link or a seed topic to research.')
      return
    }

    setKeywordError(null)
    setIsGeneratingKeywords(true)
    try {
      const res = await fetch('/api/seo/keywords', {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({
          orgId,
          seedTopic: topic || undefined,
          websiteUrl: siteLink || undefined,
          location: keywordLocation.trim() || undefined,
          auditId: activeAudit?.id,
        }),
      })
      const json = (await res.json()) as {
        ok?: boolean
        error?: string
        record?: SeoKeywordResearchRecord
        websiteContextUsed?: {
          websiteUrl: string
          siteTitles: string[]
          siteKeywords: string[]
        } | null
      }
      if (!res.ok || !json.record) {
        throw new Error(json.error ?? 'Keyword research failed')
      }
      const created = json.record
      setKeywordRuns((prev) => [created, ...prev.filter((r) => r.id !== created.id)])
      setKeywordSiteContext(json.websiteContextUsed ?? null)
    } catch (err) {
      setKeywordError(err instanceof Error ? err.message : 'Keyword research failed')
    } finally {
      setIsGeneratingKeywords(false)
    }
  }

  const handleFindBacklinks = async (e: React.FormEvent) => {
    e.preventDefault()
    if (!isLiveOrg) return
    const niche = backlinkNiche.trim()
    const siteLink = backlinkSiteUrl.trim() || activeAudit?.seed_url || urlInput.trim()
    if (!niche && !siteLink) {
      setBacklinkError('Enter a website link or your business niche/industry.')
      return
    }

    setBacklinkError(null)
    setIsGeneratingBacklinks(true)
    try {
      const res = await fetch('/api/seo/backlinks', {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({
          orgId,
          businessName: currentProfile.name,
          niche: niche || undefined,
          location: backlinkLocation.trim() || undefined,
          siteUrl: siteLink || undefined,
          auditId: activeAudit?.id,
        }),
      })
      const json = (await res.json()) as {
        ok?: boolean
        error?: string
        record?: SeoBacklinkOpportunityRecord
      }
      if (!res.ok || !json.record) {
        throw new Error(json.error ?? 'Backlink finder failed')
      }
      const created = json.record
      setBacklinkRuns((prev) => [created, ...prev.filter((r) => r.id !== created.id)])
    } catch (err) {
      setBacklinkError(err instanceof Error ? err.message : 'Backlink finder failed')
    } finally {
      setIsGeneratingBacklinks(false)
    }
  }

  const handleCompareWithCompetitor = async (e: React.FormEvent) => {
    e.preventDefault()
    if (!isLiveOrg || !activeAudit) return
    setCompetitorError(null)
    setIsComparingCompetitor(true)

    try {
      let compAuditId = selectedCompetitorAuditId
      const targetCompUrl = competitorUrlInput.trim()

      if (targetCompUrl) {
        const startRes = await fetch('/api/seo/audits', {
          method: 'POST',
          headers: { 'content-type': 'application/json' },
          body: JSON.stringify({ orgId, url: targetCompUrl, maxPages: 10 }),
        })
        const startJson = (await startRes.json()) as {
          ok?: boolean
          error?: string
          audit?: SeoAuditRecord
        }
        if (!startRes.ok || !startJson.audit) {
          throw new Error(startJson.error ?? 'Failed to start competitor crawl')
        }
        let compAudit = startJson.audit
        let done = false
        let steps = 0
        while (!done && steps < 4) {
          steps += 1
          const stepRes = await fetch(`/api/seo/audits/${encodeURIComponent(compAudit.id)}/step`, {
            method: 'POST',
            headers: { 'content-type': 'application/json' },
            body: JSON.stringify({ orgId }),
          })
          const stepJson = (await stepRes.json()) as {
            ok?: boolean
            error?: string
            done?: boolean
            audit?: SeoAuditRecord
          }
          if (!stepRes.ok || !stepJson.audit) {
            throw new Error(stepJson.error ?? 'Competitor crawl step failed')
          }
          compAudit = stepJson.audit
          done = Boolean(stepJson.done)
        }
        compAuditId = compAudit.id
        setSelectedCompetitorAuditId(compAuditId)
        setAudits((prev) => [compAudit, ...prev.filter((a) => a.id !== compAudit.id)])
      }

      if (!compAuditId) {
        throw new Error('Select a previously scanned domain or enter a competitor URL.')
      }

      const cmpRes = await fetch(
        `/api/seo/competitor-compare?primaryAuditId=${encodeURIComponent(activeAudit.id)}&competitorAuditId=${encodeURIComponent(compAuditId)}&orgId=${encodeURIComponent(orgId)}`
      )
      const cmpJson = (await cmpRes.json()) as {
        ok?: boolean
        error?: string
        comparison?: CompetitorSiteComparison
      }
      if (!cmpRes.ok || !cmpJson.comparison) {
        throw new Error(cmpJson.error ?? 'Failed to compare domains')
      }
      setCompetitorComparison(cmpJson.comparison)
    } catch (err) {
      setCompetitorError(err instanceof Error ? err.message : 'Competitor comparison failed')
    } finally {
      setIsComparingCompetitor(false)
    }
  }

  const suggestedTopics = useMemo(() => {
    const fixes = activeAudit?.report_json?.prioritizedFixes ?? []
    return fixes.slice(0, 5).map((f) => f.title)
  }, [activeAudit])

  const latestKeywords = keywordRuns[0] ?? null
  const latestBacklinks = backlinkRuns[0] ?? null
  const cwv = activeAudit?.core_web_vitals ?? null
  const report = activeAudit?.report_json ?? null

  const trafficPreview = useMemo(() => {
    if (
      domainMetrics?.organicTraffic.connected &&
      domainMetrics.organicTraffic.clicks !== null
    ) {
      return {
        mode: 'live_gsc' as const,
        clicks: domainMetrics.organicTraffic.clicks,
        impressions: domainMetrics.organicTraffic.impressions,
        avgPosition: domainMetrics.organicTraffic.avgPosition,
        topItems: domainMetrics.organicTraffic.topQueries.slice(0, 3).map((q) => ({
          label: q.query,
          value: q.clicks,
          sublabel: `${q.impressions.toLocaleString()} impr · pos ${q.position}`,
        })),
      }
    }

    const keywords = (latestKeywords?.clusters ?? []).flatMap((c) => c.keywords)
    if (keywords.length === 0) {
      return {
        mode: 'empty' as const,
        clicks: null,
        impressions: null,
        avgPosition: null,
        topItems: [] as Array<{ label: string; value: number; sublabel: string }>,
      }
    }

    const withEstTraffic = keywords.map((kw) => {
      const ctr = kw.difficulty === 'low' ? 0.14 : kw.difficulty === 'medium' ? 0.08 : 0.04
      const estClicks = Math.round(kw.estimatedMonthlyVolume * ctr)
      return {
        label: kw.term,
        value: estClicks,
        sublabel: `${kw.estimatedMonthlyVolume}/mo vol (est.) · ${kw.difficulty}`,
      }
    })
    const totalClicks = withEstTraffic.reduce((sum, item) => sum + item.value, 0)
    const totalVolume = keywords.reduce((sum, k) => sum + k.estimatedMonthlyVolume, 0)
    return {
      mode: 'estimated' as const,
      clicks: totalClicks,
      impressions: totalVolume,
      avgPosition: null,
      topItems: withEstTraffic.sort((a, b) => b.value - a.value).slice(0, 3),
    }
  }, [domainMetrics, latestKeywords])

  const categoryCounts = useMemo(() => {
    const counts = { technical: 0, onPage: 0, schema: 0, aiGeo: 0 }
    for (const f of auditFindings) {
      if (f.check_key === 'schema_org' || f.check_key === 'open_graph') {
        counts.schema += 1
      } else if (f.check_key === 'llms_txt' || f.check_key === 'ai_crawlers') {
        counts.aiGeo += 1
      } else if (
        f.check_key === 'title_length' ||
        f.check_key === 'meta_description' ||
        f.check_key === 'h1_count' ||
        f.check_key === 'image_alt_text' ||
        f.check_key === 'thin_content'
      ) {
        counts.onPage += 1
      } else {
        counts.technical += 1
      }
    }
    return counts
  }, [auditFindings])

  useEffect(() => {
    if (!isLiveOrg || !activeAudit || audits.length < 2) {
      return
    }
    const targetAuditId = activeAudit.id
    let cancelled = false
    async function loadCompare() {
      try {
        const res = await fetch(
          `/api/seo/audits/compare?currentId=${encodeURIComponent(targetAuditId)}&orgId=${encodeURIComponent(orgId)}`
        )
        if (!res.ok || cancelled) return
        const data = (await res.json()) as {
          comparison?: {
            scoreDelta: number | null
            resolvedFindings: Array<{ checkKey: string; severity: string; title: string }>
            newFindings: Array<{ checkKey: string; severity: string; title: string }>
          }
        }
        if (!cancelled && data.comparison) {
          setCompareState({ auditId: targetAuditId, comparison: data.comparison })
        }
      } catch {
        // Ignore compare errors
      }
    }
    void loadCompare()
    return () => {
      cancelled = true
    }
  }, [isLiveOrg, orgId, activeAudit, audits.length])

  const compareData =
    activeAudit && audits.length >= 2 && compareState?.auditId === activeAudit.id
      ? compareState.comparison
      : null

  const handleDownloadMarkdown = () => {
    if (!activeAudit) return
    const lines = [
      `# SEO Audit Report — ${activeAudit.seed_url}`,
      ``,
      `- **Score:** ${activeAudit.score ?? 'N/A'}/100`,
      `- **Pages Crawled:** ${activeAudit.pages_crawled}`,
      `- **Generated:** ${new Date().toISOString()}`,
      ``,
    ]
    if (cwv) {
      lines.push(
        `## Core Web Vitals (${cwv.strategy} · ${cwv.source})`,
        `- Performance Score: ${cwv.performanceScore ?? 'N/A'}/100`,
        `- LCP: ${cwv.lcpMs ?? 'N/A'} ms`,
        `- CLS: ${cwv.cls ?? 'N/A'}`,
        `- INP: ${cwv.inpMs ?? 'N/A'} ms`,
        ``
      )
    }
    if (report) {
      lines.push(`## Executive Summary`, report.executiveSummary, ``, `## Prioritized Fixes`)
      for (const fix of report.prioritizedFixes) {
        lines.push(
          `### ${fix.title} (Impact: ${fix.impact}, Effort: ${fix.effort})`,
          `${fix.explanation}`,
          `- **Action:** ${fix.recommendedAction}`,
          ``
        )
      }
    }
    lines.push(`## Deterministic Findings (${auditFindings.length})`)
    for (const f of auditFindings) {
      const url = typeof f.details?.url === 'string' ? ` (${f.details.url})` : ''
      lines.push(`- **[${f.severity.toUpperCase()}]** ${f.title}${url}`)
    }

    const blob = new Blob([lines.join('\n')], { type: 'text/markdown;charset=utf-8' })
    const href = URL.createObjectURL(blob)
    const a = document.createElement('a')
    a.href = href
    a.download = `seo-audit-${activeAudit.id.slice(0, 8)}.md`
    a.click()
    URL.revokeObjectURL(href)
  }

  return (
    <div className="space-y-6 max-w-6xl mx-auto py-2">
      {/* Search Header */}
      <div className="clean-card p-6 sm:p-8 space-y-5 bg-white">
        <div className="space-y-1.5">
          <div className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-md bg-slate-100 border border-slate-200 text-slate-700 text-xs font-semibold">
            <Sparkles className="w-3.5 h-3.5 text-blue-600" />
            <span>SEO INTELLIGENCE ENGINE</span>
          </div>
          <h2 className="text-xl sm:text-2xl font-bold text-slate-900 tracking-tight">
            Search Visibility &amp; Technical Health
          </h2>
          <p className="text-xs sm:text-sm text-slate-600 leading-relaxed max-w-2xl">
            Crawl your live website safely, run deterministic SEO + Core Web Vitals checks, generate
            articles with copy-ready head snippets, research keywords, and draft outreach emails.
          </p>
        </div>

        <div className="flex flex-col sm:flex-row gap-3">
          <div className="relative flex-1">
            <Search className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
            <input
              type="url"
              value={urlInput}
              onChange={(e) => setUrlInput(e.target.value)}
              placeholder="https://yourbusiness.com"
              className="w-full pl-10 pr-4 py-2.5 rounded-lg bg-slate-50 border border-slate-300 text-slate-900 text-sm focus:outline-none focus:border-slate-900 focus:bg-white transition-all"
            />
          </div>
          <button
            onClick={() => void handleRunScan()}
            disabled={isScanning || !isLiveOrg}
            className="px-5 py-2.5 rounded-lg bg-slate-900 hover:bg-slate-800 text-white font-semibold text-xs sm:text-sm transition-all flex items-center justify-center gap-2 shrink-0 cursor-pointer disabled:opacity-60"
          >
            {isScanning ? (
              <>
                <RefreshCw className="w-4 h-4 animate-spin" />
                <span>Scanning...</span>
              </>
            ) : (
              <span>Scan Website</span>
            )}
          </button>
        </div>

        {auditError && (
          <div className="p-3 rounded-lg bg-rose-50 border border-rose-200 text-rose-800 text-xs flex items-start gap-2">
            <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
            <span>{auditError}</span>
          </div>
        )}

        {isScanning && (
          <div className="space-y-1.5 pt-1">
            <div className="flex justify-between text-xs text-slate-600 font-medium">
              <span>{scanStep}</span>
              <span className="font-mono font-bold text-slate-900">{scanProgress}%</span>
            </div>
            <div className="h-2 rounded-full bg-slate-100 overflow-hidden border border-slate-200">
              <div
                className="h-full bg-slate-900 rounded-full transition-all duration-300"
                style={{ width: `${scanProgress}%` }}
              />
            </div>
          </div>
        )}

        {/* Navigation Tabs */}
        <div className="flex flex-wrap gap-4 border-b border-slate-200 pt-2">
          <button
            onClick={() => setActiveTab('audit')}
            className={`pb-2.5 text-xs sm:text-sm font-semibold border-b-2 transition-colors cursor-pointer ${
              activeTab === 'audit'
                ? 'border-slate-900 text-slate-900'
                : 'border-transparent text-slate-500 hover:text-slate-800'
            }`}
          >
            Health &amp; Fixes ({auditFindings.length})
          </button>
          <button
            onClick={() => setActiveTab('explorer')}
            className={`pb-2.5 text-xs sm:text-sm font-semibold border-b-2 transition-colors cursor-pointer ${
              activeTab === 'explorer'
                ? 'border-slate-900 text-slate-900'
                : 'border-transparent text-slate-500 hover:text-slate-800'
            }`}
          >
            Site Explorer ({siteExplorer?.pages.length ?? auditPages.length})
          </button>
          <button
            onClick={() => setActiveTab('competitor')}
            className={`pb-2.5 text-xs sm:text-sm font-semibold border-b-2 transition-colors cursor-pointer ${
              activeTab === 'competitor'
                ? 'border-slate-900 text-slate-900'
                : 'border-transparent text-slate-500 hover:text-slate-800'
            }`}
          >
            Competitor Gap
          </button>
          <button
            onClick={() => setActiveTab('articles')}
            className={`pb-2.5 text-xs sm:text-sm font-semibold border-b-2 transition-colors cursor-pointer ${
              activeTab === 'articles'
                ? 'border-slate-900 text-slate-900'
                : 'border-transparent text-slate-500 hover:text-slate-800'
            }`}
          >
            AI Article Generator ({articles.length})
          </button>
          <button
            onClick={() => setActiveTab('keywords')}
            className={`pb-2.5 text-xs sm:text-sm font-semibold border-b-2 transition-colors cursor-pointer ${
              activeTab === 'keywords'
                ? 'border-slate-900 text-slate-900'
                : 'border-transparent text-slate-500 hover:text-slate-800'
            }`}
          >
            Target Keywords ({latestKeywords?.clusters.length ?? 0} clusters)
          </button>
          <button
            onClick={() => setActiveTab('backlinks')}
            className={`pb-2.5 text-xs sm:text-sm font-semibold border-b-2 transition-colors cursor-pointer ${
              activeTab === 'backlinks'
                ? 'border-slate-900 text-slate-900'
                : 'border-transparent text-slate-500 hover:text-slate-800'
            }`}
          >
            Backlink Outreach ({latestBacklinks?.opportunities.length ?? 0})
          </button>
        </div>
      </div>

      {/* Live SEO & Traffic Preview Strip (always active, no Not-Connected clutter) */}
      {isLiveOrg && (activeAudit || domainMetrics) && (
        <div className="space-y-4">
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
            {/* 1. Traffic Preview */}
            <div className="clean-card p-4 bg-white space-y-2">
              <div className="flex items-center justify-between text-[11px] text-slate-500 font-semibold">
                <span>Traffic Preview (28d)</span>
                <span
                  className={`px-1.5 py-0.5 rounded font-mono text-[10px] border ${
                    trafficPreview.mode === 'live_gsc'
                      ? 'bg-emerald-50 border-emerald-200 text-emerald-700'
                      : 'bg-blue-50 border-blue-200 text-blue-700'
                  }`}
                >
                  {trafficPreview.mode === 'live_gsc'
                    ? 'GSC Live'
                    : trafficPreview.mode === 'estimated'
                      ? 'Estimated Preview'
                      : 'No Keywords Yet'}
                </span>
              </div>
              <div className="text-xl font-bold font-mono text-slate-900">
                {trafficPreview.clicks !== null
                  ? `~${trafficPreview.clicks.toLocaleString()} clicks`
                  : '—'}
              </div>
              {trafficPreview.topItems.length > 0 ? (
                <div className="space-y-1 pt-0.5">
                  {trafficPreview.topItems.map((item) => {
                    const maxVal = Math.max(1, trafficPreview.topItems[0]?.value ?? 1)
                    const widthPct = Math.max(12, Math.round((item.value / maxVal) * 100))
                    return (
                      <div key={item.label} className="space-y-0.5">
                        <div className="flex justify-between text-[10px] text-slate-600">
                          <span className="truncate pr-2">{item.label}</span>
                          <span className="font-mono font-semibold shrink-0">{item.value}/mo</span>
                        </div>
                        <div className="h-1 rounded-full bg-slate-100 overflow-hidden">
                          <div
                            className="h-full bg-slate-900 rounded-full"
                            style={{ width: `${widthPct}%` }}
                          />
                        </div>
                      </div>
                    )
                  })}
                </div>
              ) : (
                <button
                  type="button"
                  onClick={() => setActiveTab('keywords')}
                  className="text-[11px] font-semibold text-blue-700 hover:underline cursor-pointer"
                >
                  Run Target Keywords to preview traffic potential →
                </button>
              )}
            </div>

            {/* 2. Crawled Site Links */}
            <div className="clean-card p-4 bg-white space-y-1">
              <div className="flex items-center justify-between text-[11px] text-slate-500 font-semibold">
                <span>Crawled Site Links</span>
                <span className="px-1.5 py-0.5 rounded bg-emerald-50 border border-emerald-200 font-mono text-[10px] text-emerald-700">
                  Real Crawl
                </span>
              </div>
              <div className="text-xl font-bold font-mono text-slate-900">
                {crawledStats.discoveredLinks.toLocaleString()}
              </div>
              <p className="text-[11px] text-slate-500">
                {siteExplorer
                  ? `${siteExplorer.summary.uniqueExternalDomains} outbound domain(s) · ${crawledStats.pagesCrawled} page(s)`
                  : `Unique internal URLs across ${crawledStats.pagesCrawled} crawled page(s)`}
              </p>
            </div>

            {/* 3. Global Rank (Tranco) */}
            <div className="clean-card p-4 bg-white space-y-1">
              <div className="flex items-center justify-between text-[11px] text-slate-500 font-semibold">
                <span>Global Rank (Tranco)</span>
                <span className="px-1.5 py-0.5 rounded bg-slate-100 font-mono text-[10px] text-slate-700">
                  {domainMetrics?.globalPopularity.source === 'tranco'
                    ? 'Tranco Live'
                    : domainMetrics?.globalPopularity.source === 'mock'
                      ? 'Mock Demo'
                      : 'Live Check'}
                </span>
              </div>
              <div className="text-xl font-bold font-mono text-slate-900 flex items-baseline gap-2">
                <span>
                  {domainMetrics?.globalPopularity.trancoRank !== null &&
                  domainMetrics?.globalPopularity.trancoRank !== undefined
                    ? `#${domainMetrics.globalPopularity.trancoRank.toLocaleString()}`
                    : domainMetrics?.globalPopularity.inTop1M === false
                      ? 'Outside Top 1M'
                      : '—'}
                </span>
                {domainMetrics?.globalPopularity.rankDelta30d !== null &&
                  domainMetrics?.globalPopularity.rankDelta30d !== undefined &&
                  domainMetrics.globalPopularity.rankDelta30d !== 0 && (
                    <span
                      className={`text-[11px] font-mono ${
                        domainMetrics.globalPopularity.rankDelta30d > 0
                          ? 'text-emerald-700'
                          : 'text-rose-700'
                      }`}
                    >
                      {domainMetrics.globalPopularity.rankDelta30d > 0
                        ? `▲${domainMetrics.globalPopularity.rankDelta30d.toLocaleString()}`
                        : `▼${Math.abs(domainMetrics.globalPopularity.rankDelta30d).toLocaleString()}`}
                    </span>
                  )}
              </div>
              <p className="text-[11px] text-slate-500">
                {domainMetrics?.cruxFieldTraffic.hasFieldData &&
                domainMetrics.cruxFieldTraffic.formFactors.phone !== null
                  ? `CrUX Real Users: ${Math.round(domainMetrics.cruxFieldTraffic.formFactors.phone * 100)}% mobile · ${Math.round((domainMetrics.cruxFieldTraffic.formFactors.desktop ?? 0) * 100)}% desktop`
                  : 'Free worldwide domain popularity (no key needed)'}
              </p>
            </div>

            {/* 4. SEO & Speed Health */}
            <div className="clean-card p-4 bg-white space-y-1">
              <div className="flex items-center justify-between text-[11px] text-slate-500 font-semibold">
                <span>SEO &amp; Speed Health</span>
                <span className="px-1.5 py-0.5 rounded bg-emerald-50 border border-emerald-200 font-mono text-[10px] text-emerald-700">
                  Live Audit
                </span>
              </div>
              <div className="text-xl font-bold font-mono text-slate-900">
                {activeAudit?.score ?? '—'}/100
              </div>
              <p className="text-[11px] text-slate-500">
                {cwv?.performanceScore !== null && cwv?.performanceScore !== undefined
                  ? `PageSpeed ${cwv.performanceScore}/100 · LCP ${cwv.lcpMs !== null ? `${(cwv.lcpMs / 1000).toFixed(2)}s` : '—'}`
                  : `${auditPages.length} crawled page(s) · ${auditFindings.length} finding(s)`}
              </p>
            </div>
          </div>

          {/* Separate Optional Connected Integrations Bar */}
          {domainMetrics && (
            <div className="clean-card p-4 bg-slate-50 border border-slate-200 space-y-2.5">
              <div className="flex items-center justify-between">
                <span className="text-[11px] font-bold uppercase tracking-wider text-slate-600">
                  Connected External Integrations (Optional)
                </span>
                <span className="text-[11px] text-slate-500">
                  Kept separate so live crawl metrics stay clear
                </span>
              </div>
              <div className="grid grid-cols-1 md:grid-cols-2 gap-3 text-xs">
                <div className="p-3 rounded-lg bg-white border border-slate-200 flex items-center justify-between gap-3">
                  <div className="min-w-0">
                    <div className="font-semibold text-slate-900">Google Search Console (28d)</div>
                    <div className="text-[11px] text-slate-500 truncate">
                      {domainMetrics.organicTraffic.connected
                        ? `${domainMetrics.organicTraffic.clicks?.toLocaleString()} real clicks · ${domainMetrics.organicTraffic.impressions?.toLocaleString()} impressions`
                        : 'Set GOOGLE_GSC_CLIENT_ID / SECRET / REFRESH_TOKEN for real clicks'}
                    </div>
                  </div>
                  <span
                    className={`px-2 py-0.5 rounded font-mono text-[10px] shrink-0 border ${
                      domainMetrics.organicTraffic.connected
                        ? 'bg-emerald-50 border-emerald-200 text-emerald-700'
                        : 'bg-slate-100 border-slate-200 text-slate-600'
                    }`}
                  >
                    {domainMetrics.organicTraffic.connected ? 'Connected' : 'Not Connected'}
                  </span>
                </div>

                <div className="p-3 rounded-lg bg-white border border-slate-200 flex items-center justify-between gap-3">
                  <div className="min-w-0">
                    <div className="font-semibold text-slate-900">
                      Open PageRank (Referring Domains)
                    </div>
                    <div className="text-[11px] text-slate-500 truncate">
                      {domainMetrics.backlinks.connected
                        ? `${domainMetrics.backlinks.referringDomains?.toLocaleString()} referring domains · Authority ${domainMetrics.domainAuthority.pageRankDecimal}/10`
                        : 'Set free OPENPAGERANK_API_KEY (openpagerank.keywordseverywhere.com)'}
                    </div>
                  </div>
                  <span
                    className={`px-2 py-0.5 rounded font-mono text-[10px] shrink-0 border ${
                      domainMetrics.backlinks.connected
                        ? 'bg-emerald-50 border-emerald-200 text-emerald-700'
                        : 'bg-slate-100 border-slate-200 text-slate-600'
                    }`}
                  >
                    {domainMetrics.backlinks.connected ? 'Connected' : 'Not Connected'}
                  </span>
                </div>
              </div>
            </div>
          )}
        </div>
      )}

      {/* TAB 1: AUDIT & HEALTH */}
      {activeTab === 'audit' && (
        <div className="space-y-6">
          {isLoadingInitial ? (
            <div className="clean-card p-8 text-center text-xs text-slate-500">
              Loading SEO audits for {currentProfile.name}...
            </div>
          ) : !activeAudit ? (
            <div className="clean-card p-8 text-center space-y-2 bg-white">
              <Globe className="w-8 h-8 text-slate-400 mx-auto" />
              <h3 className="text-sm font-bold text-slate-900">No SEO audit run yet</h3>
              <p className="text-xs text-slate-500 max-w-md mx-auto">
                Enter your website URL above and click <strong>Scan Website</strong> to crawl up to
                25 pages, run deterministic checks, inspect Core Web Vitals, and generate a
                prioritized report.
              </p>
            </div>
          ) : (
            <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
              <div className="space-y-4">
                <div className="clean-card p-6 flex flex-col items-center justify-center text-center bg-white">
                  <div className="relative w-32 h-32 flex items-center justify-center mb-3">
                    <svg className="w-full h-full -rotate-90" viewBox="0 0 120 120">
                      <circle cx="60" cy="60" r="52" stroke="#f1f5f9" strokeWidth="10" fill="none" />
                      <circle
                        cx="60"
                        cy="60"
                        r="52"
                        stroke={(activeAudit.score ?? 0) >= 85 ? '#10b981' : '#f59e0b'}
                        strokeWidth="10"
                        strokeDasharray={326.7}
                        strokeDashoffset={326.7 - (326.7 * (activeAudit.score ?? 0)) / 100}
                        strokeLinecap="round"
                        fill="none"
                      />
                    </svg>
                    <div className="absolute flex flex-col items-center">
                      <span className="text-3xl font-bold text-slate-900 font-mono">
                        {activeAudit.score ?? '—'}
                      </span>
                      <span className="text-[10px] font-bold uppercase tracking-wider text-slate-500">
                        SEO SCORE
                      </span>
                    </div>
                  </div>
                  <p className="text-xs font-semibold text-slate-900 truncate max-w-full">
                    {activeAudit.seed_url}
                  </p>
                  <p className="text-[11px] text-slate-500 mt-1">
                    {activeAudit.pages_crawled} page(s) crawled · Status: {activeAudit.status}
                  </p>
                  <button
                    type="button"
                    onClick={handleDownloadMarkdown}
                    className="mt-3 w-full py-2 px-3 rounded-lg bg-slate-100 hover:bg-slate-200 text-slate-800 text-xs font-semibold flex items-center justify-center gap-1.5 cursor-pointer"
                  >
                    <Download className="w-3.5 h-3.5" />
                    <span>Download Report (.md)</span>
                  </button>
                </div>

                {compareData && (
                  <div className="clean-card p-5 space-y-2 bg-white">
                    <h4 className="text-xs font-bold uppercase tracking-wider text-slate-700 flex items-center gap-1.5">
                      <TrendingUp className="w-3.5 h-3.5 text-emerald-600" />
                      Vs. Previous Audit
                    </h4>
                    <div className="grid grid-cols-3 gap-2 text-center text-xs">
                      <div className="p-2 rounded bg-slate-50 border border-slate-200">
                        <div className="text-[10px] text-slate-500">Score Δ</div>
                        <div className="font-mono font-bold text-slate-900">
                          {compareData.scoreDelta === null
                            ? '—'
                            : compareData.scoreDelta >= 0
                              ? `+${compareData.scoreDelta}`
                              : compareData.scoreDelta}
                        </div>
                      </div>
                      <div className="p-2 rounded bg-emerald-50 border border-emerald-200">
                        <div className="text-[10px] text-emerald-700">Resolved</div>
                        <div className="font-mono font-bold text-emerald-900">
                          {compareData.resolvedFindings.length}
                        </div>
                      </div>
                      <div className="p-2 rounded bg-amber-50 border border-amber-200">
                        <div className="text-[10px] text-amber-700">New</div>
                        <div className="font-mono font-bold text-amber-900">
                          {compareData.newFindings.length}
                        </div>
                      </div>
                    </div>
                  </div>
                )}

                {cwv && (
                  <div className="clean-card p-5 space-y-3 bg-white">
                    <div className="flex items-center justify-between">
                      <h4 className="text-xs font-bold uppercase tracking-wider text-slate-700 flex items-center gap-1.5">
                        <Zap className="w-3.5 h-3.5 text-amber-500" />
                        Core Web Vitals
                      </h4>
                      <span className="text-[10px] px-2 py-0.5 rounded bg-slate-100 text-slate-600 font-mono">
                        {cwv.source === 'mock' ? 'mock' : 'pagespeed'}
                      </span>
                    </div>
                    <div className="grid grid-cols-2 gap-2 text-xs">
                      <div className="p-2.5 rounded-lg bg-slate-50 border border-slate-200">
                        <div className="text-[10px] text-slate-500">Performance</div>
                        <div className="font-mono font-bold text-slate-900">
                          {cwv.performanceScore ?? '—'}/100
                        </div>
                      </div>
                      <div className="p-2.5 rounded-lg bg-slate-50 border border-slate-200">
                        <div className="text-[10px] text-slate-500">LCP</div>
                        <div className="font-mono font-bold text-slate-900">
                          {cwv.lcpMs !== null ? `${(cwv.lcpMs / 1000).toFixed(2)}s` : '—'}
                        </div>
                      </div>
                      <div className="p-2.5 rounded-lg bg-slate-50 border border-slate-200">
                        <div className="text-[10px] text-slate-500">CLS</div>
                        <div className="font-mono font-bold text-slate-900">{cwv.cls ?? '—'}</div>
                      </div>
                      <div className="p-2.5 rounded-lg bg-slate-50 border border-slate-200">
                        <div className="text-[10px] text-slate-500">INP</div>
                        <div className="font-mono font-bold text-slate-900">
                          {cwv.inpMs !== null ? `${cwv.inpMs}ms` : '—'}
                        </div>
                      </div>
                    </div>
                  </div>
                )}

                {audits.length > 1 && (
                  <div className="clean-card p-5 space-y-2 bg-white">
                    <h4 className="text-xs font-bold uppercase tracking-wider text-slate-700">
                      Recent Audits
                    </h4>
                    <div className="space-y-1.5">
                      {audits.slice(0, 5).map((a) => (
                        <button
                          key={a.id}
                          onClick={() => void handleSelectAudit(a.id)}
                          className={`w-full text-left p-2 rounded-lg text-xs border transition-colors cursor-pointer flex items-center justify-between ${
                            a.id === activeAudit.id
                              ? 'bg-slate-900 text-white border-slate-900'
                              : 'bg-slate-50 text-slate-700 border-slate-200 hover:bg-slate-100'
                          }`}
                        >
                          <span className="truncate pr-2">{a.normalized_origin}</span>
                          <span className="font-mono font-bold shrink-0">{a.score ?? '—'}</span>
                        </button>
                      ))}
                    </div>
                  </div>
                )}
              </div>

              <div className="lg:col-span-2 space-y-4">
                <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
                  <div className="clean-card p-3.5 bg-white">
                    <div className="text-[10px] font-bold uppercase text-slate-500">
                      Technical &amp; Index
                    </div>
                    <div className="text-lg font-bold font-mono text-slate-900 mt-0.5">
                      {categoryCounts.technical} issue(s)
                    </div>
                  </div>
                  <div className="clean-card p-3.5 bg-white">
                    <div className="text-[10px] font-bold uppercase text-slate-500">
                      On-Page &amp; Content
                    </div>
                    <div className="text-lg font-bold font-mono text-slate-900 mt-0.5">
                      {categoryCounts.onPage} issue(s)
                    </div>
                  </div>
                  <div className="clean-card p-3.5 bg-white">
                    <div className="text-[10px] font-bold uppercase text-slate-500">
                      Schema &amp; Social
                    </div>
                    <div className="text-lg font-bold font-mono text-slate-900 mt-0.5">
                      {categoryCounts.schema} issue(s)
                    </div>
                  </div>
                  <div className="clean-card p-3.5 bg-white">
                    <div className="text-[10px] font-bold uppercase text-slate-500">
                      AI / GEO Readiness
                    </div>
                    <div className="text-lg font-bold font-mono text-slate-900 mt-0.5">
                      {categoryCounts.aiGeo} issue(s)
                    </div>
                  </div>
                </div>

                {report && (
                  <div className="clean-card p-5 space-y-3 bg-white">
                    <div className="flex items-center justify-between">
                      <h3 className="text-sm font-bold text-slate-900">AI Prioritized Summary</h3>
                      <span className="text-[11px] font-mono uppercase px-2 py-0.5 rounded bg-slate-100 text-slate-700">
                        Priority: {report.overallPriority}
                      </span>
                    </div>
                    <p className="text-xs text-slate-600 leading-relaxed">
                      {report.executiveSummary}
                    </p>
                    {report.prioritizedFixes.length > 0 && (
                      <div className="space-y-2 pt-2">
                        {report.prioritizedFixes.map((fix, idx) => (
                          <div
                            key={`${fix.checkKey}-${idx}`}
                            className="p-3.5 rounded-lg border border-slate-200 bg-slate-50 space-y-1.5"
                          >
                            <div className="flex items-center justify-between gap-2">
                              <span className="text-xs font-bold text-slate-900">{fix.title}</span>
                              <div className="flex items-center gap-1.5 shrink-0 text-[10px] font-mono">
                                <span className="px-1.5 py-0.5 rounded bg-blue-50 text-blue-700 border border-blue-200">
                                  impact: {fix.impact}
                                </span>
                                <span className="px-1.5 py-0.5 rounded bg-slate-200 text-slate-700">
                                  effort: {fix.effort}
                                </span>
                              </div>
                            </div>
                            <p className="text-xs text-slate-600">{fix.explanation}</p>
                            <p className="text-xs text-slate-800 font-medium">
                              Action: {fix.recommendedAction}
                            </p>
                          </div>
                        ))}
                      </div>
                    )}
                  </div>
                )}

                <div className="clean-card p-5 space-y-3 bg-white">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <h3 className="text-sm font-bold text-slate-900">
                      Deterministic Findings ({auditFindings.length})
                    </h3>
                    <div className="flex items-center gap-1.5">
                      {(['all', 'critical', 'warning', 'info'] as const).map((sev) => (
                        <button
                          key={sev}
                          type="button"
                          onClick={() => setFindingFilter(sev)}
                          className={`px-2 py-0.5 rounded text-[11px] font-semibold uppercase cursor-pointer border ${
                            findingFilter === sev
                              ? 'bg-slate-900 text-white border-slate-900'
                              : 'bg-slate-50 text-slate-600 border-slate-200 hover:bg-slate-100'
                          }`}
                        >
                          {sev}
                        </button>
                      ))}
                    </div>
                  </div>
                  {auditFindings.length === 0 ? (
                    <div className="p-4 rounded-lg bg-emerald-50 border border-emerald-200 text-emerald-800 text-xs flex items-center gap-2">
                      <CheckCircle2 className="w-4 h-4 shrink-0" />
                      <span>No deterministic SEO issues detected on the crawled pages.</span>
                    </div>
                  ) : (
                    <div className="space-y-2">
                      {auditFindings
                        .filter((f) => findingFilter === 'all' || f.severity === findingFilter)
                        .map((finding) => {
                        const pageUrl =
                          typeof finding.details?.url === 'string' ? finding.details.url : null
                        return (
                          <div
                            key={finding.id}
                            className="p-3 rounded-lg border border-slate-200 flex items-start justify-between gap-3"
                          >
                            <div className="space-y-0.5 min-w-0">
                              <div className="flex items-center gap-2">
                                <span
                                  className={`text-[10px] font-bold uppercase px-1.5 py-0.5 rounded border ${
                                    finding.severity === 'critical'
                                      ? 'bg-rose-50 text-rose-700 border-rose-200'
                                      : finding.severity === 'warning'
                                        ? 'bg-amber-50 text-amber-700 border-amber-200'
                                        : 'bg-slate-100 text-slate-600 border-slate-200'
                                  }`}
                                >
                                  {finding.severity}
                                </span>
                                <span className="text-xs font-semibold text-slate-900">
                                  {finding.title}
                                </span>
                              </div>
                              {pageUrl && (
                                <p className="text-[11px] font-mono text-slate-500 truncate">
                                  {pageUrl}
                                </p>
                              )}
                            </div>
                          </div>
                        )
                      })}
                    </div>
                  )}
                </div>

                {auditPages.length > 0 && (
                  <div className="clean-card p-5 space-y-2 bg-white">
                    <h4 className="text-xs font-bold uppercase tracking-wider text-slate-700">
                      Crawled Pages ({auditPages.length})
                    </h4>
                    <div className="divide-y divide-slate-100 max-h-56 overflow-y-auto">
                      {auditPages.map((p) => (
                        <div
                          key={p.id}
                          className="py-2 flex items-center justify-between gap-3 text-xs"
                        >
                          <span className="font-mono text-slate-700 truncate">{p.url}</span>
                          <span className="font-mono text-slate-500 shrink-0">
                            {p.status_code ?? 'ERR'} · {p.fetch_ms}ms
                          </span>
                        </div>
                      ))}
                    </div>
                  </div>
                )}
              </div>
            </div>
          )}
        </div>
      )}

      {/* TAB 2: SITE EXPLORER (AHREFS / SEMRUSH STYLE) */}
      {activeTab === 'explorer' && (
        <div className="space-y-5">
          {!siteExplorer ? (
            <div className="clean-card p-8 text-center text-xs text-slate-500 bg-white">
              Run a website scan first to inspect page-level metrics, internal link graph, extracted
              on-site keywords, and external outbound links.
            </div>
          ) : (
            <>
              <div className="grid grid-cols-2 sm:grid-cols-5 gap-3">
                <div className="clean-card p-4 bg-white">
                  <div className="text-[10px] font-bold uppercase text-slate-500">Healthy 2xx</div>
                  <div className="text-lg font-bold font-mono text-emerald-700">
                    {siteExplorer.summary.healthy2xxPages}/{siteExplorer.summary.totalPages}
                  </div>
                </div>
                <div className="clean-card p-4 bg-white">
                  <div className="text-[10px] font-bold uppercase text-slate-500">Avg Word Count</div>
                  <div className="text-lg font-bold font-mono text-slate-900">
                    {siteExplorer.summary.avgWordCount}
                  </div>
                </div>
                <div className="clean-card p-4 bg-white">
                  <div className="text-[10px] font-bold uppercase text-slate-500">Avg Load Time</div>
                  <div className="text-lg font-bold font-mono text-slate-900">
                    {siteExplorer.summary.avgFetchMs}ms
                  </div>
                </div>
                <div className="clean-card p-4 bg-white">
                  <div className="text-[10px] font-bold uppercase text-slate-500">Orphan Pages</div>
                  <div className="text-lg font-bold font-mono text-amber-700">
                    {siteExplorer.summary.orphanPagesCount}
                  </div>
                </div>
                <div className="clean-card p-4 bg-white">
                  <div className="text-[10px] font-bold uppercase text-slate-500">
                    Duplicate Titles
                  </div>
                  <div className="text-lg font-bold font-mono text-slate-900">
                    {siteExplorer.summary.duplicateTitleGroupsCount}
                  </div>
                </div>
              </div>

              <div className="flex gap-2">
                {(
                  [
                    ['pages', `Pages Matrix (${siteExplorer.pages.length})`],
                    ['keywords', `Extracted Site Keywords (${siteExplorer.topKeywords.length})`],
                    ['links', `External Links & Duplicates (${siteExplorer.externalTargets.length})`],
                  ] as const
                ).map(([key, label]) => (
                  <button
                    key={key}
                    type="button"
                    onClick={() => setExplorerSubTab(key)}
                    className={`px-3 py-1.5 rounded-lg text-xs font-semibold border cursor-pointer ${
                      explorerSubTab === key
                        ? 'bg-slate-900 text-white border-slate-900'
                        : 'bg-white text-slate-700 border-slate-200 hover:bg-slate-50'
                    }`}
                  >
                    {label}
                  </button>
                ))}
              </div>

              {explorerSubTab === 'pages' && (
                <div className="clean-card overflow-hidden bg-white">
                  <div className="overflow-x-auto">
                    <table className="w-full text-left border-collapse">
                      <thead>
                        <tr className="border-b border-slate-200 bg-slate-50 text-[10px] font-bold uppercase text-slate-500">
                          <th className="py-2.5 px-4">URL</th>
                          <th className="py-2.5 px-3">Status</th>
                          <th className="py-2.5 px-3">Words</th>
                          <th className="py-2.5 px-3">Title Len</th>
                          <th className="py-2.5 px-3">H1</th>
                          <th className="py-2.5 px-3">In Links</th>
                          <th className="py-2.5 px-3">Load</th>
                          <th className="py-2.5 px-4">Schema</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-slate-100 text-xs">
                        {siteExplorer.pages.map((row) => (
                          <tr key={row.id} className="hover:bg-slate-50">
                            <td className="py-2.5 px-4 font-mono text-slate-800 max-w-xs truncate">
                              {row.url}
                            </td>
                            <td className="py-2.5 px-3 font-mono">
                              <span
                                className={
                                  row.statusCode && row.statusCode < 300
                                    ? 'text-emerald-700 font-semibold'
                                    : 'text-rose-700 font-semibold'
                                }
                              >
                                {row.statusCode ?? 'ERR'}
                              </span>
                            </td>
                            <td className="py-2.5 px-3 font-mono text-slate-700">{row.wordCount}</td>
                            <td className="py-2.5 px-3 font-mono text-slate-700">
                              {row.titleLength}
                            </td>
                            <td className="py-2.5 px-3 font-mono text-slate-700">{row.h1Count}</td>
                            <td className="py-2.5 px-3 font-mono text-slate-700">
                              {row.inboundInternalLinks}
                            </td>
                            <td className="py-2.5 px-3 font-mono text-slate-500">{row.fetchMs}ms</td>
                            <td className="py-2.5 px-4 text-[11px] text-slate-600">
                              {row.schemaTypes.length > 0 ? row.schemaTypes.join(', ') : '—'}
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                </div>
              )}

              {explorerSubTab === 'keywords' && (
                <div className="clean-card overflow-hidden bg-white">
                  <div className="px-5 py-3 bg-slate-50 border-b border-slate-200 flex items-center justify-between">
                    <span className="text-xs font-bold text-slate-900 flex items-center gap-1.5">
                      <Layers className="w-3.5 h-3.5 text-blue-600" />
                      Real On-Page Keywords Extracted from Crawled Copy
                    </span>
                    <span className="text-[11px] text-slate-500">100% deterministic</span>
                  </div>
                  <div className="overflow-x-auto">
                    <table className="w-full text-left border-collapse">
                      <thead>
                        <tr className="border-b border-slate-200 text-[10px] font-bold uppercase text-slate-500">
                          <th className="py-2.5 px-4">Term / Phrase</th>
                          <th className="py-2.5 px-3">Occurrences</th>
                          <th className="py-2.5 px-3">Pages</th>
                          <th className="py-2.5 px-3">In Title</th>
                          <th className="py-2.5 px-3">In H1</th>
                          <th className="py-2.5 px-4">Actions</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-slate-100 text-xs">
                        {siteExplorer.topKeywords.map((kw) => (
                          <tr key={kw.term} className="hover:bg-slate-50">
                            <td className="py-2.5 px-4 font-semibold text-slate-900">{kw.term}</td>
                            <td className="py-2.5 px-3 font-mono text-slate-700">
                              {kw.occurrences}
                            </td>
                            <td className="py-2.5 px-3 font-mono text-slate-700">
                              {kw.pagesCount}
                            </td>
                            <td className="py-2.5 px-3 font-mono">
                              {kw.inTitle ? (
                                <span className="text-emerald-700">Yes</span>
                              ) : (
                                <span className="text-amber-700">No</span>
                              )}
                            </td>
                            <td className="py-2.5 px-3 font-mono">
                              {kw.inH1 ? (
                                <span className="text-emerald-700">Yes</span>
                              ) : (
                                <span className="text-amber-700">No</span>
                              )}
                            </td>
                            <td className="py-2.5 px-4 flex gap-2">
                              <button
                                type="button"
                                onClick={() => {
                                  setSeedTopic(kw.term)
                                  setActiveTab('keywords')
                                }}
                                className="text-[11px] px-2 py-0.5 rounded bg-slate-100 hover:bg-slate-200 text-slate-800 font-semibold cursor-pointer"
                              >
                                Cluster
                              </button>
                              <button
                                type="button"
                                onClick={() => {
                                  setArticleTopic(kw.term)
                                  setArticleKeyword(kw.term)
                                  setActiveTab('articles')
                                }}
                                className="text-[11px] px-2 py-0.5 rounded bg-slate-900 hover:bg-slate-800 text-white font-semibold cursor-pointer"
                              >
                                Write Article
                              </button>
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                </div>
              )}

              {explorerSubTab === 'links' && (
                <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
                  <div className="clean-card p-5 space-y-3 bg-white">
                    <h4 className="text-xs font-bold uppercase tracking-wider text-slate-700 flex items-center gap-1.5">
                      <ExternalLink className="w-3.5 h-3.5 text-blue-600" />
                      External Outbound Links ({siteExplorer.externalTargets.length})
                    </h4>
                    {siteExplorer.externalTargets.length === 0 ? (
                      <p className="text-xs text-slate-500">No outbound external links detected.</p>
                    ) : (
                      <div className="divide-y divide-slate-100 max-h-72 overflow-y-auto text-xs">
                        {siteExplorer.externalTargets.map((ext) => (
                          <div
                            key={ext.url}
                            className="py-2 flex items-center justify-between gap-2"
                          >
                            <div className="min-w-0">
                              <div className="font-semibold text-slate-900 truncate">
                                {ext.domain}
                              </div>
                              <div className="text-[11px] font-mono text-slate-500 truncate">
                                {ext.url}
                              </div>
                            </div>
                            <span className="text-[10px] font-mono px-1.5 py-0.5 rounded bg-slate-100 text-slate-700 shrink-0">
                              {ext.nofollow ? 'nofollow' : 'dofollow'} · {ext.sourcePagesCount}p
                            </span>
                          </div>
                        ))}
                      </div>
                    )}
                  </div>

                  <div className="clean-card p-5 space-y-4 bg-white">
                    <div>
                      <h4 className="text-xs font-bold uppercase tracking-wider text-slate-700 mb-2">
                        Orphan Pages ({siteExplorer.orphanPages.length})
                      </h4>
                      {siteExplorer.orphanPages.length === 0 ? (
                        <p className="text-xs text-slate-500">
                          Every crawled page has at least 1 internal inbound link.
                        </p>
                      ) : (
                        <ul className="space-y-1 text-xs font-mono text-amber-800">
                          {siteExplorer.orphanPages.map((u) => (
                            <li key={u} className="truncate">
                              {u}
                            </li>
                          ))}
                        </ul>
                      )}
                    </div>

                    <div>
                      <h4 className="text-xs font-bold uppercase tracking-wider text-slate-700 mb-2">
                        Duplicate Titles ({siteExplorer.duplicateTitles.length})
                      </h4>
                      {siteExplorer.duplicateTitles.length === 0 ? (
                        <p className="text-xs text-slate-500">No duplicate titles detected.</p>
                      ) : (
                        <div className="space-y-2 text-xs">
                          {siteExplorer.duplicateTitles.map((d) => (
                            <div key={d.value} className="p-2 rounded bg-amber-50 border border-amber-200">
                              <div className="font-semibold text-amber-900">{d.value}</div>
                              <div className="text-[11px] font-mono text-amber-800">
                                {d.urls.length} pages
                              </div>
                            </div>
                          ))}
                        </div>
                      )}
                    </div>
                  </div>
                </div>
              )}
            </>
          )}
        </div>
      )}

      {/* TAB 3: COMPETITOR GAP */}
      {activeTab === 'competitor' && (
        <div className="space-y-5">
          {!activeAudit ? (
            <div className="clean-card p-8 text-center text-xs text-slate-500 bg-white">
              Scan your primary website first, then enter a competitor URL below to compare
              scores, content depth, schema adoption, and keyword gaps side by side.
            </div>
          ) : (
            <>
              <form
                onSubmit={handleCompareWithCompetitor}
                className="clean-card p-5 bg-white grid grid-cols-1 md:grid-cols-3 gap-3 items-end"
              >
                <div className="space-y-1">
                  <label className="text-xs font-semibold text-slate-700 block">
                    Scan New Competitor URL
                  </label>
                  <input
                    type="url"
                    value={competitorUrlInput}
                    onChange={(e) => setCompetitorUrlInput(e.target.value)}
                    placeholder="https://competitor.com"
                    className="w-full p-2.5 rounded-lg bg-slate-50 border border-slate-300 text-xs text-slate-900"
                  />
                </div>
                <div className="space-y-1">
                  <label className="text-xs font-semibold text-slate-700 block">
                    Or Compare Existing Audit
                  </label>
                  <select
                    value={selectedCompetitorAuditId}
                    onChange={(e) => setSelectedCompetitorAuditId(e.target.value)}
                    className="w-full p-2.5 rounded-lg bg-slate-50 border border-slate-300 text-xs text-slate-900"
                  >
                    <option value="">Select a crawled audit...</option>
                    {audits
                      .filter((a) => a.id !== activeAudit.id)
                      .map((a) => (
                        <option key={a.id} value={a.id}>
                          {a.normalized_origin} (Score: {a.score ?? '—'})
                        </option>
                      ))}
                  </select>
                </div>
                <button
                  type="submit"
                  disabled={isComparingCompetitor}
                  className="px-4 py-2.5 rounded-lg bg-slate-900 hover:bg-slate-800 text-white font-semibold text-xs flex items-center justify-center gap-1.5 cursor-pointer disabled:opacity-60"
                >
                  <ArrowLeftRight className="w-3.5 h-3.5" />
                  <span>{isComparingCompetitor ? 'Comparing...' : 'Compare Domains'}</span>
                </button>
              </form>

              {competitorError && (
                <div className="p-3 rounded-lg bg-rose-50 border border-rose-200 text-rose-800 text-xs">
                  {competitorError}
                </div>
              )}

              {competitorComparison && (
                <div className="space-y-4">
                  <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                    {(
                      [
                        ['Your Site', competitorComparison.primary],
                        ['Competitor', competitorComparison.competitor],
                      ] as const
                    ).map(([label, side]) => (
                      <div key={side.auditId} className="clean-card p-5 bg-white space-y-3">
                        <div className="flex items-center justify-between">
                          <span className="text-[11px] font-bold uppercase text-slate-500">
                            {label}
                          </span>
                          <span className="font-mono text-xs font-bold text-slate-900">
                            {side.origin}
                          </span>
                        </div>
                        <div className="grid grid-cols-4 gap-2 text-center text-xs">
                          <div className="p-2 rounded bg-slate-50 border border-slate-200">
                            <div className="text-[10px] text-slate-500">Score</div>
                            <div className="font-mono font-bold text-slate-900">
                              {side.score ?? '—'}
                            </div>
                          </div>
                          <div className="p-2 rounded bg-slate-50 border border-slate-200">
                            <div className="text-[10px] text-slate-500">Avg Words</div>
                            <div className="font-mono font-bold text-slate-900">
                              {side.avgWordCount}
                            </div>
                          </div>
                          <div className="p-2 rounded bg-slate-50 border border-slate-200">
                            <div className="text-[10px] text-slate-500">Avg Load</div>
                            <div className="font-mono font-bold text-slate-900">
                              {side.avgFetchMs}ms
                            </div>
                          </div>
                          <div className="p-2 rounded bg-slate-50 border border-slate-200">
                            <div className="text-[10px] text-slate-500">Schema %</div>
                            <div className="font-mono font-bold text-slate-900">
                              {side.schemaPagesPct}%
                            </div>
                          </div>
                        </div>
                      </div>
                    ))}
                  </div>

                  <div className="clean-card p-5 bg-white space-y-3">
                    <h4 className="text-sm font-bold text-slate-900">
                      Competitor Keyword Gaps ({competitorComparison.competitorOnlyKeywords.length}{' '}
                      terms they target that you do not)
                    </h4>
                    {competitorComparison.competitorOnlyKeywords.length === 0 ? (
                      <p className="text-xs text-slate-500">No unique competitor terms found.</p>
                    ) : (
                      <div className="flex flex-wrap gap-2">
                        {competitorComparison.competitorOnlyKeywords.slice(0, 20).map((kw) => (
                          <button
                            key={kw.term}
                            type="button"
                            onClick={() => {
                              setArticleTopic(kw.term)
                              setArticleKeyword(kw.term)
                              setActiveTab('articles')
                            }}
                            className="px-2.5 py-1 rounded-lg bg-slate-50 hover:bg-slate-900 hover:text-white border border-slate-200 text-xs font-medium text-slate-800 cursor-pointer transition-colors"
                          >
                            {kw.term} ({kw.occurrences}) · Write Article
                          </button>
                        ))}
                      </div>
                    )}
                  </div>
                </div>
              )}
            </>
          )}
        </div>
      )}

      {/* TAB 4: AI ARTICLE GENERATOR */}
      {activeTab === 'articles' && (
        <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
          <form onSubmit={handleGenerateArticle} className="clean-card p-6 space-y-4 h-fit bg-white">
            <h3 className="text-sm font-bold text-slate-900">Generate SEO Article</h3>
            <p className="text-xs text-slate-500">
              Generate an article tailored to {currentProfile.name}, complete with JSON-LD and a
              copy-ready &lt;head&gt; snippet.
            </p>

            {suggestedTopics.length > 0 && (
              <div className="space-y-1.5">
                <label className="text-[11px] font-semibold text-slate-600 block">
                  Suggestions from your latest audit
                </label>
                <div className="flex flex-wrap gap-1.5">
                  {suggestedTopics.map((t) => (
                    <button
                      type="button"
                      key={t}
                      onClick={() => setArticleTopic(t)}
                      className="text-[11px] px-2 py-1 rounded bg-slate-100 hover:bg-slate-200 text-slate-700 text-left cursor-pointer"
                    >
                      {t}
                    </button>
                  ))}
                </div>
              </div>
            )}

            <div className="space-y-1">
              <label className="text-xs font-semibold text-slate-700 block">Article Topic</label>
              <input
                type="text"
                required
                value={articleTopic}
                onChange={(e) => setArticleTopic(e.target.value)}
                placeholder="e.g. Freight Forwarding Guide for Importers"
                className="w-full p-2.5 rounded-lg bg-slate-50 border border-slate-300 text-xs text-slate-900 focus:outline-none focus:border-slate-900"
              />
            </div>

            <div className="space-y-1">
              <label className="text-xs font-semibold text-slate-700 block">
                Target Keyword (optional)
              </label>
              <input
                type="text"
                value={articleKeyword}
                onChange={(e) => setArticleKeyword(e.target.value)}
                placeholder="e.g. international freight forwarding"
                className="w-full p-2.5 rounded-lg bg-slate-50 border border-slate-300 text-xs text-slate-900 focus:outline-none focus:border-slate-900"
              />
            </div>

            {articleError && <p className="text-xs text-rose-700">{articleError}</p>}

            <button
              type="submit"
              disabled={isGeneratingArticle || !isLiveOrg}
              className="w-full py-2.5 rounded-lg bg-slate-900 hover:bg-slate-800 text-white font-semibold text-xs flex items-center justify-center gap-1.5 cursor-pointer disabled:opacity-60"
            >
              {isGeneratingArticle ? (
                <>
                  <RefreshCw className="w-3.5 h-3.5 animate-spin" />
                  <span>Generating...</span>
                </>
              ) : (
                <>
                  <Sparkles className="w-3.5 h-3.5" />
                  <span>Generate Article &amp; Snippet</span>
                </>
              )}
            </button>

            {articles.length > 0 && (
              <div className="pt-3 border-t border-slate-200 space-y-1.5">
                <div className="text-[11px] font-bold uppercase text-slate-500">Saved Articles</div>
                {articles.map((art) => (
                  <button
                    type="button"
                    key={art.id}
                    onClick={() => setSelectedArticle(art)}
                    className={`w-full text-left p-2 rounded-lg text-xs border cursor-pointer truncate ${
                      selectedArticle?.id === art.id
                        ? 'bg-slate-900 text-white border-slate-900'
                        : 'bg-slate-50 text-slate-700 border-slate-200 hover:bg-slate-100'
                    }`}
                  >
                    {art.title}
                  </button>
                ))}
              </div>
            )}
          </form>

          <div className="lg:col-span-2 clean-card p-6 sm:p-8 space-y-5 bg-white">
            {!selectedArticle ? (
              <div className="text-center py-12 text-xs text-slate-500">
                Enter a topic on the left and click <strong>Generate Article &amp; Snippet</strong>{' '}
                to create an SEO article for {currentProfile.name}.
              </div>
            ) : (
              <>
                <div className="border-b border-slate-200 pb-4 space-y-1">
                  <h4 className="text-lg font-bold text-slate-900">{selectedArticle.title}</h4>
                  <p className="text-xs text-slate-600">{selectedArticle.meta_description}</p>
                  <div className="flex flex-wrap items-center gap-3 text-xs text-slate-500 pt-1">
                    <span className="font-mono">{selectedArticle.slug}</span>
                    <span>·</span>
                    <span className="font-mono">{selectedArticle.word_count} words</span>
                  </div>
                </div>

                <div className="space-y-2">
                  <div className="flex items-center justify-between">
                    <span className="text-xs font-bold text-slate-800 flex items-center gap-1.5">
                      <FileCode className="w-3.5 h-3.5 text-blue-600" />
                      Copy-Ready &lt;head&gt; Snippet (Metadata + JSON-LD)
                    </span>
                    <button
                      type="button"
                      onClick={() => handleCopy('head-snippet', selectedArticle.head_snippet)}
                      className="px-2.5 py-1 rounded bg-slate-900 hover:bg-slate-800 text-white text-xs font-semibold flex items-center gap-1 cursor-pointer"
                    >
                      {copiedKey === 'head-snippet' ? (
                        <>
                          <Check className="w-3.5 h-3.5" />
                          <span>Copied</span>
                        </>
                      ) : (
                        <>
                          <Copy className="w-3.5 h-3.5" />
                          <span>Copy Snippet</span>
                        </>
                      )}
                    </button>
                  </div>
                  <pre className="p-3 rounded-lg bg-slate-900 text-slate-100 text-[11px] font-mono overflow-x-auto max-h-48">
                    {selectedArticle.head_snippet}
                  </pre>
                </div>

                <div className="p-4 rounded-xl bg-slate-50 border border-slate-200 text-xs sm:text-sm text-slate-800 leading-relaxed whitespace-pre-wrap font-sans max-h-[380px] overflow-y-auto">
                  {selectedArticle.content_markdown}
                </div>
              </>
            )}
          </div>
        </div>
      )}

      {/* TAB 5: TARGET KEYWORDS */}
      {activeTab === 'keywords' && (
        <div className="space-y-5">
          <form
            onSubmit={handleResearchKeywords}
            className="clean-card p-5 bg-white grid grid-cols-1 md:grid-cols-12 gap-3 items-end"
          >
            <div className="md:col-span-4 space-y-1">
              <label className="text-xs font-semibold text-slate-700 block">
                Website Link (reads live site content)
              </label>
              <input
                type="url"
                value={keywordWebsiteUrl}
                onChange={(e) => setKeywordWebsiteUrl(e.target.value)}
                placeholder="https://www.jdmileslogistics.com/"
                className="w-full p-2.5 rounded-lg bg-slate-50 border border-slate-300 text-xs text-slate-900"
              />
            </div>
            <div className="md:col-span-3 space-y-1">
              <label className="text-xs font-semibold text-slate-700 block">
                Seed Topic (optional if URL given)
              </label>
              <input
                type="text"
                value={seedTopic}
                onChange={(e) => setSeedTopic(e.target.value)}
                placeholder="Auto-detected from website"
                className="w-full p-2.5 rounded-lg bg-slate-50 border border-slate-300 text-xs text-slate-900"
              />
            </div>
            <div className="md:col-span-3 space-y-1">
              <label className="text-xs font-semibold text-slate-700 block">
                Location (optional)
              </label>
              <input
                type="text"
                value={keywordLocation}
                onChange={(e) => setKeywordLocation(e.target.value)}
                placeholder="e.g. United States"
                className="w-full p-2.5 rounded-lg bg-slate-50 border border-slate-300 text-xs text-slate-900"
              />
            </div>
            <div className="md:col-span-2">
              <button
                type="submit"
                disabled={isGeneratingKeywords || !isLiveOrg}
                className="w-full px-4 py-2.5 rounded-lg bg-slate-900 hover:bg-slate-800 text-white font-semibold text-xs cursor-pointer disabled:opacity-60"
              >
                {isGeneratingKeywords ? 'Researching...' : 'Research Keywords'}
              </button>
            </div>
          </form>

          {keywordSiteContext && (
            <div className="clean-card p-4 bg-slate-50 border border-slate-200 text-xs space-y-1.5">
              <div className="font-semibold text-slate-900">
                Analyzed Website: <span className="font-mono">{keywordSiteContext.websiteUrl}</span>
              </div>
              {keywordSiteContext.siteTitles[0] && (
                <div className="text-slate-600">
                  Page Title: <span className="font-medium text-slate-800">{keywordSiteContext.siteTitles[0]}</span>
                </div>
              )}
              {keywordSiteContext.siteKeywords.length > 0 && (
                <div className="flex flex-wrap gap-1.5 pt-1">
                  <span className="text-[11px] text-slate-500">Detected terms:</span>
                  {keywordSiteContext.siteKeywords.slice(0, 8).map((term) => (
                    <span
                      key={term}
                      className="px-2 py-0.5 rounded bg-white border border-slate-200 text-[11px] font-mono text-slate-700"
                    >
                      {term}
                    </span>
                  ))}
                </div>
              )}
            </div>
          )}

          {keywordError && (
            <div className="p-3 rounded-lg bg-rose-50 border border-rose-200 text-rose-800 text-xs">
              {keywordError}
            </div>
          )}

          {!latestKeywords ? (
            <div className="clean-card p-8 text-center text-xs text-slate-500 bg-white">
              Paste any website URL (or enter a seed topic) above to research keyword clusters
              tailored to that site&apos;s actual services and pages.
            </div>
          ) : (
            <div className="space-y-4">
              {latestKeywords.clusters.map((cluster) => (
                <div key={cluster.clusterName} className="clean-card overflow-hidden bg-white">
                  <div className="px-5 py-3 bg-slate-50 border-b border-slate-200 flex items-center justify-between">
                    <span className="text-xs font-bold text-slate-900">{cluster.clusterName}</span>
                    <span className="text-[10px] font-mono uppercase px-2 py-0.5 rounded bg-white border border-slate-200 text-slate-700">
                      Intent: {cluster.primaryIntent}
                    </span>
                  </div>
                  <div className="overflow-x-auto">
                    <table className="w-full text-left border-collapse">
                      <thead>
                        <tr className="border-b border-slate-200 text-[11px] font-bold uppercase text-slate-500">
                          <th className="py-2.5 px-5">Keyword</th>
                          <th className="py-2.5 px-5">Intent</th>
                          <th className="py-2.5 px-5">Volume</th>
                          <th className="py-2.5 px-5">Difficulty</th>
                          <th className="py-2.5 px-5">Action</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-slate-100 text-xs">
                        {cluster.keywords.map((kw) => (
                          <tr key={kw.term} className="hover:bg-slate-50">
                            <td className="py-3 px-5 font-semibold text-slate-900">{kw.term}</td>
                            <td className="py-3 px-5 font-mono text-slate-600">{kw.intent}</td>
                            <td className="py-3 px-5 font-mono text-slate-700">
                              {kw.volumeLabel ?? `${kw.estimatedMonthlyVolume}/mo (estimated)`}
                            </td>
                            <td className="py-3 px-5 font-mono text-slate-700">{kw.difficulty}</td>
                            <td className="py-3 px-5">
                              <button
                                type="button"
                                onClick={() => {
                                  setArticleTopic(kw.term)
                                  setArticleKeyword(kw.term)
                                  setActiveTab('articles')
                                }}
                                className="text-[11px] px-2.5 py-1 rounded bg-slate-900 hover:bg-slate-800 text-white font-semibold cursor-pointer"
                              >
                                Write Article
                              </button>
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      )}

      {/* TAB 6: BACKLINK OUTREACH */}
      {activeTab === 'backlinks' && (
        <div className="space-y-5">
          <form
            onSubmit={handleFindBacklinks}
            className="clean-card p-5 bg-white grid grid-cols-1 md:grid-cols-12 gap-3 items-end"
          >
            <div className="md:col-span-4 space-y-1">
              <label className="text-xs font-semibold text-slate-700 block">
                Website Link (reads live site services)
              </label>
              <input
                type="url"
                value={backlinkSiteUrl}
                onChange={(e) => setBacklinkSiteUrl(e.target.value)}
                placeholder="https://www.jdmileslogistics.com/"
                className="w-full p-2.5 rounded-lg bg-slate-50 border border-slate-300 text-xs text-slate-900"
              />
            </div>
            <div className="md:col-span-3 space-y-1">
              <label className="text-xs font-semibold text-slate-700 block">
                Business Niche (optional if URL given)
              </label>
              <input
                type="text"
                value={backlinkNiche}
                onChange={(e) => setBacklinkNiche(e.target.value)}
                placeholder="Auto-detected from website"
                className="w-full p-2.5 rounded-lg bg-slate-50 border border-slate-300 text-xs text-slate-900"
              />
            </div>
            <div className="md:col-span-3 space-y-1">
              <label className="text-xs font-semibold text-slate-700 block">
                Location (optional)
              </label>
              <input
                type="text"
                value={backlinkLocation}
                onChange={(e) => setBacklinkLocation(e.target.value)}
                placeholder="e.g. USA"
                className="w-full p-2.5 rounded-lg bg-slate-50 border border-slate-300 text-xs text-slate-900"
              />
            </div>
            <div className="md:col-span-2">
              <button
                type="submit"
                disabled={isGeneratingBacklinks || !isLiveOrg}
                className="w-full px-4 py-2.5 rounded-lg bg-slate-900 hover:bg-slate-800 text-white font-semibold text-xs cursor-pointer disabled:opacity-60"
              >
                {isGeneratingBacklinks ? 'Finding...' : 'Find Opportunities'}
              </button>
            </div>
          </form>

          {backlinkError && (
            <div className="p-3 rounded-lg bg-rose-50 border border-rose-200 text-rose-800 text-xs">
              {backlinkError}
            </div>
          )}

          {!latestBacklinks ? (
            <div className="clean-card p-8 text-center text-xs text-slate-500 bg-white">
              Paste your website link (or enter your niche) above to get clickable directory/prospect
              links and manual outreach email drafts (no automated posting).
            </div>
          ) : (
            <div className="space-y-4">
              {latestBacklinks.opportunities.map((opp, idx) => {
                const targetLinks =
                  opp.targetUrls && opp.targetUrls.length > 0
                    ? opp.targetUrls
                    : buildBacklinkTargetUrls(
                        opp.targetType,
                        latestBacklinks.niche,
                        latestBacklinks.location
                      )

                return (
                  <div
                    key={`${opp.opportunityTitle}-${idx}`}
                    className="clean-card p-5 space-y-3 bg-white"
                  >
                    <div className="flex items-start justify-between gap-3">
                      <div className="space-y-1">
                        <div className="flex items-center gap-2">
                          <Link2 className="w-4 h-4 text-blue-600 shrink-0" />
                          <h4 className="text-sm font-bold text-slate-900">
                            {opp.opportunityTitle}
                          </h4>
                        </div>
                        <p className="text-xs text-slate-600">{opp.relevanceReason}</p>
                      </div>
                      <span className="text-[10px] font-mono uppercase px-2 py-0.5 rounded bg-slate-100 border border-slate-200 text-slate-700 shrink-0">
                        {opp.targetType.replace(/_/g, ' ')} · Manual Only
                      </span>
                    </div>

                    {targetLinks.length > 0 && (
                      <div className="space-y-1.5">
                        <div className="text-[11px] font-semibold text-slate-700">
                          Websites &amp; Prospecting Links (open to submit or reach out):
                        </div>
                        <div className="flex flex-wrap gap-2">
                          {targetLinks.map((link) => (
                            <a
                              key={link.url}
                              href={link.url}
                              target="_blank"
                              rel="noopener noreferrer"
                              className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg bg-blue-50 hover:bg-blue-100 border border-blue-200 text-blue-800 text-xs font-medium transition-colors"
                            >
                              <ExternalLink className="w-3 h-3 shrink-0" />
                              <span>{link.label}</span>
                            </a>
                          ))}
                        </div>
                      </div>
                    )}

                    <div className="p-3.5 rounded-lg bg-slate-50 border border-slate-200 space-y-2">
                      <div className="flex items-center justify-between gap-2">
                        <span className="text-xs font-semibold text-slate-800">
                          Subject: {opp.outreachSubject}
                        </span>
                        <button
                          type="button"
                          onClick={() =>
                            handleCopy(
                              `opp-${idx}`,
                              `Subject: ${opp.outreachSubject}\n\n${opp.outreachBody}`
                            )
                          }
                          className="px-2 py-1 rounded bg-white border border-slate-300 hover:bg-slate-100 text-xs font-semibold text-slate-700 flex items-center gap-1 cursor-pointer"
                        >
                          {copiedKey === `opp-${idx}` ? (
                            <>
                              <Check className="w-3 h-3" />
                              <span>Copied</span>
                            </>
                          ) : (
                            <>
                              <Copy className="w-3 h-3" />
                              <span>Copy Draft</span>
                            </>
                          )}
                        </button>
                      </div>
                      <pre className="text-xs text-slate-700 whitespace-pre-wrap font-sans">
                        {opp.outreachBody}
                      </pre>
                    </div>
                  </div>
                )
              })}
            </div>
          )}
        </div>
      )}
    </div>
  )
}
