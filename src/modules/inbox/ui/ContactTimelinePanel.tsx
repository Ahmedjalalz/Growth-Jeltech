'use client'

import React, { useEffect, useMemo, useState } from 'react'
import { Calendar, FileText, Link2, MessageSquare, Save } from 'lucide-react'
import type { Contact, Message } from '../schema'
import {
  buildContactTimeline,
  resolveSubmissionMatchReason,
  type TimelineEvent,
  type TimelineSubmissionItem,
} from '../timeline'

export interface DemoSubmissionSource {
  id: string
  formId: string
  customerName: string | null
  customerEmail: string | null
  customerPhone: string | null
  estimatedQuoteMinor: number | null
  currencyCode: string
  status: string
  source: string
  createdAt: string
}

interface ContactTimelinePanelProps {
  orgId: string
  orgTimezone: string
  isLiveAuthenticated: boolean
  contact: Contact
  messages: Message[]
  demoSubmissions: DemoSubmissionSource[]
  onContactUpdated: (contact: Contact) => void
}

function formatOrgTime(iso: string, timeZone: string): string {
  const date = new Date(iso)
  if (Number.isNaN(date.getTime())) return ''
  try {
    return new Intl.DateTimeFormat('en-US', {
      timeZone,
      month: 'short',
      day: 'numeric',
      hour: '2-digit',
      minute: '2-digit',
    }).format(date)
  } catch {
    return date.toISOString().slice(0, 16).replace('T', ' ')
  }
}

