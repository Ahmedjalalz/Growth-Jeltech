import React, { useState } from 'react'
import Link from 'next/link'
import {
  Compass,
  Bot,
  ChevronDown,
  Bell,
  Search,
  CheckCircle2,
  AlertTriangle,
  ShieldCheck,
  Truck,
  Scissors,
  Car,
  X,
  Plus,
  LogIn,
  LogOut,
} from 'lucide-react'
import { BusinessProfile } from '../data/mockData'
import { BRAND } from '../config/brand'

interface NavbarProps {
  profiles: BusinessProfile[]
  currentProfile: BusinessProfile
  onSelectProfile: (profile: BusinessProfile) => void
  autopilotEnabled: boolean
  onToggleAutopilot: () => void
  onOpenQuickScan: () => void
  userEmail: string | null
  onSignOut?: () => void
}

export const Navbar: React.FC<NavbarProps> = ({
  profiles,
  currentProfile,
  onSelectProfile,
  autopilotEnabled,
  onToggleAutopilot,
  onOpenQuickScan,
  userEmail,
  onSignOut,
}) => {
  const [profileDropdownOpen, setProfileDropdownOpen] = useState(false)
  const [notificationsOpen, setNotificationsOpen] = useState(false)

  const renderProfileIcon = (iconType: string, className = 'w-4 h-4') => {
    switch (iconType) {
      case 'truck':
        return <Truck className={className} />
      case 'scissors':
        return <Scissors className={className} />
      case 'car':
        return <Car className={className} />
      default:
        return <Compass className={className} />
    }
  }

  const recentAiActions = [
    {
      time: '4m ago',
      title: 'Ad Budget Scaled',
      desc: 'Top Reel achieved 5.6x ROAS. Automated budget bump of +25% applied.',
      type: 'success',
    },
    {
      time: '18m ago',
      title: 'Low-ROAS Ad Paused',
      desc: 'Single Image ad paused at 0.86x ROAS to prevent budget waste.',
      type: 'warning',
    },
    {
      time: '34m ago',
      title: 'Omnichannel Lead Qualified',
      desc: 'Sent corporate moving intake quote link to Marcus Sterling on WhatsApp.',
      type: 'info',
    },
  ]

  return (
    <header className="sticky top-0 z-40 w-full bg-white border-b border-slate-200 shadow-xs">
      <div className="max-w-[1600px] mx-auto flex h-16 items-center justify-between px-6 sm:px-8">
        {/* Brand & Active Workspace Switcher */}
        <div className="flex items-center gap-5">
          <div className="flex items-center gap-3">
            <div className="w-9 h-9 rounded-lg bg-slate-900 flex items-center justify-center text-white shadow-xs">
              <Compass className="w-5 h-5 stroke-[2.2]" />
            </div>
            <div className="flex flex-col">
              <div className="flex items-center gap-2">
                <span className="text-base font-bold tracking-tight text-slate-900">
                  {BRAND.name}
                </span>
                <span className="text-[10px] font-mono font-semibold px-1.5 py-0.5 rounded bg-slate-100 text-slate-700 border border-slate-200">
                  AI
                </span>
              </div>
              <span className="text-[11px] tracking-normal text-slate-500 font-medium">
                {BRAND.tagline}
              </span>
            </div>
          </div>

          <div className="h-5 w-px bg-slate-200 hidden md:block" />

          {/* Business Switcher Dropdown */}
          <div className="relative hidden md:block">
            <button
              onClick={() => setProfileDropdownOpen(!profileDropdownOpen)}
              className="flex items-center gap-2.5 px-3 py-1.5 rounded-lg bg-slate-50 border border-slate-200 hover:bg-slate-100 text-slate-800 transition-all cursor-pointer"
            >
              <div className={`w-6 h-6 rounded flex items-center justify-center font-bold text-xs border ${currentProfile.badgeColor}`}>
                {renderProfileIcon(currentProfile.iconType, 'w-3.5 h-3.5')}
              </div>
              <div className="text-left">
                <div className="text-xs font-semibold text-slate-900 leading-tight">
                  {currentProfile.name}
                </div>
                <div className="text-[10px] text-slate-500 leading-tight">
                  {currentProfile.category}
                </div>
              </div>
              <ChevronDown className="w-3.5 h-3.5 text-slate-500 ml-1" />
            </button>

            {profileDropdownOpen && (
              <div className="absolute left-0 mt-2 w-80 rounded-xl bg-white border border-slate-200 shadow-xl p-2 z-50">
                <div className="px-3 py-2 text-[11px] font-semibold text-slate-400 uppercase tracking-wider">
                  {userEmail ? 'Your Organizations' : 'Select Active Business Demo'}
                </div>
                <div className="space-y-1">
                  {profiles.map((p) => (
                    <button
                      key={p.id}
                      onClick={() => {
                        onSelectProfile(p)
                        setProfileDropdownOpen(false)
                      }}
                      className={`w-full flex items-center gap-3 p-2.5 rounded-lg text-left transition-all cursor-pointer ${
                        p.id === currentProfile.id
                          ? 'bg-blue-50/70 border border-blue-200 text-slate-900 font-medium'
                          : 'hover:bg-slate-50 text-slate-700'
                      }`}
                    >
                      <div className={`w-8 h-8 rounded-lg flex items-center justify-center border shrink-0 ${p.badgeColor}`}>
                        {renderProfileIcon(p.iconType, 'w-4 h-4')}
                      </div>
                      <div className="flex-1 min-w-0">
                        <div className="text-xs font-semibold text-slate-900 flex items-center justify-between">
                          <span className="truncate">{p.name}</span>
                          {p.id === currentProfile.id && (
                            <span className="text-[9px] text-blue-700 font-mono font-bold bg-blue-50 border border-blue-200 px-1.5 py-0.5 rounded">
                              ACTIVE
                            </span>
                          )}
                        </div>
                        <div className="text-[11px] text-slate-500 truncate mt-0.5">{p.category}</div>
                      </div>
                    </button>
                  ))}
                </div>
                {userEmail && (
                  <div className="mt-2 pt-2 border-t border-slate-100">
                    <Link
                      href="/onboarding"
                      onClick={() => setProfileDropdownOpen(false)}
                      className="w-full flex items-center gap-2 px-3 py-2 rounded-lg text-xs font-medium text-slate-700 hover:bg-slate-50"
                    >
                      <Plus className="w-3.5 h-3.5" />
                      <span>Create New Business</span>
                    </Link>
                  </div>
                )}
              </div>
            )}
          </div>
        </div>

        {/* Right Controls */}
        <div className="flex items-center gap-3">
          {/* Autopilot Status Badge & Toggle */}
          <button
            onClick={onToggleAutopilot}
            className={`flex items-center gap-2 px-3 py-1.5 rounded-lg text-xs font-medium border transition-all cursor-pointer ${
              autopilotEnabled
                ? 'bg-emerald-50 border-emerald-200 text-emerald-800'
                : 'bg-slate-100 border-slate-200 text-slate-600'
            }`}
            title="Click to toggle between autonomous execution and manual approval"
          >
            <Bot className={`w-3.5 h-3.5 ${autopilotEnabled ? 'text-emerald-700' : 'text-slate-500'}`} />
            <span className="hidden sm:inline">AI Pilot:</span>
            <strong className="font-semibold">{autopilotEnabled ? 'Autonomous' : 'Manual'}</strong>
            <span className={`w-2 h-2 rounded-full ${autopilotEnabled ? 'bg-emerald-600' : 'bg-slate-400'}`} />
          </button>

          {/* Quick Growth Scan Action */}
          <button
            onClick={onOpenQuickScan}
            className="flex items-center gap-2 px-3.5 py-1.5 rounded-lg bg-slate-900 hover:bg-slate-800 text-white font-medium text-xs transition-all shadow-xs cursor-pointer"
          >
            <Search className="w-3.5 h-3.5 stroke-[2.2]" />
            <span className="hidden sm:inline">Run Growth Scan</span>
            <span className="sm:hidden">Scan</span>
          </button>

          {/* Notification Center */}
          <div className="relative">
            <button
              onClick={() => setNotificationsOpen(!notificationsOpen)}
              className="relative p-2 rounded-lg bg-white border border-slate-200 text-slate-600 hover:text-slate-900 hover:bg-slate-50 transition-all cursor-pointer"
              aria-label="View notifications"
            >
              <Bell className="w-4 h-4" />
              <span className="absolute top-1.5 right-1.5 w-2 h-2 rounded-full bg-blue-600 ring-2 ring-white" />
            </button>

            {notificationsOpen && (
              <div className="absolute right-0 mt-2 w-80 sm:w-96 rounded-xl bg-white border border-slate-200 shadow-2xl p-4 z-50">
                <div className="flex items-center justify-between pb-3 border-b border-slate-100">
                  <div className="flex items-center gap-2">
                    <ShieldCheck className="w-4 h-4 text-blue-600" />
                    <span className="text-xs font-bold text-slate-900 uppercase tracking-wider">
                      Autonomous Activity Feed
                    </span>
                  </div>
                  <button
                    onClick={() => setNotificationsOpen(false)}
                    className="text-slate-400 hover:text-slate-600 cursor-pointer"
                  >
                    <X className="w-4 h-4" />
                  </button>
                </div>

                <div className="divide-y divide-slate-100 my-2">
                  {recentAiActions.map((action, i) => (
                    <div key={i} className="py-2.5 text-xs space-y-1">
                      <div className="flex items-center justify-between text-[11px]">
                        <span className="font-semibold text-slate-800 flex items-center gap-1.5">
                          {action.type === 'success' && <CheckCircle2 className="w-3.5 h-3.5 text-emerald-600" />}
                          {action.type === 'warning' && <AlertTriangle className="w-3.5 h-3.5 text-amber-600" />}
                          {action.type === 'info' && <Bot className="w-3.5 h-3.5 text-blue-600" />}
                          {action.title}
                        </span>
                        <span className="text-slate-400">{action.time}</span>
                      </div>
                      <p className="text-slate-600 text-xs leading-relaxed pl-5">
                        {action.desc}
                      </p>
                    </div>
                  ))}
                </div>

                <div className="pt-2 border-t border-slate-100 text-center">
                  <span className="text-[11px] text-slate-500 flex items-center justify-center gap-1.5">
                    <ShieldCheck className="w-3.5 h-3.5 text-emerald-600" />
                    Continuous monitoring running across channels
                  </span>
                </div>
              </div>
            )}
          </div>

          {userEmail ? (
            <button
              onClick={onSignOut}
              title={`Signed in as ${userEmail}`}
              className="flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-white border border-slate-200 hover:bg-slate-50 text-slate-700 text-xs font-medium cursor-pointer"
            >
              <LogOut className="w-3.5 h-3.5" />
              <span className="hidden lg:inline">Sign Out</span>
            </button>
          ) : (
            <Link
              href="/login"
              className="flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-white border border-slate-200 hover:bg-slate-50 text-slate-700 text-xs font-medium"
            >
              <LogIn className="w-3.5 h-3.5" />
              <span>Sign In</span>
            </Link>
          )}
        </div>
      </div>
    </header>
  )
}
