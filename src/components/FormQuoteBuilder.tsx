'use client'

import React, { useEffect, useState } from 'react'
import {
  Sparkles,
  Plus,
  Trash2,
  Code2,
  Send,
  Check,
  ArrowUp,
  ArrowDown,
  Save,
  Download,
} from 'lucide-react'
import confetti from 'canvas-confetti'
import { FormSubmission, BusinessProfile } from '../data/mockData'
import { BRAND } from '../config/brand'
import {
  SUBMISSION_STATUSES,
  type CreateFormFieldInput,
  type FormFieldType,
  type SubmissionStatus,
} from '../modules/forms/schema'
import {
  createOrgForm,
  listFormFields,
  listOrgForms,
  listOrgSubmissions,
  makeFieldKey,
  reorderFields,
  saveFormFields,
  submissionsToCsv,
  updateSubmissionStatus,
} from '../modules/forms/service'
import { createBrowserSupabaseClient, isSupabaseConfigured } from '../lib/supabase/client'

interface FormQuoteBuilderProps {
  currentProfile: BusinessProfile
  userEmail?: string | null
  submissions: FormSubmission[]
  onAddSubmission: (submission: FormSubmission) => void
  onUpdateSubmissionStatus?: (id: string, status: FormSubmission['status']) => void
}

const BUILDER_FIELD_TYPES: { value: FormFieldType; label: string }[] = [
  { value: 'text', label: 'Text' },
  { value: 'email', label: 'Email' },
  { value: 'phone', label: 'Phone' },
  { value: 'select', label: 'Dropdown (Select)' },
  { value: 'date', label: 'Date' },
  { value: 'file', label: 'File Upload' },
]

const DEFAULT_FIELDS: CreateFormFieldInput[] = [
  {
    field_key: 'customer_name',
    label: 'Customer Full Name',
    field_type: 'text',
    required: true,
    sort_order: 0,
    schema_json: { placeholder: 'e.g. Oliver Queen' },
  },
  {
    field_key: 'customer_email',
    label: 'Email Address',
    field_type: 'email',
    required: true,
    sort_order: 1,
    schema_json: { placeholder: 'you@example.com' },
  },
  {
    field_key: 'customer_phone',
    label: 'Phone Number',
    field_type: 'phone',
    required: false,
    sort_order: 2,
    schema_json: { placeholder: '+64 21 000 0000' },
  },
  {
    field_key: 'property_size',
    label: 'Property Size',
    field_type: 'select',
    required: true,
    sort_order: 3,
    schema_json: { options: ['Studio / 1-Bed', '2-Bed Home', '3-Bed+ House'] },
  },
  {
    field_key: 'preferred_date',
    label: 'Preferred Date',
    field_type: 'date',
    required: false,
    sort_order: 4,
    schema_json: {},
  },
  {
    field_key: 'inventory_file',
    label: 'Inventory Photo / PDF (Optional)',
    field_type: 'file',
    required: false,
    sort_order: 5,
    schema_json: {},
  },
]

