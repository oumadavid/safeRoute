import React, { useCallback, useEffect, useRef, useState } from 'react';
import { MessageCircle, ExternalLink, Unlink } from 'lucide-react';
import { isAxiosError } from 'axios';
import { Switch } from '@/components/ui/switch';
import { whatsappCopy as copy } from '@/config/whatsappCopy';
import {
  disconnectWhatsApp,
  getWhatsAppStatus,
  setWhatsAppEnabled,
  startWhatsAppLink,
  type LinkInstructions,
  type WhatsAppStatus,
} from '@/lib/whatsapp';

type Props = {
  onMessage: (type: 'success' | 'error', message: string) => void;
};

const POLL_MS = 4000;

/**
 * Connect the user's own WhatsApp (LINK code), switch WhatsApp safety messages on or off,
 * and disconnect. Minimal Sprint 2 screen with placeholder wording (see config/whatsappCopy.ts).
 */
const WhatsAppConnectCard = ({ onMessage }: Props) => {
  const [status, setStatus] = useState<WhatsAppStatus | null>(null);
  const [link, setLink] = useState<LinkInstructions | null>(null);
  const [busy, setBusy] = useState(false);
  const pollRef = useRef<number | null>(null);

  const refresh = useCallback(async () => {
    try {
      const next = await getWhatsAppStatus();
      setStatus(next);
      if (next.linked) setLink(null);
      return next;
    } catch {
      return null;
    }
  }, []);

  useEffect(() => { refresh(); }, [refresh]);

  // While a code is showing, check every few seconds whether the person has sent it.
  useEffect(() => {
    if (!link) return undefined;
    pollRef.current = window.setInterval(refresh, POLL_MS);
    return () => {
      if (pollRef.current) window.clearInterval(pollRef.current);
    };
  }, [link, refresh]);

  const connect = async () => {
    setBusy(true);
    try {
      setLink(await startWhatsAppLink());
    } catch (err) {
      onMessage('error', isAxiosError(err) && err.response?.status === 429 ? copy.tooManyCodes : copy.error);
    } finally {
      setBusy(false);
    }
  };

  const toggle = async (enabled: boolean) => {
    setBusy(true);
    try {
      await setWhatsAppEnabled(enabled);
      await refresh();
      onMessage('success', copy.saved);
    } catch {
      onMessage('error', copy.error);
    } finally {
      setBusy(false);
    }
  };

  const disconnect = async () => {
    setBusy(true);
    try {
      setStatus(await disconnectWhatsApp());
      onMessage('success', copy.disconnected);
    } catch {
      onMessage('error', copy.error);
    } finally {
      setBusy(false);
    }
  };

  const expiresTime = link ? new Date(link.expiresAt).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }) : '';

  return (
    <div>
      <p className="text-[11px] font-semibold text-gray-400 uppercase tracking-widest px-1 mb-2">{copy.sectionTitle}</p>
      <div className="bg-white rounded-2xl shadow-subtle px-4 py-4 space-y-3">
        <div className="flex items-start gap-3.5">
          <div className="w-10 h-10 rounded-xl flex items-center justify-center flex-shrink-0 bg-emerald-100">
            <MessageCircle className="w-5 h-5 text-emerald-600" />
          </div>
          <div className="flex-1 min-w-0">
            <p className="text-[14px] font-semibold text-gray-900 leading-tight">{copy.title}</p>
            <p className="text-[12px] text-gray-400 mt-0.5 leading-snug">
              {status?.linked ? copy.connected(status.profileName) : copy.notConnected}
            </p>
          </div>
        </div>

        {status?.linked ? (
          <>
            <div className="flex items-center gap-3 pt-3 border-t border-gray-100">
              <div className="flex-1 min-w-0">
                <p className="text-[13px] font-semibold text-gray-900 leading-tight">{copy.enabledLabel}</p>
                <p className="text-[12px] text-gray-400 mt-0.5 leading-snug">{copy.enabledHelp}</p>
              </div>
              <Switch checked={status.enabled} disabled={busy} onCheckedChange={toggle} className="flex-shrink-0" />
            </div>
            <button
              onClick={disconnect}
              disabled={busy}
              className="w-full flex items-center justify-center gap-2 py-2.5 rounded-xl text-[13px] font-semibold text-red-600 bg-red-50 hover:bg-red-100 transition-colors"
            >
              <Unlink className="w-4 h-4" />
              {copy.disconnect}
            </button>
          </>
        ) : link ? (
          <div className="pt-3 border-t border-gray-100 space-y-2">
            <p className="text-[12px] text-gray-500">{copy.codeIntro}</p>
            <p className="text-[18px] font-bold tracking-widest text-gray-900 text-center bg-gray-50 rounded-xl py-3 select-all">
              {link.command}
            </p>
            {link.waLink && (
              <a
                href={link.waLink}
                target="_blank"
                rel="noopener noreferrer"
                className="w-full flex items-center justify-center gap-2 py-2.5 rounded-xl text-[13px] font-semibold text-white bg-emerald-600 hover:bg-emerald-700 transition-colors"
              >
                <ExternalLink className="w-4 h-4" />
                {copy.openWhatsApp}{link.botNumber ? ` (${link.botNumber})` : ''}
              </a>
            )}
            <p className="text-[11px] text-gray-400 leading-snug">{copy.codeExpires(expiresTime)}</p>
            <p className="text-[11px] text-gray-400 leading-snug">{copy.sandboxNote}</p>
            <p className="text-[12px] text-emerald-700 font-medium">{copy.waiting}</p>
          </div>
        ) : (
          <button
            onClick={connect}
            disabled={busy || !status}
            className="w-full flex items-center justify-center gap-2 py-2.5 rounded-xl text-[13px] font-semibold text-white bg-emerald-600 hover:bg-emerald-700 disabled:opacity-60 transition-colors"
          >
            <MessageCircle className="w-4 h-4" />
            {busy ? copy.connecting : copy.connect}
          </button>
        )}
      </div>
    </div>
  );
};

export default WhatsAppConnectCard;
