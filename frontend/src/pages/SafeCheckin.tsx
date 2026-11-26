import React, { useEffect, useState, useRef } from 'react';
import { Link } from 'react-router-dom';
import {
  Shield,
  Clock,
  MapPin,
  CheckCircle,
  CheckCircle2,
  AlertCircle,
  Plus,
  Trash2,
  Timer,
  UserCheck,
  BellRing,
  RotateCcw,
} from 'lucide-react';
import PageHeader from '@/components/layout/PageHeader';
import AddEmergencyContact, { type EmergencyContact } from '@/components/AddEmergencyContact';
import axios from '@/lib/api';
import { isCancel } from 'axios';
import { announceLiveShareChanged } from '@/lib/liveShare';
import CheckinWhatsAppStatus, { type CheckinWhatsAppNotification } from '@/components/whatsapp/CheckinWhatsAppStatus';
import { whatsappCopy } from '@/config/whatsappCopy';
import WelfareHistory from '@/components/whatsapp/WelfareHistory';

// ── Types ─────────────────────────────────────────────────────────────────────

interface Contact extends EmergencyContact {
  selected?: boolean;
}

interface Checkin {
  _id: string;
  location: string;
  duration: number;
  startTime: string;
  endTime: string;
  status: 'active' | 'completed' | 'expired';
  contactsNotified: Contact[];
  completedAt?: string;
  source?: 'web' | 'whatsapp';
  endReason?: 'arrived' | 'arrived_late' | 'cancelled' | 'replaced';
  whatsappNotifications?: CheckinWhatsAppNotification[];
  latestResponse?: { contactName?: string; response?: string; at?: string };
  handledByName?: string;
}

// ── Helpers ───────────────────────────────────────────────────────────────────

const getInitials = (name: string) =>
  name.split(' ').map(w => w[0]).join('').toUpperCase().slice(0, 2);

const DURATION_OPTIONS = [
  { value: 15, label: '15 min' },
  { value: 30, label: '30 min' },
  { value: 60, label: '1 hr' },
  { value: 120, label: '2 hr' },
];

const statusConfig = {
  completed: { icon: CheckCircle2, iconColor: 'text-green-500', badge: 'bg-green-100 text-green-700' },
  expired:   { icon: AlertCircle,  iconColor: 'text-orange-400', badge: 'bg-orange-100 text-orange-700' },
  active:    { icon: Timer,        iconColor: 'text-cyan-500',   badge: 'bg-cyan-100 text-cyan-700' },
};

// ── Component ─────────────────────────────────────────────────────────────────

