import React from 'react'
import {
  Sparkles,
  CalendarDays,
  FileText,
  Car,
  Layers,
  X,
  Check,
} from 'lucide-react'
import confetti from 'canvas-confetti'
import { BusinessProfile } from '../data/mockData'

interface ModuleSettingsModalProps {
  isOpen: boolean
  onClose: () => void
  currentProfile: BusinessProfile
  onToggleModule: (moduleKey: keyof BusinessProfile['activeModules']) => void
}

export const ModuleSettingsModal: React.FC<ModuleSettingsModalProps> = ({
  isOpen,
  onClose,
  currentProfile,
  onToggleModule,
}) => {
  if (!isOpen) return null

  const handleToggle = (key: keyof BusinessProfile['activeModules']) => {
    onToggleModule(key)
    confetti({ particleCount: 30, spread: 45 })
  }

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/40 backdrop-blur-xs p-4 overflow-y-auto">
      <div className="w-full max-w-xl rounded-xl bg-white border border-slate-200 p-6 sm:p-7 shadow-2xl space-y-5 my-8">
        <div className="flex items-center justify-between pb-3 border-b border-slate-200">
          <div className="space-y-1">
            <div className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-md bg-slate-100 border border-slate-200 text-slate-700 text-xs font-semibold">
              <Sparkles className="w-3.5 h-3.5 text-blue-600" />
              <span>BUSINESS MODULES</span>
            </div>
            <h3 className="text-base font-bold text-slate-900">
              Configure Active Modules
            </h3>
            <p className="text-xs text-slate-500">
              Toggle operational features on or off for {currentProfile.name}.
            </p>
          </div>
          <button
            onClick={onClose}
            className="text-slate-400 hover:text-slate-600 cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Core Growth Engine Notice */}
        <div className="p-4 rounded-lg bg-slate-50 border border-slate-200 flex items-center justify-between">
          <div className="flex items-center gap-3">
            <div className="w-8 h-8 rounded-md bg-slate-200 text-slate-700 flex items-center justify-center shrink-0">
              <Layers className="w-4 h-4" />
            </div>
            <div>
              <div className="text-xs font-semibold text-slate-900">Core Growth Engine (SEO · Ads · Leads)</div>
              <p className="text-[11px] text-slate-500">Always active across all business tiers.</p>
            </div>
          </div>
          <span className="text-[10px] text-slate-700 font-mono bg-white border border-slate-200 px-2 py-0.5 rounded font-bold">
            ACTIVE
          </span>
        </div>

        {/* Feature Modules */}
        <div className="space-y-2.5">
          {/* Module 6.1 */}
          <div className="p-4 rounded-lg bg-slate-50 border border-slate-200 flex items-center justify-between gap-4">
            <div className="flex items-center gap-3">
              <div className="w-8 h-8 rounded-md bg-white border border-slate-200 text-slate-700 flex items-center justify-center shrink-0">
                <CalendarDays className="w-4 h-4" />
              </div>
              <div>
                <div className="text-xs font-semibold text-slate-900">6.1 Booking &amp; Appointments</div>
                <p className="text-[11px] text-slate-500">
                  Salons, barbers, clinics. Real-time calendar &amp; client widget.
                </p>
              </div>
            </div>

            <button
              onClick={() => handleToggle('bookings')}
              className={`px-3 py-1.5 rounded-md text-xs font-medium transition-all cursor-pointer flex items-center gap-1.5 ${
                currentProfile.activeModules.bookings
                  ? 'bg-slate-900 text-white shadow-2xs'
                  : 'bg-white hover:bg-slate-100 text-slate-700 border border-slate-200'
              }`}
            >
              {currentProfile.activeModules.bookings ? (
                <>
                  <Check className="w-3.5 h-3.5 text-emerald-400" />
                  <span>Enabled</span>
                </>
              ) : (
                <span>Enable</span>
              )}
            </button>
          </div>

          {/* Module 6.2 */}
          <div className="p-4 rounded-lg bg-slate-50 border border-slate-200 flex items-center justify-between gap-4">
            <div className="flex items-center gap-3">
              <div className="w-8 h-8 rounded-md bg-white border border-slate-200 text-slate-700 flex items-center justify-center shrink-0">
                <FileText className="w-4 h-4" />
              </div>
              <div>
                <div className="text-xs font-semibold text-slate-900">6.2 Custom Form &amp; Quotes</div>
                <p className="text-[11px] text-slate-500">
                  Intake submissions, moving quotes, school admissions.
                </p>
              </div>
            </div>

            <button
              onClick={() => handleToggle('forms')}
              className={`px-3 py-1.5 rounded-md text-xs font-medium transition-all cursor-pointer flex items-center gap-1.5 ${
                currentProfile.activeModules.forms
                  ? 'bg-slate-900 text-white shadow-2xs'
                  : 'bg-white hover:bg-slate-100 text-slate-700 border border-slate-200'
              }`}
            >
              {currentProfile.activeModules.forms ? (
                <>
                  <Check className="w-3.5 h-3.5 text-emerald-400" />
                  <span>Enabled</span>
                </>
              ) : (
                <span>Enable</span>
              )}
            </button>
          </div>

          {/* Module 6.3 */}
          <div className="p-4 rounded-lg bg-slate-50 border border-slate-200 flex items-center justify-between gap-4">
            <div className="flex items-center gap-3">
              <div className="w-8 h-8 rounded-md bg-white border border-slate-200 text-slate-700 flex items-center justify-center shrink-0">
                <Car className="w-4 h-4" />
              </div>
              <div>
                <div className="text-xs font-semibold text-slate-900">6.3 Rental &amp; Listings</div>
                <p className="text-[11px] text-slate-500">
                  Luxury vehicles, villas, units with availability calendars.
                </p>
              </div>
            </div>

            <button
              onClick={() => handleToggle('rentals')}
              className={`px-3 py-1.5 rounded-md text-xs font-medium transition-all cursor-pointer flex items-center gap-1.5 ${
                currentProfile.activeModules.rentals
                  ? 'bg-slate-900 text-white shadow-2xs'
                  : 'bg-white hover:bg-slate-100 text-slate-700 border border-slate-200'
              }`}
            >
              {currentProfile.activeModules.rentals ? (
                <>
                  <Check className="w-3.5 h-3.5 text-emerald-400" />
                  <span>Enabled</span>
                </>
              ) : (
                <span>Enable</span>
              )}
            </button>
          </div>
        </div>

        <div className="flex justify-end pt-3 border-t border-slate-200">
          <button
            onClick={onClose}
            className="px-5 py-2 rounded-lg bg-slate-900 hover:bg-slate-800 text-white font-medium text-xs cursor-pointer shadow-xs"
          >
            Done
          </button>
        </div>
      </div>
    </div>
  )
}
