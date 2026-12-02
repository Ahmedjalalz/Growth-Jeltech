import React from 'react'
import {
  LayoutDashboard,
  Search,
  Megaphone,
  MessageSquare,
  CalendarDays,
  FileText,
  Car,
  Code2,
  Sliders,
  ChevronRight,
  Settings,
} from 'lucide-react'
import { BusinessProfile } from '../data/mockData'

export type NavTabId =
  | 'overview'
  | 'seo'
  | 'ads'
  | 'leads'
  | 'bookings'
  | 'forms'
  | 'rentals'
  | 'api'
  | 'settings'
  | 'modules'

interface SidebarProps {
  currentTab: NavTabId
  onSelectTab: (tab: NavTabId) => void
  currentProfile: BusinessProfile
  unreadLeadCount: number
}

export const Sidebar: React.FC<SidebarProps> = ({
  currentTab,
  onSelectTab,
  currentProfile,
  unreadLeadCount,
}) => {
  const coreModules: {
    id: NavTabId
    label: string
    icon: React.ElementType
    badge?: string
    enabledKey?: keyof BusinessProfile['activeModules']
  }[] = [
    { id: 'overview', label: 'Dashboard', icon: LayoutDashboard },
    { id: 'seo', label: 'SEO Intelligence', icon: Search, badge: '84%', enabledKey: 'seo' },
    { id: 'ads', label: 'Meta Ads Manager', icon: Megaphone, badge: '4.6x', enabledKey: 'ads' },
    {
      id: 'leads',
      label: 'Unified Inbox',
      icon: MessageSquare,
      badge: unreadLeadCount > 0 ? `${unreadLeadCount}` : undefined,
      enabledKey: 'leads',
    },
  ]

  const featureModules: {
    id: NavTabId
    label: string
    sublabel: string
    icon: React.ElementType
    enabledKey: keyof BusinessProfile['activeModules']
  }[] = [
    {
      id: 'bookings',
      label: 'Bookings',
      sublabel: 'Appointments & Schedule',
      icon: CalendarDays,
      enabledKey: 'bookings',
    },
    {
      id: 'forms',
      label: 'Forms & Quotes',
      sublabel: 'Intake & Estimator',
      icon: FileText,
      enabledKey: 'forms',
    },
    {
      id: 'rentals',
      label: 'Rental Fleet',
      sublabel: 'Units & Inventory',
      icon: Car,
      enabledKey: 'rentals',
    },
  ]

  const visibleCoreModules = coreModules.filter(
    (item) => !item.enabledKey || currentProfile.activeModules[item.enabledKey]
  )
  const visibleFeatureModules = featureModules.filter(
    (item) => currentProfile.activeModules[item.enabledKey]
  )

  return (
    <aside className="w-68 shrink-0 bg-white border-r border-slate-200 flex flex-col justify-between select-none">
      <div className="p-4 space-y-6 overflow-y-auto">
        {/* Core Growth Engine */}
        <div>
          <div className="px-3 mb-2 text-[11px] font-bold uppercase tracking-wider text-slate-400">
            Growth Engine
          </div>
          <div className="space-y-0.5">
            {visibleCoreModules.map((item) => {
              const Icon = item.icon
              const isActive = currentTab === item.id
              return (
                <button
                  key={item.id}
                  onClick={() => onSelectTab(item.id)}
                  className={`w-full flex items-center justify-between px-3 py-2 rounded-lg text-xs font-medium transition-all cursor-pointer ${
                    isActive
                      ? 'bg-slate-900 text-white shadow-xs'
                      : 'text-slate-600 hover:bg-slate-100 hover:text-slate-900'
                  }`}
                >
                  <div className="flex items-center gap-2.5">
                    <Icon className={`w-4 h-4 ${isActive ? 'text-white' : 'text-slate-500'}`} />
                    <span className="text-xs font-medium">{item.label}</span>
                  </div>
                  {item.badge && (
                    <span
                      className={`text-[10px] px-2 py-0.5 rounded-full font-mono font-bold ${
                        isActive
                          ? 'bg-slate-800 text-slate-200'
                          : 'bg-slate-100 text-slate-600 border border-slate-200'
                      }`}
                    >
                      {item.badge}
                    </span>
                  )}
                </button>
              )
            })}
          </div>
        </div>

        {/* Business Operational Modules (generated from enabled modules) */}
        <div>
          <div className="px-3 mb-2 flex items-center justify-between text-[11px] font-bold uppercase tracking-wider text-slate-400">
            <span>Business Modules</span>
            <button
              onClick={() => onSelectTab('settings')}
              className="text-blue-600 hover:text-blue-700 hover:underline cursor-pointer flex items-center gap-1 text-[11px] font-medium"
            >
              <Sliders className="w-3 h-3" />
              Configure
            </button>
          </div>
          {visibleFeatureModules.length > 0 ? (
            <div className="space-y-0.5">
              {visibleFeatureModules.map((item) => {
                const Icon = item.icon
                const isActive = currentTab === item.id
                return (
                  <button
                    key={item.id}
                    onClick={() => onSelectTab(item.id)}
                    className={`w-full flex items-center justify-between px-3 py-2 rounded-lg text-xs transition-all cursor-pointer text-left ${
                      isActive
                        ? 'bg-slate-900 text-white shadow-xs'
                        : 'text-slate-600 hover:bg-slate-100 hover:text-slate-900'
                    }`}
                  >
                    <div className="flex items-center gap-2.5 min-w-0">
                      <Icon className={`w-4 h-4 shrink-0 ${isActive ? 'text-white' : 'text-slate-500'}`} />
                      <div className="truncate">
                        <div className={`text-xs font-medium truncate ${isActive ? 'text-white' : 'text-slate-900'}`}>
                          {item.label}
                        </div>
                        <div className={`text-[10px] truncate ${isActive ? 'text-slate-300' : 'text-slate-500'}`}>
                          {item.sublabel}
                        </div>
                      </div>
                    </div>
                  </button>
                )
              })}
            </div>
          ) : (
            <button
              onClick={() => onSelectTab('settings')}
              className="w-full px-3 py-2.5 rounded-lg border border-dashed border-slate-200 text-left text-[11px] text-slate-500 hover:border-slate-300 hover:text-slate-700 cursor-pointer"
            >
              No business modules enabled. Click to enable in Settings.
            </button>
          )}
        </div>

        {/* Developer & Settings */}
        <div>
          <div className="px-3 mb-2 text-[11px] font-bold uppercase tracking-wider text-slate-400">
            Platform
          </div>
          <div className="space-y-0.5">
            <button
              onClick={() => onSelectTab('api')}
              className={`w-full flex items-center justify-between px-3 py-2 rounded-lg text-xs font-medium transition-all cursor-pointer ${
                currentTab === 'api'
                  ? 'bg-slate-900 text-white shadow-xs'
                  : 'text-slate-600 hover:bg-slate-100 hover:text-slate-900'
              }`}
            >
              <div className="flex items-center gap-2.5">
                <Code2 className={`w-4 h-4 ${currentTab === 'api' ? 'text-white' : 'text-slate-500'}`} />
                <span className="text-xs font-medium">Headless API &amp; Embeds</span>
              </div>
              <ChevronRight className="w-3.5 h-3.5 opacity-60" />
            </button>

            <button
              onClick={() => onSelectTab('settings')}
              className={`w-full flex items-center justify-between px-3 py-2 rounded-lg text-xs font-medium transition-all cursor-pointer ${
                currentTab === 'settings'
                  ? 'bg-slate-900 text-white shadow-xs'
                  : 'text-slate-600 hover:bg-slate-100 hover:text-slate-900'
              }`}
            >
              <div className="flex items-center gap-2.5">
                <Settings className={`w-4 h-4 ${currentTab === 'settings' ? 'text-white' : 'text-slate-500'}`} />
                <span className="text-xs font-medium">Settings &amp; Modules</span>
              </div>
              <ChevronRight className="w-3.5 h-3.5 opacity-60" />
            </button>
          </div>
        </div>
      </div>

      {/* Professional Engine Status Card Footer */}
      <div className="p-4 border-t border-slate-200 bg-slate-50">
        <div className="p-3 rounded-lg bg-white border border-slate-200 space-y-1 shadow-2xs">
          <div className="flex items-center justify-between">
            <span className="text-xs font-semibold text-slate-800 flex items-center gap-2">
              <span className="w-2 h-2 rounded-full bg-emerald-500" />
              Engine Online
            </span>
            <span className="text-[10px] font-mono text-slate-600 font-semibold bg-slate-100 border border-slate-200 px-1.5 py-0.5 rounded">
              v2.4
            </span>
          </div>
          <p className="text-[11px] text-slate-500 leading-normal">
            Meta Marketing API &amp; Google Indexing sync active.
          </p>
        </div>
      </div>
    </aside>
  )
}
