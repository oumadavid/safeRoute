import React, { useState, useEffect, useRef } from 'react';
import { Link, useNavigate, useSearchParams } from 'react-router-dom';
import api from '../lib/api';
import socketService from '../lib/socket';
import { getCurrentUserId } from '../lib/auth';
import {
  Shield,
  Phone,
  Bell,
  Navigation2,
  AlertTriangle,
  UserCheck,
  MapPin,
  Mail,
  Loader2,
  X,
} from 'lucide-react';
import PageHeader from '@/components/layout/PageHeader';
import NotificationCard from '@/components/notifications/NotificationCard';
import { notificationService } from '@/lib/notificationService';
import type { AppNotification } from '@/types/notifications';
import { useAuth } from '@/context/AuthContext';
import TourModal, { hasDoneTour } from '@/components/TourModal';
import LiveSharePanel from '@/components/LiveSharePanel';
import ActiveSosBanner from '@/components/whatsapp/ActiveSosBanner';
import WelfareCheckCard from '@/components/whatsapp/WelfareCheckCard';
import { notificationPermission } from '@/lib/notificationSupport';
import { announceLiveShareChanged, fetchWatching, lastSeenLabel, type PublicLiveShare } from '@/lib/liveShare';
import { getNotificationTarget } from '@/lib/notificationRouting';

import { MapContainer, TileLayer, Marker, Popup, useMap } from 'react-leaflet';
import L from 'leaflet';
import 'leaflet/dist/leaflet.css';

const JUJA_COORDINATES: [number, number] = [-1.1016, 37.0144];
const ZOOM_LEVEL = 16;
const NEARBY_RADIUS_KM = 3;

// ── Haversine distance (km) ────────────────────────────────────────────────────
const haversineKm = (a: [number, number], b: [number, number]) => {
  const R = 6371;
  const toRad = (d: number) => (d * Math.PI) / 180;
  const dLat = toRad(b[0] - a[0]);
  const dLng = toRad(b[1] - a[1]);
  const sin = Math.sin(dLat / 2) ** 2
    + Math.cos(toRad(a[0])) * Math.cos(toRad(b[0])) * Math.sin(dLng / 2) ** 2;
  return R * 2 * Math.atan2(Math.sqrt(sin), Math.sqrt(1 - sin));
};

// ── Map controller — pans the view when the user's location changes ───────────
const MapController: React.FC<{ center: [number, number] }> = ({ center }) => {
  const map = useMap();
  const prev = useRef<[number, number] | null>(null);
  useEffect(() => {
    if (prev.current && haversineKm(prev.current, center) * 1000 < 10) return;
    prev.current = center;
    map.setView(center, map.getZoom(), { animate: true, duration: 0.8 });
  }, [center, map]);
  return null;
};

const FocusIncident: React.FC<{ id: string | null; incidents: Incident[] }> = ({ id, incidents }) => {
  const map = useMap();
  useEffect(() => {
    if (!id) return;
    const hit = incidents.find((i) => i._id === id);
    const c = hit?.location?.coordinates;
    if (!c || c.length < 2) return;
    map.setView([c[1], c[0]], 17, { animate: true });
  }, [id, incidents, map]);
  return null;
};

// ── Pulsing cyan dot for the user's position ──────────────────────────────────
const userDot = L.divIcon({
  className: '',
  html: `<div style="position:relative;width:22px;height:22px">
    <div class="animate-ping" style="position:absolute;inset:0;border-radius:9999px;background:#06b6d4;opacity:0.35"></div>
    <div style="position:absolute;inset:4px;border-radius:9999px;background:#06b6d4;border:2.5px solid white;box-shadow:0 1px 5px rgba(0,0,0,0.3)"></div>
  </div>`,
  iconSize: [22, 22],
  iconAnchor: [11, 11],
  popupAnchor: [0, -12],
});

const friendDot = L.divIcon({
  className: '',
  html: `<div style="position:relative;width:22px;height:22px">
    <div style="position:absolute;inset:4px;border-radius:9999px;background:#8b5cf6;border:2.5px solid white;box-shadow:0 1px 5px rgba(0,0,0,0.3)"></div>
  </div>`,
  iconSize: [22, 22],
  iconAnchor: [11, 11],
  popupAnchor: [0, -12],
});

interface Incident {
  _id: string;
  type: string;
  description?: string;
  severity: string;
  location: { type: 'Point'; coordinates: [number, number] };
  createdAt: string;
}

interface EmergencyContact {
  _id: string;
  name: string;
  phone: string;
  email?: string;
  relationship: string;
  userId: string;
  createdAt: string;
  updatedAt: string;
}

