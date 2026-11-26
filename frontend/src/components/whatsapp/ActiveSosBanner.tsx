import React, { useCallback, useEffect, useState } from 'react';
import { ShieldCheck, Siren } from 'lucide-react';
import api from '@/lib/api';
import { whatsappCopy as copy } from '@/config/whatsappCopy';

type ContactReply = { contactName?: string; response?: string; respondedAt?: string };
type ActiveSos = {
  _id: string;
  triggeredAt: string;
  contactReachedByName?: string;
  respondedBy?: ContactReply[];
};

type Props = {
  /** Changes when a new SOS is sent, so the banner reloads. */
  refreshKey?: unknown;
};

const POLL_MS = 20000;

/**
 * Minimal Sprint 4 banner on the Dashboard: an open SOS, what contacts replied, and the student's
 * "I'm safe" button. A contact saying they reached the student does not close the SOS; only this
 * button, CLOSE SOS on WhatsApp, or an admin does. Placeholder wording; Ken owns this screen.
 */
const ActiveSosBanner = ({ refreshKey }: Props) => {
  const [open, setOpen] = useState<ActiveSos[]>([]);
  const sos = open[0] || null;
  const [closing, setClosing] = useState(false);
  const [message, setMessage] = useState('');

  const load = useCallback(async () => {
    try {
      const res = await api.get('/emergency/active');
      setOpen(res.data?.data || []);
    } catch { /* keep what we have */ }
  }, []);

  useEffect(() => { load(); }, [load, refreshKey]);
  useEffect(() => {
    if (!sos) return undefined;
    const id = window.setInterval(load, POLL_MS);
    return () => window.clearInterval(id);
  }, [sos, load]);
  // Coming back to the app (e.g. after sending CLOSE SOS on WhatsApp) refreshes straight away.
  useEffect(() => {
    const onVisible = () => { if (document.visibilityState === 'visible') load(); };
    document.addEventListener('visibilitychange', onVisible);
    window.addEventListener('focus', load);
    return () => {
      document.removeEventListener('visibilitychange', onVisible);
      window.removeEventListener('focus', load);
    };
  }, [load]);

  const closeSos = async () => {
    if (!sos) return;
    setClosing(true);
    try {
      // Saying "I'm safe" closes every SOS still open, not only the newest.
      await Promise.all(open.map((i) => api.patch(`/emergency/incidents/${i._id}/status`, { status: 'resolved' })));
      setOpen([]);
      setMessage(copy.sosClosed);
      load();
    } catch {
      setMessage(copy.sosCloseFailed);
    } finally {
      setClosing(false);
    }
  };

  if (!sos) {
    return message ? (
      <div className="rounded-xl bg-green-50 border border-green-200 px-3 py-2.5 text-[12px] text-green-800 font-medium">{message}</div>
    ) : null;
  }

  const replies = (sos.respondedBy || []).filter((r) => r.response);
  const latest = replies[replies.length - 1];
  const since = new Date(sos.triggeredAt).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });

  return (
    <div className="rounded-2xl bg-red-50 border border-red-200 p-4 space-y-2">
      <div className="flex items-center gap-2">
        <Siren className="w-4 h-4 text-red-600" />
        <p className="text-[14px] font-bold text-red-800">{copy.sosBannerTitle}</p>
      </div>
      <p className="text-[12px] text-red-700">{copy.sosBannerSince(since)}</p>
      {sos.contactReachedByName && (
        <p className="text-[12px] text-red-800 font-semibold">{copy.sosBannerReached(sos.contactReachedByName)}</p>
      )}
      <p className="text-[12px] text-red-700">
        {latest ? `${latest.contactName || ''}: ${copy.reply[latest.response || ''] ?? latest.response}` : copy.sosBannerNoReply}
      </p>
      {message && <p className="text-[12px] text-red-700">{message}</p>}
      <button
        type="button"
        onClick={closeSos}
        disabled={closing}
        className="w-full h-10 rounded-xl bg-white border border-red-200 text-[13px] font-bold text-red-700 flex items-center justify-center gap-2 disabled:opacity-60"
      >
        <ShieldCheck className="w-4 h-4" />
        {closing ? copy.sosClosing : copy.sosSafeButton}
      </button>
    </div>
  );
};

export default ActiveSosBanner;
