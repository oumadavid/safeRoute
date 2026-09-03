import React, { useState } from 'react';
import {
  Shield, Navigation2, AlertTriangle, Bell, UserCheck, Phone,
  X, ArrowRight, ArrowLeft,
} from 'lucide-react';

const TOUR_KEY = 'sr_tour_v1';

export const hasDoneTour = () => !!localStorage.getItem(TOUR_KEY);
export const markTourDone = () => localStorage.setItem(TOUR_KEY, '1');

// ── Tour step definitions ─────────────────────────────────────────────────────

const STEPS = [
  {
    icon: Shield,
    iconBg: 'bg-cyan-500',
    heroBg: 'from-cyan-50 to-sky-100',
    accentColor: 'text-cyan-600',
    title: 'Welcome to SafeRoute',
    desc: "Your personal campus safety companion. Let's take a quick look at what you can do — it only takes a minute.",
  },
  {
    icon: Navigation2,
    iconBg: 'bg-cyan-500',
    heroBg: 'from-cyan-50 to-sky-100',
    accentColor: 'text-cyan-600',
    title: 'Plan Safe Routes',
    desc: 'Tap "Plan Route" to find paths that avoid high-risk areas. SafeRoute uses real-time incident data to find you the safest way.',
  },
  {
    icon: AlertTriangle,
    iconBg: 'bg-orange-500',
    heroBg: 'from-orange-50 to-red-100',
    accentColor: 'text-orange-600',
    title: 'Report Incidents',
    desc: 'See something unsafe? Tap "Report" to log it in seconds. Your reports protect the whole campus community.',
  },
  {
    icon: Bell,
    iconBg: 'bg-violet-500',
    heroBg: 'from-violet-50 to-purple-100',
    accentColor: 'text-violet-600',
    title: 'Real-time Alerts',
    desc: "Get notified the moment an incident is reported near you. The red badge on the bell icon means you have unread alerts.",
  },
  {
    icon: UserCheck,
    iconBg: 'bg-green-500',
    heroBg: 'from-green-50 to-emerald-100',
    accentColor: 'text-green-600',
    title: 'Safe Check-in',
    desc: "Start a timed check-in before heading somewhere. If time runs out without a response, your emergency contacts are alerted automatically.",
  },
  {
    icon: Phone,
    iconBg: 'bg-red-500',
    heroBg: 'from-red-50 to-rose-100',
    accentColor: 'text-red-600',
    title: 'Emergency SOS',
    desc: 'Call 999 to reach police immediately. Alert contacts sends your location by SMS and email. Add those people in Safety Preferences first.',
  },
];

// ── Component ─────────────────────────────────────────────────────────────────

interface TourModalProps {
  onClose: () => void;
}

const TourModal: React.FC<TourModalProps> = ({ onClose }) => {
  const [step, setStep] = useState(0);
  const current = STEPS[step];
  const isLast = step === STEPS.length - 1;

  const dismiss = () => {
    markTourDone();
    onClose();
  };

  return (
    /* Backdrop */
    <div
      className="fixed inset-0 z-50 flex items-center justify-center px-5"
      style={{ background: 'rgba(0,0,0,0.55)', backdropFilter: 'blur(4px)' }}
    >
      {/* Card */}
      <div className="w-full max-w-sm bg-white rounded-3xl shadow-2xl overflow-hidden">

        {/* Hero area */}
        <div className={`bg-gradient-to-br ${current.heroBg} px-6 pt-6 pb-8 relative`}>
          {/* Skip button */}
          <button
            onClick={dismiss}
            className="absolute top-4 right-4 w-8 h-8 rounded-full bg-white/70 hover:bg-white flex items-center justify-center transition-colors"
          >
            <X className="w-4 h-4 text-gray-500" />
          </button>

          {/* Icon */}
          <div className={`w-16 h-16 rounded-2xl ${current.iconBg} flex items-center justify-center shadow-md`}>
            <current.icon className="w-8 h-8 text-white" />
          </div>
        </div>

        {/* Content */}
        <div className="px-6 pt-5 pb-6">
          <p className={`text-[11px] font-bold uppercase tracking-widest mb-1.5 ${current.accentColor}`}>
            Step {step + 1} of {STEPS.length}
          </p>
          <h2 className="text-[20px] font-extrabold text-gray-900 leading-tight mb-2.5">
            {current.title}
          </h2>
          <p className="text-[14px] text-gray-500 leading-relaxed">
            {current.desc}
          </p>

          {/* Dot indicators */}
          <div className="flex items-center gap-1.5 mt-5 mb-5">
            {STEPS.map((_, i) => (
              <button
                key={i}
                onClick={() => setStep(i)}
                className={`rounded-full transition-all duration-300 ${
                  i === step
                    ? 'w-5 h-2 bg-cyan-500'
                    : 'w-2 h-2 bg-gray-200 hover:bg-gray-300'
                }`}
              />
            ))}
          </div>

          {/* Navigation */}
          <div className="flex items-center gap-2">
            {step > 0 && (
              <button
                onClick={() => setStep(s => s - 1)}
                className="w-11 h-11 rounded-2xl border border-gray-200 flex items-center justify-center text-gray-500 hover:bg-gray-50 active:scale-95 transition-all flex-shrink-0"
              >
                <ArrowLeft className="w-4 h-4" />
              </button>
            )}

            <button
              onClick={isLast ? dismiss : () => setStep(s => s + 1)}
              className={`flex-1 h-11 rounded-2xl font-bold text-[14px] flex items-center justify-center gap-2 active:scale-[0.98] transition-all ${
                isLast
                  ? 'bg-gradient-to-r from-green-500 to-emerald-500 hover:from-green-600 hover:to-emerald-600 text-white'
                  : 'bg-gradient-to-r from-cyan-500 to-sky-500 hover:from-cyan-600 hover:to-sky-600 text-white'
              }`}
            >
              {isLast ? "Let's go!" : 'Next'}
              <ArrowRight className="w-4 h-4" />
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};

export default TourModal;
