import api from '@/lib/api';

export type OptInStatus = 'none' | 'opted_in' | 'opted_out';

export type WhatsAppStatus = {
  linked: boolean;
  optIn: { status: OptInStatus; at: string | null; source: 'whatsapp' | 'app' | null } | null;
  profileName: string | null;
  phoneKnown: boolean;
  windowOpen: boolean;
  enabled: boolean;
  pendingCodeExpiresAt: string | null;
  botNumber: string | null;
};

export type LinkInstructions = {
  code: string;
  command: string;
  expiresAt: string;
  botNumber: string | null;
  waLink: string | null;
};

export type ContactInvite = LinkInstructions & { shareText: string };

export type ContactWhatsAppStatus = 'not_invited' | 'invited' | 'linked' | 'opted_out';

export type ContactWhatsApp = {
  status: ContactWhatsAppStatus;
  displayName: string | null;
  linkedAt: string | null;
  inviteExpiresAt: string | null;
};

export const getWhatsAppStatus = async () => (await api.get<WhatsAppStatus>('/whatsapp/status')).data;

export const startWhatsAppLink = async () => (await api.post<LinkInstructions>('/whatsapp/link')).data;

export const disconnectWhatsApp = async () => (await api.delete<WhatsAppStatus>('/whatsapp/link')).data;

/** On records an opt-in from the app (needs a linked WhatsApp); off records an opt-out. */
export const setWhatsAppEnabled = async (enabled: boolean) => {
  await api.put('/user/notifications', { whatsapp: enabled });
};

export const inviteContactOnWhatsApp = async (contactId: string) =>
  (await api.post<ContactInvite>(`/contacts/${contactId}/whatsapp-invite`)).data;

export const unlinkContactWhatsApp = async (contactId: string) =>
  (await api.delete<{ whatsapp: ContactWhatsApp }>(`/contacts/${contactId}/whatsapp`)).data;
