import React, { useState } from 'react';
import { Link } from 'react-router-dom';
import {
  Shield, MapPin, Bell, Phone,
  ArrowRight, ChevronLeft, Check,
} from 'lucide-react';

// ── Slide definitions ─────────────────────────────────────────────────────────

const SLIDES = [
  {
    icon: Shield,
    iconBg: 'from-cyan-400 to-sky-500',
    heroBg: 'from-cyan-50 to-sky-100',
    accentColor: 'text-cyan-600',
    title: 'Welcome to SafeRoute',
    subtitle: 'Your campus safety companion',
    description: 'Navigate your campus safely with real-time alerts, incident reporting, and emergency features designed for students.',
  },
  {
    icon: Bell,
    iconBg: 'from-green-400 to-emerald-500',
    heroBg: 'from-green-50 to-emerald-100',
    accentColor: 'text-green-600',
    title: 'Real-time Safety Alerts',
    subtitle: 'Stay informed, stay safe',
    description: 'Get instant notifications about incidents, safety updates, and hazards in your area to make informed decisions.',
  },
  {
    icon: MapPin,
    iconBg: 'from-violet-400 to-purple-500',
    heroBg: 'from-violet-50 to-purple-100',
    accentColor: 'text-violet-600',
    title: 'Smart Route Planning',
    subtitle: 'Find the safest path',
    description: 'SafeRoute analyses real-time data to suggest the safest walking routes to your destination on campus.',
  },
  {
    icon: Phone,
    iconBg: 'from-orange-400 to-red-500',
    heroBg: 'from-orange-50 to-red-100',
    accentColor: 'text-orange-600',
    title: 'Emergency Features',
    subtitle: 'Help when you need it',
    description: 'Quick SOS button, automatic check-ins, and emergency contact notifications for your peace of mind.',
  },
];

const PERMISSIONS = [
  {
    key: 'location' as const,
    icon: MapPin,
    iconBg: 'bg-cyan-100',
    iconColor: 'text-cyan-600',
    label: 'Location access',
    desc: 'For safety routes and nearby alerts',
  },
  {
    key: 'notifications' as const,
    icon: Bell,
    iconBg: 'bg-amber-100',
    iconColor: 'text-amber-600',
    label: 'Push notifications',
    desc: 'For real-time safety alerts',
  },
  {
    key: 'emergencyContacts' as const,
    icon: Phone,
    iconBg: 'bg-rose-100',
    iconColor: 'text-rose-500',
    label: 'Emergency contacts',
    desc: 'To notify trusted people when needed',
  },
];

// ── Toggle component ──────────────────────────────────────────────────────────

const Toggle = ({ checked, onChange }: { checked: boolean; onChange: () => void }) => (
  <button
    type="button"
    onClick={onChange}
    className={`relative w-12 h-6 rounded-full transition-colors duration-200 flex-shrink-0 ${
      checked ? 'bg-cyan-500' : 'bg-gray-200'
    }`}
  >
    <span
      className={`absolute top-0.5 left-0.5 w-5 h-5 bg-white rounded-full shadow-sm transition-transform duration-200 flex items-center justify-center ${
        checked ? 'translate-x-6' : 'translate-x-0'
      }`}
    >
      {checked && <Check className="w-3 h-3 text-cyan-500" />}
    </span>
  </button>
);

// ── Component ─────────────────────────────────────────────────────────────────

