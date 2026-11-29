import React from 'react'
import {
  TrendingUp,
  DollarSign,
  Search,
  MessageSquare,
  Sparkles,
  Bot,
  ArrowUpRight,
  ShieldCheck,
  CheckCircle2,
  CalendarDays,
  FileText,
  Car,
  Activity,
} from 'lucide-react'
import {
  BusinessProfile,
  MetaAdCampaign,
  UnifiedLeadConversation,
  SeoIssue,
} from '../data/mockData'
import { NavTabId } from './Sidebar'

interface DashboardOverviewProps {
  currentProfile: BusinessProfile
  ads: MetaAdCampaign[]
  leads: UnifiedLeadConversation[]
  seoIssues: SeoIssue[]
  onNavigate: (tab: NavTabId) => void
  onRunAudit: () => void
  onAutoFixSeo: () => void
}

export const DashboardOverview: React.FC<DashboardOverviewProps> = ({
  currentProfile,
  ads,
  leads,
  seoIssues,
  onNavigate,
  onRunAudit,
}) => {
  const totalSpend = ads.reduce((acc, a) => acc + a.totalSpent, 0)
  const totalRevenue = ads.reduce((acc, a) => acc + a.revenue, 0)
  const averageRoas = totalSpend > 0 ? (totalRevenue / totalSpend).toFixed(2) : '4.60'
  const unreadLeadsCount = leads.filter((l) => l.unread || l.status === 'Needs Reply').length
  const fixedSeoCount = seoIssues.filter((i) => i.fixed).length

  return (
    <div className="space-y-6 max-w-6xl mx-auto py-2">
      {/* Executive Clean Hero Banner */}
      <div className="clean-card p-8 sm:p-9 relative overflow-hidden bg-white">
        <div className="relative z-10 flex flex-col md:flex-row md:items-center justify-between gap-6">
          <div className="space-y-2.5 max-w-2xl">
            <div className="inline-flex items-center gap-2 px-2.5 py-1 rounded-md bg-slate-100 border border-slate-200 text-slate-700 text-xs font-semibold">
              <Sparkles className="w-3.5 h-3.5 text-blue-600" />
              <span>MARKETING OPERATIONS · AUTOPILOT ACTIVE</span>
            </div>
            <h1 className="text-2xl sm:text-3xl font-bold text-slate-900 tracking-tight">
              {currentProfile.name}
            </h1>
            <p className="text-sm text-slate-600 leading-relaxed">
              Monitoring Google organic indexing, pacing Meta campaign budget at{' '}
              <strong className="text-slate-900 font-semibold">{averageRoas}x blended ROAS</strong>, and responding to customer leads across WhatsApp, Instagram, and web forms.
            </p>
          </div>

          <div className="flex flex-wrap sm:flex-nowrap gap-2.5 shrink-0">
            <button
              onClick={onRunAudit}
              className="px-4 py-2.5 rounded-lg bg-slate-900 hover:bg-slate-800 text-white font-medium text-xs transition-all shadow-xs flex items-center gap-2 cursor-pointer"
            >
              <Search className="w-3.5 h-3.5 stroke-[2.2]" />
              <span>Run SEO Audit</span>
            </button>
            <button
              onClick={() => onNavigate('ads')}
              className="px-4 py-2.5 rounded-lg bg-white hover:bg-slate-50 border border-slate-200 text-slate-700 font-medium text-xs transition-all flex items-center gap-2 cursor-pointer"
            >
              <TrendingUp className="w-3.5 h-3.5 text-slate-600" />
              <span>Manage Ads</span>
            </button>
          </div>
        </div>
      </div>

      {/* 4 Clean Metric Cards */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        <div className="clean-card p-5">
          <div className="flex items-center justify-between text-xs text-slate-500 mb-2 font-medium">
            <span>Attributed Revenue</span>
            <div className="p-1.5 rounded-md bg-slate-100 text-slate-700">
              <DollarSign className="w-4 h-4" />
            </div>
          </div>
          <div className="text-2xl font-bold text-slate-900 tracking-tight font-mono">
            ${totalRevenue.toLocaleString()}
          </div>
          <div className="mt-2 text-xs text-emerald-700 font-medium flex items-center gap-1">
            <ArrowUpRight className="w-3.5 h-3.5" />
            <span>+28.4% month-over-month</span>
          </div>
        </div>

        <div className="clean-card p-5">
          <div className="flex items-center justify-between text-xs text-slate-500 mb-2 font-medium">
            <span>Blended Meta ROAS</span>
            <div className="p-1.5 rounded-md bg-slate-100 text-slate-700">
              <TrendingUp className="w-4 h-4" />
            </div>
          </div>
          <div className="text-2xl font-bold text-slate-900 tracking-tight font-mono">
            {averageRoas}x
          </div>
          <div className="mt-2 text-xs text-blue-700 font-medium flex items-center gap-1">
            <CheckCircle2 className="w-3.5 h-3.5" />
            <span>Top Ad hitting 5.6x</span>
          </div>
        </div>

        <div className="clean-card p-5">
          <div className="flex items-center justify-between text-xs text-slate-500 mb-2 font-medium">
            <span>SEO Health Score</span>
            <div className="p-1.5 rounded-md bg-slate-100 text-slate-700">
              <Search className="w-4 h-4" />
            </div>
          </div>
          <div className="text-2xl font-bold text-slate-900 tracking-tight font-mono">
            84<span className="text-sm font-normal text-slate-500">/100</span>
          </div>
          <div className="mt-2 text-xs text-slate-600 font-medium">
            {fixedSeoCount} of {seoIssues.length} recommendations resolved
          </div>
        </div>

        <div className="clean-card p-5">
          <div className="flex items-center justify-between text-xs text-slate-500 mb-2 font-medium">
            <span>Active Inquiries</span>
            <div className="p-1.5 rounded-md bg-slate-100 text-slate-700">
              <MessageSquare className="w-4 h-4" />
            </div>
          </div>
          <div className="text-2xl font-bold text-slate-900 tracking-tight font-mono">
            {leads.length}
          </div>
          <div className="mt-2 text-xs text-amber-700 font-medium">
            {unreadLeadsCount} conversation{unreadLeadsCount === 1 ? '' : 's'} require review
          </div>
        </div>
      </div>

      {/* The 3 Core Growth Pillars */}
      <div className="space-y-3">
        <div>
          <h2 className="text-base font-bold text-slate-900 tracking-tight">
            The Core Growth Engine
          </h2>
          <p className="text-xs text-slate-500">
            Three core marketing systems powering search visibility, customer acquisition, and lead conversions.
          </p>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
          {/* Pillar 1: SEO Intelligence */}
          <div className="clean-card p-6 flex flex-col justify-between">
            <div className="space-y-3">
              <div className="flex items-center justify-between">
                <span className="px-2 py-0.5 rounded text-[11px] font-semibold font-mono bg-slate-100 text-slate-700 border border-slate-200">
                  PILLAR 1
                </span>
                <span className="text-xs text-slate-500 font-mono">Score: 84%</span>
              </div>
              <div>
                <h3 className="text-base font-bold text-slate-900">SEO Intelligence</h3>
                <p className="text-xs text-slate-500 leading-relaxed mt-1">
                  Automated site crawling, keyword opportunity mapping, and AI article publishing.
                </p>
              </div>

              <div className="py-2.5 border-t border-slate-100 space-y-1.5 text-xs text-slate-600">
                <div className="flex justify-between">
                  <span>Technical Health:</span>
                  <span className="text-emerald-700 font-semibold">88% (Good LCP)</span>
                </div>
                <div className="flex justify-between">
                  <span>Target Keywords:</span>
                  <span className="text-slate-900 font-medium">5 High-ROI Queries</span>
                </div>
              </div>
            </div>

            <button
              onClick={() => onNavigate('seo')}
              className="mt-5 w-full py-2 rounded-lg bg-slate-100 hover:bg-slate-200 text-slate-800 font-medium text-xs transition-all flex items-center justify-center gap-1.5 cursor-pointer"
            >
              <span>Explore SEO Intelligence</span>
              <ArrowUpRight className="w-3.5 h-3.5" />
            </button>
          </div>

          {/* Pillar 2: Meta Ads */}
          <div className="clean-card p-6 flex flex-col justify-between">
            <div className="space-y-3">
              <div className="flex items-center justify-between">
                <span className="px-2 py-0.5 rounded text-[11px] font-semibold font-mono bg-slate-100 text-slate-700 border border-slate-200">
                  PILLAR 2
                </span>
                <span className="text-xs text-slate-500 font-mono">{ads.length} Live Ads</span>
              </div>
              <div>
                <h3 className="text-base font-bold text-slate-900">Meta Ads Manager</h3>
                <p className="text-xs text-slate-500 leading-relaxed mt-1">
                  Pre-flight creative scoring, audience targeting, and automated 24/7 budget reallocation.
                </p>
              </div>

              <div className="py-2.5 border-t border-slate-100 space-y-1.5 text-xs text-slate-600">
                <div className="flex justify-between">
                  <span>Blended ROAS:</span>
                  <span className="text-slate-900 font-bold font-mono">{averageRoas}x</span>
                </div>
                <div className="flex justify-between">
                  <span>Budget Pacing:</span>
                  <span className="text-emerald-700 font-medium">Auto-scaling Winner</span>
                </div>
              </div>
            </div>

            <button
              onClick={() => onNavigate('ads')}
              className="mt-5 w-full py-2 rounded-lg bg-slate-100 hover:bg-slate-200 text-slate-800 font-medium text-xs transition-all flex items-center justify-center gap-1.5 cursor-pointer"
            >
              <span>Manage Meta Campaigns</span>
              <ArrowUpRight className="w-3.5 h-3.5" />
            </button>
          </div>

          {/* Pillar 3: Unified Leads */}
          <div className="clean-card p-6 flex flex-col justify-between">
            <div className="space-y-3">
              <div className="flex items-center justify-between">
                <span className="px-2 py-0.5 rounded text-[11px] font-semibold font-mono bg-slate-100 text-slate-700 border border-slate-200">
                  PILLAR 3
                </span>
                <span className="text-xs text-slate-500 font-mono">WhatsApp · IG · Web</span>
              </div>
              <div>
                <h3 className="text-base font-bold text-slate-900">Unified Leads Inbox</h3>
                <p className="text-xs text-slate-500 leading-relaxed mt-1">
                  Consolidated messaging inbox across channels with AI instant draft qualification.
                </p>
              </div>

              <div className="py-2.5 border-t border-slate-100 space-y-1.5 text-xs text-slate-600">
                <div className="flex justify-between">
                  <span>Response Latency:</span>
                  <span className="text-emerald-700 font-medium">&lt; 45 seconds</span>
                </div>
                <div className="flex justify-between">
                  <span>Pipeline Value:</span>
                  <span className="text-slate-900 font-medium font-mono">$6,070 NZD</span>
                </div>
              </div>
            </div>

            <button
              onClick={() => onNavigate('leads')}
              className="mt-5 w-full py-2 rounded-lg bg-slate-100 hover:bg-slate-200 text-slate-800 font-medium text-xs transition-all flex items-center justify-center gap-1.5 cursor-pointer"
            >
              <span>Open Unified Inbox</span>
              <ArrowUpRight className="w-3.5 h-3.5" />
            </button>
          </div>
        </div>
      </div>

      {/* Operational Modules & Autonomous Activity */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-4">
        {/* Operational Modules */}
        <div className="lg:col-span-2 clean-card p-6 space-y-4">
          <div className="flex items-center justify-between pb-3 border-b border-slate-100">
            <div>
              <h3 className="text-sm font-bold text-slate-900 tracking-normal">
                Configured Business Modules
              </h3>
              <p className="text-xs text-slate-500 mt-0.5">
                Active operational modules for {currentProfile.name}. Inquiries feed directly into the inbox.
              </p>
            </div>
            <button
              onClick={() => onNavigate('modules')}
              className="text-xs text-blue-600 hover:text-blue-700 hover:underline cursor-pointer font-medium"
            >
              Configure Modules
            </button>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
            <div
              onClick={() => onNavigate('bookings')}
              className={`p-4 rounded-xl border transition-all cursor-pointer ${
                currentProfile.activeModules.bookings
                  ? 'bg-slate-50/70 border-slate-300 hover:border-slate-400'
                  : 'bg-white border-slate-200 opacity-60'
              }`}
            >
              <CalendarDays className="w-5 h-5 text-slate-700 mb-2" />
              <div className="text-sm font-semibold text-slate-900">Bookings</div>
              <p className="text-xs text-slate-500 mt-1">Salons, barbers, clinics</p>
              <div className="mt-3 text-[10px] font-mono font-bold text-slate-700">
                {currentProfile.activeModules.bookings ? 'ENABLED' : 'OFF'}
              </div>
            </div>

            <div
              onClick={() => onNavigate('forms')}
              className={`p-4 rounded-xl border transition-all cursor-pointer ${
                currentProfile.activeModules.forms
                  ? 'bg-slate-50/70 border-slate-300 hover:border-slate-400'
                  : 'bg-white border-slate-200 opacity-60'
              }`}
            >
              <FileText className="w-5 h-5 text-slate-700 mb-2" />
              <div className="text-sm font-semibold text-slate-900">Forms &amp; Quotes</div>
              <p className="text-xs text-slate-500 mt-1">Movers, quotes, intakes</p>
              <div className="mt-3 text-[10px] font-mono font-bold text-slate-700">
                {currentProfile.activeModules.forms ? 'ENABLED' : 'OFF'}
              </div>
            </div>

            <div
              onClick={() => onNavigate('rentals')}
              className={`p-4 rounded-xl border transition-all cursor-pointer ${
                currentProfile.activeModules.rentals
                  ? 'bg-slate-50/70 border-slate-300 hover:border-slate-400'
                  : 'bg-white border-slate-200 opacity-60'
              }`}
            >
              <Car className="w-5 h-5 text-slate-700 mb-2" />
              <div className="text-sm font-semibold text-slate-900">Rental Fleet</div>
              <p className="text-xs text-slate-500 mt-1">Cars, villas, units</p>
              <div className="mt-3 text-[10px] font-mono font-bold text-slate-700">
                {currentProfile.activeModules.rentals ? 'ENABLED' : 'OFF'}
              </div>
            </div>
          </div>
        </div>

        {/* Live Autonomous Feed */}
        <div className="clean-card p-6 flex flex-col justify-between space-y-4">
          <div className="space-y-3">
            <div className="flex items-center justify-between pb-3 border-b border-slate-100">
              <div className="flex items-center gap-2">
                <Bot className="w-4 h-4 text-slate-700" />
                <h3 className="text-xs font-bold text-slate-900 uppercase tracking-wider">
                  Live Autonomous Decisions
                </h3>
              </div>
              <span className="w-2 h-2 rounded-full bg-emerald-500" />
            </div>

            <div className="space-y-2.5">
              <div className="p-3 rounded-lg bg-slate-50 border border-slate-200 text-xs">
                <div className="text-emerald-800 font-semibold mb-0.5 flex items-center gap-1.5">
                  <Activity className="w-3.5 h-3.5 text-emerald-600" />
                  <span>Ad Budget Scaled</span>
                </div>
                <p className="text-slate-600 leading-normal text-[11px]">
                  Boosted daily budget +25% on Weekend Stress-Free Reel after achieving 5.6x ROAS.
                </p>
              </div>

              <div className="p-3 rounded-lg bg-slate-50 border border-slate-200 text-xs">
                <div className="text-blue-800 font-semibold mb-0.5 flex items-center gap-1.5">
                  <MessageSquare className="w-3.5 h-3.5 text-blue-600" />
                  <span>Lead Auto-Qualified</span>
                </div>
                <p className="text-slate-600 leading-normal text-[11px]">
                  WhatsApp customer requested corporate moving rates; AI dispatched intake quote link.
                </p>
              </div>
            </div>
          </div>

          <div className="pt-3 border-t border-slate-100 text-center">
            <span className="text-[11px] text-slate-500 flex items-center justify-center gap-1.5">
              <ShieldCheck className="w-3.5 h-3.5 text-emerald-600" />
              Automated rules active with zero manual intervention
            </span>
          </div>
        </div>
      </div>
    </div>
  )
}
