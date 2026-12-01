import React, { useState } from 'react'
import {
  Sparkles,
  Plus,
  Calendar,
  X,
} from 'lucide-react'
import confetti from 'canvas-confetti'
import { RentalListing, BusinessProfile } from '../data/mockData'

interface RentalListingManagerProps {
  currentProfile: BusinessProfile
  rentals: RentalListing[]
  onAddRental: (item: RentalListing) => void
  onToggleStatus: (id: string) => void
}

export const RentalListingManager: React.FC<RentalListingManagerProps> = ({
  rentals,
  onAddRental,
  onToggleStatus,
}) => {
  const [filterCategory, setFilterCategory] = useState<'ALL' | 'Supercar' | 'Luxury SUV' | 'Seaside Villa' | 'Penthouse'>('ALL')
  const [showAddModal, setShowAddModal] = useState(false)

  // Add asset form state
  const [newTitle, setNewTitle] = useState('')
  const [newCategory, setNewCategory] = useState<'Supercar' | 'Luxury SUV' | 'Seaside Villa' | 'Penthouse'>('Supercar')
  const [newRate, setNewRate] = useState('$850/day')
  const [newSpecs, setNewSpecs] = useState('Twin Turbo V8 · Carbon Package')
  const [newImage] = useState(
    'https://images.unsplash.com/photo-1544829099-b9a0c07fad1a?w=600&auto=format&fit=crop&q=80'
  )

  const filteredRentals = rentals.filter((r) => {
    if (filterCategory === 'ALL') return true
    return r.category === filterCategory
  })

  const handleCreateAsset = (e: React.FormEvent) => {
    e.preventDefault()
    if (!newTitle.trim()) return

    const newItem: RentalListing = {
      id: `r-${Date.now().toString().slice(-4)}`,
      title: newTitle.trim(),
      category: newCategory,
      ratePerDay: newRate,
      availableStatus: 'Available Now',
      image: newImage,
      specs: newSpecs,
      upcomingBookingsCount: 1,
    }

    onAddRental(newItem)
    setShowAddModal(false)
    setNewTitle('')
    confetti({ particleCount: 60, spread: 60 })
  }

  return (
    <div className="space-y-6 max-w-6xl mx-auto py-2">
      {/* Header Banner */}
      <div className="clean-card p-6 sm:p-8 space-y-5 bg-white">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div className="space-y-1.5">
            <div className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-md bg-slate-100 border border-slate-200 text-slate-700 text-xs font-semibold">
              <Sparkles className="w-3.5 h-3.5 text-blue-600" />
              <span>RENTAL &amp; LISTING MANAGEMENT</span>
            </div>
            <h2 className="text-xl sm:text-2xl font-bold text-slate-900 tracking-tight">
              Vehicle &amp; Property Fleet Listings
            </h2>
            <p className="text-xs sm:text-sm text-slate-600 leading-relaxed max-w-2xl">
              Manage premium rental inventory, configure daily pricing rates, and route availability requests into the unified inbox.
            </p>
          </div>

          <button
            onClick={() => setShowAddModal(true)}
            className="px-4 py-2.5 rounded-lg bg-slate-900 hover:bg-slate-800 text-white font-medium text-xs transition-all shadow-xs flex items-center gap-2 cursor-pointer shrink-0"
          >
            <Plus className="w-3.5 h-3.5 stroke-[2.2]" />
            <span>List New Asset</span>
          </button>
        </div>

        {/* Filter Pills */}
        <div className="flex flex-wrap items-center gap-2 pt-2 border-t border-slate-200">
          {(['ALL', 'Supercar', 'Luxury SUV', 'Seaside Villa', 'Penthouse'] as const).map((cat) => (
            <button
              key={cat}
              onClick={() => setFilterCategory(cat)}
              className={`px-3 py-1.5 rounded-md text-xs font-medium transition-all cursor-pointer ${
                filterCategory === cat
                  ? 'bg-slate-900 text-white shadow-2xs font-semibold'
                  : 'text-slate-600 hover:text-slate-900 bg-slate-100 border border-slate-200'
              }`}
            >
              {cat === 'ALL' ? 'All Units' : cat}
            </button>
          ))}
        </div>
      </div>

      {/* Inventory Grid */}
      <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-4">
        {filteredRentals.map((item) => (
          <div
            key={item.id}
            className="clean-card overflow-hidden flex flex-col justify-between bg-white"
          >
            <div>
              <div className="aspect-[16/10] relative overflow-hidden bg-slate-100">
                <img
                  src={item.image}
                  alt={item.title}
                  className="w-full h-full object-cover"
                />
                <div className="absolute top-2.5 left-2.5">
                  <span
                    className={`text-[10px] font-semibold px-2 py-0.5 rounded shadow-xs ${
                      item.availableStatus === 'Available Now'
                        ? 'bg-emerald-600 text-white'
                        : 'bg-amber-600 text-white'
                    }`}
                  >
                    {item.availableStatus}
                  </span>
                </div>
                <div className="absolute bottom-2.5 right-2.5">
                  <span className="text-xs font-bold font-mono text-white bg-slate-900/90 px-2 py-0.5 rounded">
                    {item.ratePerDay}
                  </span>
                </div>
              </div>

              <div className="p-4 space-y-1.5">
                <div className="text-[10px] text-slate-500 uppercase font-mono font-medium">{item.category}</div>
                <h3 className="text-xs font-bold text-slate-900 line-clamp-1">{item.title}</h3>
                <p className="text-[11px] text-slate-600 line-clamp-2 leading-relaxed">{item.specs}</p>
                <div className="pt-1.5 text-[11px] text-slate-500 flex items-center gap-1.5">
                  <Calendar className="w-3.5 h-3.5 text-slate-400" />
                  <span>{item.upcomingBookingsCount} active bookings</span>
                </div>
              </div>
            </div>

            <div className="p-4 pt-0">
              <button
                onClick={() => onToggleStatus(item.id)}
                className={`w-full py-2 rounded-lg text-xs font-medium transition-all cursor-pointer ${
                  item.availableStatus === 'Available Now'
                    ? 'bg-slate-100 hover:bg-slate-200 text-slate-700 border border-slate-200'
                    : 'bg-emerald-50 hover:bg-emerald-100 text-emerald-800 border border-emerald-200'
                }`}
              >
                {item.availableStatus === 'Available Now' ? 'Mark Reserved' : 'Set Available'}
              </button>
            </div>
          </div>
        ))}
      </div>

      {/* Modal */}
      {showAddModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/40 backdrop-blur-xs p-4 overflow-y-auto">
          <div className="w-full max-w-md rounded-xl bg-white border border-slate-200 p-6 shadow-2xl space-y-4 my-8">
            <div className="flex items-center justify-between pb-3 border-b border-slate-200">
              <h3 className="text-sm font-bold text-slate-900">Add Rental Asset</h3>
              <button
                onClick={() => setShowAddModal(false)}
                className="text-slate-400 hover:text-slate-600 cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <form onSubmit={handleCreateAsset} className="space-y-3">
              <input
                type="text"
                required
                placeholder="Asset Title (e.g. 2024 Porsche 911 GT3)"
                value={newTitle}
                onChange={(e) => setNewTitle(e.target.value)}
                className="w-full p-2.5 rounded-lg bg-slate-50 border border-slate-300 text-xs text-slate-900 focus:outline-none focus:border-slate-900"
              />

              <div className="grid grid-cols-2 gap-2.5">
                <select
                  value={newCategory}
                  onChange={(e) =>
                    setNewCategory(
                      e.target.value as 'Supercar' | 'Luxury SUV' | 'Seaside Villa' | 'Penthouse'
                    )
                  }
                  className="w-full p-2.5 rounded-lg bg-slate-50 border border-slate-300 text-xs text-slate-900 focus:outline-none focus:border-slate-900"
                >
                  <option value="Supercar">Supercar</option>
                  <option value="Luxury SUV">Luxury SUV</option>
                  <option value="Seaside Villa">Seaside Villa</option>
                  <option value="Penthouse">Penthouse</option>
                </select>

                <input
                  type="text"
                  required
                  placeholder="Daily Rate"
                  value={newRate}
                  onChange={(e) => setNewRate(e.target.value)}
                  className="w-full p-2.5 rounded-lg bg-slate-50 border border-slate-300 text-xs text-slate-900 focus:outline-none focus:border-slate-900"
                />
              </div>

              <input
                type="text"
                placeholder="Specifications"
                value={newSpecs}
                onChange={(e) => setNewSpecs(e.target.value)}
                className="w-full p-2.5 rounded-lg bg-slate-50 border border-slate-300 text-xs text-slate-900 focus:outline-none focus:border-slate-900"
              />

              <button
                type="submit"
                className="w-full py-2.5 rounded-lg bg-slate-900 hover:bg-slate-800 text-white font-medium text-xs transition-all shadow-xs cursor-pointer"
              >
                Publish Asset
              </button>
            </form>
          </div>
        </div>
      )}
    </div>
  )
}
