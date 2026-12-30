'use client'

import React, { useEffect, useState } from 'react'
import { useRouter } from 'next/navigation'
import { Navbar } from './components/Navbar'
import { Sidebar, NavTabId } from './components/Sidebar'
import { DashboardOverview } from './components/DashboardOverview'
import { SeoIntelligence } from './components/SeoIntelligence'
import { SmartAdsManager } from './components/SmartAdsManager'
import { UnifiedLeadsInbox } from './components/UnifiedLeadsInbox'
import { BookingSystem } from './components/BookingSystem'
import { FormQuoteBuilder } from './components/FormQuoteBuilder'
import { RentalListingManager } from './components/RentalListingManager'
import { DeveloperApiView } from './components/DeveloperApiView'
import { SettingsView } from './components/SettingsView'
import { ModuleSettingsModal } from './components/ModuleSettingsModal'
import { QuickScanModal } from './components/QuickScanModal'
import {
  BUSINESS_PROFILES,
  BusinessProfile,
  INITIAL_ADS,
  INITIAL_LEADS,
  INITIAL_SEO_ISSUES,
  INITIAL_KEYWORDS,
  INITIAL_BOOKINGS,
  INITIAL_SUBMISSIONS,
  INITIAL_RENTALS,
  MetaAdCampaign,
  UnifiedLeadConversation,
  SeoIssue,
  BookingAppointment,
  FormSubmission,
  RentalListing,
} from './data/mockData'
import { createBrowserSupabaseClient, isSupabaseConfigured } from './lib/supabase/client'
import { listUserOrgs, setOrgModuleEnabled, type ModuleKey, type OrgSummary } from './lib/orgs'

function orgToProfile(org: OrgSummary): BusinessProfile {
  const initials = org.name
    .split(/\s+/)
    .map((part) => part[0] ?? '')
    .join('')
    .toUpperCase()
    .slice(0, 2) || 'AB'

  return {
    id: org.id,
    name: org.name,
    category: `${org.role.toUpperCase()} · ${org.timezone}`,
    tagline: org.slug,
    website: 'https://amphibya.com',
    phone: '',
    initials,
    iconType: 'truck',
    badgeColor: 'bg-blue-50 text-blue-700 border-blue-200',
    activeModules: {
      seo: org.modules.seo,
      ads: org.modules.ads,
      leads: org.modules.inbox,
      bookings: org.modules.booking,
      forms: org.modules.forms,
      rentals: org.modules.rentals,
    },
  }
}