interface NewIncidentPayload { incident: Incident }

// ── Helpers ───────────────────────────────────────────────────────────────────

const GREETING_KEY = 'saferoute.greeting';

const MORNING = ['Good morning', 'Rise and shine', 'New day', 'Fresh start', 'Morning', 'Up and at it', 'Early one'];
const AFTERNOON = ['Good afternoon', 'Afternoon', 'Halfway there', "How's the day", 'Still going strong', 'Midday hello'];
const EVENING = ['Good evening', 'Evening', 'Winding down', 'Long day', 'You made it', "Day's wrapping up"];
const NIGHT = ['Still up', 'Late one', 'Night owl', 'Quiet hours', 'Burning late', 'Up late'];
const ANYTIME = [
  'Welcome back',
  'Hey there',
  'Good to see you',
  'Glad you\'re here',
  'Look who\'s back',
  'There you are',
  'Nice to see you',
  'Karibu',
  'Habari',
  'Mambo',
  'Sasa',
  'Poa',
  'Ready when you are',
  'Let\'s move',
  'Back again',
  'Good to have you',
  'We kept your spot',
  'Where to today',
  'On your way',
  'Hey you',
];

/** New line each time Home opens. Skips the previous one so it does not stick. */
const pickGreeting = () => {
  const h = new Date().getHours();
  const timePool = h < 5 ? NIGHT : h < 12 ? MORNING : h < 17 ? AFTERNOON : h < 21 ? EVENING : NIGHT;
  const pool = [...timePool, ...ANYTIME];
  let last = '';
  try { last = sessionStorage.getItem(GREETING_KEY) || ''; } catch { /* private mode */ }
  const choices = pool.filter((line) => line !== last);
  const options = choices.length ? choices : pool;
  const line = options[Math.floor(Math.random() * options.length)];
  try { sessionStorage.setItem(GREETING_KEY, line); } catch { /* ignore */ }
  return line;
};

const getInitials = (first = '', last = '') =>
  ((first[0] || '') + (last[0] || '')).toUpperCase() || '?';

const relativeIncidentAge = (iso?: string) => {
  if (!iso) return '';
  const ms = Date.now() - new Date(iso).getTime();
  if (!Number.isFinite(ms) || ms < 0) return '';
  const h = Math.floor(ms / 3600000);
  if (h < 1) return 'Latest report in the last hour';
  if (h < 24) return `Latest report ${h}h ago`;
  const d = Math.floor(h / 24);
  return `Latest report ${d}d ago`;
};

// ── Component ─────────────────────────────────────────────────────────────────