export const ContactTimelinePanel: React.FC<ContactTimelinePanelProps> = ({
  orgId,
  orgTimezone,
  isLiveAuthenticated,
  contact,
  messages,
  demoSubmissions,
  onContactUpdated,
}) => {
  const [emailInput, setEmailInput] = useState(contact.email ?? '')
  const [phoneInput, setPhoneInput] = useState(contact.phone ?? '')
  const [saving, setSaving] = useState(false)
  const [errorMsg, setErrorMsg] = useState<string | null>(null)
  const [notice, setNotice] = useState<string | null>(null)

  const [liveEvents, setLiveEvents] = useState<TimelineEvent[]>([])
  const [loadingLive, setLoadingLive] = useState(isLiveAuthenticated)
  const [reloadTick, setReloadTick] = useState(0)

  useEffect(() => {
    if (!isLiveAuthenticated) return
    let cancelled = false

    const load = async () => {
      try {
        const params = new URLSearchParams({ orgId })
        const res = await fetch(`/api/inbox/contacts/${contact.id}/timeline?${params.toString()}`)
        const data = (await res.json().catch(() => null)) as {
          ok?: boolean
          error?: string
          events?: TimelineEvent[]
        } | null
        if (!res.ok || !data?.ok) {
          throw new Error(data?.error ?? 'Failed to load contact timeline')
        }
        if (!cancelled) {
          setLiveEvents(data.events ?? [])
        }
      } catch (err) {
        if (!cancelled) {
          setErrorMsg(err instanceof Error ? err.message : 'Could not load timeline.')
        }
      } finally {
        if (!cancelled) setLoadingLive(false)
      }
    }

    void load()
    return () => {
      cancelled = true
    }
  }, [isLiveAuthenticated, orgId, contact.id, reloadTick])

  const demoEvents = useMemo(() => {
    if (isLiveAuthenticated) return []
    const matched: TimelineSubmissionItem[] = []
    for (const sub of demoSubmissions) {
      const matchedBy = resolveSubmissionMatchReason(
        {
          email: contact.email,
          phone: contact.phone,
          whatsapp_id: contact.whatsapp_id,
        },
        {
          id: sub.id,
          customer_email: sub.customerEmail,
          customer_phone: sub.customerPhone,
        }
      )
      if (!matchedBy) continue
      matched.push({ ...sub, matchedBy })
    }
    return buildContactTimeline({
      messages,
      submissions: matched,
      bookings: [],
    })
  }, [isLiveAuthenticated, demoSubmissions, contact.email, contact.phone, contact.whatsapp_id, messages])

  const events = isLiveAuthenticated ? liveEvents : demoEvents
  const matchedSubmissionsCount = events.filter((e) => e.kind === 'form_submission').length

  const handleSaveIdentity = async (e: React.FormEvent) => {
    e.preventDefault()
    setSaving(true)
    setErrorMsg(null)
    setNotice(null)

    const nextEmail = emailInput.trim() ? emailInput.trim().toLowerCase() : null
    const nextPhone = phoneInput.trim() ? phoneInput.trim() : null

    try {
      if (!isLiveAuthenticated) {
        onContactUpdated({
          ...contact,
          email: nextEmail,
          phone: nextPhone,
        })
        setNotice('Contact identity saved — matching submissions refreshed.')
        return
      }

      const res = await fetch(`/api/inbox/contacts/${contact.id}`, {
        method: 'PATCH',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({
          orgId,
          email: nextEmail,
          phone: nextPhone,
        }),
      })
      const data = (await res.json().catch(() => null)) as {
        ok?: boolean
        error?: string
        contact?: Contact
      } | null
      if (!res.ok || !data?.ok || !data.contact) {
        throw new Error(data?.error ?? 'Failed to update contact')
      }

      onContactUpdated(data.contact)
      setLoadingLive(true)
      setReloadTick((n) => n + 1)
      setNotice('Contact updated — timeline refreshed.')
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Failed to update contact.')
    } finally {
      setSaving(false)
    }
  }

  return (
    <div className="p-4 sm:p-5 space-y-4 overflow-y-auto flex-1 bg-slate-50/30">
      {/* Identity linking card */}
      <form
        onSubmit={(e) => void handleSaveIdentity(e)}
        className="rounded-xl border border-slate-200 bg-white p-4 space-y-3 shadow-2xs"
      >
        <div className="flex items-center justify-between gap-2 flex-wrap">
          <div className="flex items-center gap-1.5 text-xs font-semibold text-slate-800">
            <Link2 className="w-3.5 h-3.5 text-blue-600" />
            <span>Link Contact Across Modules</span>
          </div>
          <span className="text-[11px] text-slate-500 font-mono">
            {matchedSubmissionsCount} form {matchedSubmissionsCount === 1 ? 'submission' : 'submissions'} linked
          </span>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-12 gap-2">
          <input
            type="email"
            value={emailInput}
            onChange={(e) => setEmailInput(e.target.value)}
            aria-label="Contact email for linking"
            placeholder="Email (e.g. name@example.com)"
            className="sm:col-span-5 px-3 py-1.5 rounded-lg bg-slate-50 border border-slate-200 text-xs text-slate-900 focus:outline-none focus:border-slate-900"
          />
          <input
            type="text"
            value={phoneInput}
            onChange={(e) => setPhoneInput(e.target.value)}
            aria-label="Contact phone for linking"
            placeholder="Phone (e.g. +92 300 1234567)"
            className="sm:col-span-4 px-3 py-1.5 rounded-lg bg-slate-50 border border-slate-200 text-xs text-slate-900 focus:outline-none focus:border-slate-900"
          />
          <button
            type="submit"
            disabled={saving}
            className="sm:col-span-3 px-3 py-1.5 rounded-lg bg-slate-900 hover:bg-slate-800 text-white text-xs font-medium flex items-center justify-center gap-1.5 cursor-pointer disabled:opacity-50"
          >
            <Save className="w-3.5 h-3.5" />
            <span>{saving ? 'Saving...' : 'Save & Match'}</span>
          </button>
        </div>

        {notice && (
          <p role="status" className="text-[11px] text-emerald-700 font-medium">
            {notice}
          </p>
        )}
        {errorMsg && (
          <p role="alert" className="text-[11px] text-red-700 font-medium">
            {errorMsg}
          </p>
        )}
      </form>

      {/* Unified Chronological Events */}
      <div className="space-y-2.5">
        {loadingLive ? (
          <div className="space-y-2">
            <div className="h-14 rounded-lg bg-slate-200/70 animate-pulse" />
            <div className="h-14 rounded-lg bg-slate-200/70 animate-pulse" />
          </div>
        ) : events.length === 0 ? (
          <div className="py-8 text-center text-xs text-slate-400">
            No timeline events found yet for this contact.
          </div>
        ) : (
          events.map((event) => {
            if (event.kind === 'form_submission') {
              return (
                <div
                  key={event.id}
                  className="rounded-xl border border-emerald-200 bg-emerald-50/50 p-3.5 flex items-start gap-3"
                >
                  <div className="w-7 h-7 rounded-lg bg-emerald-100 text-emerald-800 flex items-center justify-center shrink-0">
                    <FileText className="w-4 h-4" />
                  </div>
                  <div className="flex-1 min-w-0 space-y-1">
                    <div className="flex items-center justify-between gap-2 flex-wrap">
                      <span className="text-xs font-semibold text-emerald-950">
                        Form Submission · {event.formId}
                      </span>
                      <span className="text-[10px] font-mono text-emerald-800/80">
                        {formatOrgTime(event.occurredAt, orgTimezone)}
                      </span>
                    </div>
                    <div className="flex items-center gap-1.5 flex-wrap text-[11px]">
                      <span className="px-1.5 py-0.5 rounded bg-white border border-emerald-200 text-emerald-900 font-medium">
                        {event.status}
                      </span>
                      {event.quoteLabel && (
                        <span className="px-1.5 py-0.5 rounded bg-white border border-emerald-200 text-slate-900 font-mono font-semibold">
                          {event.quoteLabel}
                        </span>
                      )}
                      <span className="px-1.5 py-0.5 rounded bg-emerald-100 text-emerald-800 text-[10px]">
                        Matched by {event.matchedBy}
                      </span>
                      <span className="text-slate-500">via {event.source}</span>
                    </div>
                  </div>
                </div>
              )
            }

            if (event.kind === 'booking') {
              return (
                <div
                  key={event.id}
                  className="rounded-xl border border-blue-200 bg-blue-50/50 p-3.5 flex items-start gap-3"
                >
                  <div className="w-7 h-7 rounded-lg bg-blue-100 text-blue-800 flex items-center justify-center shrink-0">
                    <Calendar className="w-4 h-4" />
                  </div>
                  <div className="flex-1 min-w-0">
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-xs font-semibold text-blue-950">
                        Booking · {event.serviceName}
                      </span>
                      <span className="text-[10px] font-mono text-blue-800">
                        {formatOrgTime(event.occurredAt, orgTimezone)}
                      </span>
                    </div>
                    <p className="text-[11px] text-blue-900 mt-0.5">
                      Status: {event.status} · Matched by {event.matchedBy}
                    </p>
                  </div>
                </div>
              )
            }

            return (
              <div
                key={event.id}
                className="rounded-xl border border-slate-200 bg-white p-3.5 flex items-start gap-3"
              >
                <div className="w-7 h-7 rounded-lg bg-slate-100 text-slate-700 flex items-center justify-center shrink-0">
                  <MessageSquare className="w-4 h-4" />
                </div>
                <div className="flex-1 min-w-0 space-y-0.5">
                  <div className="flex items-center justify-between gap-2 flex-wrap">
                    <span className="text-xs font-semibold text-slate-800">
                      {event.direction === 'inbound' ? 'Customer Message' : 'Agent Reply'}
                      {event.provider ? ` · ${event.provider}` : ''}
                    </span>
                    <span className="text-[10px] font-mono text-slate-400">
                      {formatOrgTime(event.occurredAt, orgTimezone)}
                    </span>
                  </div>
                  <p className="text-xs text-slate-600">{event.body}</p>
                </div>
              </div>
            )
          })
        )}
      </div>

      <p className="text-[11px] text-slate-500 text-center pt-1">
        Bookings will appear in this timeline automatically once the Booking module (P6-1) is enabled.
      </p>
    </div>
  )
}