const Welcome = () => {
  const [currentStep, setCurrentStep] = useState(0);
  const [permissions, setPermissions] = useState({
    location: false,
    notifications: false,
    emergencyContacts: false,
  });

  const isPermissionStep   = currentStep === SLIDES.length;
  const totalDots          = SLIDES.length + 1;
  const allGranted         = Object.values(permissions).every(Boolean);

  const togglePermission = (key: keyof typeof permissions) =>
    setPermissions(prev => ({ ...prev, [key]: !prev[key] }));

  const slide = SLIDES[currentStep];

  return (
    <div className="min-h-screen bg-white flex flex-col select-none">

      {/* ── Top bar: brand + skip ── */}
      <div className="flex items-center justify-between px-5 pt-5 pb-2 flex-shrink-0">
        {/* Back (hidden on first slide and permission step) */}
        {currentStep > 0 && !isPermissionStep ? (
          <button
            onClick={() => setCurrentStep(s => s - 1)}
            className="w-9 h-9 rounded-xl hover:bg-gray-100 flex items-center justify-center transition-colors"
          >
            <ChevronLeft className="w-5 h-5 text-gray-500" />
          </button>
        ) : (
          <div className="w-9" />
        )}

        {/* Brand pill */}
        <div className="flex items-center gap-1.5 bg-gray-100 rounded-full px-3 py-1.5">
          <Shield className="w-3.5 h-3.5 text-cyan-600" />
          <span className="text-[12px] font-bold text-gray-700 tracking-tight">SafeRoute</span>
        </div>

        {/* Skip (only on info slides, not first) */}
        {!isPermissionStep ? (
          <button
            onClick={() => setCurrentStep(SLIDES.length)}
            className="text-[12px] font-semibold text-gray-400 hover:text-gray-600 transition-colors px-1"
          >
            Skip
          </button>
        ) : (
          <div className="w-9" />
        )}
      </div>

      {/* ── Main content ── */}
      <div className="flex-1 flex flex-col px-6 pt-2 pb-6">

        {!isPermissionStep ? (
          /* ── Info slide ── */
          <>
            {/* Hero illustration */}
            <div className={`flex-1 flex items-center justify-center bg-gradient-to-br ${slide.heroBg} rounded-3xl mx-0 mt-2 mb-8 min-h-0`}>
              <div className={`w-28 h-28 rounded-3xl bg-gradient-to-br ${slide.iconBg} flex items-center justify-center shadow-lg`}>
                <slide.icon className="w-14 h-14 text-white" />
              </div>
            </div>

            {/* Text */}
            <div className="mb-8">
              <p className={`text-[13px] font-bold uppercase tracking-widest mb-2 ${slide.accentColor}`}>
                {slide.subtitle}
              </p>
              <h1 className="text-[26px] font-extrabold text-gray-900 leading-tight mb-3">
                {slide.title}
              </h1>
              <p className="text-[14px] text-gray-500 leading-relaxed">
                {slide.description}
              </p>
            </div>

            {/* Dots */}
            <div className="flex items-center justify-center gap-2 mb-6">
              {Array.from({ length: totalDots }).map((_, i) => (
                <button
                  key={i}
                  onClick={() => setCurrentStep(i)}
                  className={`rounded-full transition-all duration-300 ${
                    i === currentStep
                      ? 'w-6 h-2.5 bg-cyan-500'
                      : 'w-2.5 h-2.5 bg-gray-200 hover:bg-gray-300'
                  }`}
                />
              ))}
            </div>

            {/* CTA */}
            <button
              onClick={() => setCurrentStep(s => s + 1)}
              className="w-full h-14 rounded-2xl bg-gradient-to-r from-cyan-500 to-sky-500 text-white text-[15px] font-bold flex items-center justify-center gap-2 hover:from-cyan-600 hover:to-sky-600 active:scale-[0.98] transition-all shadow-sm"
            >
              {currentStep === SLIDES.length - 1 ? 'Almost done' : 'Continue'}
              <ArrowRight className="w-5 h-5" />
            </button>
          </>

        ) : (
          /* ── Permissions step ── */
          <>
            {/* Hero */}
            <div className="flex items-center justify-center bg-gradient-to-br from-cyan-50 to-sky-100 rounded-3xl mt-2 mb-8 py-10">
              <div className="w-24 h-24 rounded-3xl bg-gradient-to-br from-cyan-400 to-sky-500 flex items-center justify-center shadow-lg">
                <Shield className="w-12 h-12 text-white" />
              </div>
            </div>

            {/* Text */}
            <div className="mb-6">
              <p className="text-[13px] font-bold uppercase tracking-widest text-cyan-600 mb-2">
                For the best experience
              </p>
              <h1 className="text-[26px] font-extrabold text-gray-900 leading-tight mb-3">
                Enable permissions
              </h1>
              <p className="text-[14px] text-gray-500 leading-relaxed">
                We need a few permissions to keep you safe and provide personalised features.
              </p>
            </div>

            {/* Permission cards */}
            <div className="space-y-3 mb-8">
              {PERMISSIONS.map(p => (
                <div
                  key={p.key}
                  className={`bg-white rounded-2xl border px-4 py-3.5 flex items-center gap-3 transition-colors ${
                    permissions[p.key] ? 'border-cyan-200 bg-cyan-50/40' : 'border-gray-200'
                  }`}
                >
                  <div className={`w-10 h-10 rounded-xl flex items-center justify-center flex-shrink-0 ${p.iconBg}`}>
                    <p.icon className={`w-5 h-5 ${p.iconColor}`} />
                  </div>
                  <div className="flex-1 min-w-0">
                    <p className="text-[14px] font-semibold text-gray-900 leading-tight">{p.label}</p>
                    <p className="text-[12px] text-gray-400 mt-0.5">{p.desc}</p>
                  </div>
                  <Toggle checked={permissions[p.key]} onChange={() => togglePermission(p.key)} />
                </div>
              ))}
            </div>

            {/* Dots */}
            <div className="flex items-center justify-center gap-2 mb-6">
              {Array.from({ length: totalDots }).map((_, i) => (
                <div
                  key={i}
                  className={`rounded-full transition-all duration-300 ${
                    i === currentStep
                      ? 'w-6 h-2.5 bg-cyan-500'
                      : 'w-2.5 h-2.5 bg-gray-200'
                  }`}
                />
              ))}
            </div>

            {/* CTA */}
            <Link to="/dashboard" className="block mb-3">
              <button
                className={`w-full h-14 rounded-2xl text-[15px] font-bold flex items-center justify-center gap-2 active:scale-[0.98] transition-all shadow-sm ${
                  allGranted
                    ? 'bg-gradient-to-r from-green-500 to-emerald-500 hover:from-green-600 hover:to-emerald-600 text-white'
                    : 'bg-gradient-to-r from-cyan-500 to-sky-500 hover:from-cyan-600 hover:to-sky-600 text-white'
                }`}
              >
                {allGranted ? 'Get started' : 'Continue anyway'}
                <ArrowRight className="w-5 h-5" />
              </button>
            </Link>

            <button
              onClick={() => setCurrentStep(s => s - 1)}
              className="w-full h-11 rounded-2xl border border-gray-200 text-[13px] font-semibold text-gray-500 hover:bg-gray-50 active:scale-[0.98] transition-all"
            >
              Back
            </button>
          </>
        )}
      </div>
    </div>
  );
};

export default Welcome;
