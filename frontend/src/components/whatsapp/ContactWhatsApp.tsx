import React, { useState } from 'react';
import { MessageCircle, Share2, Copy, Unlink } from 'lucide-react';
import { isAxiosError } from 'axios';
import { whatsappCopy as copy } from '@/config/whatsappCopy';
import {
  inviteContactOnWhatsApp,
  unlinkContactWhatsApp,
  type ContactInvite,
  type ContactWhatsApp as ContactWhatsAppState,
} from '@/lib/whatsapp';

type Props = {
  contactId: string;
  contactName: string;
  whatsapp?: ContactWhatsAppState;
  onChange: (next: ContactWhatsAppState) => void;
  onMessage: (type: 'success' | 'error', message: string) => void;
};

const badgeStyle: Record<ContactWhatsAppState['status'], string> = {
  not_invited: 'bg-gray-100 text-gray-500',
  invited: 'bg-amber-100 text-amber-700',
  linked: 'bg-emerald-100 text-emerald-700',
  opted_out: 'bg-red-100 text-red-600',
};

/**
 * One contact's WhatsApp state: a status badge with the WhatsApp name they linked as, an invite
 * (a 7-day code to forward), and unlink. Minimal Sprint 2 UI with placeholder wording.
 */
const ContactWhatsApp = ({ contactId, contactName, whatsapp, onChange, onMessage }: Props) => {
  const state: ContactWhatsAppState = whatsapp ?? { status: 'not_invited', displayName: null, linkedAt: null, inviteExpiresAt: null };
  const [invite, setInvite] = useState<ContactInvite | null>(null);
  const [busy, setBusy] = useState(false);

  const createInvite = async () => {
    setBusy(true);
    try {
      const next = await inviteContactOnWhatsApp(contactId);
      setInvite(next);
      onChange({ status: 'invited', displayName: null, linkedAt: null, inviteExpiresAt: next.expiresAt });
    } catch (err) {
      onMessage('error', isAxiosError(err) && err.response?.status === 429 ? copy.tooManyCodes : copy.error);
    } finally {
      setBusy(false);
    }
  };

  const share = async () => {
    if (!invite) return;
    if (navigator.share) {
      try {
        await navigator.share({ text: invite.shareText });
        return;
      } catch { /* cancelled; fall back to copy */ }
    }
    try {
      await navigator.clipboard.writeText(invite.shareText);
      onMessage('success', copy.copied);
    } catch {
      onMessage('error', copy.error);
    }
  };

  const unlink = async () => {
    setBusy(true);
    try {
      const { whatsapp: next } = await unlinkContactWhatsApp(contactId);
      setInvite(null);
      onChange(next);
      onMessage('success', copy.unlinked(contactName));
    } catch {
      onMessage('error', copy.error);
    } finally {
      setBusy(false);
    }
  };

  const linked = state.status === 'linked' || state.status === 'opted_out';

  return (
    <div className="mt-2 space-y-2">
      <div className="flex items-center gap-2 flex-wrap">
        <span className={`inline-flex items-center gap-1 text-[10px] font-semibold px-1.5 py-0.5 rounded-full ${badgeStyle[state.status]}`}>
          <MessageCircle className="w-3 h-3" />
          {copy.contactStatus[state.status]}
          {linked && state.displayName ? ` ${copy.contactLinkedAs(state.displayName)}` : ''}
        </span>
        {linked ? (
          <button onClick={unlink} disabled={busy} className="text-[11px] font-semibold text-red-600 inline-flex items-center gap-1">
            <Unlink className="w-3 h-3" />
            {copy.unlinkContact}
          </button>
        ) : (
          <button onClick={createInvite} disabled={busy} className="text-[11px] font-semibold text-emerald-700 inline-flex items-center gap-1">
            <Share2 className="w-3 h-3" />
            {state.status === 'invited' ? copy.reinviteContact : copy.inviteContact}
          </button>
        )}
      </div>

      {invite && !linked && (
        <div className="bg-gray-50 rounded-xl p-3 space-y-2">
          <p className="text-[11px] text-gray-500">{copy.inviteReady}</p>
          <p className="text-[12px] text-gray-700 leading-snug break-words">{invite.shareText}</p>
          <div className="flex gap-2">
            <button onClick={share} className="flex-1 flex items-center justify-center gap-1.5 py-2 rounded-lg text-[12px] font-semibold text-white bg-emerald-600 hover:bg-emerald-700">
              <Share2 className="w-3.5 h-3.5" />
              {copy.shareInvite}
            </button>
            <button
              onClick={async () => {
                try {
                  await navigator.clipboard.writeText(invite.shareText);
                  onMessage('success', copy.copied);
                } catch {
                  onMessage('error', copy.error);
                }
              }}
              className="flex items-center justify-center gap-1.5 px-3 py-2 rounded-lg text-[12px] font-semibold text-gray-700 bg-white border border-gray-200"
            >
              <Copy className="w-3.5 h-3.5" />
              {copy.copyInvite}
            </button>
          </div>
        </div>
      )}
    </div>
  );
};

export default ContactWhatsApp;
