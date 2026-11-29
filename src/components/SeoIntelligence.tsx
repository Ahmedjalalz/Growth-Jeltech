import React, { useState } from 'react'
import {
  Search,
  Sparkles,
  CheckCircle2,
  FileCode,
  Copy,
  RefreshCw,
  Check,
  Send,
  X,
} from 'lucide-react'
import confetti from 'canvas-confetti'
import { BusinessProfile, SeoIssue, KeywordItem } from '../data/mockData'

interface SeoIntelligenceProps {
  currentProfile: BusinessProfile
  seoIssues: SeoIssue[]
  keywords: KeywordItem[]
  onFixIssue: (id: string) => void
}

export const SeoIntelligence: React.FC<SeoIntelligenceProps> = ({
  currentProfile,
  seoIssues,
  keywords,
  onFixIssue,
}) => {
  const [urlInput, setUrlInput] = useState(currentProfile.website)
  const [isScanning, setIsScanning] = useState(false)
  const [scanProgress, setScanProgress] = useState(0)
  const [scanStep, setScanStep] = useState('')
  const [activeTab, setActiveTab] = useState<'audit' | 'articles' | 'keywords'>('audit')
  const [selectedSnippetIssue, setSelectedSnippetIssue] = useState<SeoIssue | null>(null)
  const [copiedCode, setCopiedCode] = useState(false)

  // AI Article Generator State
  const [selectedTopic, setSelectedTopic] = useState('Eco-Friendly Packing Boxes & Sustainable Relocation')
  const [isGeneratingArticle, setIsGeneratingArticle] = useState(false)
  const [generatedArticle, setGeneratedArticle] = useState<{
    title: string
    metaDescription: string
    slug: string
    wordCount: number
    projectedTraffic: string
    content: string
  } | null>({
    title: 'The Ultimate Guide to Eco-Friendly Moving & Recyclable Packing in Auckland (2026)',
    metaDescription: 'Discover how to move home with zero waste. Discover biodegradable bubble wrap, recycled cardboard crates, and eco-certified moving teams.',
    slug: '/blog/eco-friendly-moving-auckland-guide',
    wordCount: 1420,
    projectedTraffic: '+1,850 organic visits/month',
    content: `## Why Sustainable Moving Matters in Auckland\n\nMoving homes in Auckland shouldn't mean leaving behind heaps of single-use plastic wrap and discarded packaging. With over 40,000 residential relocations across the North Shore and Central suburbs each year, adopting sustainable packing practices can cut packaging waste by over 70%.\n\n### 1. Opt for Heavy-Duty Recycled Cardboard Crates\nInstead of buying flimsy virgin-fiber boxes, rent heavy-duty stackable corrugated moving crates. Paul Movers provides sanitized, reusable crates that get returned and repurposed over 50 times.\n\n### 2. Biodegradable Cushioning vs. Traditional Bubble Wrap\nReplace petrochemical bubble wrap with corrugated shredded kraft paper and biodegradable starch-based packing peanuts that dissolve in water.\n\n### 3. Consolidate Truck Trips with Optimized Route Mapping\nOur fleet routing AI groups furniture distribution to eliminate empty deadhead kilometers across the Harbour Bridge, directly decreasing fuel burn and transit emissions.`,
  })

  const [webhookDeployed, setWebhookDeployed] = useState(false)

  const handleRunScan = () => {
    setIsScanning(true)
    setScanProgress(15)
    setScanStep('Auditing Core Web Vitals & mobile DOM...')

    setTimeout(() => {
      setScanProgress(55)
      setScanStep('Benchmarking regional keyword competitors...')
    }, 700)

    setTimeout(() => {
      setScanProgress(100)
      setScanStep('Audit complete! Suggestions synthesized.')
      setTimeout(() => {
        setIsScanning(false)
        confetti({ particleCount: 50, spread: 60, origin: { y: 0.7 } })
      }, 500)
    }, 1600)
  }

  const handleAutoFix = (issue: SeoIssue) => {
    onFixIssue(issue.id)
    confetti({ particleCount: 60, spread: 65, origin: { y: 0.6 } })
  }

  const handleCopyCode = (text: string) => {
    navigator.clipboard.writeText(text)
    setCopiedCode(true)
    setTimeout(() => setCopiedCode(false), 2000)
  }

  const handleGenerateArticle = () => {
    setIsGeneratingArticle(true)
    setTimeout(() => {
      setGeneratedArticle({
        title: `Comprehensive Guide: ${selectedTopic} in 2026`,
        metaDescription: `Everything you need to know about ${selectedTopic.toLowerCase()}. Expert advice, pricing guidelines, and checklist by certified local specialists.`,
        slug: `/blog/${selectedTopic.toLowerCase().replace(/[^a-z0-9]+/g, '-')}`,
        wordCount: 1540,
        projectedTraffic: '+2,100 organic visits/month',
        content: `## Complete Overview: ${selectedTopic}\n\nSearch volume for this niche query has grown rapidly. When potential customers look for solutions, they expect authoritative, structured guidance tailored to their exact questions.\n\n### Core Value Drivers\n- Transparent service breakdown with no hidden add-on costs\n- Verified insurance coverage and white-glove equipment protection\n- Flexible same-day and scheduled appointments tailored to busy workdays\n\n### Actionable Next Steps\nUse our instant quote calculator to receive an immediate estimate tailored to your exact property specifications.`,
      })
      setIsGeneratingArticle(false)
      confetti({ particleCount: 50, spread: 60 })
    }, 900)
  }

  const fixedCount = seoIssues.filter((i) => i.fixed).length
  const overallScore = Math.min(100, 68 + fixedCount * 8)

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
            Audit your website in plain language, fix technical issues with automated patches, and publish targeted articles to capture high-intent Google searches.
          </p>
        </div>

        {/* Clean URL Input bar */}
        <div className="flex flex-col sm:flex-row items-center gap-2.5">
          <div className="relative flex-1 w-full">
            <Search className="w-4 h-4 absolute left-3.5 top-1/2 -translate-y-1/2 text-slate-400" />
            <input
              type="url"
              value={urlInput}
              onChange={(e) => setUrlInput(e.target.value)}
              placeholder="https://yourwebsite.com"
              className="w-full pl-10 pr-3.5 py-2.5 rounded-lg bg-slate-50 border border-slate-300 text-xs sm:text-sm text-slate-900 focus:outline-none focus:border-slate-900 focus:bg-white font-mono"
            />
          </div>
          <button
            onClick={handleRunScan}
            disabled={isScanning}
            className="w-full sm:w-auto px-5 py-2.5 rounded-lg bg-slate-900 hover:bg-slate-800 text-white font-medium text-xs transition-all shadow-xs flex items-center justify-center gap-2 cursor-pointer disabled:opacity-50"
          >
            {isScanning ? (
              <RefreshCw className="w-3.5 h-3.5 animate-spin" />
            ) : (
              <Sparkles className="w-3.5 h-3.5 stroke-[2.2]" />
            )}
            <span>{isScanning ? 'Auditing...' : 'Scan Website'}</span>
          </button>
        </div>

        {isScanning && (
          <div className="p-3.5 rounded-lg bg-slate-50 border border-slate-200 space-y-1.5">
            <div className="flex items-center justify-between text-xs">
              <span className="font-medium text-slate-800 flex items-center gap-2">
                <RefreshCw className="w-3.5 h-3.5 text-blue-600 animate-spin" />
                {scanStep}
              </span>
              <span className="font-mono text-slate-900 font-bold">{scanProgress}%</span>
            </div>
            <div className="w-full h-1.5 rounded-full bg-slate-200 overflow-hidden">
              <div
                className="h-full bg-slate-900 transition-all duration-300"
                style={{ width: `${scanProgress}%` }}
              />
            </div>
          </div>
        )}

        {/* Sub-Tabs */}
        <div className="flex border-b border-slate-200 gap-6 pt-1">
          <button
            onClick={() => setActiveTab('audit')}
            className={`pb-2.5 text-xs font-semibold transition-all cursor-pointer relative ${
              activeTab === 'audit' ? 'text-slate-900' : 'text-slate-500 hover:text-slate-800'
            }`}
          >
            Health &amp; Fixes ({seoIssues.length})
            {activeTab === 'audit' && (
              <span className="absolute bottom-0 left-0 right-0 h-0.5 bg-slate-900 rounded-full" />
            )}
          </button>

          <button
            onClick={() => setActiveTab('articles')}
            className={`pb-2.5 text-xs font-semibold transition-all cursor-pointer relative ${
              activeTab === 'articles' ? 'text-slate-900' : 'text-slate-500 hover:text-slate-800'
            }`}
          >
            AI Article Generator
            {activeTab === 'articles' && (
              <span className="absolute bottom-0 left-0 right-0 h-0.5 bg-slate-900 rounded-full" />
            )}
          </button>

          <button
            onClick={() => setActiveTab('keywords')}
            className={`pb-2.5 text-xs font-semibold transition-all cursor-pointer relative ${
              activeTab === 'keywords' ? 'text-slate-900' : 'text-slate-500 hover:text-slate-800'
            }`}
          >
            Target Keywords ({keywords.length})
            {activeTab === 'keywords' && (
              <span className="absolute bottom-0 left-0 right-0 h-0.5 bg-slate-900 rounded-full" />
            )}
          </button>
        </div>
      </div>

      {/* TAB 1: Audit & Prioritized Action Items */}
      {activeTab === 'audit' && (
        <div className="space-y-5">
          {/* Health Score Overview Cards */}
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
            <div className="clean-card p-5 flex items-center gap-4">
              <div className="w-14 h-14 rounded-lg bg-slate-100 border border-slate-200 flex flex-col items-center justify-center text-center">
                <span className="text-xl font-bold text-slate-900 font-mono">{overallScore}</span>
                <span className="text-[9px] text-slate-500 uppercase font-mono">Score</span>
              </div>
              <div>
                <div className="text-xs font-bold text-slate-900">Overall Health</div>
                <div className="text-[11px] text-slate-500 mt-0.5">
                  {fixedCount} of {seoIssues.length} resolved
                </div>
              </div>
            </div>

            <div className="clean-card p-5 space-y-2">
              <div className="flex justify-between text-xs text-slate-600">
                <span>Technical</span>
                <span className="font-bold text-slate-900 font-mono">88%</span>
              </div>
              <div className="w-full h-1.5 rounded-full bg-slate-100 overflow-hidden">
                <div className="h-full bg-emerald-600" style={{ width: '88%' }} />
              </div>
              <p className="text-[11px] text-slate-500">Core Web Vitals healthy</p>
            </div>

            <div className="clean-card p-5 space-y-2">
              <div className="flex justify-between text-xs text-slate-600">
                <span>Content Coverage</span>
                <span className="font-bold text-amber-700 font-mono">62%</span>
              </div>
              <div className="w-full h-1.5 rounded-full bg-slate-100 overflow-hidden">
                <div className="h-full bg-amber-500" style={{ width: '62%' }} />
              </div>
              <p className="text-[11px] text-slate-500">1 high-traffic topic gap</p>
            </div>

            <div className="clean-card p-5 space-y-2">
              <div className="flex justify-between text-xs text-slate-600">
                <span>Local Authority</span>
                <span className="font-bold text-slate-900 font-mono">75%</span>
              </div>
              <div className="w-full h-1.5 rounded-full bg-slate-100 overflow-hidden">
                <div className="h-full bg-blue-600" style={{ width: '75%' }} />
              </div>
              <p className="text-[11px] text-slate-500">Google Map Pack in top 3</p>
            </div>
          </div>

          {/* Actionable Issues List */}
          <div className="space-y-3">
            <h3 className="text-sm font-bold text-slate-900 tracking-tight">
              Actionable Fixes (Section 5.1.1)
            </h3>

            <div className="space-y-3">
              {seoIssues.map((issue) => (
                <div
                  key={issue.id}
                  className={`clean-card p-5 transition-all ${
                    issue.fixed ? 'bg-slate-50/60 opacity-80' : 'bg-white'
                  }`}
                >
                  <div className="flex flex-col md:flex-row md:items-start justify-between gap-5">
                    <div className="space-y-1.5 flex-1">
                      <div className="flex flex-wrap items-center gap-2">
                        <span
                          className={`text-[10px] font-semibold px-2 py-0.5 rounded uppercase tracking-wider ${
                            issue.impact === 'High'
                              ? 'bg-rose-50 text-rose-700 border border-rose-200'
                              : 'bg-amber-50 text-amber-800 border border-amber-200'
                          }`}
                        >
                          {issue.impact} Impact
                        </span>

                        <span className="text-[11px] text-slate-500 font-mono">
                          {issue.category} · +{issue.scoreImpact} Score Pts
                        </span>

                        {issue.fixed && (
                          <span className="inline-flex items-center gap-1 text-[10px] font-semibold text-emerald-800 bg-emerald-50 px-2 py-0.5 rounded border border-emerald-200">
                            <CheckCircle2 className="w-3 h-3 text-emerald-600" />
                            Resolved
                          </span>
                        )}
                      </div>

                      <h4 className={`text-sm font-bold ${issue.fixed ? 'text-slate-500 line-through' : 'text-slate-900'}`}>
                        {issue.title}
                      </h4>

                      <p className="text-xs text-slate-600 leading-relaxed">
                        {issue.description}
                      </p>

                      <div className="mt-2.5 p-3 rounded-lg bg-slate-50 border border-slate-200 text-xs">
                        <div className="text-slate-900 font-semibold flex items-center gap-1.5 mb-0.5">
                          <Sparkles className="w-3.5 h-3.5 text-blue-600" />
                          <span>AI Recommendation:</span>
                        </div>
                        <p className="text-slate-600 text-xs leading-relaxed">{issue.aiSolution}</p>
                      </div>
                    </div>

                    {/* Action buttons */}
                    <div className="flex md:flex-col gap-2 shrink-0">
                      {!issue.fixed ? (
                        <>
                          <button
                            onClick={() => handleAutoFix(issue)}
                            className="px-3.5 py-2 rounded-lg bg-slate-900 hover:bg-slate-800 text-white font-medium text-xs transition-all shadow-2xs flex items-center justify-center gap-1.5 cursor-pointer"
                          >
                            <Sparkles className="w-3.5 h-3.5" />
                            <span>Auto-Fix</span>
                          </button>

                          {issue.snippetCode && (
                            <button
                              onClick={() => setSelectedSnippetIssue(issue)}
                              className="px-3.5 py-2 rounded-lg bg-white hover:bg-slate-50 border border-slate-200 text-slate-700 text-xs font-medium transition-all flex items-center justify-center gap-1.5 cursor-pointer"
                            >
                              <FileCode className="w-3.5 h-3.5 text-slate-600" />
                              <span>View Code</span>
                            </button>
                          )}
                        </>
                      ) : (
                        <div className="px-3.5 py-1.5 rounded-lg bg-emerald-50 text-emerald-800 text-xs flex items-center justify-center gap-1.5 font-medium border border-emerald-200">
                          <Check className="w-3.5 h-3.5" />
                          <span>Resolved</span>
                        </div>
                      )}
                    </div>
                  </div>
                </div>
              ))}
            </div>
          </div>
        </div>
      )}

      {/* TAB 2: AI Articles */}
      {activeTab === 'articles' && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
          <div className="lg:col-span-4 clean-card p-6 space-y-4">
            <h3 className="text-sm font-bold text-slate-900">Generate Article</h3>
            <p className="text-xs text-slate-500 leading-relaxed">
              Target missed search queries with long-form authority articles.
            </p>

            <div>
              <label className="text-xs font-medium text-slate-700 block mb-1.5">Select Gap Topic</label>
              <select
                value={selectedTopic}
                onChange={(e) => setSelectedTopic(e.target.value)}
                className="w-full p-2.5 rounded-lg bg-slate-50 border border-slate-300 text-xs text-slate-900 focus:outline-none focus:border-slate-900"
              >
                <option value="Eco-Friendly Packing Boxes & Sustainable Relocation">
                  Eco-Friendly Packing Boxes (3,800 searches/mo)
                </option>
                <option value="Zero-Downtime Commercial Office Moving Guide">
                  Zero-Downtime Commercial Moves (1,450 searches/mo)
                </option>
                <option value="Moving in Auckland: Suburb Guide">
                  Auckland Suburb Relocation Guide (6,200 searches/mo)
                </option>
              </select>
            </div>

            <button
              onClick={handleGenerateArticle}
              disabled={isGeneratingArticle}
              className="w-full py-2.5 rounded-lg bg-slate-900 hover:bg-slate-800 text-white font-medium text-xs transition-all shadow-xs flex items-center justify-center gap-2 cursor-pointer disabled:opacity-50"
            >
              {isGeneratingArticle ? (
                <RefreshCw className="w-3.5 h-3.5 animate-spin" />
              ) : (
                <Sparkles className="w-3.5 h-3.5 stroke-[2.2]" />
              )}
              <span>{isGeneratingArticle ? 'Writing...' : 'Generate Full Article'}</span>
            </button>
          </div>

          <div className="lg:col-span-8 clean-card p-6 space-y-4">
            {generatedArticle ? (
              <div className="space-y-4">
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pb-3 border-b border-slate-200">
                  <div>
                    <h3 className="text-base font-bold text-slate-900 leading-tight">
                      {generatedArticle.title}
                    </h3>
                    <div className="text-xs text-slate-500 font-mono mt-1">
                      {generatedArticle.wordCount} words · {generatedArticle.projectedTraffic}
                    </div>
                  </div>

                  <button
                    onClick={() => {
                      setWebhookDeployed(true)
                      confetti({ particleCount: 35 })
                    }}
                    className={`px-3.5 py-1.5 rounded-lg text-xs font-medium flex items-center gap-1.5 transition-all cursor-pointer ${
                      webhookDeployed
                        ? 'bg-emerald-50 border border-emerald-200 text-emerald-800'
                        : 'bg-white hover:bg-slate-50 text-slate-700 border border-slate-200'
                    }`}
                  >
                    {webhookDeployed ? <Check className="w-3.5 h-3.5 text-emerald-600" /> : <Send className="w-3.5 h-3.5" />}
                    <span>{webhookDeployed ? 'Synced to Site' : 'Deploy via Webhook'}</span>
                  </button>
                </div>

                <div className="p-4 rounded-lg bg-slate-50 border border-slate-200 max-h-80 overflow-y-auto text-xs text-slate-700 leading-relaxed font-sans whitespace-pre-wrap">
                  {generatedArticle.content}
                </div>
              </div>
            ) : null}
          </div>
        </div>
      )}

      {/* TAB 3: Keywords Table */}
      {activeTab === 'keywords' && (
        <div className="clean-card overflow-hidden">
          <div className="p-5 border-b border-slate-200 flex justify-between items-center">
            <div>
              <h3 className="text-sm font-bold text-slate-900">Tracked Search Queries</h3>
              <p className="text-xs text-slate-500">Queries with high customer intent for your niche.</p>
            </div>
          </div>

          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead className="bg-slate-50 text-slate-600 uppercase font-mono text-[10px] border-b border-slate-200">
                <tr>
                  <th className="py-3 px-5 font-semibold">Keyword</th>
                  <th className="py-3 px-5 font-semibold">Intent</th>
                  <th className="py-3 px-5 font-semibold">Volume</th>
                  <th className="py-3 px-5 font-semibold">Est. CPC</th>
                  <th className="py-3 px-5 font-semibold">Current Rank</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 text-slate-700">
                {keywords.map((kw, i) => (
                  <tr key={i} className="hover:bg-slate-50/80 transition-colors">
                    <td className="py-3 px-5 font-medium text-slate-900">{kw.keyword}</td>
                    <td className="py-3 px-5">
                      <span className="text-[10px] px-2 py-0.5 rounded bg-slate-100 text-slate-700 font-medium border border-slate-200">
                        {kw.intent}
                      </span>
                    </td>
                    <td className="py-3 px-5 font-mono text-slate-600">{kw.volume}</td>
                    <td className="py-3 px-5 font-mono text-slate-600">{kw.cpc}</td>
                    <td className="py-3 px-5 font-mono text-slate-900 font-bold">
                      {typeof kw.currentRank === 'number' ? `#${kw.currentRank}` : kw.currentRank}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* Snippet Modal */}
      {selectedSnippetIssue && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/40 backdrop-blur-xs p-4">
          <div className="w-full max-w-lg rounded-xl bg-white border border-slate-200 p-6 shadow-2xl space-y-4">
            <div className="flex items-center justify-between pb-3 border-b border-slate-200">
              <h3 className="text-sm font-bold text-slate-900">Header Code Snippet</h3>
              <button
                onClick={() => setSelectedSnippetIssue(null)}
                className="text-slate-400 hover:text-slate-600 cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <pre className="text-xs font-mono text-slate-800 p-3 rounded-lg bg-slate-100 border border-slate-200 overflow-x-auto whitespace-pre-wrap">
              {selectedSnippetIssue.snippetCode}
            </pre>

            <div className="flex justify-between items-center pt-2">
              <button
                onClick={() => handleCopyCode(selectedSnippetIssue.snippetCode || '')}
                className="px-3.5 py-2 rounded-lg bg-slate-900 hover:bg-slate-800 text-white font-medium text-xs transition-all flex items-center gap-1.5 cursor-pointer shadow-xs"
              >
                {copiedCode ? <Check className="w-3.5 h-3.5" /> : <Copy className="w-3.5 h-3.5" />}
                <span>{copiedCode ? 'Copied!' : 'Copy Snippet'}</span>
              </button>
              <button
                onClick={() => {
                  handleAutoFix(selectedSnippetIssue)
                  setSelectedSnippetIssue(null)
                }}
                className="px-3.5 py-2 rounded-lg bg-white hover:bg-slate-50 text-slate-700 text-xs font-medium cursor-pointer border border-slate-200"
              >
                Mark as Fixed
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  )
}