const SafeCheckin = () => {
  const [activeCheckin,      setActiveCheckin]      = useState<Checkin | null>(null);
  const [showNewCheckin,     setShowNewCheckin]     = useState(false);
  const [contacts,           setContacts]           = useState<Contact[]>([]);
  const [recentCheckins,     setRecentCheckins]     = useState<Checkin[]>([]);
  const [duration,           setDuration]           = useState(30);
  const [location,           setLocation]           = useState('Current Location (GPS)');
  const [showAddContact, setShowAddContact] = useState(false);
  const [remainingTime,      setRemainingTime]      = useState('');
  const [starting,           setStarting]           = useState(false);
  const [completing,         setCompleting]         = useState(false);
  const [startError, setStartError] = useState('');
  const [justExpired, setJustExpired] = useState(false);
  const [shareLive,          setShareLive]          = useState(true);
  const [checkinCoords,      setCheckinCoords]      = useState<{ lat: number; lng: number } | null>(null);

  const contactsAbortController      = useRef<AbortController | null>(null);
  const checkinsAbortController      = useRef<AbortController | null>(null);
  const activeCheckinAbortController = useRef<AbortController | null>(null);

  // ── Mount ──────────────────────────────────────────────────────────────────
  useEffect(() => {
    fetchContacts();
    fetchRecentCheckins();
    fetchActiveCheckin();

    if (navigator.geolocation) {
      navigator.geolocation.getCurrentPosition(
        pos => {
          setCheckinCoords({ lat: pos.coords.latitude, lng: pos.coords.longitude });
          setLocation(`Lat: ${pos.coords.latitude.toFixed(4)}, Lng: ${pos.coords.longitude.toFixed(4)}`);
        },
        err => console.log('Location unavailable:', err)
      );
    }

    return () => {
      contactsAbortController.current?.abort();
      checkinsAbortController.current?.abort();
      activeCheckinAbortController.current?.abort();
    };
  }, []);

  // ── Countdown timer ────────────────────────────────────────────────────────
  useEffect(() => {
    if (!activeCheckin) { setRemainingTime(''); return; }

    const timer = setInterval(() => {
      const diff = new Date(activeCheckin.endTime).getTime() - Date.now();
      if (diff <= 0) {
        setRemainingTime('00:00');
        setJustExpired(true);
        clearInterval(timer);
        // Give the user a moment to read the alerting message, then refresh
        setTimeout(() => {
          setJustExpired(false);
          fetchActiveCheckin();
          fetchRecentCheckins();
        }, 4000);
        return;
      }
      const m = Math.floor((diff / (1000 * 60)) % 60);
      const s = Math.floor((diff / 1000) % 60);
      setRemainingTime(`${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}`);
    }, 1000);

    return () => clearInterval(timer);
  }, [activeCheckin]);

  // ── Data fetching ──────────────────────────────────────────────────────────
  const fetchContacts = async () => {
    try {
      contactsAbortController.current = new AbortController();
      const { data } = await axios.get<Contact[]>('/contacts', { signal: contactsAbortController.current.signal });
      setContacts(data.map(c => ({ ...c, selected: false })));
    } catch (err) {
      if (!isCancel(err)) console.error('Failed to fetch contacts:', err);
    }
  };

  const fetchRecentCheckins = async () => {
    try {
      checkinsAbortController.current = new AbortController();
      const { data } = await axios.get<Checkin[]>('/checkins', { signal: checkinsAbortController.current.signal });
      setRecentCheckins(data);
    } catch (err) {
      if (!isCancel(err)) console.error('Failed to fetch recent check-ins:', err);
    }
  };

  const fetchActiveCheckin = async () => {
    try {
      activeCheckinAbortController.current = new AbortController();
      const { data } = await axios.get<Checkin | null>('/checkins/active', { signal: activeCheckinAbortController.current.signal });
      setActiveCheckin(data);
    } catch (err) {
      if (!isCancel(err)) { setActiveCheckin(null); console.error('Failed to fetch active check-in:', err); }
    }
  };

  // ── Actions ────────────────────────────────────────────────────────────────
  const handleStartCheckin = async () => {
    if (contacts.filter(c => c.selected).length === 0) {
      setStartError('Select at least one emergency contact.');
      return;
    }
    setStarting(true);
    setStartError('');
    try {
      const { data } = await axios.post<Checkin>('/checkins/start', {
        location,
        duration,
        contactsNotified: contacts.filter(c => c.selected).map(c => c._id),
        shareLive,
        coords: checkinCoords || undefined,
      });
      setActiveCheckin(data);
      setShowNewCheckin(false);
      fetchRecentCheckins();
      announceLiveShareChanged();
    } catch (err) {
      const msg = (err as { response?: { data?: { message?: string } } })?.response?.data?.message;
      setStartError(msg || 'Could not start check-in. Try again.');
    } finally {
      setStarting(false);
    }
  };

  const handleCompleteCheckin = async () => {
    if (!activeCheckin) return;
    setCompleting(true);
    try {
      await axios.post(`/checkins/${activeCheckin._id}/complete`);
      setActiveCheckin(null);
      fetchRecentCheckins();
      announceLiveShareChanged();
    } catch (err) {
      console.error('Failed to complete check-in:', err);
    } finally {
      setCompleting(false);
    }
  };

  const handleExtendCheckin = async () => {
    if (!activeCheckin) return;
    try {
      await axios.post(`/checkins/${activeCheckin._id}/extend`, { extraDuration: 15 });
      fetchActiveCheckin();
    } catch (err) {
      console.error('Failed to extend check-in:', err);
    }
  };

  const toggleContactSelection = (id: string) =>
    setContacts(prev => prev.map(c => c._id === id ? { ...c, selected: !c.selected } : c));

  const handleDeleteContact = async (id: string) => {
    if (!window.confirm('Are you sure you want to delete this contact?')) return;
    try {
      await axios.delete(`/contacts/${id}`);
      fetchContacts();
    } catch (err) {
      console.error('Failed to delete contact:', err);
    }
  };

  const handleDeleteHistoryItem = async (id: string) => {
    try {
      await axios.delete(`/checkins/${id}`);
      setRecentCheckins(prev => prev.filter(c => c._id !== id));
    } catch (err) {
      console.error('Failed to delete checkin:', err);
    }
  };

  const handleClearHistory = async () => {
    try {
      await axios.delete('/checkins/history');
      setRecentCheckins([]);
    } catch (err) {
      console.error('Failed to clear history:', err);
    }
  };

  const handleRepeatCheckin = (checkin: Checkin) => {
    setDuration(checkin.duration);
    setShowNewCheckin(true);
  };

  const selectedCount = contacts.filter(c => c.selected).length;

  // ── Render ─────────────────────────────────────────────────────────────────
  return (
    <div className="app-page">
      <PageHeader title="Safe Check-in" subtitle="Stay connected with trusted contacts" />

      <div className="flex-1 overflow-y-auto pb-4">
        <div className="px-4 pt-4 space-y-4">

          {/* ── Active check-in card ── */}
          {activeCheckin ? (
            <div className="bg-gradient-to-br from-green-500 to-emerald-600 rounded-2xl p-5 shadow-sm">
              {/* Status row */}
              <div className="flex items-center gap-2 mb-4">
                <div className="w-2 h-2 rounded-full bg-white animate-pulse" />
                <span className="text-[11px] font-bold text-white/80 uppercase tracking-widest">
                  Check-in active
                </span>
              </div>

              {/* Timer + meta */}
              <div className="flex items-end justify-between mb-5">
                <div>
                  <p className="text-[44px] font-bold text-white leading-none tracking-tight">
                    {remainingTime || '—'}
                  </p>
                  <p className="text-[12px] text-white/70 mt-1">remaining</p>
                </div>
                <div className="text-right">
                  <div className="flex items-center gap-1.5 justify-end mb-1">
                    <MapPin className="w-3.5 h-3.5 text-white/70" />
                    <p className="text-[12px] text-white/80 max-w-[120px] truncate">{activeCheckin.location}</p>
                  </div>
                  <div className="flex items-center gap-1.5 justify-end">
                    <Clock className="w-3.5 h-3.5 text-white/70" />
                    <p className="text-[12px] text-white/80">
                      Started {new Date(activeCheckin.startTime).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}
                    </p>
                  </div>
                </div>
              </div>

              {/* WhatsApp: where it was started and how each contact is told */}
              <CheckinWhatsAppStatus
                source={activeCheckin.source}
                contacts={activeCheckin.contactsNotified || []}
                notifications={activeCheckin.whatsappNotifications}
              />

              {/* Expiry notification banner */}
              {justExpired && (
                <div className="mb-3 flex items-center gap-2 bg-white/20 rounded-xl px-3 py-2.5">
                  <BellRing className="w-4 h-4 text-white flex-shrink-0" />
                  <p className="text-[12px] font-semibold text-white leading-snug">
                    Time's up — alerting your emergency contacts now.
                  </p>
                </div>
              )}

              {/* Actions */}
              {!justExpired && (
                <div className="space-y-2">
                  <button
                    onClick={handleCompleteCheckin}
                    disabled={completing}
                    className="w-full h-12 rounded-xl bg-white text-green-700 font-bold text-[14px] flex items-center justify-center gap-2 hover:bg-green-50 active:scale-[0.98] transition-all disabled:opacity-60"
                  >
                    <CheckCircle className="w-5 h-5" />
                    {completing ? 'Completing…' : "I'm Safe — Complete"}
                  </button>
                  <button
                    onClick={handleExtendCheckin}
                    className="w-full h-10 rounded-xl border border-white/30 text-white font-semibold text-[13px] flex items-center justify-center gap-2 hover:bg-white/10 active:scale-[0.98] transition-all"
                  >
                    <Timer className="w-4 h-4" />
                    Extend +15 min
                  </button>
                </div>
              )}
            </div>

          ) : showNewCheckin ? (
            /* ── New check-in setup panel ── */
            <div className="bg-white rounded-2xl shadow-sm overflow-hidden">
              {/* Panel header */}
              <div className="flex items-center justify-between px-4 py-3.5 border-b border-gray-100">
                <p className="text-[15px] font-bold text-gray-900">New check-in</p>
                <button
                  onClick={() => setShowNewCheckin(false)}
                  className="text-[12px] font-semibold text-gray-400 hover:text-gray-600 transition-colors"
                >
                  Cancel
                </button>
              </div>

              <div className="px-4 py-4 space-y-4">
                {/* Duration */}
                <div>
                  <p className="text-[11px] font-semibold text-gray-400 uppercase tracking-widest mb-2.5">Duration</p>
                  <div className="flex gap-2">
                    {DURATION_OPTIONS.map(opt => (
                      <button
                        key={opt.value}
                        type="button"
                        onClick={() => setDuration(opt.value)}
                        className={`flex-1 py-2.5 rounded-xl border text-[13px] font-bold transition-all active:scale-[0.97] ${
                          duration === opt.value
                            ? 'bg-cyan-500 border-cyan-500 text-white'
                            : 'bg-white border-gray-200 text-gray-600 hover:bg-gray-50'
                        }`}
                      >
                        {opt.label}
                      </button>
                    ))}
                  </div>
                </div>

                {/* Location */}
                <div>
                  <p className="text-[11px] font-semibold text-gray-400 uppercase tracking-widest mb-2.5">Location</p>
                  <div className="flex items-center gap-3 bg-gray-50 rounded-xl px-3.5 py-3">
                    <MapPin className="w-4 h-4 text-cyan-500 flex-shrink-0" />
                    <p className="text-[13px] font-medium text-gray-700 truncate">{location}</p>
                  </div>
                </div>

                {/* Contacts to notify */}
                <div>
                  <p className="text-[11px] font-semibold text-gray-400 uppercase tracking-widest mb-2.5">
                    Notify contacts
                    {selectedCount > 0 && (
                      <span className="ml-2 text-cyan-600 normal-case font-bold tracking-normal">
                        · {selectedCount} selected
                      </span>
                    )}
                  </p>

                  {contacts.length === 0 ? (
                    <div className="py-4 text-center space-y-3">
                      <p className="text-[13px] text-gray-400">No contacts yet — add someone to notify</p>
                      <button
                        type="button"
                        onClick={() => setShowAddContact(true)}
                        className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl bg-cyan-50 text-cyan-700 text-[12px] font-bold"
                      >
                        <Plus className="w-3.5 h-3.5" />
                        Add contact
                      </button>
                    </div>
                  ) : (
                    <div className="space-y-2 max-h-44 overflow-y-auto">
                      {contacts.map(contact => (
                        <button
                          key={contact._id}
                          type="button"
                          onClick={() => toggleContactSelection(contact._id)}
                          className={`w-full flex items-center gap-3 px-3.5 py-2.5 rounded-xl border text-left transition-all active:scale-[0.98] ${
                            contact.selected
                              ? 'bg-cyan-50 border-cyan-300'
                              : 'bg-white border-gray-200 hover:bg-gray-50'
                          }`}
                        >
                          <div className={`w-8 h-8 rounded-full flex items-center justify-center flex-shrink-0 text-[11px] font-bold ${
                            contact.selected ? 'bg-cyan-500 text-white' : 'bg-gray-100 text-gray-500'
                          }`}>
                            {contact.selected
                              ? <CheckCircle2 className="w-4 h-4" />
                              : getInitials(contact.name)}
                          </div>
                          <div className="flex-1 min-w-0">
                            <p className="text-[13px] font-semibold text-gray-900 leading-tight truncate">
                              {contact.name}
                            </p>
                            <p className="text-[11px] text-gray-400 truncate">{contact.phone}</p>
                          </div>
                        </button>
                      ))}
                    </div>
                  )}
                </div>

                <label className="flex items-start gap-3 bg-cyan-50 rounded-xl px-3.5 py-3">
                  <input
                    type="checkbox"
                    checked={shareLive}
                    onChange={(e) => setShareLive(e.target.checked)}
                    className="mt-0.5"
                  />
                  <span>
                    <span className="block text-[13px] font-semibold text-gray-900">Share live location</span>
                    <span className="block text-[12px] text-gray-500 leading-snug">
                      Selected contacts get a map link. Friends on SafeRoute also see you on Home until you check in.
                    </span>
                  </span>
                </label>

                {/* Start button */}
                <button
                  onClick={handleStartCheckin}
                  disabled={starting || selectedCount === 0}
                  className="w-full h-12 rounded-xl bg-gradient-to-r from-green-500 to-emerald-500 text-white font-bold text-[14px] flex items-center justify-center gap-2 hover:from-green-600 hover:to-emerald-600 active:scale-[0.98] transition-all disabled:opacity-60"
                >
                  <Shield className="w-4.5 h-4.5" style={{ width: 18, height: 18 }} />
                  {starting ? 'Starting…' : selectedCount === 0 ? 'Select a contact first' : 'Start Check-in'}
                </button>
                {startError && (
                  <p className="text-[12px] text-red-600 text-center">{startError}</p>
                )}
              </div>
            </div>

          ) : (
            /* ── Start CTA ── */
            <button
              onClick={() => setShowNewCheckin(true)}
              className="w-full bg-white rounded-2xl shadow-sm border border-gray-100 px-5 py-5 flex items-center gap-4 hover:bg-gray-50 active:scale-[0.98] transition-all text-left"
            >
              <div className="w-14 h-14 rounded-2xl bg-gradient-to-br from-green-400 to-emerald-500 flex items-center justify-center flex-shrink-0 shadow-sm">
                <UserCheck className="w-7 h-7 text-white" />
              </div>
              <div className="flex-1">
                <p className="text-[15px] font-bold text-gray-900">Start Safe Check-in</p>
                <p className="text-[12px] text-gray-400 mt-0.5 leading-snug">
                  Let trusted contacts know you're safe during travel
                </p>
              </div>
              <div className="w-8 h-8 rounded-xl bg-green-50 flex items-center justify-center flex-shrink-0">
                <Plus className="w-4 h-4 text-green-600" />
              </div>
            </button>
          )}

          {/* ── Emergency contacts section ── */}
          <div>
            <div className="flex items-center justify-between mb-2.5">
              <p className="text-[11px] font-semibold text-gray-400 uppercase tracking-widest">
                Emergency contacts
              </p>
              <div className="flex items-center gap-2">
                <Link
                  to="/safety-preferences"
                  className="text-[11px] font-semibold text-gray-400 hover:text-gray-600"
                >
                  Manage
                </Link>
                <button
                  onClick={() => setShowAddContact(true)}
                  className="flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-cyan-50 text-cyan-700 text-[12px] font-bold hover:bg-cyan-100 transition-colors"
                >
                  <Plus className="w-3.5 h-3.5" />
                  Add
                </button>
              </div>
            </div>

            {contacts.length === 0 ? (
              <div className="bg-white rounded-2xl shadow-sm flex flex-col items-center py-8">
                <div className="w-11 h-11 rounded-full bg-gray-100 flex items-center justify-center mb-2.5">
                  <UserCheck className="w-5 h-5 text-gray-300" />
                </div>
                <p className="text-[13px] font-semibold text-gray-500">No contacts yet</p>
                <p className="text-[12px] text-gray-400 mt-0.5">Add someone who can check on you</p>
              </div>
            ) : (
              <div className="bg-white rounded-2xl shadow-sm divide-y divide-gray-100 overflow-hidden">
                {contacts.map(contact => (
                  <div key={contact._id} className="flex items-center gap-3 px-4 py-3.5">
                    {/* Avatar */}
                    <div className="w-10 h-10 rounded-full bg-gradient-to-br from-cyan-400 to-sky-500 flex items-center justify-center flex-shrink-0">
                      <span className="text-[12px] font-bold text-white">{getInitials(contact.name)}</span>
                    </div>
                    {/* Info */}
                    <div className="flex-1 min-w-0">
                      <p className="text-[14px] font-semibold text-gray-900 leading-tight truncate">
                        {contact.name}
                      </p>
                      <p className="text-[12px] text-gray-400 truncate mt-0.5">{contact.phone}</p>
                    </div>
                    {/* Relationship badge */}
                    {contact.relationship && (
                      <span className="text-[10px] font-semibold text-gray-500 bg-gray-100 px-2 py-0.5 rounded-full capitalize flex-shrink-0">
                        {contact.relationship}
                      </span>
                    )}
                    {/* Delete */}
                    <button
                      onClick={() => handleDeleteContact(contact._id)}
                      className="w-8 h-8 rounded-xl hover:bg-red-50 flex items-center justify-center flex-shrink-0 transition-colors"
                    >
                      <Trash2 className="w-4 h-4 text-red-400" />
                    </button>
                  </div>
                ))}
              </div>
            )}
          </div>

          {/* ── Recent check-ins ── */}
          <div>
            <div className="flex items-center justify-between mb-2.5">
              <p className="text-[11px] font-semibold text-gray-400 uppercase tracking-widest">History</p>
              {recentCheckins.length > 0 && (
                <button
                  onClick={handleClearHistory}
                  className="flex items-center gap-1 text-[11px] font-semibold text-red-400 hover:text-red-600 transition-colors"
                >
                  <Trash2 className="w-3.5 h-3.5" />
                  Clear all
                </button>
              )}
            </div>

            {recentCheckins.length === 0 ? (
              <div className="bg-white rounded-2xl shadow-sm flex flex-col items-center py-8">
                <div className="w-11 h-11 rounded-full bg-gray-100 flex items-center justify-center mb-2.5">
                  <Clock className="w-5 h-5 text-gray-300" />
                </div>
                <p className="text-[13px] font-semibold text-gray-500">No check-ins yet</p>
                <p className="text-[12px] text-gray-400 mt-0.5">Your history will appear here</p>
              </div>
            ) : (
              <div className="bg-white rounded-2xl shadow-sm divide-y divide-gray-100 overflow-hidden">
                {recentCheckins.map(checkin => {
                  const cfg = statusConfig[checkin.status] ?? statusConfig.expired;
                  return (
                    <div key={checkin._id} className="flex items-center gap-3 px-4 py-3.5">
                      <div className={`w-9 h-9 rounded-xl flex items-center justify-center flex-shrink-0 ${
                        checkin.status === 'completed' ? 'bg-green-100' :
                        checkin.status === 'active'    ? 'bg-cyan-100'  : 'bg-orange-100'
                      }`}>
                        <cfg.icon className={`w-4.5 h-4.5 ${cfg.iconColor}`} style={{ width: 18, height: 18 }} />
                      </div>
                      <div className="flex-1 min-w-0">
                        <p className="text-[13px] font-semibold text-gray-900 truncate leading-tight">
                          {checkin.location}
                        </p>
                        <p className="text-[11px] text-gray-400 mt-0.5">
                          {new Date(checkin.startTime).toLocaleString([], {
                            month: 'short', day: 'numeric',
                            hour: '2-digit', minute: '2-digit',
                          })}
                          {' · '}{checkin.duration} min
                          {checkin.endReason && checkin.endReason !== 'arrived' && whatsappCopy.checkinEndReason[checkin.endReason]
                            ? ` · ${whatsappCopy.checkinEndReason[checkin.endReason]}` : ''}
                          {checkin.source === 'whatsapp' ? ` · ${whatsappCopy.checkinStartedOnWhatsApp}` : ''}
                        </p>
                        {checkin.latestResponse?.response && (
                          <p className="text-[11px] text-gray-500 mt-0.5">
                            {checkin.latestResponse.contactName}: {whatsappCopy.reply[checkin.latestResponse.response] ?? checkin.latestResponse.response}
                            {checkin.handledByName ? ` · ${whatsappCopy.checkinHandledBy(checkin.handledByName)}` : ''}
                          </p>
                        )}
                      </div>
                      <div className="flex items-center gap-1.5 flex-shrink-0">
                        <span className={`text-[10px] font-bold px-2 py-0.5 rounded-full capitalize ${cfg.badge}`}>
                          {checkin.status}
                        </span>
                        {checkin.status !== 'active' && (
                          <button
                            onClick={() => handleRepeatCheckin(checkin)}
                            className="w-7 h-7 flex items-center justify-center rounded-lg hover:bg-cyan-50 transition-colors"
                            aria-label="Repeat this check-in"
                            title="Repeat"
                          >
                            <RotateCcw className="w-3.5 h-3.5 text-cyan-500" />
                          </button>
                        )}
                        {checkin.status !== 'active' && (
                          <button
                            onClick={() => handleDeleteHistoryItem(checkin._id)}
                            className="w-7 h-7 flex items-center justify-center rounded-lg hover:bg-red-50 transition-colors"
                            aria-label="Delete from history"
                          >
                            <Trash2 className="w-3.5 h-3.5 text-gray-300 hover:text-red-400 transition-colors" />
                          </button>
                        )}
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </div>

          {/* ── Welfare checks (Sprint 5) ── */}
          <WelfareHistory />

        </div>
      </div>

      <AddEmergencyContact
        isOpen={showAddContact}
        onClose={() => setShowAddContact(false)}
        onAdded={(contact) => {
          setContacts((prev) => [...prev, { ...contact, selected: true }]);
        }}
      />
    </div>
  );
};

export default SafeCheckin;
