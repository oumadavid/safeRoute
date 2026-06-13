import React, { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { ChevronLeft, Mail, MessageSquare, Smartphone, AlertTriangle, MapPin, UserCheck, Check } from 'lucide-react';
import api from '@/lib/api';
import { Switch } from '@/components/ui/switch';
import BottomNavigation from '@/components/layout/BottomNavigation';

type Channels = { email: boolean; sms: boolean; push: boolean };

const channelConfig = [
  {
    key: 'push' as const,
    icon: Smartphone,
    label: 'Push notifications',
    description: 'Instant alerts on your device — fastest way to stay informed',
    iconBg: 'bg-cyan-100',
    iconColor: 'text-cyan-600',
  },
  {
    key: 'sms' as const,
    icon: MessageSquare,
    label: 'SMS alerts',
    description: 'Text messages for critical safety alerts, even without internet',
    iconBg: 'bg-green-100',
    iconColor: 'text-green-600',
  },
  {
    key: 'email' as const,
    icon: Mail,
    label: 'Email notifications',
    description: 'Weekly summaries and non-urgent updates sent to your inbox',
    iconBg: 'bg-violet-100',
    iconColor: 'text-violet-600',
  },
];

const alertTypes = [
  { icon: AlertTriangle, label: 'Safety incidents', description: 'Reported crimes, accidents and hazards near your route', iconBg: 'bg-red-100', iconColor: 'text-red-500' },
  { icon: MapPin, label: 'Area alerts', description: 'Warnings for areas you frequently visit or travel through', iconBg: 'bg-orange-100', iconColor: 'text-orange-500' },
  { icon: UserCheck, label: 'Check-in reminders', description: 'Nudges when a scheduled check-in is approaching', iconBg: 'bg-amber-100', iconColor: 'text-amber-500' },
];

const NotificationsPage = () => {
  const [channels, setChannels] = useState<Channels>({ email: true, sms: false, push: true });
  const [savedChannels, setSavedChannels] = useState<Channels>({ email: true, sms: false, push: true });
  const [saving, setSaving] = useState(false);
  const [toast, setToast] = useState<'success' | 'error' | null>(null);

  useEffect(() => {
    (async () => {
      try {
        const res = await api.get('/user/notifications');
        const loaded = {
          email: !!res.data.email,
          sms: !!res.data.sms,
          push: !!res.data.push,
        };
        setChannels(loaded);
        setSavedChannels(loaded);
      } catch { /* silent */ }
    })();
  }, []);

  const hasChanges = JSON.stringify(channels) !== JSON.stringify(savedChannels);

  const flashToast = (type: 'success' | 'error') => {
    setToast(type);
    setTimeout(() => setToast(null), 3000);
  };

  const save = async () => {
    if (!hasChanges || saving) return;
    setSaving(true);
    try {
      await api.put('/user/notifications', channels);
      setSavedChannels(channels);
      flashToast('success');
    } catch {
      flashToast('error');
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="min-h-screen bg-gray-50 flex flex-col">

      {/* Header */}
      <div className="bg-white border-b border-gray-100 px-4 py-3 flex items-center gap-2">
        <Link to="/profile" className="p-2 -ml-2 rounded-xl hover:bg-gray-100 active:bg-gray-200 transition-colors">
          <ChevronLeft className="w-5 h-5 text-gray-600" />
        </Link>
        <div>
          <h1 className="text-[17px] font-semibold text-gray-900 tracking-tight leading-tight">Notifications</h1>
          <p className="text-[12px] text-gray-400">Choose how SafeRoute reaches you</p>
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
          {toast === 'success' ? 'Notification preferences saved.' : 'Could not save. Please try again.'}
        </div>
      )}

      <div className="flex-1 overflow-y-auto px-4 pt-4 pb-40 space-y-5">

        {/* Channels */}
        <div>
          <p className="text-[11px] font-semibold text-gray-400 uppercase tracking-widest px-1 mb-2">Delivery channels</p>
          <div className="bg-white rounded-2xl shadow-subtle overflow-hidden divide-y divide-gray-100">
            {channelConfig.map((ch) => (
              <div key={ch.key} className="flex items-center gap-3.5 px-4 py-4">
                <div className={`w-10 h-10 rounded-xl flex items-center justify-center flex-shrink-0 ${ch.iconBg}`}>
                  <ch.icon className={`w-5 h-5 ${ch.iconColor}`} />
                </div>
                <div className="flex-1 min-w-0">
                  <p className="text-[14px] font-semibold text-gray-900 leading-tight">{ch.label}</p>
                  <p className="text-[12px] text-gray-400 mt-0.5 leading-snug">{ch.description}</p>
                </div>
                <Switch
                  checked={channels[ch.key]}
                  onCheckedChange={(v) => setChannels((prev) => ({ ...prev, [ch.key]: v }))}
                  className="flex-shrink-0"
                />
              </div>
            ))}
          </div>
        </div>

        {/* Alert types — informational, no toggle (future expansion) */}
        <div>
          <p className="text-[11px] font-semibold text-gray-400 uppercase tracking-widest px-1 mb-2">What you'll be notified about</p>
          <div className="bg-white rounded-2xl shadow-subtle overflow-hidden divide-y divide-gray-100">
            {alertTypes.map((at) => (
              <div key={at.label} className="flex items-center gap-3.5 px-4 py-3.5">
                <div className={`w-9 h-9 rounded-xl flex items-center justify-center flex-shrink-0 ${at.iconBg}`}>
                  <at.icon className={`w-[18px] h-[18px] ${at.iconColor}`} />
                </div>
                <div className="flex-1 min-w-0">
                  <p className="text-[14px] font-semibold text-gray-900 leading-tight">{at.label}</p>
                  <p className="text-[12px] text-gray-400 mt-0.5 leading-snug">{at.description}</p>
                </div>
                <span className="text-[11px] font-semibold text-green-600 bg-green-50 px-2 py-0.5 rounded-full flex-shrink-0">On</span>
              </div>
            ))}
          </div>
          <p className="text-[11px] text-gray-400 mt-2 px-1">
            Alert types are enabled by default and cannot be turned off individually.
          </p>
        </div>

      </div>

      {/* Save bar */}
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
          {saving ? 'Saving…' : hasChanges ? 'Save preferences' : 'No changes'}
        </button>
      </div>

      <BottomNavigation />
    </div>
  );
};

export default NotificationsPage;
