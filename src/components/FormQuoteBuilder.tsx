import React, { useState } from 'react'
import {
  Sparkles,
  Plus,
  Trash2,
  Code2,
  Send,
  Check,
} from 'lucide-react'
import confetti from 'canvas-confetti'
import { FormSubmission, BusinessProfile } from '../data/mockData'
import { BRAND } from '../config/brand'

interface FormQuoteBuilderProps {
  currentProfile: BusinessProfile
  submissions: FormSubmission[]
  onAddSubmission: (submission: FormSubmission) => void
}

export const FormQuoteBuilder: React.FC<FormQuoteBuilderProps> = ({
  currentProfile,
  submissions,
  onAddSubmission,
}) => {
  const [activeTab, setActiveTab] = useState<'submissions' | 'builder' | 'preview'>('submissions')
  const [copiedSnippet, setCopiedSnippet] = useState(false)

  const [fields, setFields] = useState<string[]>([
    'Customer Full Name',
    'Email & Phone Number',
    'Pickup Address & Destination Suburb',
    'Property Size (Studio / 1-Bed / 2-Bed / 3-Bed+)',
    'Elevator Access & Flights of Stairs',
    'Need Professional Packing Boxes?',
  ])
  const [newFieldLabel, setNewFieldLabel] = useState('')

  // Test form state
  const [testName, setTestName] = useState('Oliver Queen')
  const [testEmail, setTestEmail] = useState('oliver.queen@starling.nz')
  const [testDetails, setTestDetails] = useState('3-Bed Townhouse (Grey Lynn to Parnell) · 1 flight of stairs')
  const [testBoxes, setTestBoxes] = useState('Yes, include 15 eco moving boxes')
  const [isSubmitting, setIsSubmitting] = useState(false)

  const handleAddField = (e: React.FormEvent) => {
    e.preventDefault()
    if (!newFieldLabel.trim()) return
    setFields([...fields, newFieldLabel.trim()])
    setNewFieldLabel('')
  }

  const handleRemoveField = (index: number) => {
    setFields(fields.filter((_, i) => i !== index))
  }

  const handleCopyEmbedCode = () => {
    const code = `<!-- ${BRAND.name} Embedded Quote Widget -->\n<div id="${BRAND.slug}-quote-widget" data-form-id="${BRAND.slug}-${currentProfile.id}"></div>\n<script src="https://cdn.${BRAND.domain}/v1/widget.js" async></script>`
    navigator.clipboard.writeText(code)
    setCopiedSnippet(true)
    setTimeout(() => setCopiedSnippet(false), 2000)
  }

  const handleTestSubmit = (e: React.FormEvent) => {
    e.preventDefault()
    setIsSubmitting(true)
    setTimeout(() => {
      const newSub: FormSubmission = {
        id: `sub-${Date.now().toString().slice(-3)}`,
        formName: 'Instant Move & Relocation Estimator',
        submittedAt: 'Just now',
        customerName: testName,
        customerEmail: testEmail,
        detailsSummary: `${testDetails} · ${testBoxes}`,
        estimatedQuote: '$1,280 NZD',
        status: 'Pending Review',
      }
      onAddSubmission(newSub)
      setIsSubmitting(false)
      setActiveTab('submissions')
      confetti({ particleCount: 60, spread: 70 })
    }, 800)
  }

  return (
    <div className="space-y-6 max-w-6xl mx-auto py-2">
      {/* Header */}
      <div className="clean-card p-6 sm:p-8 space-y-5 bg-white">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div className="space-y-1.5">
            <div className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-md bg-slate-100 border border-slate-200 text-slate-700 text-xs font-semibold">
              <Sparkles className="w-3.5 h-3.5 text-blue-600" />
              <span>CUSTOM FORM &amp; QUOTE BUILDER</span>
            </div>
            <h2 className="text-xl sm:text-2xl font-bold text-slate-900 tracking-tight">
              Intake Forms &amp; Instant Quotes
            </h2>
            <p className="text-xs sm:text-sm text-slate-600 leading-relaxed max-w-2xl">
              Capture structured submissions for moves, admissions, and project estimates with formula-based dynamic quotes.
            </p>
          </div>

          <button
            onClick={handleCopyEmbedCode}
            className="px-3.5 py-2 rounded-lg bg-white hover:bg-slate-50 border border-slate-200 text-slate-700 font-medium text-xs transition-all flex items-center gap-2 cursor-pointer shrink-0"
          >
            {copiedSnippet ? <Check className="w-4 h-4 text-emerald-600" /> : <Code2 className="w-4 h-4 text-slate-500" />}
            <span>{copiedSnippet ? 'Copied Snippet!' : 'Get Embed Code'}</span>
          </button>
        </div>

        {/* Tab Selection */}
        <div className="flex border-b border-slate-200 gap-6 pt-1">
          <button
            onClick={() => setActiveTab('submissions')}
            className={`pb-2.5 text-xs font-semibold transition-all cursor-pointer relative ${
              activeTab === 'submissions' ? 'text-slate-900' : 'text-slate-500 hover:text-slate-800'
            }`}
          >
            Submissions Inbox ({submissions.length})
            {activeTab === 'submissions' && (
              <span className="absolute bottom-0 left-0 right-0 h-0.5 bg-slate-900 rounded-full" />
            )}
          </button>

          <button
            onClick={() => setActiveTab('builder')}
            className={`pb-2.5 text-xs font-semibold transition-all cursor-pointer relative ${
              activeTab === 'builder' ? 'text-slate-900' : 'text-slate-500 hover:text-slate-800'
            }`}
          >
            Form Fields ({fields.length})
            {activeTab === 'builder' && (
              <span className="absolute bottom-0 left-0 right-0 h-0.5 bg-slate-900 rounded-full" />
            )}
          </button>

          <button
            onClick={() => setActiveTab('preview')}
            className={`pb-2.5 text-xs font-semibold transition-all cursor-pointer relative ${
              activeTab === 'preview' ? 'text-slate-900' : 'text-slate-500 hover:text-slate-800'
            }`}
          >
            Test Submission Form
            {activeTab === 'preview' && (
              <span className="absolute bottom-0 left-0 right-0 h-0.5 bg-slate-900 rounded-full" />
            )}
          </button>
        </div>
      </div>

      {/* TAB 1: Submissions */}
      {activeTab === 'submissions' && (
        <div className="clean-card overflow-hidden">
          <div className="p-5 border-b border-slate-200 flex justify-between items-center">
            <div>
              <h3 className="text-sm font-bold text-slate-900">Received Submissions</h3>
              <p className="text-xs text-slate-500">Inquiries submitted by customers from your website.</p>
            </div>
            <span className="text-xs font-mono text-slate-700 font-bold bg-slate-100 px-2.5 py-0.5 rounded border border-slate-200">
              {submissions.length} Total
            </span>
          </div>

          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead className="bg-slate-50 text-slate-600 uppercase font-mono text-[10px] border-b border-slate-200">
                <tr>
                  <th className="py-3 px-5 font-semibold">Customer</th>
                  <th className="py-3 px-5 font-semibold">Form</th>
                  <th className="py-3 px-5 font-semibold">Summary</th>
                  <th className="py-3 px-5 font-semibold">Est. Quote</th>
                  <th className="py-3 px-5 font-semibold">Submitted</th>
                  <th className="py-3 px-5 font-semibold">Status</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 text-slate-700">
                {submissions.map((sub) => (
                  <tr key={sub.id} className="hover:bg-slate-50/80 transition-colors">
                    <td className="py-3 px-5 font-medium text-slate-900">
                      <div>{sub.customerName}</div>
                      <div className="text-[11px] text-slate-500 font-mono">{sub.customerEmail}</div>
                    </td>
                    <td className="py-3 px-5 text-slate-700">{sub.formName}</td>
                    <td className="py-3 px-5 text-slate-500 max-w-xs truncate">{sub.detailsSummary}</td>
                    <td className="py-3 px-5 font-mono text-slate-900 font-bold">{sub.estimatedQuote}</td>
                    <td className="py-3 px-5 text-slate-500 font-mono">{sub.submittedAt}</td>
                    <td className="py-3 px-5">
                      <span className="text-[10px] font-semibold px-2 py-0.5 rounded bg-emerald-50 text-emerald-800 border border-emerald-200">
                        {sub.status}
                      </span>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* TAB 2: Field Designer */}
      {activeTab === 'builder' && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
          <div className="lg:col-span-4 clean-card p-6 space-y-4">
            <h3 className="text-sm font-bold text-slate-900">Add Intake Field</h3>
            <p className="text-xs text-slate-500 leading-relaxed">
              Design the custom questions needed to generate automated quotes.
            </p>

            <form onSubmit={handleAddField} className="space-y-2.5">
              <input
                type="text"
                placeholder="Field label (e.g. Flights of stairs?)"
                value={newFieldLabel}
                onChange={(e) => setNewFieldLabel(e.target.value)}
                className="w-full p-2.5 rounded-lg bg-slate-50 border border-slate-300 text-xs text-slate-900 focus:outline-none focus:border-slate-900"
              />
              <button
                type="submit"
                className="w-full py-2 rounded-lg bg-slate-900 hover:bg-slate-800 text-white font-medium text-xs transition-all shadow-xs flex items-center justify-center gap-1.5 cursor-pointer"
              >
                <Plus className="w-3.5 h-3.5 stroke-[2.2]" />
                <span>Add Field</span>
              </button>
            </form>
          </div>

          <div className="lg:col-span-8 clean-card p-6 space-y-2.5">
            <h3 className="text-sm font-bold text-slate-900 mb-2">Configured Questions</h3>
            {fields.map((fld, idx) => (
              <div
                key={idx}
                className="p-3 rounded-lg bg-slate-50 border border-slate-200 flex items-center justify-between text-xs"
              >
                <div className="flex items-center gap-2.5">
                  <span className="w-5 h-5 rounded-full bg-slate-200 text-slate-700 flex items-center justify-center font-mono text-[11px] font-medium">
                    {idx + 1}
                  </span>
                  <span className="font-medium text-slate-800">{fld}</span>
                </div>
                <button
                  onClick={() => handleRemoveField(idx)}
                  className="text-slate-400 hover:text-rose-600 p-1 cursor-pointer transition-colors"
                >
                  <Trash2 className="w-3.5 h-3.5" />
                </button>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* TAB 3: Preview Form */}
      {activeTab === 'preview' && (
        <div className="max-w-lg mx-auto clean-card p-6 sm:p-8 space-y-4">
          <div className="text-center pb-3 border-b border-slate-200">
            <h3 className="text-base font-bold text-slate-900">Instant Move Estimator</h3>
            <p className="text-xs text-slate-500 mt-0.5">Submit sample information to preview the real-time quote calculation.</p>
          </div>

          <form onSubmit={handleTestSubmit} className="space-y-3">
            <input
              type="text"
              required
              placeholder="Full Name"
              value={testName}
              onChange={(e) => setTestName(e.target.value)}
              className="w-full p-2.5 rounded-lg bg-slate-50 border border-slate-300 text-xs text-slate-900 focus:outline-none focus:border-slate-900"
            />
            <input
              type="email"
              required
              placeholder="Email address"
              value={testEmail}
              onChange={(e) => setTestEmail(e.target.value)}
              className="w-full p-2.5 rounded-lg bg-slate-50 border border-slate-300 text-xs text-slate-900 focus:outline-none focus:border-slate-900"
            />
            <textarea
              rows={2}
              placeholder="Details"
              value={testDetails}
              onChange={(e) => setTestDetails(e.target.value)}
              className="w-full p-2.5 rounded-lg bg-slate-50 border border-slate-300 text-xs text-slate-900 focus:outline-none focus:border-slate-900"
            />
            <input
              type="text"
              placeholder="Supplies"
              value={testBoxes}
              onChange={(e) => setTestBoxes(e.target.value)}
              className="w-full p-2.5 rounded-lg bg-slate-50 border border-slate-300 text-xs text-slate-900 focus:outline-none focus:border-slate-900"
            />

            <div className="p-3.5 rounded-lg bg-slate-50 border border-slate-200 flex items-center justify-between text-xs">
              <span className="text-slate-600 font-medium">Estimated Online Quote:</span>
              <span className="font-bold text-slate-900 text-sm font-mono">$1,280 NZD</span>
            </div>

            <button
              type="submit"
              disabled={isSubmitting}
              className="w-full py-2.5 rounded-lg bg-slate-900 hover:bg-slate-800 text-white font-medium text-xs transition-all shadow-xs flex items-center justify-center gap-2 cursor-pointer disabled:opacity-50"
            >
              <Send className="w-3.5 h-3.5 stroke-[2.2]" />
              <span>{isSubmitting ? 'Submitting...' : 'Submit Quote Request'}</span>
            </button>
          </form>
        </div>
      )}
    </div>
  )
}
