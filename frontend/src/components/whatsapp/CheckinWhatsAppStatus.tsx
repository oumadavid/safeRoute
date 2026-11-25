import React from 'react';
import { MessageCircle } from 'lucide-react';
import { whatsappCopy as copy } from '@/config/whatsappCopy';

export type CheckinWhatsAppNotification = {
  contactId: string;
  event: string;
  status: string;
  reason: string | null;
  at: string;
};

type Props = {
  source?: 'web' | 'whatsapp';
  contacts: { _id: string; name: string; phone?: string }[];
  notifications?: CheckinWhatsAppNotification[];
};

/**
 * Minimal Sprint 3 block for the active check-in card: whether it was started on WhatsApp, and for
 * each contact the latest WhatsApp message about it (or that they will get SMS if the student does not
 * arrive). Placeholder wording in config/whatsappCopy.ts; Ken owns this screen.
 */
const CheckinWhatsAppStatus = ({ source, contacts, notifications = [] }: Props) => {
  const latestFor = (contactId: string) => {
    const mine = notifications.filter((n) => n.contactId === contactId);
    return mine[mine.length - 1];
  };

  return (
    <div className="mb-4 space-y-2">
      {source === 'whatsapp' && (
        <span className="inline-flex items-center gap-1 text-[11px] font-semibold px-2 py-0.5 rounded-full bg-white/20 text-white">
          <MessageCircle className="w-3 h-3" />
          {copy.checkinStartedOnWhatsApp}
        </span>
      )}
      {contacts.length > 0 && (
        <div className="bg-white/10 rounded-xl px-3 py-2 space-y-1">
          <p className="text-[10px] font-bold text-white/70 uppercase tracking-widest">{copy.checkinContactsHeading}</p>
          {contacts.map((contact) => {
            const latest = latestFor(contact._id);
            const onWhatsApp = latest && latest.status !== 'refused' && latest.status !== 'failed';
            const label = latest
              ? `${copy.checkinEvent[latest.event] ?? latest.event}: ${copy.checkinStatus[latest.status] ?? latest.status}`
              : copy.checkinStatus.pending;
            return (
              <p key={contact._id} className="text-[12px] text-white/90 leading-snug">
                <span className="font-semibold">{contact.name}</span>
                {' · '}{label}
                {!onWhatsApp && contact.phone ? ` · ${copy.checkinSmsFallback}` : ''}
              </p>
            );
          })}
        </div>
      )}
    </div>
  );
};

export default CheckinWhatsAppStatus;
