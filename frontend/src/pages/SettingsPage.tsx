import React, { useEffect, useMemo, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import {
  ChevronLeft,
  ChevronRight,
  User,
  Palette,
  Navigation2,
  Eye,
  Check,
} from 'lucide-react';
import { useTheme } from 'next-themes';
import api from '@/lib/api';
import { Switch } from '@/components/ui/switch';
import BottomNavigation from '@/components/layout/BottomNavigation';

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
  theme: 'light',
  distanceUnit: 'kilometers',
  routePriority: 'safest',
  autoRefreshAlerts: true,
  shareLocation: true,
  emergencyLocationSharing: true,
  saveRouteHistory: true,
  anonymousIncidentReports: false,
  analyticsConsent: false,
};

const ToggleRow = ({
  label, description, checked, onChange,
}: {
  label: string; description: string; checked: boolean; onChange: (v: boolean) => void;
}) => (
  <div className="flex items-start gap-3 py-3.5">
    <div className="flex-1 min-w-0">
      <p className="text-[14px] font-semibold text-gray-900 leading-tight">{label}</p>
      <p className="text-[12px] text-gray-400 mt-0.5 leading-snug">{description}</p>
    </div>
    <Switch checked={checked} onCheckedChange={onChange} className="flex-shrink-0 mt-0.5" />
  </div>
);

const SectionLabel = ({ children }: { children: React.ReactNode }) => (
  <p className="text-[11px] font-semibold text-gray-400 uppercase tracking-widest px-1 mb-2">{children}</p>
);

