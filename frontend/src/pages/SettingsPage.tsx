import React, { useEffect, useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import { ArrowLeft, EyeOff, RotateCw, Shield, User } from 'lucide-react';
import { useTheme } from 'next-themes';
import api from '@/lib/api';
import { Button } from '@/components/ui/button';
import { Switch } from '@/components/ui/switch';
import BottomNavigation from '@/components/layout/BottomNavigation';

type ProfileForm = {
  firstName: string;
  lastName: string;
  email: string;
  phone: string;
  password?: string;
};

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

const defaultProfileForm: ProfileForm = {
  firstName: '',
  lastName: '',
  email: '',
  phone: '',
  password: '',
};

const getComparableProfile = (profile: ProfileForm) => ({
  firstName: profile.firstName.trim(),
  lastName: profile.lastName.trim(),
  email: profile.email.trim(),
  phone: profile.phone.trim(),
});

const SettingsPage = () => {
  const { setTheme } = useTheme();
  const [form, setForm] = useState<ProfileForm>(defaultProfileForm);
  const [settings, setSettings] = useState<AppSettings>(defaultSettings);
  const [savedForm, setSavedForm] = useState<ProfileForm>(defaultProfileForm);
  const [savedSettings, setSavedSettings] = useState<AppSettings>(defaultSettings);
  const [saving, setSaving] = useState(false);

  const hasChanges = useMemo(() => {
    const profileChanged =
      JSON.stringify(getComparableProfile(form)) !== JSON.stringify(getComparableProfile(savedForm));
    const passwordChanged = !!form.password?.trim();
    const settingsChanged = JSON.stringify(settings) !== JSON.stringify(savedSettings);

    return profileChanged || passwordChanged || settingsChanged;
  }, [form, savedForm, settings, savedSettings]);

  useEffect(() => {
    let isMounted = true;

    const loadSettings = async () => {
      try {
        const [profileRes, settingsRes] = await Promise.all([
          api.get('/user/profile'),
          api.get('/user/settings'),
        ]);

        if (!isMounted) return;

        const loadedForm = {
          password: '',
          firstName: profileRes.data.firstName || '',
          lastName: profileRes.data.lastName || '',
          email: profileRes.data.email || '',
          phone: profileRes.data.phone || '',
        };
        const loadedSettings = { ...defaultSettings, ...settingsRes.data };

        setForm(loadedForm);
        setSavedForm(loadedForm);
        setSettings(loadedSettings);
        setSavedSettings(loadedSettings);
      } catch (error) {
        console.error('Failed to load settings:', error);
        alert('Unable to load settings. Please try again.');
      }
    };

    loadSettings();

    return () => {
      isMounted = false;
    };
  }, []);

  const updateSetting = <K extends keyof AppSettings>(key: K, value: AppSettings[K]) => {
    setSettings((prev) => ({ ...prev, [key]: value }));
  };

  const updateTheme = (theme: AppSettings['theme']) => {
    updateSetting('theme', theme);
    setTheme(theme);
    localStorage.setItem('theme', theme);
  };

  const save = async () => {
    if (!hasChanges || saving) return;

    setSaving(true);
    try {
      const profilePayload: Partial<ProfileForm> = { ...form };
      if (!profilePayload.password) delete profilePayload.password;

      const [profileRes] = await Promise.all([
        api.put('/user/profile', profilePayload),
        api.put('/user/settings', settings),
      ]);

      const stored = JSON.parse(localStorage.getItem('user') || '{}');
      localStorage.setItem('user', JSON.stringify({ ...stored, ...profileRes.data }));
      const savedProfile = { ...form, password: '' };
      setForm(savedProfile);
      setSavedForm(savedProfile);
      setSavedSettings(settings);
      localStorage.setItem('theme', settings.theme);
      alert('Settings saved!');
    } catch (error) {
      console.error('Failed to save settings:', error);
      alert('Unable to save settings. Please try again.');
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="min-h-screen bg-gray-50 flex flex-col">
      <div className="bg-white shadow-sm border-b border-gray-200 px-4 py-3">
        <div className="flex items-center">
          <Link to="/profile" className="p-2 -ml-2 hover:bg-gray-100 rounded-lg">
            <ArrowLeft className="w-6 h-6 text-gray-600" />
          </Link>
          <div className="ml-2">
            <h1 className="text-xl font-bold text-gray-900">Settings</h1>
            <p className="text-sm text-gray-500">App preferences and privacy</p>
          </div>
        </div>
      </div>

      <div className="flex-1 p-4 pb-44 space-y-5">
        <section className="bg-white p-4 rounded-lg border border-gray-200 space-y-3">
          <div className="flex items-center gap-2">
            <User className="w-5 h-5 text-blue-600" />
            <h2 className="font-semibold text-gray-900">Account</h2>
          </div>
          <div className="grid grid-cols-1 gap-3">
            <input
              className="border rounded px-3 py-2 w-full"
              placeholder="First Name"
              value={form.firstName}
              onChange={(e) => setForm({ ...form, firstName: e.target.value })}
            />
            <input
              className="border rounded px-3 py-2 w-full"
              placeholder="Last Name"
              value={form.lastName}
              onChange={(e) => setForm({ ...form, lastName: e.target.value })}
            />
            <input
              className="border rounded px-3 py-2 w-full"
              placeholder="Email"
              type="email"
              value={form.email}
              onChange={(e) => setForm({ ...form, email: e.target.value })}
            />
            <input
              className="border rounded px-3 py-2 w-full"
              placeholder="Phone"
              value={form.phone}
              onChange={(e) => setForm({ ...form, phone: e.target.value })}
            />
            <input
              className="border rounded px-3 py-2 w-full"
              placeholder="New Password (optional)"
              type="password"
              value={form.password}
              onChange={(e) => setForm({ ...form, password: e.target.value })}
            />
          </div>
        </section>

        <section className="bg-white p-4 rounded-lg border border-gray-200 space-y-4">
          <div className="flex items-center gap-2">
            <RotateCw className="w-5 h-5 text-blue-600" />
            <h2 className="font-semibold text-gray-900">App Preferences</h2>
          </div>

          <label className="block">
            <span className="text-sm font-medium text-gray-700">Theme</span>
            <select
              className="mt-1 border rounded px-3 py-2 w-full bg-white"
              value={settings.theme}
              onChange={(e) => updateTheme(e.target.value as AppSettings['theme'])}
            >
              <option value="system">Use device setting</option>
              <option value="light">Light</option>
              <option value="dark">Dark</option>
            </select>
          </label>

          <label className="block">
            <span className="text-sm font-medium text-gray-700">Distance Unit</span>
            <select
              className="mt-1 border rounded px-3 py-2 w-full bg-white"
              value={settings.distanceUnit}
              onChange={(e) => updateSetting('distanceUnit', e.target.value as AppSettings['distanceUnit'])}
            >
              <option value="kilometers">Kilometers</option>
              <option value="miles">Miles</option>
            </select>
          </label>

          <label className="block">
            <span className="text-sm font-medium text-gray-700">Route Priority</span>
            <select
              className="mt-1 border rounded px-3 py-2 w-full bg-white"
              value={settings.routePriority}
              onChange={(e) => updateSetting('routePriority', e.target.value as AppSettings['routePriority'])}
            >
              <option value="safest">Safest route first</option>
              <option value="fastest">Fastest route first</option>
              <option value="balanced">Balanced</option>
            </select>
          </label>

          <div className="flex items-center justify-between gap-4">
            <div>
              <h3 className="font-medium text-gray-900">Auto-refresh safety alerts</h3>
              <p className="text-sm text-gray-500">Keep alert data current while using the app.</p>
            </div>
            <Switch
              checked={settings.autoRefreshAlerts}
              onCheckedChange={(checked) => updateSetting('autoRefreshAlerts', checked)}
            />
          </div>
        </section>

        <section className="bg-white p-4 rounded-lg border border-gray-200 space-y-4">
          <div className="flex items-center gap-2">
            <EyeOff className="w-5 h-5 text-blue-600" />
            <h2 className="font-semibold text-gray-900">Privacy</h2>
          </div>

          <div className="flex items-center justify-between gap-4">
            <div>
              <h3 className="font-medium text-gray-900">Share location for route planning</h3>
              <p className="text-sm text-gray-500">Allow SafeRoute to use your current location for routes and nearby alerts.</p>
            </div>
            <Switch
              checked={settings.shareLocation}
              onCheckedChange={(checked) => updateSetting('shareLocation', checked)}
            />
          </div>

          <div className="flex items-center justify-between gap-4">
            <div>
              <h3 className="font-medium text-gray-900">Emergency location sharing</h3>
              <p className="text-sm text-gray-500">Include your location when triggering SOS or check-in alerts.</p>
            </div>
            <Switch
              checked={settings.emergencyLocationSharing}
              onCheckedChange={(checked) => updateSetting('emergencyLocationSharing', checked)}
            />
          </div>

          <div className="flex items-center justify-between gap-4">
            <div>
              <h3 className="font-medium text-gray-900">Save route history</h3>
              <p className="text-sm text-gray-500">Store recent route activity to improve future suggestions.</p>
            </div>
            <Switch
              checked={settings.saveRouteHistory}
              onCheckedChange={(checked) => updateSetting('saveRouteHistory', checked)}
            />
          </div>

          <div className="flex items-center justify-between gap-4">
            <div>
              <h3 className="font-medium text-gray-900">Submit reports anonymously</h3>
              <p className="text-sm text-gray-500">Hide your identity from incident reports shown to other users.</p>
            </div>
            <Switch
              checked={settings.anonymousIncidentReports}
              onCheckedChange={(checked) => updateSetting('anonymousIncidentReports', checked)}
            />
          </div>

          <div className="flex items-center justify-between gap-4">
            <div>
              <h3 className="font-medium text-gray-900">Usage analytics</h3>
              <p className="text-sm text-gray-500">Share app usage data to help improve SafeRoute.</p>
            </div>
            <Switch
              checked={settings.analyticsConsent}
              onCheckedChange={(checked) => updateSetting('analyticsConsent', checked)}
            />
          </div>
        </section>

        <section className="bg-blue-50 border border-blue-200 p-4 rounded-lg">
          <div className="flex gap-3">
            <Shield className="w-5 h-5 text-blue-600 flex-shrink-0 mt-0.5" />
            <p className="text-sm text-blue-800">
              Privacy settings are saved to your account and applied whenever you sign in.
            </p>
          </div>
        </section>
      </div>

      <div className="fixed left-0 right-0 bottom-20 z-40 bg-white border-t border-gray-200 px-4 py-3 shadow-lg">
        <Button className="w-full h-12" onClick={save} disabled={saving || !hasChanges}>
          {saving ? 'Saving...' : hasChanges ? 'Save Settings' : 'No Changes'}
        </Button>
      </div>

      <BottomNavigation />
    </div>
  );
};

export default SettingsPage;
