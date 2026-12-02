'use client'

import React from 'react'
import {
  Search,
  Megaphone,
  MessageSquare,
  CalendarDays,
  FileText,
  Car,
  Settings,
  Building2,
} from 'lucide-react'
import { BusinessProfile } from '../data/mockData'
import { BRAND } from '../config/brand'

interface SettingsViewProps {
  currentProfile: BusinessProfile
  userEmail: string | null
  onToggleModule: (moduleKey: keyof BusinessProfile['activeModules']) => void
}

interface ModuleDefinition {
  key: keyof BusinessProfile['activeModules']
  group: 'core' | 'business'
  title: string
  description: string
  icon: React.ElementType
}

const MODULE_CATALOG: ModuleDefinition[] = [
  {
    key: 'seo',
    group: 'core',
    title: 'SEO Intelligence',
    description: 'Site audits, prioritized technical fixes, AI articles, and keyword tracking.',
    icon: Search,
  },
  {
    key: 'ads',
    group: 'core',
    title: 'Meta Ads Manager',
    description: 'Creative scoring, campaign setup, and automated budget optimization.',
    icon: Megaphone,
  },
  {
    key: 'leads',
    group: 'core',
    title: 'Unified Leads Inbox',
    description: 'WhatsApp, Instagram, and Facebook Messenger in one shared inbox.',
    icon: MessageSquare,
  },
  {
    key: 'bookings',
    group: 'business',
    title: 'Bookings & Appointments',
    description: 'Services catalog, staff availability, and embeddable booking widget.',
    icon: CalendarDays,
  },
  {
    key: 'forms',
    group: 'business',
    title: 'Forms & Quotes',
    description: 'Custom intake forms, quote estimator, and public `/api/v1` submissions.',
    icon: FileText,
  },
  {
    key: 'rentals',
    group: 'business',
    title: 'Rental Fleet & Listings',
    description: 'Inventory catalog, daily rates, and availability inquiry management.',
    icon: Car,
  },
]

export const SettingsView: React.FC<SettingsViewProps> = ({
  currentProfile,
  userEmail,
  onToggleModule,
}) => {
  const coreModules = MODULE_CATALOG.filter((m) => m.group === 'core')
  const businessModules = MODULE_CATALOG.filter((m) => m.group === 'business')

  const renderModuleRow = (mod: ModuleDefinition) => {
    const Icon = mod.icon
    const enabled = currentProfile.activeModules[mod.key]

    return (
      <div
        key={mod.key}
        className="p-4 rounded-xl bg-slate-50 border border-slate-200 flex items-center justify-between gap-4"
      >
        <div className="flex items-start gap-3 min-w-0">
          <div className="w-9 h-9 rounded-lg bg-white border border-slate-200 text-slate-700 flex items-center justify-center shrink-0">
            <Icon className="w-4 h-4" />
          </div>
          <div className="min-w-0">
            <div className="text-sm font-semibold text-slate-900">{mod.title}</div>
            <p className="text-xs text-slate-500 mt-0.5">{mod.description}</p>
          </div>
        </div>

        <button
          type="button"
          role="switch"
          aria-checked={enabled}
          aria-label={`Toggle ${mod.title}`}
          onClick={() => onToggleModule(mod.key)}
          className={`relative inline-flex h-6 w-11 shrink-0 cursor-pointer rounded-full border-2 border-transparent transition-colors focus:outline-none focus:ring-2 focus:ring-slate-900 focus:ring-offset-2 ${
            enabled ? 'bg-slate-900' : 'bg-slate-300'
          }`}
        >
          <span
            className={`pointer-events-none inline-block h-5 w-5 transform rounded-full bg-white shadow-xs transition-transform ${
              enabled ? 'translate-x-5' : 'translate-x-0'
            }`}
          />
        </button>
      </div>
    )
  }

  return (
    <div className="space-y-6 max-w-4xl mx-auto py-2">
      <div className="clean-card p-6 sm:p-8 bg-white space-y-2">
        <div className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-md bg-slate-100 border border-slate-200 text-slate-700 text-xs font-semibold">
          <Settings className="w-3.5 h-3.5" />
          <span>WORKSPACE SETTINGS</span>
        </div>
        <h2 className="text-xl sm:text-2xl font-bold text-slate-900 tracking-tight">
          Modules &amp; Organization Preferences
        </h2>
        <p className="text-xs sm:text-sm text-slate-600">
          Enable or disable {BRAND.name} modules for <strong>{currentProfile.name}</strong>. Your sidebar updates automatically.
        </p>
      </div>

      {/* Organization Summary */}
      <div className="clean-card p-6 bg-white flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div className="flex items-center gap-3">
          <div className="w-10 h-10 rounded-lg bg-slate-900 text-white flex items-center justify-center shrink-0">
            <Building2 className="w-5 h-5" />
          </div>
          <div>
            <div className="text-sm font-bold text-slate-900">{currentProfile.name}</div>
            <div className="text-xs text-slate-500">{currentProfile.category}</div>
          </div>
        </div>
        <div className="text-xs text-slate-500 bg-slate-50 border border-slate-200 px-3 py-1.5 rounded-lg">
          {userEmail ? 'Synced to Supabase org_modules' : 'Demo session (sign in to persist)'}
        </div>
      </div>

      {/* Core Growth Engine Toggles */}
      <div className="clean-card p-6 bg-white space-y-4">
        <div className="pb-3 border-b border-slate-100">
          <h3 className="text-sm font-bold text-slate-900">Core Growth Engine</h3>
          <p className="text-xs text-slate-500 mt-0.5">
            Primary marketing capabilities for search, ads, and customer messaging.
          </p>
        </div>
        <div className="space-y-3">{coreModules.map(renderModuleRow)}</div>
      </div>

      {/* Plug-and-Play Business Modules */}
      <div className="clean-card p-6 bg-white space-y-4">
        <div className="pb-3 border-b border-slate-100">
          <h3 className="text-sm font-bold text-slate-900">Plug-and-Play Business Modules</h3>
          <p className="text-xs text-slate-500 mt-0.5">
            Turn operational modules on or off depending on your business type.
          </p>
        </div>
        <div className="space-y-3">{businessModules.map(renderModuleRow)}</div>
      </div>
    </div>
  )
}
