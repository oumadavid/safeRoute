import React, { useCallback, useEffect, useState } from 'react';
import { HeartHandshake } from 'lucide-react';
import api from '@/lib/api';
import { whatsappCopy as copy } from '@/config/whatsappCopy';

type OpenCheck = {
  _id: string;
  requesterName?: string;
  createdAt: string;
  status: 'pending' | 'escalated';
};
type Answer = 'safe' | 'need_help' | 'call_me';

type Props = {
  /** Called after an answer, e.g. so the SOS banner reloads after NEED HELP. */
  onAnswered?: () => void;
};

const POLL_MS = 20000;

/** The browser's location for NEED HELP, if the user allows it quickly; never invented. */
const currentCoords = () => new Promise<{ lat: number; lng: number } | undefined>((resolve) => {
  if (!navigator.geolocation) { resolve(undefined); return; }
  navigator.geolocation.getCurrentPosition(
    (pos) => resolve({ lat: pos.coords.latitude, lng: pos.coords.longitude }),
    () => resolve(undefined),
    { enableHighAccuracy: true, timeout: 8000, maximumAge: 60000 },
  );
});

/**
 * Minimal Sprint 5 card on the Dashboard: a contact asked SafeRoute to check on the student. The student
 * answers here or on WhatsApp (SAFE / NEED HELP / CALL ME). Shown for waiting checks and for ones that
 * already escalated but can still be answered. Placeholder wording; Ken owns this screen.
 */
const WelfareCheckCard = ({ onAnswered }: Props) => {
  const [open, setOpen] = useState<OpenCheck[]>([]);
  const [busy, setBusy] = useState<Answer | null>(null);
  const [message, setMessage] = useState('');

  const load = useCallback(async () => {
    try {
      const res = await api.get('/welfare/open');
      setOpen(res.data?.data || []);
    } catch { /* keep what we have */ }
  }, []);

  useEffect(() => { load(); }, [load]);
  useEffect(() => {
    if (!open.length) return undefined;
    const id = window.setInterval(load, POLL_MS);
    return () => window.clearInterval(id);
  }, [open.length, load]);
  useEffect(() => {
    const onVisible = () => { if (document.visibilityState === 'visible') load(); };
    document.addEventListener('visibilitychange', onVisible);
    window.addEventListener('focus', load);
    return () => {
      document.removeEventListener('visibilitychange', onVisible);
      window.removeEventListener('focus', load);
    };
  }, [load]);

  const check = open[0];

  const answer = async (value: Answer) => {
    if (!check) return;
    setBusy(value);
    try {
      const location = value === 'need_help' ? await currentCoords() : undefined;
      // Every open check gets the same answer, as on WhatsApp.
      const results = await Promise.all(open.map((c) => api.post(`/welfare/${c._id}/answer`, { answer: value, ...(location ? { location } : {}) })
        .then((r) => r.data)
        .catch(() => null)));
      const ok = results.filter(Boolean);
      if (!ok.length) throw new Error('no answer recorded');
      const sosStillOpen = value === 'safe' && ok.some((r) => r.sosOpen);
      setMessage(sosStillOpen ? `${copy.welfareAnswered.safe} ${copy.welfareSosStillOpen}` : copy.welfareAnswered[value]);
      setOpen([]);
      onAnswered?.();
      load();
    } catch {
      setMessage(copy.welfareAnswerFailed);
    } finally {
      setBusy(null);
    }
  };

  if (!check) {
    return message ? (
      <div className="rounded-xl bg-emerald-50 border border-emerald-200 px-3 py-2.5 text-[12px] text-emerald-800 font-medium">{message}</div>
    ) : null;
  }

  const time = new Date(check.createdAt).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
  const button = 'h-10 rounded-xl text-[13px] font-bold disabled:opacity-60';

  return (
    <div className="rounded-2xl bg-amber-50 border border-amber-200 p-4 space-y-2">
      <div className="flex items-center gap-2">
        <HeartHandshake className="w-4 h-4 text-amber-700" />
        <p className="text-[14px] font-bold text-amber-900">{copy.welfareCardTitle(check.requesterName || '')}</p>
      </div>
      <p className="text-[12px] text-amber-800">{copy.welfareCardBody(time)}</p>
      {check.status === 'escalated' && <p className="text-[12px] text-amber-900 font-semibold">{copy.welfareCardLate}</p>}
      {message && <p className="text-[12px] text-red-700">{message}</p>}
      <div className="grid grid-cols-3 gap-2">
        <button type="button" onClick={() => answer('safe')} disabled={busy !== null} className={`${button} bg-emerald-600 text-white`}>
          {busy === 'safe' ? copy.welfareSending : copy.welfareSafe}
        </button>
        <button type="button" onClick={() => answer('need_help')} disabled={busy !== null} className={`${button} bg-red-600 text-white`}>
          {busy === 'need_help' ? copy.welfareSending : copy.welfareNeedHelp}
        </button>
        <button type="button" onClick={() => answer('call_me')} disabled={busy !== null} className={`${button} bg-white border border-amber-300 text-amber-900`}>
          {busy === 'call_me' ? copy.welfareSending : copy.welfareCallMe}
        </button>
      </div>
    </div>
  );
};

export default WelfareCheckCard;
