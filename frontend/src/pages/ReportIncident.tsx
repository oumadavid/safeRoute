import React, { useState, useEffect, useRef } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import api from '../lib/api';
import { io } from 'socket.io-client';
import { BACKEND_ORIGIN } from '@/config/backend';
import {
  ArrowLeft,
  MapPin,
  Eye,
  Construction,
  Car,
  Users,
  Flame,
  ShieldAlert,
  HeartPulse,
  Camera,
  X,
  CheckCircle2,
  Loader2,
  AlertTriangle,
} from 'lucide-react';
import BottomNavigation from '@/components/layout/BottomNavigation';

// Module-level socket (same as original)
const socket = io(BACKEND_ORIGIN);
void socket;

// ── Types ─────────────────────────────────────────────────────────────────────

type IncidentType = { id: string; label: string; icon: React.ElementType; iconBg: string; iconColor: string };

// ── Incident type definitions ─────────────────────────────────────────────────

const incidentTypes: IncidentType[] = [
  { id: 'suspicious_activity', label: 'Suspicious Activity', icon: Eye,        iconBg: 'bg-red-100',    iconColor: 'text-red-500'    },
  { id: 'unauthorized_access', label: 'Unauthorized Access', icon: ShieldAlert, iconBg: 'bg-amber-100',  iconColor: 'text-amber-600'  },
  { id: 'vandalism',           label: 'Vandalism',           icon: Construction,iconBg: 'bg-orange-100', iconColor: 'text-orange-500' },
  { id: 'medical_emergency',   label: 'Medical Emergency',   icon: HeartPulse,  iconBg: 'bg-pink-100',   iconColor: 'text-pink-600'   },
  { id: 'fire_hazard',         label: 'Fire Hazard',         icon: Flame,       iconBg: 'bg-red-100',    iconColor: 'text-red-600'    },
  { id: 'theft',               label: 'Theft',               icon: Car,         iconBg: 'bg-purple-100', iconColor: 'text-purple-600' },
  { id: 'other',               label: 'Other',               icon: Users,       iconBg: 'bg-gray-100',   iconColor: 'text-gray-500'   },
];

const severityConfig = [
  { value: 'low',    label: 'Low',    dot: 'bg-amber-400',  active: 'bg-amber-50 border-amber-400 text-amber-800',  inactive: 'border-gray-200 text-gray-600' },
  { value: 'medium', label: 'Medium', dot: 'bg-orange-500', active: 'bg-orange-50 border-orange-500 text-orange-800', inactive: 'border-gray-200 text-gray-600' },
  { value: 'high',   label: 'High',   dot: 'bg-red-500',    active: 'bg-red-50 border-red-500 text-red-800',         inactive: 'border-gray-200 text-gray-600' },
];

// ── Component ─────────────────────────────────────────────────────────────────

