import React, { useState } from 'react'
import {
  Sparkles,
  Copy,
  Play,
  Check,
  CheckCircle2,
} from 'lucide-react'
import confetti from 'canvas-confetti'
import { BusinessProfile } from '../data/mockData'
import { BRAND } from '../config/brand'

interface DeveloperApiViewProps {
  currentProfile: BusinessProfile
}

export const DeveloperApiView: React.FC<DeveloperApiViewProps> = ({ currentProfile }) => {
  const [apiKey] = useState('gp_live_8f9104b2819cd7e21a8')
  const [copiedKey, setCopiedKey] = useState(false)
  const [activeEndpoint, setActiveEndpoint] = useState<'booking' | 'form' | 'rental' | 'seo'>('booking')
  const [codeLang, setCodeLang] = useState<'js' | 'curl' | 'python'>('js')
  const [isRunningRequest, setIsRunningRequest] = useState(false)
  const [responseJson, setResponseJson] = useState<string | null>(null)

  const endpoints = {
    booking: {
      method: 'POST',
      path: '/api/v1/bookings/create',
      description: 'Creates a confirmed client appointment and syncs to calendar & lead inbox.',
      body: {
        service_id: 'srv_balayage_90',
        client_name: 'Jessica Taylor',
        client_phone: '+1 415 889 2011',
        start_time: '2026-10-15T11:00:00Z',
      },
      sampleResponse: {
        status: 'success',
        booking_id: 'bk_91042',
        appointment: {
          client: 'Jessica Taylor',
          service: 'Signature Balayage & Blowdry',
          staff: 'Sarah Jenkins',
          start_time: '2026-10-15T11:00:00Z',
          status: 'confirmed',
        },
        unified_inbox_synced: true,
      },
    },
    form: {
      method: 'POST',
      path: '/api/v1/forms/submit',
      description: 'Ingests structured customer quote / intake requests from external websites.',
      body: {
        form_id: `gp_${currentProfile.id}`,
        customer_name: 'Cameron Bell',
        customer_email: 'cameron.bell@gmail.com',
        move_size: '3-Bed House',
        estimated_quote_nzd: 1150,
      },
      sampleResponse: {
        status: 'received',
        submission_id: 'sub_8912',
        auto_quote_calculated: '$1,150 NZD',
        routing: 'forwarded_to_unified_inbox',
      },
    },
    rental: {
      method: 'GET',
      path: '/api/v1/rentals/availability',
      description: 'Checks live availability and daily pricing rules for fleet & property inventory.',
      body: {
        asset_id: 'porsche_911_gt3',
        check_in: '2026-10-20',
        check_out: '2026-10-23',
      },
      sampleResponse: {
        status: 'available',
        asset: '2024 Porsche 911 GT3 RS',
        rate_per_day_nzd: 1200,
        total_estimated: '$3,600 NZD',
        instant_reserve_enabled: true,
      },
    },
    seo: {
      method: 'POST',
      path: '/api/v1/seo/audit',
      description: 'Performs on-demand AI Core Web Vitals & keyword gap scan for any URL.',
      body: {
        url: currentProfile.website,
        mode: 'comprehensive_deep_crawl',
      },
      sampleResponse: {
        status: 'audit_completed',
        health_score: 84,
        critical_issues: 1,
        content_gap_opportunities: 4,
        meta_snippet_available: true,
      },
    },
  }

  const currentEndpointInfo = endpoints[activeEndpoint]

  const handleCopyKey = () => {
    navigator.clipboard.writeText(apiKey)
    setCopiedKey(true)
    setTimeout(() => setCopiedKey(false), 2000)
  }

  const handleSendTestRequest = () => {
    setIsRunningRequest(true)
    setResponseJson(null)
    setTimeout(() => {
      setIsRunningRequest(false)
      setResponseJson(JSON.stringify(currentEndpointInfo.sampleResponse, null, 2))
      confetti({ particleCount: 45, spread: 60 })
    }, 600)
  }

  const getCodeSnippet = () => {
    const ep = currentEndpointInfo
    if (codeLang === 'curl') {
      return `curl -X ${ep.method} "https://api.${BRAND.domain}${ep.path}" \\
  -H "Authorization: Bearer ${apiKey}" \\
  -H "Content-Type: application/json" \\
  -d '${JSON.stringify(ep.body)}'`
    } else if (codeLang === 'js') {
      return `const response = await fetch("https://api.${BRAND.domain}${ep.path}", {
  method: "${ep.method}",
  headers: {
    "Authorization": "Bearer ${apiKey}",
    "Content-Type": "application/json"
  },
  body: JSON.stringify(${JSON.stringify(ep.body, null, 2)})
});

const data = await response.json();
console.log(data);`
    } else {
      return `import requests

url = "https://api.${BRAND.domain}${ep.path}"
headers = {"Authorization": "Bearer ${apiKey}"}
response = requests.${ep.method.toLowerCase()}(url, json=${JSON.stringify(ep.body)}, headers=headers)
print(response.json())`
    }
  }

  return (
    <div className="space-y-6 max-w-6xl mx-auto py-2">
      {/* Header Banner */}
      <div className="clean-card p-6 sm:p-8 space-y-5 bg-white">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div className="space-y-1.5">
            <div className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-md bg-slate-100 border border-slate-200 text-slate-700 text-xs font-semibold">
              <Sparkles className="w-3.5 h-3.5 text-blue-600" />
              <span>DEVELOPER API &amp; HEADLESS INTEGRATION</span>
            </div>
            <h2 className="text-xl sm:text-2xl font-bold text-slate-900 tracking-tight">
              Headless Engine API &amp; Webhooks
            </h2>
            <p className="text-xs sm:text-sm text-slate-600 leading-relaxed max-w-2xl">
              Connect external web frontends into {BRAND.name}&apos;s business logic, booking scheduler, and form intakes via standard REST APIs.
            </p>
          </div>

          <div className="p-3 rounded-lg bg-slate-50 border border-slate-200 flex items-center gap-3 shrink-0">
            <div>
              <div className="text-[10px] text-slate-500 uppercase font-mono">Live API Token</div>
              <div className="text-xs font-mono text-slate-900 font-bold">{apiKey}</div>
            </div>
            <button
              onClick={handleCopyKey}
              className="p-1.5 rounded-md bg-white hover:bg-slate-100 text-slate-700 border border-slate-200 cursor-pointer"
            >
              {copiedKey ? <Check className="w-3.5 h-3.5 text-emerald-600" /> : <Copy className="w-3.5 h-3.5" />}
            </button>
          </div>
        </div>
      </div>

      {/* Playground Layout */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
        {/* Endpoints Nav (4 cols) */}
        <div className="lg:col-span-4 clean-card p-6 space-y-3">
          <div className="text-xs font-bold text-slate-900 uppercase tracking-wider pb-2 border-b border-slate-200">
            API Endpoints (Docs § 7)
          </div>

          <div className="space-y-1.5">
            {(
              [
                { id: 'booking', label: 'Booking System API', path: '/bookings/create', method: 'POST' },
                { id: 'form', label: 'Quote Ingestion API', path: '/forms/submit', method: 'POST' },
                { id: 'rental', label: 'Rentals Availability', path: '/rentals/availability', method: 'GET' },
                { id: 'seo', label: 'On-Demand SEO Audit', path: '/seo/audit', method: 'POST' },
              ] as const
            ).map((ep) => (
              <button
                key={ep.id}
                onClick={() => {
                  setActiveEndpoint(ep.id)
                  setResponseJson(null)
                }}
                className={`w-full text-left p-3 rounded-lg transition-all cursor-pointer flex items-center justify-between text-xs ${
                  activeEndpoint === ep.id
                    ? 'bg-slate-900 text-white shadow-xs'
                    : 'text-slate-700 hover:bg-slate-100'
                }`}
              >
                <div>
                  <div className={`font-medium ${activeEndpoint === ep.id ? 'text-white' : 'text-slate-900'}`}>{ep.label}</div>
                  <div className={`text-[11px] font-mono mt-0.5 ${activeEndpoint === ep.id ? 'text-slate-300' : 'text-slate-500'}`}>{ep.path}</div>
                </div>
                <span className={`text-[9px] font-mono px-1.5 py-0.5 rounded font-semibold ${
                  activeEndpoint === ep.id
                    ? 'bg-slate-800 text-white'
                    : 'bg-slate-100 text-slate-700 border border-slate-200'
                }`}>
                  {ep.method}
                </span>
              </button>
            ))}
          </div>
        </div>

        {/* Code & Runner (8 cols) */}
        <div className="lg:col-span-8 clean-card p-6 space-y-4">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pb-3 border-b border-slate-200">
            <div>
              <div className="text-xs font-mono font-bold text-slate-900">
                https://api.{BRAND.domain}{currentEndpointInfo.path}
              </div>
              <p className="text-xs text-slate-500 mt-0.5">{currentEndpointInfo.description}</p>
            </div>

            <div className="flex items-center gap-1 bg-slate-100 p-1 rounded-md border border-slate-200">
              {(['js', 'curl', 'python'] as const).map((lang) => (
                <button
                  key={lang}
                  onClick={() => setCodeLang(lang)}
                  className={`px-2.5 py-1 text-xs font-mono rounded transition-all cursor-pointer uppercase ${
                    codeLang === lang
                      ? 'bg-white text-slate-900 font-bold shadow-2xs'
                      : 'text-slate-600 hover:text-slate-900'
                  }`}
                >
                  {lang}
                </button>
              ))}
            </div>
          </div>

          <pre className="text-xs font-mono text-slate-100 p-4 rounded-lg bg-slate-900 border border-slate-800 overflow-x-auto leading-relaxed">
            {getCodeSnippet()}
          </pre>

          <div className="flex justify-between items-center pt-1">
            <span className="text-xs text-slate-500">Test live request to API gateway:</span>
            <button
              onClick={handleSendTestRequest}
              disabled={isRunningRequest}
              className="px-4 py-2 rounded-lg bg-slate-900 hover:bg-slate-800 text-white font-medium text-xs transition-all shadow-xs flex items-center gap-1.5 cursor-pointer disabled:opacity-50"
            >
              <Play className="w-3.5 h-3.5 fill-white" />
              <span>{isRunningRequest ? 'Sending...' : 'Send Test Request'}</span>
            </button>
          </div>

          {responseJson && (
            <div className="p-3.5 rounded-lg bg-slate-50 border border-slate-200 space-y-1.5 animate-in fade-in">
              <div className="text-xs font-mono text-emerald-800 font-bold flex items-center gap-1.5">
                <CheckCircle2 className="w-3.5 h-3.5 text-emerald-600" />
                200 OK (Response Received)
              </div>
              <pre className="text-xs font-mono text-slate-800 p-2 overflow-x-auto">
                {responseJson}
              </pre>
            </div>
          )}
        </div>
      </div>
    </div>
  )
}
