import api from '@/lib/api';

export const LIVE_SHARE_EVENT = 'saferoute-live-share';

export type LiveShareKind = 'sos' | 'checkin' | 'walk';

export type LiveLocation = {
  lat: number;
  lng: number;
  accuracy?: number | null;
  updatedAt?: string;
  live?: boolean;
};

export type LiveShareSession = {
  _id: string;
  kind: LiveShareKind;
  status: 'active' | 'stopped' | 'expired';
  expiresAt: string;
  destination?: string;
  token: string;
  liveUrl: string;
  includeLocation?: boolean;
  location?: LiveLocation | null;
  invitedCount?: number;
};

export type PublicLiveShare = {
  kind: LiveShareKind;
  status: 'active' | 'stopped' | 'expired';
  expiresAt: string;
  destination?: string;
  sharerName: string;
  location: LiveLocation | null;
  trail?: { lat: number; lng: number }[];
  liveUrl?: string;
  token?: string;
  _id?: string;
};

export function announceLiveShareChanged() {
  window.dispatchEvent(new Event(LIVE_SHARE_EVENT));
}

export function kindLabel(kind?: string) {
  if (kind === 'sos') return 'SOS';
  if (kind === 'checkin') return 'Check-in';
  return 'Walk';
}

/** Opens WhatsApp’s contact picker with the live map link already written. */
export function whatsAppShareUrl(liveUrl: string, untilLabel: string) {
  const text = `I'm sharing my live location on SafeRoute until ${untilLabel}. Open the map: ${liveUrl}`;
  return `https://wa.me/?text=${encodeURIComponent(text)}`;
}

export function lastSeenLabel(updatedAt?: string) {
  if (!updatedAt) return 'No pin yet';
  const ms = Date.now() - new Date(updatedAt).getTime();
  if (ms < 20_000) return 'Live';
  if (ms < 60_000) return `${Math.max(1, Math.round(ms / 1000))}s ago`;
  if (ms < 60 * 60_000) return `${Math.max(1, Math.round(ms / 60_000))}m ago`;
  return 'Last seen earlier';
}

export async function fetchActiveShare() {
  const { data } = await api.get<{ session: LiveShareSession | null }>('/live-share/active');
  return data.session;
}

export async function fetchWatching() {
  const { data } = await api.get<{ sessions: PublicLiveShare[] }>('/live-share/watching');
  return data.sessions || [];
}

export async function startWalkShare(destination?: string, coords?: { lat: number; lng: number }) {
  const { data } = await api.post<{ session: LiveShareSession }>('/live-share/start', {
    kind: 'walk',
    durationMinutes: 30,
    destination,
    coords,
  });
  announceLiveShareChanged();
  return data.session;
}

export async function stopShare(id: string) {
  await api.post(`/live-share/${id}/stop`);
  announceLiveShareChanged();
}

export async function inviteToShare(id: string, email: string) {
  const { data } = await api.post(`/live-share/${id}/invite`, { email });
  announceLiveShareChanged();
  return data as { invited: 'user' | 'email'; name?: string; session: LiveShareSession | null; message?: string };
}

export async function pingShare(id: string, coords: { lat: number; lng: number; accuracy?: number | null }) {
  await api.post(`/live-share/${id}/ping`, coords);
}