const ReportIncident = () => {
  const navigate = useNavigate();

  const [selectedType,  setSelectedType]  = useState('');
  const [description,   setDescription]   = useState('');
  const [severity,      setSeverity]      = useState('medium');
  const [isSubmitting,  setIsSubmitting]  = useState(false);
  const [submitted,     setSubmitted]     = useState(false);
  const [error,         setError]         = useState('');
  const [location,      setLocation]      = useState<{ lat: number; lng: number } | null>(null);
  const [locationLabel, setLocationLabel] = useState('Getting your location…');
  const [images,        setImages]        = useState<FileList | null>(null);
  const [previews,      setPreviews]      = useState<string[]>([]);

  const fileInputRef = useRef<HTMLInputElement>(null);

  // ── GPS on mount ──────────────────────────────────────────────────────────
  useEffect(() => {
    if (!navigator.geolocation) { setLocationLabel('Location not supported'); return; }
    navigator.geolocation.getCurrentPosition(
      pos => {
        const coords = { lat: pos.coords.latitude, lng: pos.coords.longitude };
        setLocation(coords);
        setLocationLabel(`${coords.lat.toFixed(5)}, ${coords.lng.toFixed(5)}`);
      },
      err => {
        console.warn('Geolocation error:', err);
        setLocationLabel('Location unavailable');
      }
    );
  }, []);

  // ── Image preview generation ──────────────────────────────────────────────
  useEffect(() => {
    if (!images || images.length === 0) { setPreviews([]); return; }
    const urls = Array.from(images).map(f => URL.createObjectURL(f));
    setPreviews(urls);
    return () => { urls.forEach(URL.revokeObjectURL); };
  }, [images]);

  const removeImage = (index: number) => {
    if (!images) return;
    const dt = new DataTransfer();
    Array.from(images).forEach((f, i) => { if (i !== index) dt.items.add(f); });
    setImages(dt.files.length > 0 ? dt.files : null);
  };

  // ── Submit ────────────────────────────────────────────────────────────────
  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedType || !description.trim() || !location) return;
    setIsSubmitting(true);
    setError('');

    try {
      const formData = new FormData();
      formData.append('type', selectedType);
      formData.append('description', description);
      formData.append('severity', severity);
      formData.append('location', JSON.stringify(location));
      if (images) Array.from(images).forEach(f => formData.append('images', f));

      const token = localStorage.getItem('token');
      if (!token) { setError('Please log in first'); setIsSubmitting(false); return; }

      await api.post('/incidents', formData, {
        headers: { Authorization: `Bearer ${token}`, 'Content-Type': 'multipart/form-data' },
      });

      // Reset form
      setSelectedType('');
      setDescription('');
      setSeverity('medium');
      setImages(null);
      setSubmitted(true);
    } catch (err: unknown) {
      const axiosErr = err as { response?: { data?: { message?: string }; status?: number }; request?: unknown; message?: string };
      if (axiosErr.response) {
        setError(axiosErr.response.data?.message || 'Server validation error. Please try again.');
      } else if (axiosErr.request) {
        setError('No response from server. Check your connection.');
      } else {
        setError(axiosErr.message || 'Network error. Please try again.');
      }
    } finally {
      setIsSubmitting(false);
    }
  };

  const canSubmit = !!selectedType && description.trim().length > 0 && !isSubmitting && !!location;

  // ── Success screen ────────────────────────────────────────────────────────
  if (submitted) {
    return (
      <div className="min-h-screen bg-gray-50 flex flex-col">
        <header className="bg-white border-b border-gray-100 px-4 pt-3 pb-3">
          <div className="flex items-center gap-3">
            <Link to="/dashboard">
              <button className="w-9 h-9 rounded-xl hover:bg-gray-100 flex items-center justify-center transition-colors">
                <ArrowLeft className="w-5 h-5 text-gray-600" />
              </button>
            </Link>
            <p className="text-[15px] font-bold text-gray-900">Report Incident</p>
          </div>
        </header>

        <div className="flex-1 flex flex-col items-center justify-center px-6 pb-24">
          <div className="w-20 h-20 rounded-full bg-green-100 flex items-center justify-center mb-5">
            <CheckCircle2 className="w-10 h-10 text-green-500" />
          </div>
          <h2 className="text-[20px] font-bold text-gray-900 text-center">Report submitted</h2>
          <p className="text-[14px] text-gray-500 text-center mt-2 max-w-xs leading-snug">
            Thank you for helping keep the campus safe. Our team has been notified.
          </p>

          <div className="w-full mt-8 space-y-3">
            <button
              onClick={() => setSubmitted(false)}
              className="w-full h-12 rounded-2xl bg-gradient-to-r from-orange-500 to-red-500 text-white text-[14px] font-bold active:scale-[0.98] transition-all"
            >
              Report another incident
            </button>
            <button
              onClick={() => navigate('/dashboard')}
              className="w-full h-12 rounded-2xl border border-gray-200 bg-white text-gray-700 text-[14px] font-semibold active:scale-[0.98] transition-all"
            >
              Back to home
            </button>
          </div>
        </div>

        <BottomNavigation />
      </div>
    );
  }

  // ── Main form ─────────────────────────────────────────────────────────────
  return (
    <div className="min-h-screen bg-gray-50 flex flex-col">

      {/* ── Header ── */}
      <header className="bg-white border-b border-gray-100 px-4 pt-3 pb-3">
        <div className="flex items-center gap-3">
          <Link to="/dashboard">
            <button className="w-9 h-9 rounded-xl hover:bg-gray-100 active:bg-gray-200 flex items-center justify-center transition-colors">
              <ArrowLeft className="w-5 h-5 text-gray-600" />
            </button>
          </Link>
          <div>
            <p className="text-[15px] font-bold text-gray-900 leading-tight">Report Incident</p>
            <p className="text-[11px] text-gray-400 leading-none mt-0.5">Help keep the campus safe</p>
          </div>
        </div>
      </header>

      {/* ── Form ── */}
      <div className="flex-1 overflow-y-auto pb-24">
        <form onSubmit={handleSubmit}>
          <div className="px-4 pt-4 space-y-4">

            {/* ── Incident type ── */}
            <div>
              <p className="text-[11px] font-semibold text-gray-400 uppercase tracking-widest mb-2.5">
                What happened?
              </p>
              <div className="grid grid-cols-2 gap-2">
                {incidentTypes.map(t => {
                  const active = selectedType === t.id;
                  return (
                    <button
                      key={t.id}
                      type="button"
                      onClick={() => setSelectedType(t.id)}
                      className={`flex items-center gap-3 px-3 py-3 rounded-2xl border text-left transition-all active:scale-[0.97] ${
                        active
                          ? 'bg-orange-50 border-orange-400 ring-1 ring-orange-400'
                          : 'bg-white border-gray-200 hover:bg-gray-50'
                      }`}
                    >
                      <div className={`w-9 h-9 rounded-xl flex items-center justify-center flex-shrink-0 ${active ? 'bg-orange-100' : t.iconBg}`}>
                        <t.icon className={`w-4.5 h-4.5 ${active ? 'text-orange-600' : t.iconColor}`} style={{ width: 18, height: 18 }} />
                      </div>
                      <p className={`text-[12px] font-semibold leading-tight ${active ? 'text-orange-900' : 'text-gray-800'}`}>
                        {t.label}
                      </p>
                    </button>
                  );
                })}
              </div>
            </div>

            {/* ── Severity ── */}
            <div>
              <p className="text-[11px] font-semibold text-gray-400 uppercase tracking-widest mb-2.5">
                Severity
              </p>
              <div className="flex gap-2">
                {severityConfig.map(s => (
                  <button
                    key={s.value}
                    type="button"
                    onClick={() => setSeverity(s.value)}
                    className={`flex-1 flex items-center justify-center gap-2 py-2.5 rounded-xl border font-semibold text-[13px] transition-all active:scale-[0.97] ${
                      severity === s.value ? s.active : s.inactive + ' bg-white hover:bg-gray-50'
                    }`}
                  >
                    <span className={`w-2 h-2 rounded-full ${severity === s.value ? s.dot : 'bg-gray-300'}`} />
                    {s.label}
                  </button>
                ))}
              </div>
            </div>

            {/* ── Location ── */}
            <div>
              <p className="text-[11px] font-semibold text-gray-400 uppercase tracking-widest mb-2.5">
                Your location
              </p>
              <div className="bg-white rounded-2xl border border-gray-200 px-4 py-3 flex items-center gap-3">
                <div className={`w-9 h-9 rounded-xl flex items-center justify-center flex-shrink-0 ${location ? 'bg-cyan-50' : 'bg-amber-50'}`}>
                  <MapPin className={`w-4.5 h-4.5 ${location ? 'text-cyan-600' : 'text-amber-500'}`} style={{ width: 18, height: 18 }} />
                </div>
                <div className="flex-1 min-w-0">
                  <p className={`text-[13px] font-semibold leading-tight ${location ? 'text-gray-800' : 'text-amber-700'}`}>
                    {locationLabel}
                  </p>
                  <p className="text-[11px] text-gray-400 mt-0.5">
                    {location ? 'GPS coordinates captured automatically' : 'Waiting for GPS…'}
                  </p>
                </div>
                {!location && (
                  <div className="w-2 h-2 rounded-full bg-amber-400 animate-pulse flex-shrink-0" />
                )}
                {location && (
                  <div className="w-2 h-2 rounded-full bg-green-500 flex-shrink-0" />
                )}
              </div>
            </div>

            {/* ── Description ── */}
            <div>
              <p className="text-[11px] font-semibold text-gray-400 uppercase tracking-widest mb-2.5">
                Description
              </p>
              <div className="bg-white rounded-2xl border border-gray-200 overflow-hidden focus-within:ring-2 focus-within:ring-cyan-400 focus-within:border-cyan-400 transition-all">
                <textarea
                  value={description}
                  onChange={e => setDescription(e.target.value)}
                  placeholder="Describe what you saw or experienced…"
                  className="w-full h-28 px-4 pt-3.5 pb-2 resize-none text-[14px] text-gray-800 placeholder:text-gray-300 bg-transparent outline-none leading-snug"
                  maxLength={500}
                />
                <div className="flex justify-end px-4 pb-2.5">
                  <span className={`text-[11px] font-medium ${description.length >= 450 ? 'text-orange-500' : 'text-gray-300'}`}>
                    {description.length}/500
                  </span>
                </div>
              </div>
            </div>

            {/* ── Image upload ── */}
            <div>
              <p className="text-[11px] font-semibold text-gray-400 uppercase tracking-widest mb-2.5">
                Photos <span className="normal-case font-normal tracking-normal">— optional</span>
              </p>

              {/* Previews */}
              {previews.length > 0 && (
                <div className="flex gap-2 mb-2 flex-wrap">
                  {previews.map((url, i) => (
                    <div key={i} className="relative w-20 h-20 rounded-xl overflow-hidden flex-shrink-0">
                      <img src={url} alt={`preview ${i + 1}`} className="w-full h-full object-cover" />
                      <button
                        type="button"
                        onClick={() => removeImage(i)}
                        className="absolute top-1 right-1 w-5 h-5 rounded-full bg-black/60 flex items-center justify-center"
                      >
                        <X className="w-3 h-3 text-white" />
                      </button>
                    </div>
                  ))}
                  {/* Add more button */}
                  <button
                    type="button"
                    onClick={() => fileInputRef.current?.click()}
                    className="w-20 h-20 rounded-xl border-2 border-dashed border-gray-200 flex flex-col items-center justify-center gap-1 hover:bg-gray-50 transition-colors"
                  >
                    <Camera className="w-5 h-5 text-gray-300" />
                  </button>
                </div>
              )}

              {/* Drop zone (shown when no images) */}
              {previews.length === 0 && (
                <button
                  type="button"
                  onClick={() => fileInputRef.current?.click()}
                  className="w-full h-24 rounded-2xl border-2 border-dashed border-gray-200 flex flex-col items-center justify-center gap-1.5 hover:bg-gray-50 hover:border-gray-300 transition-all active:scale-[0.98]"
                >
                  <Camera className="w-6 h-6 text-gray-300" />
                  <p className="text-[12px] font-semibold text-gray-400">Tap to add photos</p>
                  <p className="text-[11px] text-gray-300">JPG, PNG · max 10 MB</p>
                </button>
              )}

              <input
                ref={fileInputRef}
                type="file"
                id="images"
                accept="image/*"
                multiple
                onChange={e => setImages(e.target.files)}
                className="hidden"
              />
            </div>

            {/* ── Error banner ── */}
            {error && (
              <div className="bg-red-50 border border-red-100 rounded-2xl px-4 py-3 flex items-start gap-3">
                <div className="w-8 h-8 rounded-xl bg-red-100 flex items-center justify-center flex-shrink-0">
                  <AlertTriangle className="w-4 h-4 text-red-500" />
                </div>
                <p className="text-[13px] text-red-700 font-medium mt-1.5 leading-snug">{error}</p>
              </div>
            )}

            {/* ── Submit ── */}
            <div className="pb-2">
              <button
                type="submit"
                disabled={!canSubmit}
                className={`w-full h-14 rounded-2xl flex items-center justify-center gap-2.5 text-[15px] font-bold shadow-sm transition-all active:scale-[0.98] ${
                  canSubmit
                    ? 'bg-gradient-to-r from-orange-500 to-red-500 text-white hover:from-orange-600 hover:to-red-600'
                    : 'bg-gray-100 text-gray-400 cursor-not-allowed'
                }`}
              >
                {isSubmitting ? (
                  <>
                    <Loader2 className="w-5 h-5 animate-spin" />
                    Submitting…
                  </>
                ) : (
                  <>
                    <ShieldAlert className="w-5 h-5" />
                    Submit Report
                  </>
                )}
              </button>
            </div>

          </div>
        </form>
      </div>

      <BottomNavigation />
    </div>
  );
};

export default ReportIncident;
