'use client'

import React, { useState } from 'react'
import { useRouter } from 'next/navigation'
import { Building2, ArrowRight, AlertCircle } from 'lucide-react'
import { BRAND } from '../../config/brand'
import { createBrowserSupabaseClient } from '../../lib/supabase/client'
import { createOrgWithDefaults } from '../../lib/orgs'

export default function OnboardingPage() {
  const router = useRouter()
  const [businessName, setBusinessName] = useState('')
  const [timezone, setTimezone] = useState('Asia/Karachi')
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState<string | null>(null)

  const handleCreateOrg = async (e: React.FormEvent) => {
    e.preventDefault()
    setError(null)
    setLoading(true)

    try {
      const supabase = createBrowserSupabaseClient()
      const {
        data: { user },
      } = await supabase.auth.getUser()

      if (!user) {
        router.push('/login')
        return
      }

      await createOrgWithDefaults(supabase, user.id, {
        name: businessName,
        timezone,
      })

      router.push('/')
      router.refresh()
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to create organization')
    } finally {
      setLoading(false)
    }
  }

  return (
    <div className="min-h-screen bg-slate-50 flex flex-col items-center justify-center p-4">
      <div className="w-full max-w-md clean-card p-8 bg-white space-y-5">
        <div className="space-y-1.5">
          <div className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-md bg-slate-100 border border-slate-200 text-slate-700 text-xs font-semibold">
            <Building2 className="w-3.5 h-3.5" />
            <span>{BRAND.name} · WORKSPACE SETUP</span>
          </div>
          <h1 className="text-xl font-bold text-slate-900">Create your business</h1>
          <p className="text-xs text-slate-500">
            Set up your first organization. You can switch or add more businesses later.
          </p>
        </div>

        {error && (
          <div className="p-3 rounded-lg bg-rose-50 border border-rose-200 text-rose-800 text-xs flex items-start gap-2">
            <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
            <span>{error}</span>
          </div>
        )}

        <form onSubmit={handleCreateOrg} className="space-y-4">
          <div>
            <label className="text-xs font-medium text-slate-700 block mb-1">Business Name</label>
            <input
              type="text"
              required
              minLength={2}
              value={businessName}
              onChange={(e) => setBusinessName(e.target.value)}
              placeholder="e.g. JelTech Studio"
              className="w-full p-2.5 rounded-lg bg-slate-50 border border-slate-300 text-xs text-slate-900 focus:outline-none focus:border-slate-900 focus:bg-white"
            />
          </div>

          <div>
            <label className="text-xs font-medium text-slate-700 block mb-1">Timezone</label>
            <select
              value={timezone}
              onChange={(e) => setTimezone(e.target.value)}
              className="w-full p-2.5 rounded-lg bg-slate-50 border border-slate-300 text-xs text-slate-900 focus:outline-none focus:border-slate-900"
            >
              <option value="Asia/Karachi">Asia/Karachi (PKT)</option>
              <option value="Pacific/Auckland">Pacific/Auckland (NZDT)</option>
              <option value="America/Los_Angeles">America/Los_Angeles (PT)</option>
              <option value="Europe/London">Europe/London (GMT)</option>
              <option value="UTC">UTC</option>
            </select>
          </div>

          <button
            type="submit"
            disabled={loading}
            className="w-full py-2.5 rounded-lg bg-slate-900 hover:bg-slate-800 text-white font-medium text-xs transition-all flex items-center justify-center gap-2 cursor-pointer disabled:opacity-50"
          >
            <span>{loading ? 'Creating workspace...' : 'Create Business & Continue'}</span>
            <ArrowRight className="w-3.5 h-3.5" />
          </button>
        </form>
      </div>
    </div>
  )
}
