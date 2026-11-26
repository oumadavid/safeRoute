import React, { useEffect, useState } from 'react';
import { Mail, MessageSquare, Smartphone, AlertTriangle, Radio, Clock, ShieldAlert, Check, UserCheck } from 'lucide-react';
import api from '@/lib/api';
import { Switch } from '@/components/ui/switch';
import PageHeader from '@/components/layout/PageHeader';
import { requestNotificationPermission, subscribeToPushNotifications } from '@/registerServiceWorker';
import WhatsAppConnectCard from '@/components/whatsapp/WhatsAppConnectCard';
import { whatsappCopy } from '@/config/whatsappCopy';

type Prefs = {
  email: boolean;
  sms: boolean;
  push: boolean;
  incidentNearby: boolean;
  liveShare: boolean;
  checkinExpired: boolean;
  checkinReminder: boolean;
  welfareChecks: boolean;
};

const defaultPrefs: Prefs = {
  email: true,
  sms: false,
  push: true,
  incidentNearby: true,
  liveShare: true,
  checkinExpired: true,
  checkinReminder: true,
  welfareChecks: true,
};

const channelConfig = [
  {
    key: 'push' as const,
    icon: Smartphone,
    label: 'Push notifications',
    description: 'Instant alerts on this device when something happens near you',
    iconBg: 'bg-cyan-100',
    iconColor: 'text-cyan-600',
  },
  {
    key: 'sms' as const,
    icon: MessageSquare,
    label: 'SOS text messages',
    description: 'Emergency SOS still texts your contacts even if this is off',
    iconBg: 'bg-green-100',
    iconColor: 'text-green-600',
  },
  {
    key: 'email' as const,
    icon: Mail,
    label: 'Email',
    description: 'Live-location invites sent to your email',
    iconBg: 'bg-violet-100',
    iconColor: 'text-violet-600',
  },
];

const alertTypes = [
  {
    key: 'incidentNearby' as const,
    icon: AlertTriangle,
    label: 'Incidents near you',
    description: 'Reports within about 3 km of you or a saved place',
    iconBg: 'bg-red-100',
    iconColor: 'text-red-500',
  },
  {
    key: 'liveShare' as const,
    icon: Radio,
    label: 'Live location',
    description: 'When a friend invites you to follow their walk or check-in',
    iconBg: 'bg-violet-100',
    iconColor: 'text-violet-500',
  },
  {
    key: 'checkinReminder' as const,
    icon: Clock,
    label: 'Check-in reminders',
    description: 'A nudge about 10 minutes before your check-in ends',
    iconBg: 'bg-cyan-100',
    iconColor: 'text-cyan-600',
  },
  {
    key: 'checkinExpired' as const,
    icon: ShieldAlert,
    label: 'Check-in expired',
    description: 'When your timer ends and contacts are alerted',
    iconBg: 'bg-amber-100',
    iconColor: 'text-amber-600',
  },
  {
    // Sprint 5: not a notification switch but a permission: whether contacts may start a welfare check.
    key: 'welfareChecks' as const,
    icon: UserCheck,
    label: whatsappCopy.welfareSettingLabel,
    description: whatsappCopy.welfareSettingHelp,
    iconBg: 'bg-emerald-100',
    iconColor: 'text-emerald-600',
  },
];

const NotificationsPage = () => {
  const [prefs, setPrefs] = useState<Prefs>(defaultPrefs);
  const [saved, setSaved] = useState<Prefs>(defaultPrefs);
  const [saving, setSaving] = useState(false);
  const [toast, setToast] = useState<'success' | 'error' | null>(null);
  const [waToast, setWaToast] = useState<{ type: 'success' | 'error'; msg: string } | null>(null);
  const flashWaToast = (type: 'success' | 'error', msg: string) => {
    setWaToast({ type, msg });
    setTimeout(() => setWaToast(null), 3000);
  };

  useEffect(() => {
    (async () => {
      try {
        const res = await api.get('/user/notifications');
        // WhatsApp is consent, saved by WhatsAppConnectCard on its own; never send it back from here,
        // or a stale value could undo a STOP sent on WhatsApp.
        const { whatsapp: _whatsapp, ...rest } = res.data || {};
        const loaded: Prefs = { ...defaultPrefs, ...rest };
        setPrefs(loaded);
        setSaved(loaded);
      } catch { /* silent */ }
    })();
  }, []);

  const hasChanges = JSON.stringify(prefs) !== JSON.stringify(saved);

  const flashToast = (type: 'success' | 'error') => {
    setToast(type);
    setTimeout(() => setToast(null), 3000);
  };

  const save = async () => {
    if (!hasChanges || saving) return;
    setSaving(true);
    try {
      let next = prefs;
      if (prefs.push && !saved.push) {
        const permission = await requestNotificationPermission();
        if (permission !== 'granted') {
          next = { ...prefs, push: false };
          setPrefs(next);
        } else {
          await subscribeToPushNotifications();
        }
      }
      await api.put('/user/notifications', next);
      setSaved(next);
      flashToast('success');
    } catch {
      flashToast('error');
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="app-page">
      <PageHeader title="Alert preferences" subtitle="Choose how SafeRoute reaches you" backTo="/profile" />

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

      {waToast && (
        <div className={`mx-4 mt-3 px-4 py-3 rounded-xl text-[13px] font-medium flex items-center gap-2 ${
          waToast.type === 'success'
            ? 'bg-green-50 text-green-700 border border-green-200'
            : 'bg-red-50 text-red-700 border border-red-200'
        }`}>
          {waToast.type === 'success' && <Check className="w-4 h-4 flex-shrink-0" />}
          {waToast.msg}
        </div>
      )}

      <div className="flex-1 overflow-y-auto px-4 pt-4 pb-6 space-y-5">

        <WhatsAppConnectCard onMessage={flashWaToast} />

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
                  checked={prefs[ch.key]}
                  onCheckedChange={(v) => setPrefs((prev) => ({ ...prev, [ch.key]: v }))}
                  className="flex-shrink-0"
                />
              </div>
            ))}
          </div>
        </div>

        <div>
          <p className="text-[11px] font-semibold text-gray-400 uppercase tracking-widest px-1 mb-2">What you'll be notified about</p>
          <div className="bg-white rounded-2xl shadow-subtle overflow-hidden divide-y divide-gray-100">
            {alertTypes.map((at) => (
              <div key={at.key} className="flex items-center gap-3.5 px-4 py-3.5">
                <div className={`w-9 h-9 rounded-xl flex items-center justify-center flex-shrink-0 ${at.iconBg}`}>
                  <at.icon className={`w-[18px] h-[18px] ${at.iconColor}`} />
                </div>
                <div className="flex-1 min-w-0">
                  <p className="text-[14px] font-semibold text-gray-900 leading-tight">{at.label}</p>
                  <p className="text-[12px] text-gray-400 mt-0.5 leading-snug">{at.description}</p>
                </div>
                <Switch
                  checked={prefs[at.key]}
                  onCheckedChange={(v) => setPrefs((prev) => ({ ...prev, [at.key]: v }))}
                  className="flex-shrink-0"
                />
              </div>
            ))}
          </div>
        </div>

      </div>

      <div className="flex-shrink-0 bg-white/90 backdrop-blur-sm border-t border-gray-100 px-4 pt-3 pb-[max(0.75rem,env(safe-area-inset-bottom))]">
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
    </div>
  );
};

export default NotificationsPage;
