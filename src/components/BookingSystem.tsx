import React, { useState } from 'react'
import {
  Sparkles,
  ExternalLink,
  X,
} from 'lucide-react'
import confetti from 'canvas-confetti'
import { BookingAppointment, BusinessProfile } from '../data/mockData'

interface BookingSystemProps {
  currentProfile: BusinessProfile
  bookings: BookingAppointment[]
  onAddBooking: (booking: BookingAppointment) => void
}

export const BookingSystem: React.FC<BookingSystemProps> = ({
  bookings,
  onAddBooking,
}) => {
  const [showClientWidgetModal, setShowClientWidgetModal] = useState(false)

  // Booking Widget Form State
  const [selectedService, setSelectedService] = useState('Signature Balayage & Blowdry')
  const [selectedStaff, setSelectedStaff] = useState('Sarah Jenkins')
  const [selectedDate, setSelectedDate] = useState('2026-10-15')
  const [selectedTimeSlot, setSelectedTimeSlot] = useState('11:00 AM')
  const [clientNameInput, setClientNameInput] = useState('')
  const [clientPhoneInput, setClientPhoneInput] = useState('')
  const [clientEmailInput, setClientEmailInput] = useState('')

  const servicesCatalogue = [
    { name: 'Signature Balayage & Blowdry', duration: '90 mins', price: '$220', staff: 'Sarah Jenkins' },
    { name: 'Precision Fade & Hot Towel Shave', duration: '45 mins', price: '$65', staff: 'Marco Rossi' },
    { name: 'Hydra-Gloss Treatment + Style', duration: '60 mins', price: '$145', staff: 'Sarah Jenkins' },
    { name: 'Full Color Correction & Restructure', duration: '120 mins', price: '$310', staff: 'Sarah Jenkins' },
  ]

  const handleCompleteTestBooking = (e: React.FormEvent) => {
    e.preventDefault()
    if (!clientNameInput.trim()) return

    const newAppointment: BookingAppointment = {
      id: `b-${Date.now().toString().slice(-4)}`,
      clientName: clientNameInput.trim(),
      serviceName: selectedService,
      staffMember: selectedStaff,
      date: selectedDate,
      time: selectedTimeSlot,
      status: 'Confirmed',
      price: servicesCatalogue.find((s) => s.name === selectedService)?.price || '$150',
      clientEmail: clientEmailInput || 'client@example.com',
      clientPhone: clientPhoneInput || '+1 415 555 9011',
    }

    onAddBooking(newAppointment)
    setShowClientWidgetModal(false)
    setClientNameInput('')
    setClientPhoneInput('')
    setClientEmailInput('')
    confetti({ particleCount: 65, spread: 70 })
  }

  return (
    <div className="space-y-6 max-w-6xl mx-auto py-2">
      {/* Header */}
      <div className="clean-card p-6 sm:p-8 space-y-4 bg-white">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div className="space-y-1.5">
            <div className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-md bg-slate-100 border border-slate-200 text-slate-700 text-xs font-semibold">
              <Sparkles className="w-3.5 h-3.5 text-blue-600" />
              <span>BOOKING &amp; APPOINTMENT SYSTEM</span>
            </div>
            <h2 className="text-xl sm:text-2xl font-bold text-slate-900 tracking-tight">
              Appointment Scheduling Engine
            </h2>
            <p className="text-xs sm:text-sm text-slate-600 leading-relaxed max-w-2xl">
              Self-serve calendar for salons, barbers, and clinics. Synchronizes bookings directly with your dashboard and unified inbox.
            </p>
          </div>

          <button
            onClick={() => setShowClientWidgetModal(true)}
            className="px-4 py-2.5 rounded-lg bg-slate-900 hover:bg-slate-800 text-white font-medium text-xs transition-all shadow-xs flex items-center gap-2 cursor-pointer shrink-0"
          >
            <ExternalLink className="w-4 h-4 stroke-[2.2]" />
            <span>Test Client Booking Widget</span>
          </button>
        </div>
      </div>

      {/* Services & Scheduled Appointments Grid */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
        {/* Left Column: Services Catalogue (4 cols) */}
        <div className="lg:col-span-4 clean-card p-6 space-y-4">
          <div className="pb-3 border-b border-slate-200">
            <h3 className="text-sm font-bold text-slate-900">Configured Services</h3>
            <p className="text-xs text-slate-500 mt-0.5">Offered services &amp; pricing</p>
          </div>

          <div className="space-y-2.5">
            {servicesCatalogue.map((srv, i) => (
              <div
                key={i}
                className="p-3.5 rounded-lg bg-slate-50 border border-slate-200 flex items-center justify-between"
              >
                <div>
                  <div className="text-xs font-semibold text-slate-900">{srv.name}</div>
                  <div className="text-[11px] text-slate-500 mt-0.5">
                    {srv.duration} · {srv.staff}
                  </div>
                </div>
                <div className="text-xs font-bold text-slate-900 font-mono">{srv.price}</div>
              </div>
            ))}
          </div>
        </div>

        {/* Right Column: Scheduled Bookings (8 cols) */}
        <div className="lg:col-span-8 clean-card overflow-hidden">
          <div className="p-5 border-b border-slate-200 flex justify-between items-center">
            <div>
              <h3 className="text-sm font-bold text-slate-900">Upcoming Bookings</h3>
              <p className="text-xs text-slate-500">Live appointments received from web &amp; chat widgets.</p>
            </div>
            <span className="text-xs font-mono text-slate-700 font-bold bg-slate-100 px-2.5 py-0.5 rounded border border-slate-200">
              {bookings.length} Booked
            </span>
          </div>

          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead className="bg-slate-50 text-slate-600 uppercase font-mono text-[10px] border-b border-slate-200">
                <tr>
                  <th className="py-3 px-5 font-semibold">Client</th>
                  <th className="py-3 px-5 font-semibold">Service</th>
                  <th className="py-3 px-5 font-semibold">Staff</th>
                  <th className="py-3 px-5 font-semibold">Slot</th>
                  <th className="py-3 px-5 font-semibold">Price</th>
                  <th className="py-3 px-5 font-semibold">Status</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 text-slate-700">
                {bookings.map((b) => (
                  <tr key={b.id} className="hover:bg-slate-50/80 transition-colors">
                    <td className="py-3 px-5 font-medium text-slate-900">
                      <div>{b.clientName}</div>
                      <div className="text-[11px] text-slate-500 font-mono">{b.clientPhone}</div>
                    </td>
                    <td className="py-3 px-5 text-slate-700">{b.serviceName}</td>
                    <td className="py-3 px-5 text-slate-500">{b.staffMember}</td>
                    <td className="py-3 px-5 font-mono text-slate-800">
                      {b.date} · {b.time}
                    </td>
                    <td className="py-3 px-5 font-mono text-slate-900 font-bold">{b.price}</td>
                    <td className="py-3 px-5">
                      <span className="text-[10px] font-semibold px-2 py-0.5 rounded bg-emerald-50 text-emerald-800 border border-emerald-200">
                        {b.status}
                      </span>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      </div>

      {/* Client-Facing Booking Widget Modal */}
      {showClientWidgetModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/40 backdrop-blur-xs p-4 overflow-y-auto">
          <div className="w-full max-w-lg rounded-xl bg-white border border-slate-200 p-6 sm:p-7 shadow-2xl space-y-4 my-8">
            <div className="flex items-center justify-between pb-3 border-b border-slate-200">
              <div>
                <span className="text-[10px] font-mono text-slate-500 uppercase">Interactive Preview</span>
                <h3 className="text-base font-bold text-slate-900">Book an Appointment</h3>
              </div>
              <button
                onClick={() => setShowClientWidgetModal(false)}
                className="text-slate-400 hover:text-slate-600 cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <form onSubmit={handleCompleteTestBooking} className="space-y-3.5">
              <div>
                <label className="text-xs font-medium text-slate-700 block mb-1">Select Service</label>
                <select
                  value={selectedService}
                  onChange={(e) => setSelectedService(e.target.value)}
                  className="w-full p-2.5 rounded-lg bg-slate-50 border border-slate-300 text-xs text-slate-900 focus:outline-none focus:border-slate-900"
                >
                  {servicesCatalogue.map((s, i) => (
                    <option key={i} value={s.name}>
                      {s.name} ({s.duration} - {s.price})
                    </option>
                  ))}
                </select>
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="text-xs font-medium text-slate-700 block mb-1">Date</label>
                  <input
                    type="date"
                    value={selectedDate}
                    onChange={(e) => setSelectedDate(e.target.value)}
                    className="w-full p-2.5 rounded-lg bg-slate-50 border border-slate-300 text-xs text-slate-900 focus:outline-none focus:border-slate-900"
                  />
                </div>

                <div>
                  <label className="text-xs font-medium text-slate-700 block mb-1">Time</label>
                  <select
                    value={selectedTimeSlot}
                    onChange={(e) => setSelectedTimeSlot(e.target.value)}
                    className="w-full p-2.5 rounded-lg bg-slate-50 border border-slate-300 text-xs text-slate-900 focus:outline-none focus:border-slate-900"
                  >
                    <option value="09:30 AM">09:30 AM</option>
                    <option value="11:00 AM">11:00 AM</option>
                    <option value="02:15 PM">02:15 PM</option>
                    <option value="04:30 PM">04:30 PM</option>
                  </select>
                </div>
              </div>

              <div className="space-y-2.5 pt-2 border-t border-slate-200">
                <input
                  type="text"
                  required
                  placeholder="Full Name (e.g. Jessica Taylor)"
                  value={clientNameInput}
                  onChange={(e) => setClientNameInput(e.target.value)}
                  className="w-full p-2.5 rounded-lg bg-slate-50 border border-slate-300 text-xs text-slate-900 focus:outline-none focus:border-slate-900"
                />
                <input
                  type="tel"
                  placeholder="Phone number"
                  value={clientPhoneInput}
                  onChange={(e) => setClientPhoneInput(e.target.value)}
                  className="w-full p-2.5 rounded-lg bg-slate-50 border border-slate-300 text-xs text-slate-900 focus:outline-none focus:border-slate-900"
                />
              </div>

              <button
                type="submit"
                className="w-full py-2.5 rounded-lg bg-slate-900 hover:bg-slate-800 text-white font-medium text-xs transition-all shadow-xs cursor-pointer"
              >
                Confirm Appointment &amp; Sync to Dashboard
              </button>
            </form>
          </div>
        </div>
      )}
    </div>
  )
}