export const App: React.FC = () => {
  const router = useRouter()
  const [userEmail, setUserEmail] = useState<string | null>(null)
  // Profiles
  const [profiles, setProfiles] = useState<BusinessProfile[]>(BUSINESS_PROFILES)
  const [currentProfile, setCurrentProfile] = useState<BusinessProfile>(BUSINESS_PROFILES[0])

  // Navigation
  const [currentTab, setCurrentTab] = useState<NavTabId>('overview')
  const [liveUnreadLeadCount, setLiveUnreadLeadCount] = useState<number | null>(null)

  // Autopilot Mode
  const [autopilotEnabled, setAutopilotEnabled] = useState(true)

  // Datasets
  const [ads, setAds] = useState<MetaAdCampaign[]>(INITIAL_ADS)
  const [leads, setLeads] = useState<UnifiedLeadConversation[]>(INITIAL_LEADS)
  const [seoIssues, setSeoIssues] = useState<SeoIssue[]>(INITIAL_SEO_ISSUES)
  const [keywords] = useState(INITIAL_KEYWORDS)
  const [bookings, setBookings] = useState<BookingAppointment[]>(INITIAL_BOOKINGS)
  const [submissions, setSubmissions] = useState<FormSubmission[]>(INITIAL_SUBMISSIONS)
  const [rentals, setRentals] = useState<RentalListing[]>(INITIAL_RENTALS)

  // Modals
  const [modulesModalOpen, setModulesModalOpen] = useState(false)
  const [quickScanModalOpen, setQuickScanModalOpen] = useState(false)

  useEffect(() => {
    if (!isSupabaseConfigured()) return
    let active = true

    const loadSessionAndOrgs = async () => {
      try {
        const supabase = createBrowserSupabaseClient()
        const {
          data: { user },
        } = await supabase.auth.getUser()

        if (!active || !user) return
        setUserEmail(user.email ?? 'Signed in')

        const orgs = await listUserOrgs(supabase)
        if (!active) return

        if (orgs.length === 0) {
          router.push('/onboarding')
          return
        }

        const mapped = orgs.map(orgToProfile)
        const savedId = window.localStorage.getItem('amphibya_active_org_id')
        const preferred = mapped.find((p) => p.id === savedId) ?? mapped[0]
        setProfiles(mapped)
        setCurrentProfile(preferred)
      } catch {
        // Keep demo fallback if Supabase session lookup fails
      }
    }

    void loadSessionAndOrgs()
    return () => {
      active = false
    }
  }, [router])

  // Handlers
  const handleSelectProfile = (profile: BusinessProfile) => {
    setCurrentProfile(profile)
    if (userEmail) {
      window.localStorage.setItem('amphibya_active_org_id', profile.id)
    }
    // If current tab is a disabled module for this profile, redirect to overview
    if (
      (currentTab === 'bookings' && !profile.activeModules.bookings) ||
      (currentTab === 'forms' && !profile.activeModules.forms) ||
      (currentTab === 'rentals' && !profile.activeModules.rentals)
    ) {
      setCurrentTab('overview')
    }
  }

  const handleSignOut = async () => {
    if (!isSupabaseConfigured()) return
    const supabase = createBrowserSupabaseClient()
    await supabase.auth.signOut()
    window.localStorage.removeItem('amphibya_active_org_id')
    setUserEmail(null)
    setProfiles(BUSINESS_PROFILES)
    setCurrentProfile(BUSINESS_PROFILES[0])
    router.refresh()
  }

  const handleToggleAutopilot = () => {
    setAutopilotEnabled(!autopilotEnabled)
  }

  const handleFixSeoIssue = (id: string) => {
    setSeoIssues((prev) =>
      prev.map((issue) => (issue.id === id ? { ...issue, fixed: true } : issue))
    )
  }

  const handleAddBooking = (appointment: BookingAppointment) => {
    setBookings((prev) => [appointment, ...prev])
  }

  const handleAddSubmission = (submission: FormSubmission) => {
    setSubmissions((prev) => [submission, ...prev])
  }

  const handleUpdateSubmissionStatus = (
    id: string,
    status: FormSubmission['status']
  ) => {
    setSubmissions((prev) =>
      prev.map((s) => (s.id === id ? { ...s, status } : s))
    )
  }

  const handleAddRental = (rental: RentalListing) => {
    setRentals((prev) => [rental, ...prev])
  }

  const handleToggleRentalStatus = (id: string) => {
    setRentals((prev) =>
      prev.map((r) =>
        r.id === id
          ? {
              ...r,
              availableStatus: r.availableStatus === 'Available Now' ? 'Reserved' : 'Available Now',
            }
          : r
      )
    )
  }

  const handleToggleProfileModule = (moduleKey: keyof BusinessProfile['activeModules']) => {
    const nextEnabled = !currentProfile.activeModules[moduleKey]
    const updatedModules = {
      ...currentProfile.activeModules,
      [moduleKey]: nextEnabled,
    }

    const updatedProfile = {
      ...currentProfile,
      activeModules: updatedModules,
    }

    setCurrentProfile(updatedProfile)
    setProfiles((prev) =>
      prev.map((p) => (p.id === updatedProfile.id ? updatedProfile : p))
    )

    if (userEmail && isSupabaseConfigured()) {
      const dbModuleMap: Record<keyof BusinessProfile['activeModules'], ModuleKey> = {
        seo: 'seo',
        ads: 'ads',
        leads: 'inbox',
        bookings: 'booking',
        forms: 'forms',
        rentals: 'rentals',
      }
      const supabase = createBrowserSupabaseClient()
      void setOrgModuleEnabled(supabase, currentProfile.id, dbModuleMap[moduleKey], nextEnabled)
    }
  }

  const unreadLeadCount =
    liveUnreadLeadCount ?? leads.filter((l) => l.unread || l.status === 'Needs Reply').length

  return (
    <div className="min-h-screen bg-slate-50 text-slate-900 flex flex-col font-sans selection:bg-slate-900 selection:text-white">
      {/* Top Navbar */}
      <Navbar
        profiles={profiles}
        currentProfile={currentProfile}
        onSelectProfile={handleSelectProfile}
        autopilotEnabled={autopilotEnabled}
        onToggleAutopilot={handleToggleAutopilot}
        onOpenQuickScan={() => setQuickScanModalOpen(true)}
        userEmail={userEmail}
        onSignOut={handleSignOut}
      />

      {/* Main Layout Area */}
      <div className="flex-1 flex overflow-hidden">
        {/* Left Navigation Sidebar */}
        <Sidebar
          currentTab={currentTab}
          onSelectTab={(tab) => {
            if (tab === 'modules') {
              setCurrentTab('settings')
            } else {
              setCurrentTab(tab)
            }
          }}
          currentProfile={currentProfile}
          unreadLeadCount={unreadLeadCount}
        />

        {/* Dynamic Content View Area */}
        <main className="flex-1 overflow-y-auto p-4 sm:p-6 lg:p-8 max-w-[1600px] w-full mx-auto bg-slate-50">
          {currentTab === 'overview' && (
            <DashboardOverview
              currentProfile={currentProfile}
              ads={ads}
              leads={leads}
              seoIssues={seoIssues}
              onNavigate={(tab) => setCurrentTab(tab === 'modules' ? 'settings' : tab)}
              onRunAudit={() => setCurrentTab('seo')}
              onAutoFixSeo={() => {}}
            />
          )}

          {currentTab === 'seo' && (
            <SeoIntelligence
              currentProfile={currentProfile}
              seoIssues={seoIssues}
              keywords={keywords}
              onFixIssue={handleFixSeoIssue}
            />
          )}

          {currentTab === 'ads' && (
            <SmartAdsManager
              currentProfile={currentProfile}
              ads={ads}
              onUpdateAds={setAds}
            />
          )}

          {currentTab === 'leads' && (
            <UnifiedLeadsInbox
              currentProfile={currentProfile}
              userEmail={userEmail}
              leads={leads}
              submissions={submissions}
              onUpdateLeads={setLeads}
              onUnreadCountChange={setLiveUnreadLeadCount}
            />
          )}

          {currentTab === 'bookings' && (
            <BookingSystem
              currentProfile={currentProfile}
              bookings={bookings}
              onAddBooking={handleAddBooking}
            />
          )}

          {currentTab === 'forms' && (
            <FormQuoteBuilder
              currentProfile={currentProfile}
              userEmail={userEmail}
              submissions={submissions}
              onAddSubmission={handleAddSubmission}
              onUpdateSubmissionStatus={handleUpdateSubmissionStatus}
            />
          )}

          {currentTab === 'rentals' && (
            <RentalListingManager
              currentProfile={currentProfile}
              rentals={rentals}
              onAddRental={handleAddRental}
              onToggleStatus={handleToggleRentalStatus}
            />
          )}

          {currentTab === 'api' && (
            <DeveloperApiView currentProfile={currentProfile} />
          )}

          {currentTab === 'settings' && (
            <SettingsView
              currentProfile={currentProfile}
              userEmail={userEmail}
              onToggleModule={handleToggleProfileModule}
            />
          )}
        </main>
      </div>

      {/* Plug-and-Play Modules Configuration Modal */}
      <ModuleSettingsModal
        isOpen={modulesModalOpen}
        onClose={() => setModulesModalOpen(false)}
        currentProfile={currentProfile}
        onToggleModule={handleToggleProfileModule}
      />

      {/* Quick Growth Scan Modal */}
      <QuickScanModal
        isOpen={quickScanModalOpen}
        onClose={() => setQuickScanModalOpen(false)}
        currentProfile={currentProfile}
        onScanCompleted={() => {
          const unfixed = seoIssues.find((i) => !i.fixed)
          if (unfixed) {
            handleFixSeoIssue(unfixed.id)
          }
        }}
      />
    </div>
  )
}

export default App
