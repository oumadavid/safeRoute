import React, { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { MapPin, Share2, StopCircle, Copy, Check, Loader2 } from 'lucide-react';
import {
  LIVE_SHARE_EVENT,
  fetchActiveShare,
  startWalkShare,
  stopShare,
  inviteToShare,
  kindLabel,
  lastSeenLabel,
  whatsAppShareUrl,
  type LiveShareSession,
} from '@/lib/liveShare';

const LiveSharePanel = () => {
  const [session, setSession] = useState<LiveShareSession | null>(null);
  const [email, setEmail] = useState('');
  const [busy, setBusy] = useState(false);
  const [inviteMsg, setInviteMsg] = useState('');
  const [copied, setCopied] = useState(false);

  const refresh = async () => {
    try {
      setSession(await fetchActiveShare());
    } catch {
      setSession(null);
    }
  };

  useEffect(() => {
    refresh();
    window.addEventListener(LIVE_SHARE_EVENT, refresh);
    const t = window.setInterval(refresh, 20000);
    return () => {
      window.removeEventListener(LIVE_SHARE_EVENT, refresh);
      window.clearInterval(t);
    };
  }, []);

  const startWalk = async () => {
    setBusy(true);
    setInviteMsg('');
    try {
      const coords = await new Promise<{ lat: number; lng: number } | undefined>((resolve) => {
        if (!navigator.geolocation) return resolve(undefined);
        navigator.geolocation.getCurrentPosition(
          (pos) => resolve({ lat: pos.coords.latitude, lng: pos.coords.longitude }),
          () => resolve(undefined),
          { enableHighAccuracy: true, timeout: 4000, maximumAge: 15000 }
        );
      });
      setSession(await startWalkShare('Walking', coords));
    } catch (err: unknown) {
      const message = (err as { response?: { data?: { message?: string } } })?.response?.data?.message;
      setInviteMsg(message || 'Could not start sharing.');
    } finally {
      setBusy(false);
    }
  };

  const stop = async () => {
    if (!session) return;
    setBusy(true);
    try {
      await stopShare(session._id);
      setSession(null);
    } finally {
      setBusy(false);
    }
  };

  const copyLink = async () => {
    if (!session?.liveUrl) return;
    try {
      await navigator.clipboard.writeText(session.liveUrl);
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    } catch {
      setInviteMsg(session.liveUrl);
    }
  };

  const invite = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!session || !email.trim()) return;
    setBusy(true);
    setInviteMsg('');
    try {
      const res = await inviteToShare(session._id, email.trim());
      setSession(res.session);
      setEmail('');
      setInviteMsg(
        res.invited === 'user'
          ? `Invite sent. ${res.name || 'They'} will see you on Home and in their inbox.`
          : 'Map link emailed. They do not need the app to watch.'
      );
    } catch (err: unknown) {
      const message = (err as { response?: { data?: { message?: string } } })?.response?.data?.message;
      setInviteMsg(message || 'Could not send invite.');
    } finally {
      setBusy(false);
    }
  };

  if (!session) {
    return (
      <div className="bg-white rounded-2xl shadow-sm px-4 py-4">
        <div className="flex items-start gap-3">
          <div className="w-10 h-10 rounded-xl bg-cyan-100 flex items-center justify-center flex-shrink-0">
            <Share2 className="w-5 h-5 text-cyan-600" />
          </div>
          <div className="flex-1 min-w-0">
            <p className="text-[14px] font-bold text-gray-900">Share this walk</p>
            <p className="text-[12px] text-gray-400 mt-0.5 leading-snug">
              Friends on SafeRoute see your pin on Home. Anyone else gets a live map link for 30 minutes.
            </p>
            <button
              type="button"
              onClick={startWalk}
              disabled={busy}
              className="mt-3 h-10 px-4 rounded-xl bg-cyan-500 text-white text-[13px] font-bold hover:bg-cyan-600 disabled:opacity-60"
            >
              {busy ? 'Starting…' : 'Start sharing'}
            </button>
          </div>
        </div>
      </div>
    );
  }

  const ends = new Date(session.expiresAt).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });

  return (
    <div className="bg-white rounded-2xl shadow-sm px-4 py-4 space-y-3">
      <div className="flex items-start gap-3">
        <div className="w-10 h-10 rounded-xl bg-green-100 flex items-center justify-center flex-shrink-0">
          <MapPin className="w-5 h-5 text-green-600" />
        </div>
        <div className="flex-1 min-w-0">
          <p className="text-[14px] font-bold text-gray-900">
            Sharing {kindLabel(session.kind).toLowerCase()}
          </p>
          <p className="text-[12px] text-gray-400 mt-0.5">
            {lastSeenLabel(session.location?.updatedAt)} · stops at {ends}
          </p>
        </div>
        <Link
          to={`/live/${session.token}`}
          className="text-[12px] font-semibold text-cyan-600"
        >
          View
        </Link>
      </div>

      <form onSubmit={invite} className="flex gap-2">
        <input
          type="email"
          value={email}
          onChange={(e) => setEmail(e.target.value)}
          placeholder="Friend's email"
          className="flex-1 h-10 rounded-xl border border-gray-200 px-3 text-[13px] outline-none focus:border-cyan-400"
        />
        <button
          type="submit"
          disabled={busy || !email.trim()}
          className="h-10 px-3 rounded-xl bg-cyan-50 text-cyan-700 text-[12px] font-bold disabled:opacity-50"
        >
          Invite
        </button>
      </form>

      {inviteMsg && <p className="text-[12px] text-gray-500 leading-snug">{inviteMsg}</p>}

      <div className="flex gap-2">
        <a
          href={whatsAppShareUrl(session.liveUrl, ends)}
          target="_blank"
          rel="noopener noreferrer"
          className="flex-1 h-10 rounded-xl bg-[#25D366] text-white text-[12px] font-bold flex items-center justify-center gap-1.5"
        >
          WhatsApp
        </a>
        <button
          type="button"
          onClick={copyLink}
          className="flex-1 h-10 rounded-xl border border-gray-200 text-[12px] font-semibold text-gray-700 flex items-center justify-center gap-1.5"
        >
          {copied ? <Check className="w-4 h-4 text-green-600" /> : <Copy className="w-4 h-4" />}
          {copied ? 'Copied' : 'Copy link'}
        </button>
      </div>
      <button
        type="button"
        onClick={stop}
        disabled={busy}
        className="w-full h-10 rounded-xl bg-red-50 text-red-600 text-[12px] font-bold flex items-center justify-center gap-1.5 disabled:opacity-60"
      >
        {busy ? <Loader2 className="w-4 h-4 animate-spin" /> : <StopCircle className="w-4 h-4" />}
        Stop
      </button>
    </div>
  );
};

export default LiveSharePanel;
