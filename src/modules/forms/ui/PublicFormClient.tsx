'use client'

import React, { useState } from 'react'
import { CheckCircle2, Send, AlertCircle } from 'lucide-react'
import { BRAND } from '../../../config/brand'
import type { FormFieldType } from '../schema'

export interface PublicFormFieldView {
  field_key: string
  label: string
  field_type: FormFieldType
  required: boolean
  placeholder?: string
  options?: string[]
}

interface PublicFormClientProps {
  slug: string
  formName: string
  description: string | null
  fields: PublicFormFieldView[]
  isEmbed?: boolean
  isDemo?: boolean
}

export const PublicFormClient: React.FC<PublicFormClientProps> = ({
  slug,
  formName,
  description,
  fields,
  isEmbed = false,
  isDemo = false,
}) => {
  const [answers, setAnswers] = useState<Record<string, string>>({})
  const [honeypot, setHoneypot] = useState('')
  const [submitting, setSubmitting] = useState(false)
  const [submittedId, setSubmittedId] = useState<string | null>(null)
  const [error, setError] = useState<string | null>(null)

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault()
    setError(null)
    setSubmitting(true)

    try {
      if (isDemo) {
        setSubmittedId('demo-submission')
        return
      }

      const response = await fetch(`/api/forms/${encodeURIComponent(slug)}/submit`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          answers,
          source: isEmbed ? 'embed' : 'hosted',
          honeypot,
        }),
      })

      const data = (await response.json()) as { ok?: boolean; submissionId?: string; error?: string }
      if (!response.ok || !data.ok) {
        throw new Error(data.error ?? 'Failed to submit form')
      }

      setSubmittedId(data.submissionId ?? 'submitted')
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Something went wrong')
    } finally {
      setSubmitting(false)
    }
  }

  return (
    <div className={isEmbed ? 'p-4 bg-transparent' : 'min-h-screen bg-slate-50 flex items-center justify-center p-4 sm:p-8'}>
      <div className="w-full max-w-lg clean-card p-6 sm:p-8 bg-white space-y-5">
        <div className="space-y-1 pb-3 border-b border-slate-200">
          <div className="text-[11px] font-mono font-semibold uppercase tracking-wider text-slate-500">
            {BRAND.name} Form
          </div>
          <h1 className="text-xl font-bold text-slate-900">{formName}</h1>
          {description && <p className="text-xs text-slate-600">{description}</p>}
        </div>

        {submittedId ? (
          <div className="p-5 rounded-xl bg-emerald-50 border border-emerald-200 text-emerald-900 space-y-2 text-center">
            <CheckCircle2 className="w-8 h-8 text-emerald-600 mx-auto" />
            <div className="text-sm font-bold">Submission Received</div>
            <p className="text-xs text-emerald-800">
              Thank you! Your inquiry has been recorded (ref: <span className="font-mono">{submittedId}</span>).
            </p>
          </div>
        ) : (
          <form onSubmit={handleSubmit} className="space-y-4">
            {error && (
              <div className="p-3 rounded-lg bg-rose-50 border border-rose-200 text-rose-800 text-xs flex items-start gap-2">
                <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
                <span>{error}</span>
              </div>
            )}

            {/* Honeypot anti-spam field hidden from real users */}
            <div className="sr-only" aria-hidden="true">
              <label htmlFor="hp-website">Website</label>
              <input
                id="hp-website"
                name="website"
                type="text"
                tabIndex={-1}
                autoComplete="off"
                value={honeypot}
                onChange={(e) => setHoneypot(e.target.value)}
              />
            </div>

            {fields.map((fld) => {
              const val = answers[fld.field_key] ?? ''
              const setVal = (next: string) =>
                setAnswers((prev) => ({ ...prev, [fld.field_key]: next }))

              return (
                <div key={fld.field_key}>
                  <label
                    htmlFor={`field-${fld.field_key}`}
                    className="text-xs font-medium text-slate-700 block mb-1"
                  >
                    {fld.label}
                    {fld.required && <span className="text-rose-600 ml-0.5">*</span>}
                  </label>

                  {fld.field_type === 'select' ? (
                    <select
                      id={`field-${fld.field_key}`}
                      required={fld.required}
                      value={val}
                      onChange={(e) => setVal(e.target.value)}
                      className="w-full p-2.5 rounded-lg bg-slate-50 border border-slate-300 text-xs text-slate-900 focus:outline-none focus:border-slate-900"
                    >
                      <option value="">Select an option...</option>
                      {(fld.options ?? []).map((opt) => (
                        <option key={opt} value={opt}>
                          {opt}
                        </option>
                      ))}
                    </select>
                  ) : fld.field_type === 'file' ? (
                    <input
                      id={`field-${fld.field_key}`}
                      type="file"
                      required={fld.required}
                      onChange={(e) => setVal(e.target.files?.[0]?.name ?? '')}
                      className="w-full p-2 rounded-lg bg-slate-50 border border-slate-300 text-xs text-slate-700"
                    />
                  ) : (
                    <input
                      id={`field-${fld.field_key}`}
                      type={fld.field_type === 'phone' ? 'tel' : fld.field_type}
                      required={fld.required}
                      placeholder={fld.placeholder ?? `Enter ${fld.label.toLowerCase()}...`}
                      value={val}
                      onChange={(e) => setVal(e.target.value)}
                      className="w-full p-2.5 rounded-lg bg-slate-50 border border-slate-300 text-xs text-slate-900 focus:outline-none focus:border-slate-900 focus:bg-white"
                    />
                  )}
                </div>
              )
            })}

            <button
              type="submit"
              disabled={submitting}
              className="w-full py-2.5 rounded-lg bg-slate-900 hover:bg-slate-800 text-white font-medium text-xs transition-all shadow-xs flex items-center justify-center gap-2 cursor-pointer disabled:opacity-50"
            >
              <Send className="w-3.5 h-3.5" />
              <span>{submitting ? 'Submitting...' : 'Submit Inquiry'}</span>
            </button>
          </form>
        )}
      </div>
    </div>
  )
}
