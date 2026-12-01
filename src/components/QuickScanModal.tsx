import React, { useState } from 'react'
import {
  Sparkles,
  Search,
  CheckCircle2,
  RefreshCw,
  TrendingUp,
  MessageSquare,
  ShieldCheck,
  Zap,
  X,
} from 'lucide-react'
import confetti from 'canvas-confetti'
import { BusinessProfile } from '../data/mockData'

interface QuickScanModalProps {
  isOpen: boolean
  onClose: () => void
  currentProfile: BusinessProfile
  onScanCompleted: () => void
}

export const QuickScanModal: React.FC<QuickScanModalProps> = ({
  isOpen,
  onClose,
  currentProfile,
  onScanCompleted,
}) => {
  const [step, setStep] = useState<number>(0)
  const [isRunning, setIsRunning] = useState(false)
  const [isFinished, setIsFinished] = useState(false)

  if (!isOpen) return null

  const handleStartScan = () => {
    setIsRunning(true)
    setStep(1)

    setTimeout(() => setStep(2), 600)
    setTimeout(() => setStep(3), 1300)
    setTimeout(() => setStep(4), 2000)
    setTimeout(() => {
      setIsRunning(false)
      setIsFinished(true)
      confetti({ particleCount: 65, spread: 75 })
    }, 2500)
  }

  const handleDone = () => {
    onScanCompleted()
    onClose()
  }

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/40 backdrop-blur-xs p-4 overflow-y-auto">
      <div className="w-full max-w-lg rounded-xl bg-white border border-slate-200 p-6 sm:p-7 shadow-2xl space-y-5 my-8">
        <div className="flex items-center justify-between pb-3 border-b border-slate-200">
          <div className="space-y-1">
            <div className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-md bg-slate-100 border border-slate-200 text-slate-700 text-xs font-semibold">
              <Sparkles className="w-3.5 h-3.5 text-blue-600" />
              <span>MARKETING AUDIT</span>
            </div>
            <h3 className="text-base font-bold text-slate-900">
              Automated Growth Audit
            </h3>
          </div>
          <button
            onClick={onClose}
            className="text-slate-400 hover:text-slate-600 cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <p className="text-xs text-slate-600 leading-relaxed">
          Simulates an end-to-end evaluation for <strong className="text-slate-900">{currentProfile.name}</strong> across SEO rankings, Meta ad spend efficiency, and customer response times.
        </p>

        {/* Step checklist */}
        <div className="space-y-2.5">
          <div
            className={`p-3.5 rounded-lg border text-xs transition-all flex items-center justify-between ${
              step >= 1
                ? 'bg-slate-50 border-slate-300 text-slate-900'
                : 'bg-white border-slate-200 text-slate-400'
            }`}
          >
            <div className="flex items-center gap-2.5">
              <Search className={`w-4 h-4 ${step >= 1 ? 'text-slate-800' : 'text-slate-400'}`} />
              <span className="font-medium">1. SEO Web Vitals &amp; Meta Tags</span>
            </div>
            {step === 1 && <RefreshCw className="w-4 h-4 text-blue-600 animate-spin" />}
            {step > 1 && <CheckCircle2 className="w-4 h-4 text-emerald-600" />}
          </div>

          <div
            className={`p-3.5 rounded-lg border text-xs transition-all flex items-center justify-between ${
              step >= 2
                ? 'bg-slate-50 border-slate-300 text-slate-900'
                : 'bg-white border-slate-200 text-slate-400'
            }`}
          >
            <div className="flex items-center gap-2.5">
              <TrendingUp className={`w-4 h-4 ${step >= 2 ? 'text-slate-800' : 'text-slate-400'}`} />
              <span className="font-medium">2. Meta Ads ROAS &amp; Hook Strength</span>
            </div>
            {step === 2 && <RefreshCw className="w-4 h-4 text-blue-600 animate-spin" />}
            {step > 2 && <CheckCircle2 className="w-4 h-4 text-emerald-600" />}
          </div>

          <div
            className={`p-3.5 rounded-lg border text-xs transition-all flex items-center justify-between ${
              step >= 3
                ? 'bg-slate-50 border-slate-300 text-slate-900'
                : 'bg-white border-slate-200 text-slate-400'
            }`}
          >
            <div className="flex items-center gap-2.5">
              <MessageSquare className={`w-4 h-4 ${step >= 3 ? 'text-slate-800' : 'text-slate-400'}`} />
              <span className="font-medium">3. Customer Chat Latency (IG, WhatsApp, Web)</span>
            </div>
            {step === 3 && <RefreshCw className="w-4 h-4 text-blue-600 animate-spin" />}
            {step > 3 && <CheckCircle2 className="w-4 h-4 text-emerald-600" />}
          </div>

          <div
            className={`p-3.5 rounded-lg border text-xs transition-all flex items-center justify-between ${
              step >= 4
                ? 'bg-slate-50 border-slate-300 text-slate-900'
                : 'bg-white border-slate-200 text-slate-400'
            }`}
          >
            <div className="flex items-center gap-2.5">
              <Zap className={`w-4 h-4 ${step >= 4 ? 'text-slate-800' : 'text-slate-400'}`} />
              <span className="font-medium">4. Operational Modules &amp; API Health</span>
            </div>
            {step === 4 && <RefreshCw className="w-4 h-4 text-blue-600 animate-spin" />}
            {isFinished && <CheckCircle2 className="w-4 h-4 text-emerald-600" />}
          </div>
        </div>

        {/* Scan Results */}
        {isFinished && (
          <div className="p-3.5 rounded-lg bg-emerald-50 border border-emerald-200 space-y-1 animate-in fade-in">
            <div className="flex items-center gap-1.5 text-xs font-bold text-emerald-900">
              <ShieldCheck className="w-4 h-4 text-emerald-600" />
              <span>All 3 Core Growth Pillars Verified</span>
            </div>
            <p className="text-xs text-emerald-800 leading-relaxed">
              SEO Health evaluated at 84/100, Meta Campaigns executing at 4.60x ROAS with automated scaling, and customer leads receiving instant qualified replies.
            </p>
          </div>
        )}

        <div className="pt-2 border-t border-slate-200">
          {!isFinished ? (
            <button
              onClick={handleStartScan}
              disabled={isRunning}
              className="w-full py-2.5 rounded-lg bg-slate-900 hover:bg-slate-800 text-white font-medium text-xs transition-all shadow-xs cursor-pointer disabled:opacity-50"
            >
              {isRunning ? 'Analyzing...' : 'Run Automated Scan'}
            </button>
          ) : (
            <button
              onClick={handleDone}
              className="w-full py-2.5 rounded-lg bg-slate-900 hover:bg-slate-800 text-white font-medium text-xs cursor-pointer shadow-xs"
            >
              Apply Findings &amp; View Dashboard
            </button>
          )}
        </div>
      </div>
    </div>
  )
}