const Dashboard: React.FC = () => {
  const navigate = useNavigate();
  const [searchParams] = useSearchParams();
  const focusIncidentId = searchParams.get('incident');
  const { user } = useAuth();

  const [emergencyMode, setEmergencyMode]         = useState(false);
  // Bumped after a welfare-check answer, so the SOS banner reloads (NEED HELP opens an SOS).
  const [welfareAnswers, setWelfareAnswers]       = useState(0);
  const [recentIncidents, setRecentIncidents]     = useState<Incident[]>([]);
  const [incidentsError, setIncidentsError]       = useState(false);
  const [recentAlerts, setRecentAlerts]           = useState<AppNotification[]>([]);
  const [unreadCount, setUnreadCount]             = useState(0);
  const [emergencyContacts, setEmergencyContacts] = useState<EmergencyContact[]>([]);
  const [isTriggeringEmergency, setIsTriggeringEmergency] = useState(false);
  const [sosConfirm, setSosConfirm] = useState(false);
  const [sosMessage, setSosMessage] = useState('');

  // ── Live user location ──────────────────────────────────────────────────────
  const [userLocation, setUserLocation]       = useState<[number, number] | null>(null);
  const [locationAccuracy, setLocationAccuracy] = useState<number | null>(null);
  const [locationError, setLocationError]     = useState(false);

  // Tour: show for new users who haven't completed it yet
  const [showTour, setShowTour] = useState(false);

  // Email verification banner
  const [resendLoading, setResendLoading] = useState(false);
  const [resendSent, setResendSent]       = useState(false);
  const [bannerDismissed, setBannerDismissed] = useState(false);
  const [watching, setWatching] = useState<PublicLiveShare[]>([]);

  useEffect(() => {
    if (!hasDoneTour()) {
      const t = setTimeout(() => setShowTour(true), 800);
      return () => clearTimeout(t);
    }
  }, []);

  // ── Watch GPS. React state updates only after the user moves about 11m,
  // so GPS noise does not redraw the dashboard or the map.
  useEffect(() => {
    if (!navigator.geolocation) { setLocationError(true); return; }
    let lastCell = '';
    const watchId = navigator.geolocation.watchPosition(
      (pos) => {
        const lat = pos.coords.latitude;
        const lng = pos.coords.longitude;
        const cell = `${lat.toFixed(4)},${lng.toFixed(4)}`;
        if (cell === lastCell) return;
        lastCell = cell;
        setUserLocation([lat, lng]);
        setLocationAccuracy(Number.isFinite(pos.coords.accuracy) ? pos.coords.accuracy : null);
        setLocationError(false);
      },
      () => setLocationError(true),
      { enableHighAccuracy: false, maximumAge: 20000, timeout: 20000 },
    );
    return () => navigator.geolocation.clearWatch(watchId);
  }, []);

  useEffect(() => {
    if (!userLocation) return;
    const [lat, lng] = userLocation;
    let cancelled = false;
    api.get('/incidents/nearby', { params: { lat, lng, maxDistance: 3000, days: 7 } })
      .then((res) => {
        if (cancelled) return;
        setRecentIncidents(Array.isArray(res.data) ? res.data : []);
        setIncidentsError(false);
      })
      .catch(() => {
        if (!cancelled) setIncidentsError(true);
      });
    return () => { cancelled = true; };
  }, [userLocation ? userLocation[0].toFixed(4) : '', userLocation ? userLocation[1].toFixed(4) : '']);

  useEffect(() => {
    let cancelled = false;
    const loadWatching = async () => {
      try {
        const sessions = await fetchWatching();
        if (!cancelled) setWatching(sessions);
      } catch {
        if (!cancelled) setWatching([]);
      }
    };
    loadWatching();
    const t = window.setInterval(loadWatching, 20000);
    return () => {
      cancelled = true;
      window.clearInterval(t);
    };
  }, []);

  const handleResendVerification = async () => {
    if (!user?.email || resendLoading) return;
    setResendLoading(true);
    try {
      await api.post('/auth/resend-verification', { email: user.email });
      setResendSent(true);
    } catch { /* silent */ }
    finally { setResendLoading(false); }
  };

  // Ensure push subscription is active for the logged-in user. iPhone Safari has no Notification
  // API outside an installed app, so never touch `Notification` directly (it blanked this page).
  useEffect(() => {
    if (notificationPermission() === 'granted') {
      import('@/registerServiceWorker').then(({ subscribeToPushNotifications }) => {
        subscribeToPushNotifications();
      });
    }
  }, []);

  // ── All original data-fetching + socket logic — unchanged ─────────────────
  useEffect(() => {
    const token  = localStorage.getItem('token');
    const userId = getCurrentUserId();
    if (!token || !userId) return;

    const socket = socketService.connect(token, userId);

    const fetchNotifications = async () => {
      try {
        const [listRes, unread] = await Promise.all([
          notificationService.list(1, 5),
          notificationService.unreadCount(),
        ]);
        if (listRes.success) {
          setRecentAlerts((listRes.data || []).slice(0, 5));
        }
        setUnreadCount(unread);
      } catch { /* silent */ }
    };

    const fetchEmergencyContacts = async () => {
      try {
        const res = await api.get('/contacts', { headers: { Authorization: `Bearer ${token}` } });
        setEmergencyContacts(res.data || []);
      } catch { /* silent */ }
    };

    fetchNotifications();
    fetchEmergencyContacts();

    const handleNewIncident = (payload: NewIncidentPayload) => {
      if (payload?.incident) setRecentIncidents(prev => [payload.incident, ...prev]);
    };
    const handleNewNotification = (data: unknown) => {
      const n = notificationService.normalize(data);
      setRecentAlerts(prev => {
        if (prev.some(a => a._id === n._id)) return prev;
        return [n, ...prev.slice(0, 4)];
      });
      if (!n.isRead) setUnreadCount(prev => prev + 1);
    };
    const handleNotificationDeleted = (data: { notificationId: string }) => {
      setRecentAlerts(prev => {
        const deleted = prev.find(a => a._id === data.notificationId);
        if (deleted && !deleted.isRead) setUnreadCount(count => Math.max(0, count - 1));
        return prev.filter(a => a._id !== data.notificationId);
      });
    };

    socket.on('new-incident', handleNewIncident);
    socket.on('new-notification', handleNewNotification);
    socket.on('notification-deleted', handleNotificationDeleted);

    return () => {
      socket.off('new-incident', handleNewIncident);
      socket.off('new-notification', handleNewNotification);
      socket.off('notification-deleted', handleNotificationDeleted);
    };
  }, []);

  // ── Emergency: Call 999 is a native dialer. Alert contacts goes through the server.
  const callPolice = () => {
    window.location.href = 'tel:999';
  };

  const getSosCoords = async (): Promise<[number, number] | null> => {
    if (userLocation) return userLocation;
    try {
      const pos = await new Promise<GeolocationPosition>((res, rej) =>
        navigator.geolocation.getCurrentPosition(res, rej, {
          enableHighAccuracy: true,
          timeout: 4000,
          maximumAge: 30_000,
        })
      );
      return [pos.coords.latitude, pos.coords.longitude];
    } catch {
      return null;
    }
  };

  const alertContacts = async () => {
    const token = localStorage.getItem('token');
    if (!token) return;

    setSosConfirm(false);
    setIsTriggeringEmergency(true);
    setEmergencyMode(true);
    setSosMessage('Sending alerts to your emergency contacts…');

    try {
      const coords = await getSosCoords();
      const res = await api.post('/emergency/sos', {
        ...(coords ? { location: { lat: coords[0], lng: coords[1] } } : {}),
        locationDescription: coords ? 'Automatically detected location' : 'Location unavailable',
        additionalInfo: 'User triggered emergency SOS button',
        emergencyContacts: emergencyContacts.map((c) => c._id),
      });

      const live = Boolean(res.data.locationShared || res.data.liveShare);
      if (emergencyContacts.length === 0) {
        setSosMessage(
          'SOS recorded, but you have no emergency contacts yet. Call 999 below or add contacts in Safety Preferences.'
        );
      } else if (!coords) {
        setSosMessage('SOS recorded without a GPS pin. Alerts are being sent. Call 999 if you need immediate help.');
      } else {
        setSosMessage(
          live
            ? 'SOS recorded. Alerts are being sent. Keep the app open so the live map updates.'
            : 'SOS recorded. Alerts are being sent to your emergency contacts.'
        );
      }
      announceLiveShareChanged();
    } catch {
      setSosMessage('Could not reach the server. Call 999 now.');
    } finally {
      setIsTriggeringEmergency(false);
      setTimeout(() => {
        setEmergencyMode(false);
        setSosMessage('');
      }, 12000);
    }
  };

  const handleEmergencyPress = () => setSosConfirm(true);

  const getSeverityIcon = (severity: string): L.Icon => {
    const base = 'https://raw.githubusercontent.com/pointhi/leaflet-color-markers/master/img/';
    const files: Record<string, string> = {
      high: 'marker-icon-2x-red.png',
      medium: 'marker-icon-2x-orange.png',
      low: 'marker-icon-2x-yellow.png',
    };
    return new L.Icon({
      iconUrl: `${base}${files[severity] || 'marker-icon-2x-grey.png'}`,
      shadowUrl: 'https://cdnjs.cloudflare.com/ajax/libs/leaflet/1.7.1/images/marker-shadow.png',
      iconSize: [25, 41], iconAnchor: [12, 41], popupAnchor: [1, -34], shadowSize: [41, 41],
    });
  };

  const openNotification = (notification: AppNotification) => {
    if (!notification.isRead) {
      setRecentAlerts(prev => prev.map(a => a._id === notification._id ? { ...a, isRead: true } : a));
      setUnreadCount(prev => Math.max(0, prev - 1));
      notificationService.markRead(notification._id).catch(() => {
        setRecentAlerts(prev => prev.map(a => a._id === notification._id ? { ...a, isRead: false } : a));
        setUnreadCount(prev => prev + 1);
      });
    }
    navigate(getNotificationTarget(notification));
  };

  // ── Derived display values ─────────────────────────────────────────────────
  const firstName = user?.firstName || user?.username || 'there';
  const lastName  = user?.lastName  || '';
  const initials  = getInitials(firstName, lastName);
  const [greeting] = useState(pickGreeting);

  const mapCenter: [number, number] = userLocation ?? JUJA_COORDINATES;
  const nearbyIncidents = recentIncidents;
  const recencyNote = nearbyIncidents[0]?.createdAt ? relativeIncidentAge(nearbyIncidents[0].createdAt) : '';

  const safetyLevel =
    incidentsError ? 'error'
    : !userLocation ? 'waiting'
    : nearbyIncidents.length === 0 ? 'clear'
    : nearbyIncidents.length <= 2 ? 'caution'
    : 'danger';

  const safetyConfig = {
    waiting: { bg: 'bg-gray-50 border-gray-200',     iconBg: 'bg-gray-100',    icon: 'text-gray-500',    dot: 'bg-gray-400',                 title: 'Checking nearby reports',                           sub: 'Waiting for GPS to load incidents around you' },
    error:   { bg: 'bg-orange-50 border-orange-200', iconBg: 'bg-orange-100',  icon: 'text-orange-600',  dot: 'bg-orange-400',               title: 'Could not load nearby incidents',                   sub: 'Check your connection and try again' },
    clear:   { bg: 'bg-green-50 border-green-200',  iconBg: 'bg-green-100',  icon: 'text-green-600',  dot: 'bg-green-500',                title: 'Area looks clear',                                  sub: `No reports within ${NEARBY_RADIUS_KM} km in the last 7 days` },
    caution: { bg: 'bg-amber-50 border-amber-200',  iconBg: 'bg-amber-100',  icon: 'text-amber-600',  dot: 'bg-amber-500 animate-pulse',  title: `${nearbyIncidents.length} incident${nearbyIncidents.length > 1 ? 's' : ''} near you`, sub: recencyNote || 'Stay aware of your surroundings' },
    danger:  { bg: 'bg-red-50 border-red-200',      iconBg: 'bg-red-100',    icon: 'text-red-600',    dot: 'bg-red-500 animate-pulse',    title: `${nearbyIncidents.length} incidents near you`,      sub: recencyNote || 'Exercise extra caution' },
  }[safetyLevel];

  const titleColor = { waiting: 'text-gray-800', error: 'text-orange-800', clear: 'text-green-800', caution: 'text-amber-800', danger: 'text-red-800' }[safetyLevel];
  const subColor   = { waiting: 'text-gray-500', error: 'text-orange-600', clear: 'text-green-600', caution: 'text-amber-600', danger: 'text-red-600'  }[safetyLevel];

  const quickActions = [
    { icon: Navigation2, label: 'Plan Route', sub: 'Safe paths',    path: '/route-planner', iconBg: 'bg-cyan-100',   iconColor: 'text-cyan-600' },
    { icon: AlertTriangle, label: 'Report',   sub: 'Incident',      path: '/report',        iconBg: 'bg-orange-100', iconColor: 'text-orange-500' },
    { icon: UserCheck, label: 'Check In',     sub: 'Safe status',   path: '/safe-checkin',  iconBg: 'bg-green-100',  iconColor: 'text-green-600' },
    { icon: Bell, label: 'Alerts',            sub: unreadCount > 0 ? `${unreadCount} unread` : 'All clear', path: '/notifications', iconBg: 'bg-violet-100', iconColor: 'text-violet-500' },
  ];

  // ── Render ─────────────────────────────────────────────────────────────────
  return (
    <div className="app-page">
      {showTour && <TourModal onClose={() => setShowTour(false)} />}

      <PageHeader>
        <div className="flex items-center justify-between gap-2">
          <div className="flex items-center gap-3 min-w-0 flex-1">
            <div className="w-9 h-9 rounded-xl bg-cyan-500 flex items-center justify-center flex-shrink-0 shadow-sm">
              <Shield className="w-[18px] h-[18px] text-white" />
            </div>
            <div className="min-w-0">
              <p className="text-[11px] font-semibold text-gray-400 uppercase tracking-widest leading-none mb-0.5">
                SafeRoute
              </p>
              <p className="text-[15px] font-bold text-gray-900 leading-tight">
                {greeting}, {firstName}
              </p>
            </div>
          </div>

          <div className="flex items-center gap-1.5">
            <Link to="/notifications">
              <button className="relative w-9 h-9 rounded-xl hover:bg-gray-100 active:bg-gray-200 flex items-center justify-center transition-colors">
                <Bell className="w-5 h-5 text-gray-600" />
                {unreadCount > 0 && (
                  <span className="absolute top-1 right-1 w-[18px] h-[18px] bg-red-500 rounded-full text-[9px] text-white font-bold flex items-center justify-center leading-none">
                    {unreadCount > 9 ? '9+' : unreadCount}
                  </span>
                )}
              </button>
            </Link>
            <Link to="/profile">
              <div className="w-9 h-9 rounded-xl bg-gradient-to-br from-cyan-400 to-sky-600 flex items-center justify-center shadow-sm">
                <span className="text-white text-[12px] font-bold select-none">{initials}</span>
              </div>
            </Link>
          </div>
        </div>
      </PageHeader>

      <div className="flex-1 overflow-y-auto pb-4">

        {/* ── Email verification banner ── */}
        {!user?.emailVerified && !bannerDismissed && (
          <div className="mx-4 mt-3 bg-amber-50 border border-amber-200 rounded-2xl px-4 py-3 flex items-center gap-3">
            <div className="w-8 h-8 rounded-lg bg-amber-100 flex items-center justify-center flex-shrink-0">
              <Mail className="w-4 h-4 text-amber-600" />
            </div>
            <div className="flex-1 min-w-0">
              <p className="text-[13px] font-semibold text-amber-800 leading-tight">Verify your email</p>
              {resendSent ? (
                <p className="text-[12px] text-amber-600 mt-0.5">Link sent — check your inbox.</p>
              ) : (
                <button
                  onClick={handleResendVerification}
                  disabled={resendLoading}
                  className="text-[12px] font-semibold text-amber-600 underline underline-offset-2 flex items-center gap-1 mt-0.5 disabled:opacity-60"
                >
                  {resendLoading && <Loader2 className="w-3 h-3 animate-spin" />}
                  Resend verification email
                </button>
              )}
            </div>
            <button
              onClick={() => setBannerDismissed(true)}
              className="w-7 h-7 rounded-full hover:bg-amber-100 flex items-center justify-center flex-shrink-0 transition-colors"
            >
              <X className="w-3.5 h-3.5 text-amber-500" />
            </button>
          </div>
        )}

        {/* ── Safety status banner ── */}
        <div className="px-4 pt-4">
          <div className={`rounded-2xl border px-4 py-3.5 flex items-center gap-3 ${safetyConfig.bg}`}>
            <div className={`w-10 h-10 rounded-xl flex items-center justify-center flex-shrink-0 ${safetyConfig.iconBg}`}>
              <Shield className={`w-5 h-5 ${safetyConfig.icon}`} />
            </div>
            <div className="flex-1 min-w-0">
              <p className={`text-[14px] font-bold leading-tight ${titleColor}`}>{safetyConfig.title}</p>
              <p className={`text-[12px] mt-0.5 ${subColor}`}>{safetyConfig.sub}</p>
            </div>
            <div className={`w-2.5 h-2.5 rounded-full flex-shrink-0 ${safetyConfig.dot}`} />
          </div>
        </div>

        {/* ── Map card ── */}
        <div className="px-4 pt-3">
          <div className="bg-white rounded-2xl shadow-sm overflow-hidden">
            {/* Map header */}
            <div className="flex items-center justify-between px-4 py-2.5 border-b border-gray-100">
              <div className="flex items-center gap-2">
                <MapPin className="w-3.5 h-3.5 text-cyan-600" />
                <span className="text-[13px] font-semibold text-gray-800">Live Area Map</span>
                {nearbyIncidents.length > 0 && (
                  <span className="text-[10px] font-bold bg-red-100 text-red-600 px-1.5 py-0.5 rounded-full">
                    {nearbyIncidents.length} alert{nearbyIncidents.length > 1 ? 's' : ''}
                  </span>
                )}
              </div>
              {locationError ? (
                <span className="text-[11px] text-orange-400 font-semibold">Location off</span>
              ) : userLocation ? (
                <span className="text-[11px] text-cyan-600 font-semibold">
                  {locationAccuracy !== null && locationAccuracy <= 50 ? '● ' : '◌ '}
                  GPS {locationAccuracy !== null ? `±${Math.round(locationAccuracy)}m` : 'active'}
                </span>
              ) : (
                <span className="text-[11px] text-gray-400 animate-pulse">Locating…</span>
              )}
            </div>
            {/* Map */}
            <div style={{ height: 220 }}>
              <MapContainer
                center={mapCenter}
                zoom={ZOOM_LEVEL}
                style={{ height: '100%', width: '100%' }}
                zoomControl={false}
              >
                <TileLayer
                  attribution='&copy; OpenStreetMap contributors'
                  url="https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png"
                />

                {/* Keep the map centred on the user as they move */}
                <MapController center={mapCenter} />
                <FocusIncident id={focusIncidentId} incidents={nearbyIncidents} />

                {/* User's live position */}
                {userLocation && (
                  <Marker position={userLocation} icon={userDot}>
                    <Popup>
                      <div className="font-semibold text-cyan-600">You are here</div>
                      {locationAccuracy !== null && (
                        <div className="text-xs text-gray-500">Accuracy ±{Math.round(locationAccuracy)} m</div>
                      )}
                    </Popup>
                  </Marker>
                )}

                {watching.map((share) => {
                  if (!share.location) return null;
                  return (
                    <Marker
                      key={share._id || share.sharerName}
                      position={[share.location.lat, share.location.lng]}
                      icon={friendDot}
                    >
                      <Popup>
                        <div className="font-semibold text-violet-600">{share.sharerName}</div>
                        <div className="text-xs text-gray-500">{lastSeenLabel(share.location.updatedAt)}</div>
                      </Popup>
                    </Marker>
                  );
                })}

                {/* Incident markers */}
                {nearbyIncidents.map((incident) => {
                  const coords = incident.location?.coordinates;
                  if (!coords || coords.length < 2) return null;
                  const [lng, lat] = coords;
                  const focused = focusIncidentId === incident._id;
                  return (
                    <Marker key={incident._id} position={[lat, lng]} icon={getSeverityIcon(incident.severity)} zIndexOffset={focused ? 500 : 0}>
                      <Popup>
                        <div className="font-semibold">{incident.type}</div>
                        {incident.description && <div className="text-sm">{incident.description}</div>}
                        <div className="text-xs text-gray-500 mt-1">{new Date(incident.createdAt).toLocaleString()}</div>
                      </Popup>
                    </Marker>
                  );
                })}
              </MapContainer>
            </div>
          </div>
        </div>

        {/* ── Quick actions ── */}
        <div className="px-4 pt-3">
          <div className="grid grid-cols-4 gap-2">
            {quickActions.map((action) => (
              <button
                key={action.path}
                onClick={() => navigate(action.path)}
                className="bg-white rounded-2xl shadow-sm py-3 px-1.5 flex flex-col items-center gap-2 hover:bg-gray-50 active:scale-95 transition-all"
              >
                <div className={`w-10 h-10 rounded-xl flex items-center justify-center ${action.iconBg}`}>
                  <action.icon className={`w-5 h-5 ${action.iconColor}`} />
                </div>
                <div className="text-center">
                  <p className="text-[11px] font-bold text-gray-800 leading-tight">{action.label}</p>
                  <p className="text-[10px] text-gray-400 leading-tight mt-0.5">{action.sub}</p>
                </div>
              </button>
            ))}
          </div>
        </div>

        {/* ── Emergency ── */}
        <div className="px-4 pt-3 space-y-2">
          <div className="grid grid-cols-2 gap-2">
            <button
              type="button"
              onClick={callPolice}
              className="rounded-2xl bg-white border border-red-200 px-4 py-4 text-left hover:bg-red-50 active:scale-[0.98] transition-all"
            >
              <div className="w-10 h-10 rounded-xl bg-red-100 flex items-center justify-center mb-2">
                <Phone className="w-5 h-5 text-red-600" />
              </div>
              <p className="text-[14px] font-bold text-gray-900 leading-tight">Call 999</p>
              <p className="text-[11px] text-gray-400 mt-0.5">Opens the phone dialer</p>
            </button>

            <button
              type="button"
              onClick={handleEmergencyPress}
              disabled={isTriggeringEmergency || emergencyMode}
              className={`rounded-2xl px-4 py-4 text-left transition-all active:scale-[0.98] ${
                emergencyMode
                  ? 'bg-gradient-to-r from-red-600 to-red-700 ring-2 ring-red-300/60'
                  : 'bg-gradient-to-r from-red-500 to-red-600 hover:from-red-600 hover:to-red-700'
              } ${isTriggeringEmergency ? 'opacity-75 cursor-not-allowed' : ''}`}
            >
              <div className="w-10 h-10 rounded-xl bg-white/20 flex items-center justify-center mb-2">
                <AlertTriangle className="w-5 h-5 text-white" />
              </div>
              <p className="text-[14px] font-bold text-white leading-tight">
                {isTriggeringEmergency ? 'Sending…' : emergencyMode ? 'SOS sent' : 'Alert contacts'}
              </p>
              <p className="text-[11px] text-red-100 mt-0.5">
                {emergencyContacts.length > 0
                  ? `SMS/email ${emergencyContacts.length} contact${emergencyContacts.length === 1 ? '' : 's'}`
                  : 'Needs contacts first'}
              </p>
            </button>
          </div>

          {sosConfirm && (
            <div className="rounded-2xl bg-white border border-red-200 p-4 space-y-3">
              <p className="text-[14px] font-bold text-gray-900">Send SOS to your contacts?</p>
              <p className="text-[12px] text-gray-500 leading-snug">
                {emergencyContacts.length > 0
                  ? `This texts and emails ${emergencyContacts.length} emergency contact${emergencyContacts.length === 1 ? '' : 's'} with a live map link. Keep SafeRoute open so the pin moves. It does not place a phone call.`
                  : 'You have no emergency contacts yet. We can still record the SOS, but nobody will be notified. Add contacts in Safety Preferences, or call 999.'}
              </p>
              <div className="flex gap-2">
                <button
                  type="button"
                  onClick={() => setSosConfirm(false)}
                  className="flex-1 h-10 rounded-xl border border-gray-200 text-[13px] font-semibold text-gray-600"
                >
                  Cancel
                </button>
                <button
                  type="button"
                  onClick={alertContacts}
                  className="flex-1 h-10 rounded-xl bg-red-500 text-white text-[13px] font-bold"
                >
                  Send SOS
                </button>
              </div>
            </div>
          )}

          <WelfareCheckCard onAnswered={() => setWelfareAnswers((n) => n + 1)} />

          <ActiveSosBanner refreshKey={`${emergencyMode}-${welfareAnswers}`} />

          {sosMessage && (
            <div className="rounded-xl bg-red-50 border border-red-200 px-3 py-2.5 text-[12px] text-red-800 font-medium">
              {sosMessage}
            </div>
          )}
        </div>

        <div className="px-4 pt-3">
          <LiveSharePanel />
        </div>

        {watching.length > 0 && (
          <div className="px-4 pt-3">
            <p className="text-[11px] font-semibold text-gray-400 uppercase tracking-widest mb-2">Friends sharing with you</p>
            <div className="bg-white rounded-2xl shadow-sm divide-y divide-gray-100 overflow-hidden">
              {watching.map((share) => (
                <Link
                  key={share._id || share.liveUrl}
                  to={`/live/${share.token || ''}`}
                  className="flex items-center justify-between px-4 py-3 hover:bg-gray-50"
                >
                  <div>
                    <p className="text-[13px] font-semibold text-gray-900">{share.sharerName}</p>
                    <p className="text-[11px] text-gray-400">{lastSeenLabel(share.location?.updatedAt)}</p>
                  </div>
                  <span className="text-[12px] font-semibold text-violet-600">Map</span>
                </Link>
              ))}
            </div>
          </div>
        )}

        {/* ── Recent alerts ── */}
        <div className="px-4 pt-5">
          <div className="flex items-center justify-between mb-2.5">
            <p className="text-[11px] font-semibold text-gray-400 uppercase tracking-widest">
              Recent Alerts
              {unreadCount > 0 && (
                <span className="ml-2 text-[10px] font-bold bg-red-100 text-red-500 px-1.5 py-0.5 rounded-full normal-case tracking-normal">
                  {unreadCount} new
                </span>
              )}
            </p>
            <Link to="/notifications" className="text-[12px] font-semibold text-cyan-600 hover:text-cyan-700">
              View all
            </Link>
          </div>

          {recentAlerts.length === 0 ? (
            <div className="bg-white rounded-2xl shadow-sm flex flex-col items-center py-9">
              <div className="w-12 h-12 rounded-2xl bg-gray-100 flex items-center justify-center mb-2.5">
                <Bell className="w-5 h-5 text-gray-300" />
              </div>
              <p className="text-[14px] font-semibold text-gray-600">All clear</p>
              <p className="text-[12px] text-gray-400 mt-0.5">No alerts in your area right now</p>
            </div>
          ) : (
            <div className="bg-white rounded-2xl shadow-sm overflow-hidden divide-y divide-gray-100">
              {recentAlerts.map((alert) => (
                <NotificationCard
                  key={alert._id}
                  notification={alert}
                  grouped
                  onOpen={openNotification}
                />
              ))}
            </div>
          )}
        </div>

        {/* ── Safety tip ── */}
        <div className="px-4 pt-4 pb-2">
          <div className="bg-cyan-50 border border-cyan-100 rounded-2xl px-4 py-3.5 flex items-start gap-3">
            <div className="w-8 h-8 rounded-lg bg-cyan-100 flex items-center justify-center flex-shrink-0 mt-0.5">
              <Shield className="w-4 h-4 text-cyan-600" />
            </div>
            <div>
              <p className="text-[13px] font-bold text-cyan-900 leading-tight">Safety tip</p>
              <p className="text-[12px] text-cyan-700 mt-0.5 leading-snug">
                Invite a friend by email on Home. If they use SafeRoute, their pin appears on this map until the share ends.
              </p>
            </div>
          </div>
        </div>

      </div>
    </div>
  );
};

export default Dashboard;
