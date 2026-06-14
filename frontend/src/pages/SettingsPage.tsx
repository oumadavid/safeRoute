import React, { useEffect, useMemo, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import {
  ChevronLeft, ChevronRight, User,
  Sun, Moon, Monitor,
  Navigation2, MapPin, Clock, EyeOff, BarChart2, Zap,
  Check, RefreshCw,
} from 'lucide-react';
import { useTheme } from 'next-themes';
import { useAuth } from '@/context/AuthContext';
import api from '@/lib/api';
import { Switch } from '@/components/ui/switch';
import BottomNavigation from '@/components/layout/BottomNavigation';

// ── Types ─────────────────────────────────────────────────────────────────────

type AppSettings = {
  theme: 'system' | 'light' | 'dark';
  distanceUnit: 'kilometers' | 'miles';
  routePriority: 'safest' | 'fastest' | 'balanced';
  autoRefreshAlerts: boolean;
  shareLocation: boolean;
  emergencyLocationSharing: boolean;
  saveRouteHistory: boolean;
  anonymousIncidentReports: boolean;
  analyticsConsent: boolean;
};

const defaultSettings: AppSettings = {
  theme: 'system',
  distanceUnit: 'kilometers',
  routePriority: 'safest',
  autoRefreshAlerts: true,
  shareLocation: true,
  emergencyLocationSharing: true,
  saveRouteHistory: true,
  anonymousIncidentReports: false,
  analyticsConsent: false,
};

// ── Sub-components ────────────────────────────────────────────────────────────

const SectionLabel = ({ children }: { children: React.ReactNode }) => (
  <p className="text-[11px] font-bold uppercase tracking-widest text-gray-400 px-1 mb-2">
    {children}
  </p>
);

const ToggleRow = ({
  icon: Icon,
  iconBg,
  iconColor,
  label,
  description,
  checked,
  onChange,
  border = true,
}: {
  icon: React.ElementType;
  iconBg: string;
  iconColor: string;
  label: string;
  description: string;
  checked: boolean;
  onChange: (v: boolean) => void;
  border?: boolean;
}) => (
  <div className={`flex items-center gap-3 py-3.5 ${border ? 'border-b border-gray-100 last:border-0' : ''}`}>
    <div className={`w-9 h-9 rounded-xl flex-shrink-0 flex items-center justify-center ${iconBg}`}>
      <Icon className={`w-[17px] h-[17px] ${iconColor}`} />
    </div>
    <div className="flex-1 min-w-0">
      <p className="text-[14px] font-semibold text-gray-900 leading-tight">{label}</p>
      <p className="text-[12px] text-gray-400 mt-0.5 leading-snug">{description}</p>
    </div>
    <Switch checked={checked} onCheckedChange={onChange} className="flex-shrink-0" />
  </div>
);

// ── Constants ─────────────────────────────────────────────────────────────────

const THEME_OPTIONS = [
  { value: 'light'  as const, label: 'Light',  icon: Sun,     iconBg: 'bg-amber-100',  iconColor: 'text-amber-500'  },
  { value: 'dark'   as const, label: 'Dark',   icon: Moon,    iconBg: 'bg-indigo-100', iconColor: 'text-indigo-500' },
  { value: 'system' as const, label: 'System', icon: Monitor, iconBg: 'bg-gray-100',   iconColor: 'text-gray-500'   },
];

const ROUTE_OPTIONS = [
  { value: 'safest'   as const, label: 'Safest',   desc: 'Avoids high-incident areas' },
  { value: 'balanced' as const, label: 'Balanced', desc: 'Safety meets efficiency'    },
  { value: 'fastest'  as const, label: 'Fastest',  desc: 'Shortest travel time'       },
];

const PRIVACY_TOGGLES = [
  {
    key: 'shareLocation'              as const,
    icon: MapPin,
    iconBg: 'bg-cyan-100',
    iconColor: 'text-cyan-600',
    label: 'Share location for routes',
    description: 'Use GPS position to plan routes and show nearby alerts',
  },
  {
    key: 'emergencyLocationSharing'   as const,
    icon: Zap,
    iconBg: 'bg-rose-100',
    iconColor: 'text-rose-500',
    label: 'Emergency location sharing',
    description: 'Include coordinates when sending SOS or check-in alerts',
  },
  {
    key: 'saveRouteHistory'           as const,
    icon: Clock,
    iconBg: 'bg-violet-100',
    iconColor: 'text-violet-600',
    label: 'Save route history',
    description: 'Store recent routes to improve future suggestions',
  },
  {
    key: 'anonymousIncidentReports'   as const,
    icon: EyeOff,
    iconBg: 'bg-gray-100',
    iconColor: 'text-gray-500',
    label: 'Submit reports anonymously',
    description: 'Hide your name from incident reports others can see',
  },
  {
    key: 'analyticsConsent'           as const,
    icon: BarChart2,
    iconBg: 'bg-amber-100',
    iconColor: 'text-amber-500',
    label: 'Usage analytics',
    description: 'Share anonymous data to help improve SafeRoute',
  },
];

// ── Page ──────────────────────────────────────────────────────────────────────

const SettingsPage = () => {
  const navigate = useNavigate();
  const { setTheme } = useTheme();
  const { user } = useAuth();

  const [settings, setSettings]         = useState<AppSettings>(defaultSettings);
  const [savedSettings, setSavedSettings] = useState<AppSettings>(defaultSettings);
  const [saving, setSaving]             = useState(false);
  const [toast, setToast]               = useState<'success' | 'error' | null>(null);

  const hasChanges = useMemo(
    () => JSON.stringify(settings) !== JSON.stringify(savedSettings),
    [settings, savedSettings]
  );

  useEffect(() => {
    let mounted = true;
    (async () => {
      try {
        const res = await api.get('/user/settings');
        if (!mounted) return;
        const loaded = { ...defaultSettings, ...res.data };
        setSettings(loaded);
        setSavedSettings(loaded);
      } catch { /* silent */ }
    })();
    return () => { mounted = false; };
  }, []);

  const updateSetting = <K extends keyof AppSettings>(key: K, value: AppSettings[K]) =>
    setSettings(prev => ({ ...prev, [key]: value }));

  const updateTheme = (theme: AppSettings['theme']) => {
    updateSetting('theme', theme);
    setTheme(theme);
    localStorage.setItem('theme', theme);
  };

  const flashToast = (type: 'success' | 'error') => {
    setToast(type);
    setTimeout(() => setToast(null), 3000);
  };

  const save = async () => {
    if (!hasChanges || saving) return;
    setSaving(true);
    try {
      await api.put('/user/settings', settings);
      localStorage.setItem('theme', settings.theme);
      setSavedSettings(settings);
      flashToast('success');
    } catch {
      flashToast('error');
    } finally {
      setSaving(false);
    }
  };

  const initials = user
    ? `${user.firstName?.[0] ?? ''}${user.lastName?.[0] ?? ''}`.toUpperCase()
    : '';

  return (
    <div className="min-h-screen bg-gray-50 flex flex-col">

      {/* ── Header ── */}
      <div className="bg-white border-b border-gray-100 px-4 py-3 flex items-center gap-3 flex-shrink-0">
        <Link
          to="/profile"
          className="w-9 h-9 -ml-1 rounded-xl hover:bg-gray-100 active:bg-gray-200 flex items-center justify-center transition-colors"
        >
          <ChevronLeft className="w-5 h-5 text-gray-600" />
        </Link>
        <div className="flex-1 min-w-0">
          <h1 className="text-[17px] font-semibold text-gray-900 tracking-tight leading-tight">Settings</h1>
          <p className="text-[12px] text-gray-400">App preferences &amp; privacy</p>
        </div>
      </div>

      {/* ── Toast ── */}
      {toast && (
        <div className={`mx-4 mt-3 px-4 py-3 rounded-2xl text-[13px] font-semibold flex items-center gap-2.5 shadow-sm ${
          toast === 'success'
            ? 'bg-green-50 text-green-700 border border-green-200'
            : 'bg-red-50 text-red-700 border border-red-200'
        }`}>
          {toast === 'success' && <Check className="w-4 h-4 flex-shrink-0" />}
          {toast === 'success' ? 'Settings saved.' : 'Failed to save. Please try again.'}
        </div>
      )}

      <div className="flex-1 overflow-y-auto px-4 pt-4 pb-40 space-y-5">

        {/* ── Account ── */}
        <div>
          <SectionLabel>Account</SectionLabel>
          <button
            onClick={() => navigate('/personal-info')}
            className="w-full bg-white rounded-2xl border border-gray-100 shadow-sm px-4 py-3.5 flex items-center gap-3 hover:bg-gray-50 active:bg-gray-100 transition-colors"
          >
            <div className="w-10 h-10 rounded-xl bg-cyan-500 flex items-center justify-center flex-shrink-0">
              {initials ? (
                <span className="text-[13px] font-bold text-white">{initials}</span>
              ) : (
                <User className="w-5 h-5 text-white" />
              )}
            </div>
            <div className="flex-1 min-w-0 text-left">
              <p className="text-[14px] font-semibold text-gray-900 leading-tight truncate">
                {user ? `${user.firstName} ${user.lastName}` : 'Personal Information'}
              </p>
              <p className="text-[12px] text-gray-400 mt-0.5 truncate">
                {user ? user.email : 'Name, email, phone and password'}
              </p>
            </div>
            <ChevronRight className="w-4 h-4 text-gray-300 flex-shrink-0" />
          </button>
        </div>

        {/* ── Appearance ── */}
        <div>
          <SectionLabel>Appearance</SectionLabel>
          <div className="bg-white rounded-2xl border border-gray-100 shadow-sm px-4 py-4 space-y-4">

            {/* Theme */}
            <div>
              <p className="text-[12px] font-semibold text-gray-500 mb-3">Theme</p>
              <div className="grid grid-cols-3 gap-2">
                {THEME_OPTIONS.map(t => {
                  const active = settings.theme === t.value;
                  return (
                    <button
                      key={t.value}
                      onClick={() => updateTheme(t.value)}
                      className={`flex flex-col items-center gap-2 py-3.5 rounded-2xl border transition-all active:scale-[0.97] ${
                        active
                          ? 'border-cyan-400 bg-cyan-50'
                          : 'border-gray-200 bg-gray-50 hover:bg-gray-100'
                      }`}
                    >
                      <div className={`w-9 h-9 rounded-xl flex items-center justify-center ${t.iconBg}`}>
                        <t.icon className={`w-4 h-4 ${t.iconColor}`} />
                      </div>
                      <span className={`text-[12px] font-semibold ${active ? 'text-cyan-600' : 'text-gray-600'}`}>
                        {t.label}
                      </span>
                      {active && (
                        <div className="w-1.5 h-1.5 rounded-full bg-cyan-500 -mt-1" />
                      )}
                    </button>
                  );
                })}
              </div>
            </div>

            {/* Distance unit */}
            <div>
              <p className="text-[12px] font-semibold text-gray-500 mb-2">Distance unit</p>
              <div className="flex bg-gray-100 rounded-xl p-1 gap-1">
                {(['kilometers', 'miles'] as const).map(unit => (
                  <button
                    key={unit}
                    onClick={() => updateSetting('distanceUnit', unit)}
                    className={`flex-1 py-2 rounded-lg text-[13px] font-semibold transition-all ${
                      settings.distanceUnit === unit
                        ? 'bg-white text-gray-900 shadow-sm'
                        : 'text-gray-500 hover:text-gray-700'
                    }`}
                  >
                    {unit === 'kilometers' ? 'Kilometers' : 'Miles'}
                  </button>
                ))}
              </div>
            </div>
          </div>
        </div>

        {/* ── Route preference ── */}
        <div>
          <SectionLabel>Route preference</SectionLabel>
          <div className="bg-white rounded-2xl border border-gray-100 shadow-sm px-4 py-4 space-y-2">

            {/* Priority radio */}
            <p className="text-[12px] font-semibold text-gray-500 mb-3">Default route priority</p>
            <div className="space-y-2">
              {ROUTE_OPTIONS.map(opt => {
                const active = settings.routePriority === opt.value;
                return (
                  <button
                    key={opt.value}
                    onClick={() => updateSetting('routePriority', opt.value)}
                    className={`w-full flex items-center gap-3 px-4 py-3 rounded-xl border text-left transition-all ${
                      active
                        ? 'bg-cyan-50 border-cyan-200'
                        : 'bg-gray-50 border-transparent hover:bg-gray-100'
                    }`}
                  >
                    <div className={`w-4 h-4 rounded-full border-2 flex-shrink-0 flex items-center justify-center ${
                      active ? 'border-cyan-500' : 'border-gray-300'
                    }`}>
                      {active && <div className="w-2 h-2 rounded-full bg-cyan-500" />}
                    </div>
                    <div className="flex-1 min-w-0">
                      <p className={`text-[14px] font-semibold ${active ? 'text-cyan-700' : 'text-gray-800'}`}>
                        {opt.label}
                      </p>
                      <p className="text-[12px] text-gray-400">{opt.desc}</p>
                    </div>
                    {active && <Check className="w-4 h-4 text-cyan-500 flex-shrink-0" />}
                  </button>
                );
              })}
            </div>

            {/* Auto-refresh toggle */}
            <div className="pt-2 border-t border-gray-100 mt-2">
              <ToggleRow
                icon={RefreshCw}
                iconBg="bg-green-100"
                iconColor="text-green-600"
                label="Auto-refresh safety alerts"
                description="Keep alert data live while you're using the app"
                checked={settings.autoRefreshAlerts}
                onChange={v => updateSetting('autoRefreshAlerts', v)}
                border={false}
              />
            </div>
          </div>
        </div>

        {/* ── Privacy & data ── */}
        <div>
          <SectionLabel>Privacy &amp; data</SectionLabel>
          <div className="bg-white rounded-2xl border border-gray-100 shadow-sm px-4">
            {PRIVACY_TOGGLES.map(t => (
              <ToggleRow
                key={t.key}
                icon={t.icon}
                iconBg={t.iconBg}
                iconColor={t.iconColor}
                label={t.label}
                description={t.description}
                checked={settings[t.key]}
                onChange={v => updateSetting(t.key, v)}
              />
            ))}
          </div>
        </div>

      </div>

      {/* ── Sticky save bar ── */}
      <div className="fixed left-0 right-0 bottom-[60px] z-40 bg-white/90 backdrop-blur-sm border-t border-gray-100 px-4 py-3">
        <button
          onClick={save}
          disabled={saving || !hasChanges}
          className={`w-full h-12 rounded-2xl text-[15px] font-bold transition-all ${
            hasChanges && !saving
              ? 'bg-cyan-500 hover:bg-cyan-600 active:bg-cyan-700 text-white shadow-sm'
              : 'bg-gray-100 text-gray-400 cursor-not-allowed'
          }`}
        >
          {saving ? 'Saving…' : hasChanges ? 'Save changes' : 'No changes'}
        </button>
      </div>

      <BottomNavigation />
    </div>
  );
};

export default SettingsPage;
