import React, { useState } from 'react'
import {
  Sparkles,
  Send,
  Bot,
  User,
  Calendar,
  FileText,
  Tag,
} from 'lucide-react'
import confetti from 'canvas-confetti'
import { UnifiedLeadConversation, LeadMessage } from '../data/mockData'

interface UnifiedLeadsInboxProps {
  leads: UnifiedLeadConversation[]
  onUpdateLeads: (leads: UnifiedLeadConversation[]) => void
}

export const UnifiedLeadsInbox: React.FC<UnifiedLeadsInboxProps> = ({
  leads,
  onUpdateLeads,
}) => {
  const [selectedLeadId, setSelectedLeadId] = useState<string>(leads[0]?.id || '')
  const [channelFilter, setChannelFilter] = useState<'ALL' | 'WhatsApp' | 'Instagram' | 'Facebook'>('ALL')
  const [replyText, setReplyText] = useState('')
  const [isGeneratingAiReply, setIsGeneratingAiReply] = useState(false)

  const selectedLead = leads.find((l) => l.id === selectedLeadId) || leads[0]

  const filteredLeads = leads.filter((lead) => {
    if (channelFilter === 'ALL') return true
    return lead.channel === channelFilter
  })

  const handleSendMessage = (textToSend?: string) => {
    const text = textToSend || replyText
    if (!text.trim() || !selectedLead) return

    const newMessage: LeadMessage = {
      id: `msg-${Date.now()}`,
      sender: 'business',
      text: text.trim(),
      timestamp: 'Just now',
    }

    const updated = leads.map((l) => {
      if (l.id === selectedLead.id) {
        return {
          ...l,
          unread: false,
          status: 'AI Responded' as const,
          lastMessageSnippet: text.trim(),
          lastMessageTime: 'Just now',
          messages: [...l.messages, newMessage],
        }
      }
      return l
    })

    onUpdateLeads(updated)
    setReplyText('')
  }

  const handleGenerateAiResponse = () => {
    if (!selectedLead) return
    setIsGeneratingAiReply(true)

    setTimeout(() => {
      let smartReply = ''
      if (selectedLead.channel === 'Instagram') {
        smartReply = `Kia ora ${selectedLead.contactName}! Thanks for reaching out. Yes, our weekend crew has availability for this Saturday morning in Takapuna. For a 2-bedroom home, our fixed quote is $750-$850 NZD including full transit insurance. Would you like me to reserve the 9:00 AM slot for you?`
      } else if (selectedLead.channel === 'WhatsApp') {
        smartReply = `Hello ${selectedLead.contactName}! We’ve reviewed your commercial relocation requirements. Our team can execute this after 6:00 PM with zero disruption to your workday. Would tomorrow at 11 AM suit for a 5-minute site assessment?`
      } else {
        smartReply = `Hi ${selectedLead.contactName}! To confirm the deposit and lock in your date, you can click here to securely complete your booking: https://paulmovers.co.nz/pay-deposit`
      }

      setReplyText(smartReply)
      setIsGeneratingAiReply(false)
      confetti({ particleCount: 35, spread: 50 })
    }, 700)
  }

  const handleQuickInsert = (actionType: 'booking' | 'quote') => {
    if (actionType === 'booking') {
      const text = `You can easily choose your preferred time slot here: https://paulmovers.co.nz/book`
      handleSendMessage(text)
    } else {
      const text = `Here is your customized instant quote breakdown: https://paulmovers.co.nz/quote-1049 ($850 NZD fixed estimate).`
      handleSendMessage(text)
    }
  }

  return (
    <div className="space-y-6 max-w-6xl mx-auto py-2">
      {/* Top Banner */}
      <div className="clean-card p-6 sm:p-8 bg-white">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div className="space-y-1.5">
            <div className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-md bg-slate-100 border border-slate-200 text-slate-700 text-xs font-semibold">
              <Sparkles className="w-3.5 h-3.5 text-blue-600" />
              <span>UNIFIED LEADS INBOX</span>
            </div>
            <h2 className="text-xl sm:text-2xl font-bold text-slate-900 tracking-tight">
              Customer Conversations
            </h2>
            <p className="text-xs sm:text-sm text-slate-600">
              Instagram Direct, WhatsApp Business, and web forms consolidated into a single unified inbox.
            </p>
          </div>

          {/* Filter Pills */}
          <div className="flex items-center gap-1 bg-slate-100 p-1 rounded-lg border border-slate-200">
            {(['ALL', 'WhatsApp', 'Instagram', 'Facebook'] as const).map((ch) => (
              <button
                key={ch}
                onClick={() => setChannelFilter(ch)}
                className={`px-3 py-1.5 rounded-md text-xs font-medium transition-all cursor-pointer ${
                  channelFilter === ch
                    ? 'bg-white text-slate-900 shadow-2xs font-semibold'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                {ch === 'ALL' ? 'All Channels' : ch}
              </button>
            ))}
          </div>
        </div>
      </div>

      {/* Spacious 2-Column Chat Layout */}
      <div className="clean-card overflow-hidden grid grid-cols-1 md:grid-cols-12 min-h-[640px] bg-white">
        {/* Left Column: Conversations List (4 cols) */}
        <div className="md:col-span-4 border-r border-slate-200 flex flex-col bg-slate-50/50">
          <div className="p-3.5 border-b border-slate-200 flex items-center justify-between">
            <span className="text-xs font-semibold text-slate-700 uppercase tracking-wider">
              Conversations ({filteredLeads.length})
            </span>
            <span className="text-[10px] text-emerald-800 font-mono bg-emerald-50 px-2 py-0.5 rounded border border-emerald-200 font-medium">
              Live Sync
            </span>
          </div>

          <div className="divide-y divide-slate-100 overflow-y-auto flex-1">
            {filteredLeads.map((lead) => {
              const isSelected = lead.id === selectedLead?.id
              return (
                <button
                  key={lead.id}
                  onClick={() => setSelectedLeadId(lead.id)}
                  className={`w-full text-left p-3.5 transition-all cursor-pointer flex items-start gap-3 ${
                    isSelected ? 'bg-white border-l-2 border-slate-900 shadow-2xs' : 'hover:bg-slate-100/60'
                  }`}
                >
                  <div className={`w-9 h-9 rounded-full bg-slate-900 text-white flex items-center justify-center font-bold text-xs shrink-0`}>
                    {lead.contactName.split(' ').map((n) => n[0]).join('').slice(0, 2)}
                  </div>

                  <div className="flex-1 min-w-0">
                    <div className="flex items-center justify-between mb-0.5">
                      <span className="text-xs font-semibold text-slate-900 truncate">
                        {lead.contactName}
                      </span>
                      <span className="text-[10px] text-slate-400 shrink-0 font-mono">
                        {lead.lastMessageTime}
                      </span>
                    </div>

                    <p className="text-xs text-slate-500 line-clamp-1 mb-1.5">
                      {lead.lastMessageSnippet}
                    </p>

                    <div className="flex items-center justify-between">
                      <span
                        className={`text-[10px] px-2 py-0.5 rounded font-medium ${
                          lead.channel === 'WhatsApp'
                            ? 'bg-emerald-50 text-emerald-800 border border-emerald-200'
                            : lead.channel === 'Instagram'
                            ? 'bg-purple-50 text-purple-800 border border-purple-200'
                            : 'bg-blue-50 text-blue-800 border border-blue-200'
                        }`}
                      >
                        {lead.channel}
                      </span>

                      <span
                        className={`text-[10px] font-mono font-medium ${
                          lead.status === 'Needs Reply'
                            ? 'text-amber-700'
                            : lead.status === 'Booked'
                            ? 'text-emerald-700'
                            : 'text-slate-500'
                        }`}
                      >
                        {lead.status}
                      </span>
                    </div>
                  </div>
                </button>
              )
            })}
          </div>
        </div>

        {/* Right Column: Active Conversation Thread (8 cols) */}
        <div className="md:col-span-8 flex flex-col justify-between bg-white">
          {selectedLead ? (
            <>
              {/* Clean Thread Header */}
              <div className="p-4 border-b border-slate-200 bg-white flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                <div className="flex items-center gap-3">
                  <div className={`w-9 h-9 rounded-full bg-slate-900 text-white flex items-center justify-center font-bold text-xs`}>
                    {selectedLead.contactName.split(' ').map((n) => n[0]).join('').slice(0, 2)}
                  </div>
                  <div>
                    <div className="text-sm font-bold text-slate-900 flex items-center gap-2">
                      {selectedLead.contactName}
                      <span className="text-xs text-slate-500 font-normal font-mono">
                        {selectedLead.contactPhoneOrHandle}
                      </span>
                    </div>
                    <div className="text-xs text-slate-500 flex items-center gap-2 mt-0.5">
                      <span className="text-slate-700 font-medium">{selectedLead.channel}</span>
                      <span>·</span>
                      <span className="flex items-center gap-1 text-slate-500">
                        <Tag className="w-3 h-3 text-slate-400" />
                        {selectedLead.adSource}
                      </span>
                    </div>
                  </div>
                </div>

                <div className="sm:text-right">
                  <div className="text-[10px] uppercase font-mono text-slate-500">Est. Deal Value</div>
                  <div className="text-sm font-bold text-slate-900 font-mono">
                    {selectedLead.estimatedValue}
                  </div>
                </div>
              </div>

              {/* Message History */}
              <div className="p-5 space-y-4 overflow-y-auto flex-1 max-h-[420px] bg-slate-50/30">
                {selectedLead.messages.map((msg) => {
                  const isCustomer = msg.sender === 'customer'
                  const isAi = msg.sender === 'ai_pilot'
                  return (
                    <div
                      key={msg.id}
                      className={`flex flex-col ${isCustomer ? 'items-start' : 'items-end'}`}
                    >
                      <div className="flex items-center gap-1.5 mb-1 text-[11px] text-slate-400">
                        {isCustomer && <User className="w-3 h-3 text-slate-400" />}
                        {isAi && <Bot className="w-3 h-3 text-blue-600" />}
                        <span>{isCustomer ? selectedLead.contactName : isAi ? 'AI Pilot Auto-Reply' : 'You (Agent)'}</span>
                        <span>·</span>
                        <span>{msg.timestamp}</span>
                      </div>

                      <div
                        className={`max-w-[78%] p-3.5 rounded-xl text-xs sm:text-sm leading-relaxed ${
                          isCustomer
                            ? 'bg-white text-slate-800 rounded-tl-xs border border-slate-200 shadow-2xs'
                            : isAi
                            ? 'bg-blue-50/80 text-blue-950 rounded-tr-xs border border-blue-200 shadow-2xs'
                            : 'bg-slate-900 text-white rounded-tr-xs shadow-2xs'
                        }`}
                      >
                        {msg.text}
                      </div>
                    </div>
                  )
                })}
              </div>

              {/* Reply Box & AI Suggested Responses */}
              <div className="p-4 border-t border-slate-200 bg-white space-y-2.5">
                {/* AI Copilot Suggestion Pills */}
                <div className="flex items-center gap-2 overflow-x-auto pb-1">
                  <span className="text-[11px] text-slate-500 shrink-0 font-medium mr-1">
                    AI Suggestions:
                  </span>
                  <button
                    onClick={handleGenerateAiResponse}
                    disabled={isGeneratingAiReply}
                    className="px-2.5 py-1 rounded-md bg-blue-50 hover:bg-blue-100 border border-blue-200 text-blue-800 text-xs font-medium flex items-center gap-1.5 cursor-pointer shrink-0 transition-all"
                  >
                    <Sparkles className="w-3.5 h-3.5 text-blue-600" />
                    <span>{isGeneratingAiReply ? 'Drafting...' : 'Auto-Draft Response'}</span>
                  </button>

                  <button
                    onClick={() => handleQuickInsert('booking')}
                    className="px-2.5 py-1 rounded-md bg-slate-100 hover:bg-slate-200 text-slate-700 text-xs font-medium flex items-center gap-1.5 shrink-0 cursor-pointer transition-all border border-slate-200"
                  >
                    <Calendar className="w-3.5 h-3.5 text-slate-600" />
                    <span>Send Booking Link</span>
                  </button>

                  <button
                    onClick={() => handleQuickInsert('quote')}
                    className="px-2.5 py-1 rounded-md bg-slate-100 hover:bg-slate-200 text-slate-700 text-xs font-medium flex items-center gap-1.5 shrink-0 cursor-pointer transition-all border border-slate-200"
                  >
                    <FileText className="w-3.5 h-3.5 text-slate-600" />
                    <span>Send Quote</span>
                  </button>
                </div>

                {/* Input row */}
                <div className="flex gap-2">
                  <input
                    type="text"
                    value={replyText}
                    onChange={(e) => setReplyText(e.target.value)}
                    onKeyDown={(e) => e.key === 'Enter' && handleSendMessage()}
                    placeholder={`Reply to ${selectedLead.contactName}...`}
                    className="flex-1 px-3.5 py-2.5 rounded-lg bg-slate-50 border border-slate-300 text-xs sm:text-sm text-slate-900 placeholder-slate-400 focus:outline-none focus:border-slate-900 focus:bg-white"
                  />
                  <button
                    onClick={() => handleSendMessage()}
                    className="px-4 py-2.5 rounded-lg bg-slate-900 hover:bg-slate-800 text-white font-medium text-xs sm:text-sm transition-all flex items-center gap-1.5 cursor-pointer shadow-xs"
                  >
                    <Send className="w-3.5 h-3.5 stroke-[2.2]" />
                    <span>Send</span>
                  </button>
                </div>
              </div>
            </>
          ) : (
            <div className="p-12 text-center text-xs text-slate-400">
              No conversation selected.
            </div>
          )}
        </div>
      </div>
    </div>
  )
}