export const FormQuoteBuilder: React.FC<FormQuoteBuilderProps> = ({
  currentProfile,
  userEmail,
  submissions,
  onAddSubmission,
  onUpdateSubmissionStatus,
}) => {
  const [activeTab, setActiveTab] = useState<'submissions' | 'builder' | 'preview'>('submissions')
  const [copiedSnippet, setCopiedSnippet] = useState(false)
  const [statusFilter, setStatusFilter] = useState<'ALL' | SubmissionStatus>('ALL')
  const [persistedSubmissions, setPersistedSubmissions] = useState<FormSubmission[] | null>(null)

  const [activeFormId, setActiveFormId] = useState<string | null>(null)
  const [activeFormSlug, setActiveFormSlug] = useState<string>('demo')
  const [formName, setFormName] = useState('Instant Move & Relocation Estimator')
  const [fields, setFields] = useState<CreateFormFieldInput[]>(DEFAULT_FIELDS)
  const [saving, setSaving] = useState(false)
  const [saveNotice, setSaveNotice] = useState<string | null>(null)

  // Add-field form state
  const [newFieldLabel, setNewFieldLabel] = useState('')
  const [newFieldType, setNewFieldType] = useState<FormFieldType>('text')
  const [newFieldRequired, setNewFieldRequired] = useState(false)
  const [newFieldOptions, setNewFieldOptions] = useState('Option A, Option B, Option C')

  // Live preview state
  const [previewValues, setPreviewValues] = useState<Record<string, string>>({})
  const [isSubmitting, setIsSubmitting] = useState(false)

  useEffect(() => {
    if (!userEmail || !isSupabaseConfigured()) return
    let active = true

    const loadPersistedForm = async () => {
      try {
        const supabase = createBrowserSupabaseClient()
        const orgForms = await listOrgForms(supabase, currentProfile.id)
        if (!active) return

        if (orgForms.length > 0) {
          const first = orgForms[0]
          setActiveFormId(first.id)
          setActiveFormSlug(first.slug)
          setFormName(first.name)
          const loadedFields = await listFormFields(supabase, currentProfile.id, first.id)
          if (!active) return
          if (loadedFields.length > 0) {
            setFields(
              loadedFields.map((f) => ({
                field_key: f.field_key,
                label: f.label,
                field_type: f.field_type,
                required: f.required,
                sort_order: f.sort_order,
                schema_json: f.schema_json,
              }))
            )
          }
        }

        const orgSubs = await listOrgSubmissions(supabase, currentProfile.id)
        if (!active) return
        const formNameMap = new Map(orgForms.map((f) => [f.id, f.name]))
        setPersistedSubmissions(
          orgSubs.map((s) => ({
            id: s.id,
            formName: formNameMap.get(s.form_id) ?? 'Hosted Form',
            submittedAt: new Date(s.created_at).toLocaleString(),
            customerName: s.customer_name ?? 'Anonymous',
            customerEmail: s.customer_email ?? '',
            detailsSummary: Object.entries(s.answers)
              .map(([k, v]) => `${k}: ${String(v)}`)
              .join(' · '),
            estimatedQuote:
              s.estimated_quote_minor !== null
                ? `${(s.estimated_quote_minor / 100).toFixed(2)} ${s.currency_code}`
                : '—',
            status: s.status,
          }))
        )
      } catch {
        // Keep local default fields if table isn't applied or empty
      }
    }

    void loadPersistedForm()
    return () => {
      active = false
    }
  }, [currentProfile.id, userEmail])

  const handleAddField = (e: React.FormEvent) => {
    e.preventDefault()
    if (!newFieldLabel.trim()) return

    const existingKeys = fields.map((f) => f.field_key)
    const fieldKey = makeFieldKey(newFieldLabel, existingKeys)
    const options =
      newFieldType === 'select'
        ? newFieldOptions
            .split(',')
            .map((s) => s.trim())
            .filter(Boolean)
        : undefined

    const nextField: CreateFormFieldInput = {
      field_key: fieldKey,
      label: newFieldLabel.trim(),
      field_type: newFieldType,
      required: newFieldRequired,
      sort_order: fields.length,
      schema_json: options && options.length > 0 ? { options } : {},
    }

    setFields((prev) => [...prev, nextField])
    setNewFieldLabel('')
    setNewFieldRequired(false)
    setSaveNotice(null)
  }

  const handleMoveField = (index: number, direction: 'up' | 'down') => {
    const target = direction === 'up' ? index - 1 : index + 1
    setFields((prev) =>
      reorderFields(prev, index, target).map((f, idx) => ({ ...f, sort_order: idx }))
    )
    setSaveNotice(null)
  }

  const handleRemoveField = (index: number) => {
    setFields((prev) =>
      prev.filter((_, i) => i !== index).map((f, idx) => ({ ...f, sort_order: idx }))
    )
    setSaveNotice(null)
  }

  const handleSaveForm = async () => {
    if (!userEmail || !isSupabaseConfigured()) {
      setSaveNotice('Saved for this demo session (sign in to persist to Supabase).')
      return
    }
    setSaving(true)
    setSaveNotice(null)
    try {
      const supabase = createBrowserSupabaseClient()
      let formId = activeFormId
      if (!formId) {
        const created = await createOrgForm(supabase, currentProfile.id, {
          name: formName,
          is_published: true,
        })
        formId = created.id
        setActiveFormId(created.id)
        setActiveFormSlug(created.slug)
      }
      await saveFormFields(supabase, currentProfile.id, formId, fields)
      setSaveNotice('Form & fields saved to Supabase.')
    } catch (err) {
      setSaveNotice(err instanceof Error ? err.message : 'Failed to save form.')
    } finally {
      setSaving(false)
    }
  }

  const handleCopyEmbedCode = () => {
    const origin = typeof window !== 'undefined' ? window.location.origin : `https://${BRAND.domain}`
    const code = `<!-- ${BRAND.name} Embedded Form Widget -->\n<div id="${BRAND.slug}-quote-widget" data-amphibya-form data-form-slug="${activeFormSlug}"></div>\n<script src="${origin}/api/embed/forms.js" async></script>`
    navigator.clipboard.writeText(code)
    setCopiedSnippet(true)
    setTimeout(() => setCopiedSnippet(false), 2000)
  }

  const handleTestSubmit = (e: React.FormEvent) => {
    e.preventDefault()
    setIsSubmitting(true)
    setTimeout(() => {
      const summaryParts = fields
        .map((f) => {
          const v = previewValues[f.field_key]
          return v ? `${f.label}: ${v}` : null
        })
        .filter(Boolean)
        .join(' · ')

      const newSub: FormSubmission = {
        id: `sub-${Date.now().toString().slice(-3)}`,
        formName,
        submittedAt: 'Just now',
        customerName: previewValues.customer_name || 'Test Customer',
        customerEmail: previewValues.customer_email || 'customer@example.com',
        detailsSummary: summaryParts || 'Submitted from Form Preview',
        estimatedQuote: '$1,280 NZD',
        status: 'new',
      }
      onAddSubmission(newSub)
      setIsSubmitting(false)
      setActiveTab('submissions')
      confetti({ particleCount: 60, spread: 70 })
    }, 500)
  }

  const displayedSubmissions = persistedSubmissions ?? submissions
  const filteredSubmissions =
    statusFilter === 'ALL'
      ? displayedSubmissions
      : displayedSubmissions.filter((s) => s.status === statusFilter)

  const handleStatusChange = async (id: string, nextStatus: SubmissionStatus) => {
    if (persistedSubmissions) {
      setPersistedSubmissions((prev) =>
        prev ? prev.map((s) => (s.id === id ? { ...s, status: nextStatus } : s)) : prev
      )
      if (userEmail && isSupabaseConfigured()) {
        const supabase = createBrowserSupabaseClient()
        await updateSubmissionStatus(supabase, currentProfile.id, id, nextStatus)
      }
    } else {
      onUpdateSubmissionStatus?.(id, nextStatus)
    }
  }

  const handleExportCsv = () => {
    const csv = submissionsToCsv(filteredSubmissions)
    const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' })
    const url = URL.createObjectURL(blob)
    const link = document.createElement('a')
    link.href = url
    link.setAttribute('download', `submissions-${activeFormSlug}.csv`)
    document.body.appendChild(link)
    link.click()
    document.body.removeChild(link)
    URL.revokeObjectURL(url)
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
              Build custom intake forms with text, email, phone, dropdown, date, and file fields, reorder them, and preview the live client experience.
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
            Form Builder ({fields.length})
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
            Live Preview
            {activeTab === 'preview' && (
              <span className="absolute bottom-0 left-0 right-0 h-0.5 bg-slate-900 rounded-full" />
            )}
          </button>
        </div>
      </div>

      {/* TAB 1: Submissions */}
      {activeTab === 'submissions' && (
        <div className="clean-card overflow-hidden">
          <div className="p-5 border-b border-slate-200 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div>
              <h3 className="text-sm font-bold text-slate-900">Received Submissions</h3>
              <p className="text-xs text-slate-500">
                Track lead status (`new` → `contacted` → `won`/`lost`) and export to CSV.
              </p>
            </div>

            <div className="flex flex-wrap items-center gap-2">
              <div className="flex items-center gap-1 bg-slate-100 p-1 rounded-lg border border-slate-200">
                {(['ALL', ...SUBMISSION_STATUSES] as const).map((st) => (
                  <button
                    key={st}
                    type="button"
                    onClick={() => setStatusFilter(st)}
                    className={`px-2.5 py-1 rounded-md text-[11px] font-medium uppercase cursor-pointer transition-all ${
                      statusFilter === st
                        ? 'bg-white text-slate-900 shadow-2xs font-semibold'
                        : 'text-slate-600 hover:text-slate-900'
                    }`}
                  >
                    {st}
                  </button>
                ))}
              </div>

              <button
                type="button"
                onClick={handleExportCsv}
                className="px-3 py-1.5 rounded-lg bg-slate-900 hover:bg-slate-800 text-white font-medium text-xs flex items-center gap-1.5 cursor-pointer"
              >
                <Download className="w-3.5 h-3.5" />
                <span>Export CSV</span>
              </button>
            </div>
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
                {filteredSubmissions.map((sub) => (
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
                      <select
                        aria-label={`Status for ${sub.customerName}`}
                        value={sub.status}
                        onChange={(e) =>
                          void handleStatusChange(sub.id, e.target.value as SubmissionStatus)
                        }
                        className={`text-[11px] font-semibold px-2.5 py-1 rounded-md border uppercase cursor-pointer focus:outline-none ${
                          sub.status === 'won'
                            ? 'bg-emerald-50 text-emerald-800 border-emerald-200'
                            : sub.status === 'contacted'
                            ? 'bg-amber-50 text-amber-800 border-amber-200'
                            : sub.status === 'lost'
                            ? 'bg-rose-50 text-rose-800 border-rose-200'
                            : 'bg-blue-50 text-blue-800 border-blue-200'
                        }`}
                      >
                        {SUBMISSION_STATUSES.map((st) => (
                          <option key={st} value={st}>
                            {st}
                          </option>
                        ))}
                      </select>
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
              Add typed fields to capture structured lead and quote details.
            </p>

            <form onSubmit={handleAddField} className="space-y-3">
              <div>
                <label className="text-xs font-medium text-slate-700 block mb-1">Field Label</label>
                <input
                  type="text"
                  required
                  placeholder="e.g. Pickup Date"
                  value={newFieldLabel}
                  onChange={(e) => setNewFieldLabel(e.target.value)}
                  className="w-full p-2.5 rounded-lg bg-slate-50 border border-slate-300 text-xs text-slate-900 focus:outline-none focus:border-slate-900"
                />
              </div>

              <div>
                <label className="text-xs font-medium text-slate-700 block mb-1">Field Type</label>
                <select
                  value={newFieldType}
                  onChange={(e) => setNewFieldType(e.target.value as FormFieldType)}
                  className="w-full p-2.5 rounded-lg bg-slate-50 border border-slate-300 text-xs text-slate-900 focus:outline-none focus:border-slate-900"
                >
                  {BUILDER_FIELD_TYPES.map((t) => (
                    <option key={t.value} value={t.value}>
                      {t.label}
                    </option>
                  ))}
                </select>
              </div>

              {newFieldType === 'select' && (
                <div>
                  <label className="text-xs font-medium text-slate-700 block mb-1">
                    Dropdown Options (comma-separated)
                  </label>
                  <input
                    type="text"
                    value={newFieldOptions}
                    onChange={(e) => setNewFieldOptions(e.target.value)}
                    className="w-full p-2.5 rounded-lg bg-slate-50 border border-slate-300 text-xs text-slate-900 focus:outline-none focus:border-slate-900"
                  />
                </div>
              )}

              <label className="flex items-center gap-2 text-xs text-slate-700 cursor-pointer">
                <input
                  type="checkbox"
                  checked={newFieldRequired}
                  onChange={(e) => setNewFieldRequired(e.target.checked)}
                  className="rounded border-slate-300 accent-slate-900"
                />
                <span>Required field</span>
              </label>

              <button
                type="submit"
                className="w-full py-2 rounded-lg bg-slate-900 hover:bg-slate-800 text-white font-medium text-xs transition-all shadow-xs flex items-center justify-center gap-1.5 cursor-pointer"
              >
                <Plus className="w-3.5 h-3.5 stroke-[2.2]" />
                <span>Add Field</span>
              </button>
            </form>
          </div>

          <div className="lg:col-span-8 clean-card p-6 space-y-3">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pb-3 border-b border-slate-100">
              <div>
                <h3 className="text-sm font-bold text-slate-900">{formName}</h3>
                <p className="text-xs text-slate-500">Use arrows to reorder fields in the form.</p>
              </div>

              <button
                type="button"
                onClick={handleSaveForm}
                disabled={saving}
                className="px-3.5 py-2 rounded-lg bg-slate-900 hover:bg-slate-800 text-white font-medium text-xs flex items-center gap-1.5 cursor-pointer disabled:opacity-50"
              >
                <Save className="w-3.5 h-3.5" />
                <span>{saving ? 'Saving...' : 'Save Form'}</span>
              </button>
            </div>

            {saveNotice && (
              <div className="p-2.5 rounded-lg bg-slate-50 border border-slate-200 text-xs text-slate-700">
                {saveNotice}
              </div>
            )}

            {fields.length === 0 ? (
              <div className="p-6 text-center text-xs text-slate-500 border border-dashed border-slate-200 rounded-lg">
                No fields configured yet. Add your first field on the left.
              </div>
            ) : (
              fields.map((fld, idx) => (
                <div
                  key={fld.field_key}
                  className="p-3 rounded-lg bg-slate-50 border border-slate-200 flex items-center justify-between gap-3 text-xs"
                >
                  <div className="flex items-center gap-2.5 min-w-0">
                    <span className="w-5 h-5 rounded-full bg-slate-200 text-slate-700 flex items-center justify-center font-mono text-[11px] font-medium shrink-0">
                      {idx + 1}
                    </span>
                    <div className="min-w-0">
                      <div className="font-medium text-slate-800 flex items-center gap-2 flex-wrap">
                        <span>{fld.label}</span>
                        <span className="text-[10px] font-mono uppercase px-1.5 py-0.5 rounded bg-white border border-slate-200 text-slate-600">
                          {fld.field_type}
                        </span>
                        {fld.required && (
                          <span className="text-[10px] font-medium px-1.5 py-0.5 rounded bg-amber-50 border border-amber-200 text-amber-800">
                            Required
                          </span>
                        )}
                      </div>
                    </div>
                  </div>

                  <div className="flex items-center gap-1 shrink-0">
                    <button
                      type="button"
                      aria-label={`Move ${fld.label} up`}
                      disabled={idx === 0}
                      onClick={() => handleMoveField(idx, 'up')}
                      className="text-slate-500 hover:text-slate-900 disabled:opacity-30 p-1 cursor-pointer"
                    >
                      <ArrowUp className="w-3.5 h-3.5" />
                    </button>
                    <button
                      type="button"
                      aria-label={`Move ${fld.label} down`}
                      disabled={idx === fields.length - 1}
                      onClick={() => handleMoveField(idx, 'down')}
                      className="text-slate-500 hover:text-slate-900 disabled:opacity-30 p-1 cursor-pointer"
                    >
                      <ArrowDown className="w-3.5 h-3.5" />
                    </button>
                    <button
                      type="button"
                      aria-label={`Delete ${fld.label}`}
                      onClick={() => handleRemoveField(idx)}
                      className="text-slate-400 hover:text-rose-600 p-1 cursor-pointer transition-colors"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  </div>
                </div>
              ))
            )}
          </div>
        </div>
      )}

      {/* TAB 3: Live Preview Form */}
      {activeTab === 'preview' && (
        <div className="max-w-lg mx-auto clean-card p-6 sm:p-8 space-y-4">
          <div className="text-center pb-3 border-b border-slate-200">
            <h3 className="text-base font-bold text-slate-900">{formName}</h3>
            <p className="text-xs text-slate-500 mt-0.5">
              Live preview rendering your configured fields.
            </p>
          </div>

          <form onSubmit={handleTestSubmit} className="space-y-3.5">
            {fields.map((fld) => {
              const val = previewValues[fld.field_key] ?? ''
              const setVal = (next: string) =>
                setPreviewValues((prev) => ({ ...prev, [fld.field_key]: next }))

              return (
                <div key={fld.field_key}>
                  <label className="text-xs font-medium text-slate-700 block mb-1">
                    {fld.label}
                    {fld.required && <span className="text-rose-600 ml-0.5">*</span>}
                  </label>

                  {fld.field_type === 'select' ? (
                    <select
                      required={fld.required}
                      value={val}
                      onChange={(e) => setVal(e.target.value)}
                      className="w-full p-2.5 rounded-lg bg-slate-50 border border-slate-300 text-xs text-slate-900 focus:outline-none focus:border-slate-900"
                    >
                      <option value="">Select an option...</option>
                      {(fld.schema_json.options ?? []).map((opt) => (
                        <option key={opt} value={opt}>
                          {opt}
                        </option>
                      ))}
                    </select>
                  ) : fld.field_type === 'file' ? (
                    <input
                      type="file"
                      required={fld.required}
                      onChange={(e) => setVal(e.target.files?.[0]?.name ?? '')}
                      className="w-full p-2 rounded-lg bg-slate-50 border border-slate-300 text-xs text-slate-700"
                    />
                  ) : (
                    <input
                      type={fld.field_type === 'phone' ? 'tel' : fld.field_type}
                      required={fld.required}
                      placeholder={fld.schema_json.placeholder ?? `Enter ${fld.label.toLowerCase()}...`}
                      value={val}
                      onChange={(e) => setVal(e.target.value)}
                      className="w-full p-2.5 rounded-lg bg-slate-50 border border-slate-300 text-xs text-slate-900 focus:outline-none focus:border-slate-900"
                    />
                  )}
                </div>
              )
            })}

            <button
              type="submit"
              disabled={isSubmitting}
              className="w-full py-2.5 rounded-lg bg-slate-900 hover:bg-slate-800 text-white font-medium text-xs transition-all shadow-xs flex items-center justify-center gap-2 cursor-pointer disabled:opacity-50"
            >
              <Send className="w-3.5 h-3.5 stroke-[2.2]" />
              <span>{isSubmitting ? 'Submitting...' : 'Submit Test Entry'}</span>
            </button>
          </form>
        </div>
      )}
    </div>
  )
}
