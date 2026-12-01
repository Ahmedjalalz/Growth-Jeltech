import React, { useState } from 'react'
import {
  Sparkles,
  TrendingUp,
  Pause,
  Copy,
  Plus,
  RefreshCw,
  Activity,
  Cpu,
  ArrowRight,
} from 'lucide-react'
import confetti from 'canvas-confetti'
import { MetaAdCampaign, BusinessProfile } from '../data/mockData'

interface SmartAdsManagerProps {
  currentProfile: BusinessProfile
  ads: MetaAdCampaign[]
  onUpdateAds: (ads: MetaAdCampaign[]) => void
}

export const SmartAdsManager: React.FC<SmartAdsManagerProps> = ({
  ads,
  onUpdateAds,
}) => {
  const [activeTab, setActiveTab] = useState<'matrix' | 'scoring' | 'new-campaign'>('matrix')

  // Creative scoring state
  const [sampleHeadline, setSampleHeadline] = useState(
    'Moving this weekend? Relax. We pack, lift & deliver in 3 hours flat.'
  )
  const [creativeType, setCreativeType] = useState<'reel' | 'image' | 'carousel'>('reel')
  const [hookScore, setHookScore] = useState(8.8)
  const [visualScore, setVisualScore] = useState(9.1)
  const [clarityScore, setClarityScore] = useState(8.5)
  const [isScoring, setIsScoring] = useState(false)
  const [suggestedRewrite, setSuggestedRewrite] = useState(
    'Stop carrying heavy couches down narrow stairs. Watch Paul Movers clear a 2-bedroom home in under 90 minutes.'
  )

  // New campaign modal state
  const [newCampaignName, setNewCampaignName] = useState('Weekend Prime Moves - AI Retargeting')
  const [newObjective, setNewObjective] = useState<'Sales' | 'Lead Generation' | 'Inquiries'>('Sales')
  const [newBudget, setNewBudget] = useState(35)
  const [isLaunching, setIsLaunching] = useState(false)

  const handleSimulateAutoScale = (adId: string) => {
    const updated = ads.map((ad) => {
      if (ad.id === adId) {
        const newBudget = Math.round(ad.dailyBudget * 1.25)
        return {
          ...ad,
          dailyBudget: newBudget,
          status: 'BOOSTED_BY_AI' as const,
          aiActionNote: `Auto-Optimized: ROAS exceeded 5.0x threshold. Budget automatically increased by +25% to $${newBudget}/day.`,
        }
      }
      return ad
    })
    onUpdateAds(updated)
    confetti({ particleCount: 65, spread: 75 })
  }

  const handleSimulateAutoPause = (adId: string) => {
    const updated = ads.map((ad) => {
      if (ad.id === adId) {
        return {
          ...ad,
          status: 'PAUSED_LOW_ROAS' as const,
          aiActionNote: `Auto-Paused: ROAS fell below 1.5x minimum viability target. Spend redirected to top winner.`,
        }
      }
      return ad
    })
    onUpdateAds(updated)
  }

  const handleDuplicateWinner = (ad: MetaAdCampaign) => {
    const newAd: MetaAdCampaign = {
      ...ad,
      id: `ad-${Date.now().toString().slice(-3)}`,
      name: `${ad.name} [Variant B]`,
      dailyBudget: 25,
      totalSpent: 0,
      revenue: 0,
      roas: 0,
      salesCount: 0,
      status: 'LEARNING',
      aiActionNote: 'Variant created: Testing high-contrast text overlay on first 3 seconds.',
    }
    onUpdateAds([newAd, ...ads])
    confetti({ particleCount: 45, spread: 60 })
  }

  const handleScoreCreative = () => {
    setIsScoring(true)
    setTimeout(() => {
      setIsScoring(false)
      setHookScore(9.2)
      setVisualScore(9.4)
      setClarityScore(9.0)
      confetti({ particleCount: 50 })
    }, 800)
  }

  const handleApplyRewrite = () => {
    setSampleHeadline(suggestedRewrite)
    setHookScore(9.4)
    confetti({ particleCount: 45 })
  }

  const handleLaunchCampaign = (e: React.FormEvent) => {
    e.preventDefault()
    setIsLaunching(true)
    setTimeout(() => {
      const createdAd: MetaAdCampaign = {
        id: `ad-${Date.now().toString().slice(-3)}`,
        name: newCampaignName,
        channel: 'Instagram & Facebook',
        objective: newObjective,
        status: 'ACTIVE_OPTIMIZING',
        dailyBudget: newBudget,
        totalSpent: 0,
        revenue: 0,
        roas: 0,
        salesCount: 0,
        hookScore: 8.6,
        visualStoppingPower: 8.9,
        creativeType: 'Video Reel',
        creativePreview:
          'https://images.unsplash.com/photo-1580587771525-78b9dba3b914?w=600&auto=format&fit=crop&q=80',
        headline: sampleHeadline,
        aiActionNote: 'Live: Configured 25km geofenced lookalike audience & conversion pixel.',
      }
      onUpdateAds([createdAd, ...ads])
      setIsLaunching(false)
      setActiveTab('matrix')
      confetti({ particleCount: 70, spread: 80 })
    }, 1000)
  }

  const totalSpend = ads.reduce((acc, a) => acc + a.totalSpent, 0)
  const totalRevenue = ads.reduce((acc, a) => acc + a.revenue, 0)
  const blendedRoas = totalSpend > 0 ? (totalRevenue / totalSpend).toFixed(2) : '4.60'

  return (
    <div className="space-y-6 max-w-6xl mx-auto py-2">
      {/* Top Banner */}
      <div className="clean-card p-6 sm:p-8 space-y-5 bg-white">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div className="space-y-1.5">
            <div className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-md bg-slate-100 border border-slate-200 text-slate-700 text-xs font-semibold">
              <Sparkles className="w-3.5 h-3.5 text-blue-600" />
              <span>META ADS MANAGER</span>
            </div>
            <h2 className="text-xl sm:text-2xl font-bold text-slate-900 tracking-tight">
              Campaigns &amp; Automated Optimization
            </h2>
            <p className="text-xs sm:text-sm text-slate-600 leading-relaxed max-w-2xl">
              Evaluates creative hooks, provisions local target audiences, and dynamically reallocates budget to maximize return on ad spend.
            </p>
          </div>

          <div className="flex items-center gap-3">
            <div className="px-3.5 py-2 rounded-lg bg-slate-50 border border-slate-200 text-right">
              <div className="text-[10px] text-slate-500 uppercase font-mono">Blended ROAS</div>
              <div className="text-base font-bold text-slate-900 font-mono">{blendedRoas}x</div>
            </div>
            <button
              onClick={() => setActiveTab('new-campaign')}
              className="px-4 py-2.5 rounded-lg bg-slate-900 hover:bg-slate-800 text-white font-medium text-xs transition-all shadow-xs flex items-center gap-2 cursor-pointer"
            >
              <Plus className="w-3.5 h-3.5 stroke-[2.2]" />
              <span>New Campaign</span>
            </button>
          </div>
        </div>

        {/* Tab Selection */}
        <div className="flex border-b border-slate-200 gap-6 pt-1">
          <button
            onClick={() => setActiveTab('matrix')}
            className={`pb-2.5 text-xs font-semibold transition-all cursor-pointer relative ${
              activeTab === 'matrix' ? 'text-slate-900' : 'text-slate-500 hover:text-slate-800'
            }`}
          >
            Live Campaigns ({ads.length})
            {activeTab === 'matrix' && (
              <span className="absolute bottom-0 left-0 right-0 h-0.5 bg-slate-900 rounded-full" />
            )}
          </button>

          <button
            onClick={() => setActiveTab('scoring')}
            className={`pb-2.5 text-xs font-semibold transition-all cursor-pointer relative ${
              activeTab === 'scoring' ? 'text-slate-900' : 'text-slate-500 hover:text-slate-800'
            }`}
          >
            AI Creative Scoring
            {activeTab === 'scoring' && (
              <span className="absolute bottom-0 left-0 right-0 h-0.5 bg-slate-900 rounded-full" />
            )}
          </button>

          <button
            onClick={() => setActiveTab('new-campaign')}
            className={`pb-2.5 text-xs font-semibold transition-all cursor-pointer relative ${
              activeTab === 'new-campaign' ? 'text-slate-900' : 'text-slate-500 hover:text-slate-800'
            }`}
          >
            Campaign Wizard
            {activeTab === 'new-campaign' && (
              <span className="absolute bottom-0 left-0 right-0 h-0.5 bg-slate-900 rounded-full" />
            )}
          </button>
        </div>
      </div>

      {/* TAB 1: Live Campaigns */}
      {activeTab === 'matrix' && (
        <div className="space-y-4">
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            {ads.map((ad) => (
              <div
                key={ad.id}
                className={`clean-card p-5 sm:p-6 transition-all flex flex-col justify-between ${
                  ad.status === 'PAUSED_LOW_ROAS' ? 'bg-slate-50/70 opacity-80' : 'bg-white'
                }`}
              >
                <div className="space-y-3.5">
                  {/* Status Bar */}
                  <div className="flex items-center justify-between">
                    <span
                      className={`text-[11px] font-semibold px-2.5 py-0.5 rounded font-mono uppercase tracking-wider flex items-center gap-1.5 ${
                        ad.status === 'BOOSTED_BY_AI'
                          ? 'bg-emerald-50 text-emerald-800 border border-emerald-200'
                          : ad.status === 'PAUSED_LOW_ROAS'
                          ? 'bg-rose-50 text-rose-800 border border-rose-200'
                          : ad.status === 'ACTIVE_OPTIMIZING'
                          ? 'bg-blue-50 text-blue-800 border border-blue-200'
                          : 'bg-slate-100 text-slate-700 border border-slate-200'
                      }`}
                    >
                      {ad.status === 'BOOSTED_BY_AI' && (
                        <>
                          <TrendingUp className="w-3.5 h-3.5 text-emerald-600" />
                          <span>Boosted (+25%)</span>
                        </>
                      )}
                      {ad.status === 'PAUSED_LOW_ROAS' && (
                        <>
                          <Pause className="w-3.5 h-3.5 text-rose-600" />
                          <span>Paused (Low ROAS)</span>
                        </>
                      )}
                      {ad.status === 'ACTIVE_OPTIMIZING' && (
                        <>
                          <Activity className="w-3.5 h-3.5 text-blue-600" />
                          <span>Active &amp; Optimizing</span>
                        </>
                      )}
                      {ad.status === 'LEARNING' && (
                        <>
                          <Cpu className="w-3.5 h-3.5 text-slate-600" />
                          <span>AI Learning</span>
                        </>
                      )}
                    </span>

                    <span className="text-xs font-mono font-bold text-slate-900">
                      ${ad.dailyBudget}/day
                    </span>
                  </div>

                  <h3 className="text-base font-bold text-slate-900 leading-snug">{ad.name}</h3>

                  {/* Thumbnail & Copy */}
                  <div className="flex gap-3 p-3 rounded-lg bg-slate-50 border border-slate-200">
                    <img
                      src={ad.creativePreview}
                      alt={ad.name}
                      className="w-14 h-14 rounded-md object-cover shrink-0"
                    />
                    <div className="flex-1 min-w-0">
                      <div className="text-[10px] text-slate-500 uppercase font-mono">
                        {ad.creativeType} · Hook Score: <strong className="text-slate-900">{ad.hookScore}/10</strong>
                      </div>
                      <p className="text-xs text-slate-600 line-clamp-2 mt-0.5 italic">
                        &ldquo;{ad.headline}&rdquo;
                      </p>
                    </div>
                  </div>

                  {/* Key Metrics Row */}
                  <div className="grid grid-cols-3 gap-2 py-2.5 border-y border-slate-100 text-center">
                    <div>
                      <div className="text-[10px] text-slate-500">Total Spend</div>
                      <div className="text-xs font-bold text-slate-900 font-mono mt-0.5">${ad.totalSpent}</div>
                    </div>
                    <div>
                      <div className="text-[10px] text-slate-500">Revenue</div>
                      <div className="text-xs font-bold text-slate-900 font-mono mt-0.5">${ad.revenue}</div>
                    </div>
                    <div>
                      <div className="text-[10px] text-slate-500">ROAS</div>
                      <div
                        className={`text-sm font-bold font-mono mt-0.5 ${
                          ad.roas >= 4.0 ? 'text-emerald-700' : ad.roas >= 2.0 ? 'text-slate-900' : 'text-rose-700'
                        }`}
                      >
                        {ad.roas > 0 ? `${ad.roas}x` : '—'}
                      </div>
                    </div>
                  </div>

                  <p className="text-xs text-slate-500 leading-relaxed">
                    {ad.aiActionNote}
                  </p>
                </div>

                {/* Simulation Actions */}
                <div className="mt-4 pt-3 border-t border-slate-100 flex items-center justify-between gap-2">
                  <div className="flex items-center gap-2">
                    {ad.status !== 'BOOSTED_BY_AI' && ad.roas >= 3.0 && (
                      <button
                        onClick={() => handleSimulateAutoScale(ad.id)}
                        className="px-2.5 py-1.5 rounded-md bg-emerald-50 hover:bg-emerald-100 text-emerald-800 text-xs font-medium cursor-pointer transition-all border border-emerald-200 flex items-center gap-1.5"
                      >
                        <TrendingUp className="w-3.5 h-3.5 text-emerald-600" />
                        <span>Scale (+25%)</span>
                      </button>
                    )}

                    {ad.status !== 'PAUSED_LOW_ROAS' && (
                      <button
                        onClick={() => handleSimulateAutoPause(ad.id)}
                        className="px-2.5 py-1.5 rounded-md bg-slate-100 hover:bg-rose-50 text-slate-700 hover:text-rose-700 text-xs cursor-pointer transition-all border border-slate-200 flex items-center gap-1.5"
                      >
                        <Pause className="w-3.5 h-3.5" />
                        <span>Pause</span>
                      </button>
                    )}
                  </div>

                  <button
                    onClick={() => handleDuplicateWinner(ad)}
                    className="px-2.5 py-1.5 rounded-md bg-white hover:bg-slate-50 border border-slate-200 text-slate-700 text-xs font-medium cursor-pointer flex items-center gap-1.5 transition-all"
                  >
                    <Copy className="w-3.5 h-3.5 text-slate-500" />
                    <span>Duplicate</span>
                  </button>
                </div>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* TAB 2: Creative Scoring Studio */}
      {activeTab === 'scoring' && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
          <div className="lg:col-span-5 clean-card p-6 space-y-4">
            <h3 className="text-sm font-bold text-slate-900">Pre-Flight Creative Evaluator</h3>
            <p className="text-xs text-slate-500 leading-relaxed">
              Test creative retention probability before launching ad spend.
            </p>

            <div>
              <label className="text-xs font-medium text-slate-700 block mb-1.5">Format</label>
              <div className="grid grid-cols-3 gap-2">
                {(['reel', 'image', 'carousel'] as const).map((fmt) => (
                  <button
                    key={fmt}
                    onClick={() => setCreativeType(fmt)}
                    className={`py-1.5 text-xs font-medium rounded-lg border transition-all uppercase font-mono cursor-pointer ${
                      creativeType === fmt
                        ? 'bg-slate-900 border-slate-900 text-white'
                        : 'bg-slate-50 border-slate-200 text-slate-600 hover:bg-slate-100'
                    }`}
                  >
                    {fmt}
                  </button>
                ))}
              </div>
            </div>

            <div>
              <label className="text-xs font-medium text-slate-700 block mb-1.5">Headline Hook</label>
              <textarea
                value={sampleHeadline}
                onChange={(e) => setSampleHeadline(e.target.value)}
                rows={3}
                className="w-full p-2.5 rounded-lg bg-slate-50 border border-slate-300 text-xs text-slate-900 focus:outline-none focus:border-slate-900"
              />
            </div>

            <button
              onClick={handleScoreCreative}
              disabled={isScoring}
              className="w-full py-2.5 rounded-lg bg-slate-900 hover:bg-slate-800 text-white font-medium text-xs transition-all shadow-xs flex items-center justify-center gap-2 cursor-pointer disabled:opacity-50"
            >
              {isScoring ? (
                <RefreshCw className="w-3.5 h-3.5 animate-spin" />
              ) : (
                <Sparkles className="w-3.5 h-3.5 stroke-[2.2]" />
              )}
              <span>{isScoring ? 'Scoring...' : 'Score Creative with AI'}</span>
            </button>
          </div>

          <div className="lg:col-span-7 clean-card p-6 space-y-5">
            <div className="flex items-center justify-between pb-3 border-b border-slate-200">
              <div>
                <h3 className="text-sm font-bold text-slate-900">Creative Diagnostics</h3>
                <p className="text-xs text-slate-500">Benchmarked against high-performing regional ads.</p>
              </div>

              <div className="text-right">
                <div className="text-2xl font-bold text-slate-900 font-mono">
                  {((hookScore + visualScore + clarityScore) / 3).toFixed(1)}/10
                </div>
                <div className="text-[10px] text-slate-500 uppercase font-mono">Composite Score</div>
              </div>
            </div>

            <div className="space-y-3.5">
              <div>
                <div className="flex justify-between text-xs mb-1">
                  <span className="text-slate-600 font-medium">Hook Strength (First 3 Seconds)</span>
                  <span className="font-bold text-slate-900 font-mono">{hookScore}/10</span>
                </div>
                <div className="w-full h-1.5 rounded-full bg-slate-100 overflow-hidden">
                  <div className="h-full bg-slate-900" style={{ width: `${hookScore * 10}%` }} />
                </div>
              </div>

              <div>
                <div className="flex justify-between text-xs mb-1">
                  <span className="text-slate-600 font-medium">Visual Stopping Power</span>
                  <span className="font-bold text-slate-900 font-mono">{visualScore}/10</span>
                </div>
                <div className="w-full h-1.5 rounded-full bg-slate-100 overflow-hidden">
                  <div className="h-full bg-blue-600" style={{ width: `${visualScore * 10}%` }} />
                </div>
              </div>

              <div>
                <div className="flex justify-between text-xs mb-1">
                  <span className="text-slate-600 font-medium">Offer Clarity</span>
                  <span className="font-bold text-slate-900 font-mono">{clarityScore}/10</span>
                </div>
                <div className="w-full h-1.5 rounded-full bg-slate-100 overflow-hidden">
                  <div className="h-full bg-emerald-600" style={{ width: `${clarityScore * 10}%` }} />
                </div>
              </div>
            </div>

            {/* AI Pattern Interrupt Rewrite */}
            <div className="p-4 rounded-lg bg-slate-50 border border-slate-200 space-y-1.5">
              <div className="flex items-center justify-between text-xs">
                <span className="font-semibold text-slate-800 flex items-center gap-1.5">
                  <Sparkles className="w-3.5 h-3.5 text-blue-600" />
                  Suggested Pattern Interrupt:
                </span>
                <button
                  onClick={handleApplyRewrite}
                  className="text-blue-600 hover:text-blue-700 hover:underline font-semibold cursor-pointer flex items-center gap-1"
                >
                  <span>Apply Hook</span>
                  <ArrowRight className="w-3 h-3" />
                </button>
              </div>
              <p className="text-xs text-slate-700 italic leading-relaxed">
                &ldquo;{suggestedRewrite}&rdquo;
              </p>
            </div>
          </div>
        </div>
      )}

      {/* TAB 3: Campaign Wizard */}
      {activeTab === 'new-campaign' && (
        <form onSubmit={handleLaunchCampaign} className="max-w-xl mx-auto clean-card p-6 sm:p-8 space-y-5">
          <div className="border-b border-slate-200 pb-3">
            <h3 className="text-base font-bold text-slate-900">Create Automated Campaign</h3>
            <p className="text-xs text-slate-500 mt-0.5">Configures target audience and tracking pixel for customer conversions.</p>
          </div>

          <div className="space-y-4">
            <div>
              <label className="text-xs font-medium text-slate-700 block mb-1">Campaign Title</label>
              <input
                type="text"
                value={newCampaignName}
                onChange={(e) => setNewCampaignName(e.target.value)}
                className="w-full p-2.5 rounded-lg bg-slate-50 border border-slate-300 text-xs text-slate-900 focus:outline-none focus:border-slate-900"
              />
            </div>

            <div>
              <label className="text-xs font-medium text-slate-700 block mb-1">Goal</label>
              <div className="grid grid-cols-3 gap-2">
                {(['Sales', 'Lead Generation', 'Inquiries'] as const).map((obj) => (
                  <button
                    type="button"
                    key={obj}
                    onClick={() => setNewObjective(obj)}
                    className={`py-2 text-xs font-medium rounded-lg border transition-all cursor-pointer ${
                      newObjective === obj
                        ? 'bg-slate-900 border-slate-900 text-white'
                        : 'bg-slate-50 border-slate-200 text-slate-600 hover:bg-slate-100'
                    }`}
                  >
                    {obj}
                  </button>
                ))}
              </div>
            </div>

            <div>
              <div className="flex justify-between text-xs font-medium text-slate-700 mb-1">
                <span>Daily Budget</span>
                <span className="text-slate-900 font-mono font-bold">${newBudget} NZD / day</span>
              </div>
              <input
                type="range"
                min={10}
                max={150}
                step={5}
                value={newBudget}
                onChange={(e) => setNewBudget(Number(e.target.value))}
                className="w-full accent-slate-900 cursor-pointer"
              />
            </div>
          </div>

          <div className="pt-2">
            <button
              type="submit"
              disabled={isLaunching}
              className="w-full py-2.5 rounded-lg bg-slate-900 hover:bg-slate-800 text-white font-medium text-xs transition-all shadow-xs cursor-pointer disabled:opacity-50"
            >
              {isLaunching ? 'Deploying...' : 'Launch AI Campaign'}
            </button>
          </div>
        </form>
      )}
    </div>
  )
}