const SettingsPage = () => {
  const navigate = useNavigate();
  const { setTheme } = useTheme();
  const [settings, setSettings] = useState<AppSettings>(defaultSettings);
  const [savedSettings, setSavedSettings] = useState<AppSettings>(defaultSettings);
  const [saving, setSaving] = useState(false);
  const [toast, setToast] = useState<'success' | 'error' | null>(null);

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
    setSettings((prev) => ({ ...prev, [key]: value }));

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

  const themeOptions: { value: AppSettings['theme']; label: string }[] = [
    { value: 'light', label: 'Light' },
    { value: 'dark', label: 'Dark' },
    { value: 'system', label: 'System' },
  ];

  const routeOptions: { value: AppSettings['routePriority']; label: string; desc: string }[] = [
    { value: 'safest',   label: 'Safest',   desc: 'Avoids high-incident areas' },
    { value: 'balanced', label: 'Balanced', desc: 'Safety meets efficiency' },
    { value: 'fastest',  label: 'Fastest',  desc: 'Shortest travel time' },
  ];

  return (
    <div className="min-h-screen bg-gray-50 flex flex-col">

      {/* Header */}
      <div className="bg-white border-b border-gray-100 px-4 py-3 flex items-center gap-2">
        <Link to="/profile" className="p-2 -ml-2 rounded-xl hover:bg-gray-100 active:bg-gray-200 transition-colors">
          <ChevronLeft className="w-5 h-5 text-gray-600" />
        </Link>
        <div>
          <h1 className="text-[17px] font-semibold text-gray-900 tracking-tight leading-tight">Settings</h1>
          <p className="text-[12px] text-gray-400">App preferences and privacy</p>
        </div>
      </div>

      {/* Toast */}
      {toast && (
        <div className={`mx-4 mt-3 px-4 py-3 rounded-xl text-[13px] font-medium flex items-center gap-2 ${
          toast === 'success'
            ? 'bg-green-50 text-green-700 border border-green-200'
            : 'bg-red-50 text-red-700 border border-red-200'
        }`}>
          {toast === 'success' && <Check className="w-4 h-4 flex-shrink-0" />}
          {toast === 'success' ? 'Settings saved.' : 'Failed to save. Please try again.'}
        </div>
      )}

      <div className="flex-1 overflow-y-auto px-4 pt-4 pb-40 space-y-5">

        {/* Personal Information link */}
        <div>
          <SectionLabel>Account</SectionLabel>
          <div className="bg-white rounded-2xl shadow-subtle overflow-hidden">
            <button
              onClick={() => navigate('/personal-info')}
              className="w-full flex items-center gap-3.5 px-4 py-4 text-left hover:bg-gray-50 active:bg-gray-100 transition-colors"
            >
              <div className="w-9 h-9 rounded-xl bg-cyan-100 flex items-center justify-center flex-shrink-0">
                <User className="w-[18px] h-[18px] text-cyan-600" />
              </div>
              <div className="flex-1 min-w-0">
                <p className="text-[14px] font-semibold text-gray-900 leading-tight">Personal Information</p>
                <p className="text-[12px] text-gray-400 mt-0.5">Name, email, phone and password</p>
              </div>
              <ChevronRight className="w-4 h-4 text-gray-300 flex-shrink-0" />
            </button>
          </div>
        </div>

        {/* Appearance */}
        <div>
          <SectionLabel>Appearance</SectionLabel>
          <div className="bg-white rounded-2xl shadow-subtle px-4 py-4">
            <div className="flex items-center gap-2 mb-4">
              <div className="w-8 h-8 rounded-lg bg-violet-100 flex items-center justify-center">
                <Palette className="w-4 h-4 text-violet-500" />
              </div>
              <span className="text-[14px] font-semibold text-gray-900">Theme</span>
            </div>
            <div className="grid grid-cols-3 gap-2">
              {themeOptions.map((opt) => (
                <button
                  key={opt.value}
                  onClick={() => updateTheme(opt.value)}
                  className={`py-2.5 rounded-xl text-[13px] font-semibold border transition-all ${
                    settings.theme === opt.value
                      ? 'bg-cyan-500 text-white border-cyan-500'
                      : 'bg-gray-50 text-gray-600 border-gray-200 hover:bg-gray-100'
                  }`}
                >
                  {opt.label}
                </button>
              ))}
            </div>

            <div className="mt-4">
              <p className="text-[12px] font-semibold text-gray-500 mb-2">Distance unit</p>
              <div className="grid grid-cols-2 gap-2">
                {(['kilometers', 'miles'] as const).map((unit) => (
                  <button
                    key={unit}
                    onClick={() => updateSetting('distanceUnit', unit)}
                    className={`py-2.5 rounded-xl text-[13px] font-semibold border capitalize transition-all ${
                      settings.distanceUnit === unit
                        ? 'bg-cyan-500 text-white border-cyan-500'
                        : 'bg-gray-50 text-gray-600 border-gray-200 hover:bg-gray-100'
                    }`}
                  >
                    {unit === 'kilometers' ? 'Kilometers' : 'Miles'}
                  </button>
                ))}
              </div>
            </div>
          </div>
        </div>

        {/* Route Preference */}
        <div>
          <SectionLabel>Route preference</SectionLabel>
          <div className="bg-white rounded-2xl shadow-subtle px-4 py-4">
            <div className="flex items-center gap-2 mb-4">
              <div className="w-8 h-8 rounded-lg bg-orange-100 flex items-center justify-center">
                <Navigation2 className="w-4 h-4 text-orange-500" />
              </div>
              <span className="text-[14px] font-semibold text-gray-900">Default route priority</span>
            </div>
            <div className="space-y-2">
              {routeOptions.map((opt) => (
                <button
                  key={opt.value}
                  onClick={() => updateSetting('routePriority', opt.value)}
                  className={`w-full flex items-center gap-3 px-4 py-3 rounded-xl border text-left transition-all ${
                    settings.routePriority === opt.value
                      ? 'bg-cyan-50 border-cyan-300'
                      : 'bg-gray-50 border-gray-200 hover:bg-gray-100'
                  }`}
                >
                  <div className={`w-4 h-4 rounded-full border-2 flex-shrink-0 flex items-center justify-center ${
                    settings.routePriority === opt.value ? 'border-cyan-500' : 'border-gray-300'
                  }`}>
                    {settings.routePriority === opt.value && (
                      <div className="w-2 h-2 rounded-full bg-cyan-500" />
                    )}
                  </div>
                  <div>
                    <p className={`text-[13px] font-semibold ${settings.routePriority === opt.value ? 'text-cyan-700' : 'text-gray-800'}`}>
                      {opt.label}
                    </p>
                    <p className="text-[11px] text-gray-400">{opt.desc}</p>
                  </div>
                </button>
              ))}
            </div>

            <div className="mt-3 pt-3 border-t border-gray-100">
              <ToggleRow
                label="Auto-refresh safety alerts"
                description="Keep alert data live while you're using the app"
                checked={settings.autoRefreshAlerts}
                onChange={(v) => updateSetting('autoRefreshAlerts', v)}
              />
            </div>
          </div>
        </div>

        {/* Privacy */}
        <div>
          <SectionLabel>Privacy</SectionLabel>
          <div className="bg-white rounded-2xl shadow-subtle px-4">
            <div className="flex items-center gap-2 pt-4 mb-1">
              <div className="w-8 h-8 rounded-lg bg-green-100 flex items-center justify-center">
                <Eye className="w-4 h-4 text-green-600" />
              </div>
              <span className="text-[14px] font-semibold text-gray-900">Data & location</span>
            </div>
            <div className="divide-y divide-gray-100 pb-1">
              <ToggleRow
                label="Share location for routes"
                description="Use your GPS position to plan routes and show nearby alerts"
                checked={settings.shareLocation}
                onChange={(v) => updateSetting('shareLocation', v)}
              />
              <ToggleRow
                label="Emergency location sharing"
                description="Include your coordinates when sending SOS or check-in alerts"
                checked={settings.emergencyLocationSharing}
                onChange={(v) => updateSetting('emergencyLocationSharing', v)}
              />
              <ToggleRow
                label="Save route history"
                description="Store recent routes to improve future suggestions"
                checked={settings.saveRouteHistory}
                onChange={(v) => updateSetting('saveRouteHistory', v)}
              />
              <ToggleRow
                label="Submit reports anonymously"
                description="Hide your name from incident reports others can see"
                checked={settings.anonymousIncidentReports}
                onChange={(v) => updateSetting('anonymousIncidentReports', v)}
              />
              <ToggleRow
                label="Usage analytics"
                description="Share anonymous usage data to help us improve SafeRoute"
                checked={settings.analyticsConsent}
                onChange={(v) => updateSetting('analyticsConsent', v)}
              />
            </div>
          </div>
        </div>

      </div>

      {/* Sticky save bar */}
      <div className="fixed left-0 right-0 bottom-[60px] z-40 bg-white/90 backdrop-blur-sm border-t border-gray-100 px-4 py-3">
        <button
          onClick={save}
          disabled={saving || !hasChanges}
          className={`w-full h-12 rounded-2xl text-[15px] font-bold transition-all ${
            hasChanges && !saving
              ? 'bg-cyan-500 hover:bg-cyan-600 active:bg-cyan-700 text-white shadow-elevated'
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
