import React, { useState, useEffect, useRef } from 'react';
import { Link, useNavigate } from 'react-router-dom';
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
  ChevronRight,
  MapPin,
  Mail,
  Loader2,
  X,
} from 'lucide-react';
import BottomNavigation from '@/components/layout/BottomNavigation';
import NotificationCard from '@/components/notifications/NotificationCard';
import { notificationService } from '@/lib/notificationService';
import type { AppNotification } from '@/types/notifications';
import { useAuth } from '@/context/AuthContext';
import TourModal, { hasDoneTour } from '@/components/TourModal';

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

const getGreeting = () => {
  const h = new Date().getHours();
  if (h < 12) return 'Good morning';
  if (h < 17) return 'Good afternoon';
  return 'Good evening';
};

const getInitials = (first = '', last = '') =>
  ((first[0] || '') + (last[0] || '')).toUpperCase() || '?';

// ── Component ─────────────────────────────────────────────────────────────────

const Dashboard: React.FC = () => {
  const navigate = useNavigate();
  const { user } = useAuth();

  const [emergencyMode, setEmergencyMode]         = useState(false);
  const [recentIncidents, setRecentIncidents]     = useState<Incident[]>([]);
  const [recentAlerts, setRecentAlerts]           = useState<AppNotification[]>([]);
  const [unreadCount, setUnreadCount]             = useState(0);
  const [emergencyContacts, setEmergencyContacts] = useState<EmergencyContact[]>([]);
  const [isTriggeringEmergency, setIsTriggeringEmergency] = useState(false);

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

  useEffect(() => {
    if (!hasDoneTour()) {
      const t = setTimeout(() => setShowTour(true), 800);
      return () => clearTimeout(t);
    }
  }, []);

  // ── Watch GPS position — updates the map as the user moves ─────────────────
  useEffect(() => {
    if (!navigator.geolocation) { setLocationError(true); return; }
    const watchId = navigator.geolocation.watchPosition(
      (pos) => {
        setUserLocation([pos.coords.latitude, pos.coords.longitude]);
        setLocationAccuracy(pos.coords.accuracy);
        setLocationError(false);
      },
      () => setLocationError(true),
      { enableHighAccuracy: true, maximumAge: 10000, timeout: 20000 },
    );
    return () => navigator.geolocation.clearWatch(watchId);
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

  // Ensure push subscription is active for the logged-in user
  useEffect(() => {
    if (Notification.permission === 'granted') {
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

    const fetchIncidents = async () => {
      try {
        const res = await api.get('/incidents', { headers: { Authorization: `Bearer ${token}` } });
        setRecentIncidents(res.data.incidents || []);
      } catch { /* silent */ }
    };

    const fetchNotifications = async () => {
      try {
        const res = await notificationService.list(1, 5);
        if (res.success) {
          const notifications = res.data || [];
          setRecentAlerts(notifications.slice(0, 5));
          setUnreadCount(notifications.filter((n: AppNotification) => !n.isRead).length);
        }
      } catch { /* silent */ }
    };

    const fetchEmergencyContacts = async () => {
      try {
        const res = await api.get('/contacts', { headers: { Authorization: `Bearer ${token}` } });
        setEmergencyContacts(res.data || []);
      } catch { /* silent */ }
    };

    fetchIncidents();
    fetchNotifications();
    fetchEmergencyContacts();

    const handleNewIncident = (payload: NewIncidentPayload) => {
      if (payload?.incident) setRecentIncidents(prev => [payload.incident, ...prev]);
    };
    const handleNewNotification = (data: unknown) => {
      const n = notificationService.normalize(data);
      setRecentAlerts(prev => [n, ...prev.slice(0, 4)]);
      setUnreadCount(prev => prev + 1);
    };
    const handleNotificationDeleted = (data: { notificationId: string }) => {
      setRecentAlerts(prev => prev.filter(a => a._id !== data.notificationId));
      const deleted = recentAlerts.find(a => a._id === data.notificationId);
      if (deleted && !deleted.isRead) setUnreadCount(prev => Math.max(0, prev - 1));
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

  // ── Emergency logic — unchanged ────────────────────────────────────────────
  const triggerEmergencyFallback = async () => {
    if (emergencyContacts.length > 0) {
      alert(`🚨 EMERGENCY SOS ACTIVATED! 🚨\n\nAttempting to contact ${emergencyContacts.length} emergency contact${emergencyContacts.length !== 1 ? 's' : ''}...\n\nPlease allow phone/SMS permissions if prompted.`);
      let contactsReached = 0;
      for (const contact of emergencyContacts) {
        if (contact.phone) {
          try {
            const clean = contact.phone.replace(/\D/g, '');
            let phone = clean.startsWith('0') ? '+254' + clean.substring(1)
              : clean.startsWith('7') && clean.length === 9 ? '+254' + clean
              : !clean.startsWith('+') ? '+254' + clean : clean;
            const mapsLink = `https://maps.google.com/?q=${JUJA_COORDINATES[0]},${JUJA_COORDINATES[1]}`;
            const msg = `🚨 EMERGENCY SOS: I need immediate help! My location: ${mapsLink}. Please call me back immediately!`;
            window.open(`sms:${phone}?body=${encodeURIComponent(msg)}`, '_blank');
            setTimeout(() => window.open(`tel:${phone}`, '_blank'), 1000);
            contactsReached++;
          } catch { /* silent */ }
          await new Promise(r => setTimeout(r, 2000));
        }
      }
      if (contactsReached === 0) {
        alert('🚨 Could not automatically contact any emergency contacts. Please call emergency services manually:\n\nPolice: 999\nEmergency: 112');
        window.open('tel:999', '_blank');
      } else {
        alert(`🚨 Emergency alert process completed!\n\nSuccessfully initiated contact with ${contactsReached} emergency contact${contactsReached !== 1 ? 's' : ''}.\n\nIf calls/SMS did not go through, please try manually.`);
      }
    } else {
      alert('🚨 EMERGENCY SOS ACTIVATED! 🚨\n\nNo emergency contacts found. Calling emergency services...');
      window.open('tel:999', '_blank');
      setTimeout(() => window.open('tel:112', '_blank'), 1000);
    }
  };

  const triggerEmergency = async () => {
    const token  = localStorage.getItem('token');
    const userId = getCurrentUserId();
    if (!token || !userId) return;

    setIsTriggeringEmergency(true);
    setEmergencyMode(true);

    try {
      let latitude = JUJA_COORDINATES[0], longitude = JUJA_COORDINATES[1];
      try {
        const pos = await new Promise<GeolocationPosition>((res, rej) =>
          navigator.geolocation.getCurrentPosition(res, rej, { enableHighAccuracy: true, timeout: 10000, maximumAge: 0 })
        );
        latitude  = pos.coords.latitude;
        longitude = pos.coords.longitude;
      } catch { /* use default */ }

      const emergencyData = {
        location: { lat: latitude, lng: longitude },
        locationDescription: 'Automatically detected location',
        additionalInfo: 'User triggered emergency SOS button',
        emergencyContacts: emergencyContacts.map(c => c._id),
      };

      const res = await api.post('/emergency/sos', emergencyData, { headers: { Authorization: `Bearer ${token}` } });
      if (res.data.success) {
        const contactsNotified = res.data.contactsNotified || 0;
        alert(`🚨 EMERGENCY SOS ACTIVATED! 🚨\n\n✅ Backend notified\n✅ ${contactsNotified} contacts alerted via SMS\n✅ Security services notified\n\nHelp is on the way!`);
      } else {
        throw new Error(res.data.message || 'Failed to trigger emergency');
      }
    } catch {
      alert('🚨 EMERGENCY SOS ACTIVATED! 🚨\n\nBackend connection failed. Switching to direct contact method...');
      await triggerEmergencyFallback();
    } finally {
      setIsTriggeringEmergency(false);
      setTimeout(() => setEmergencyMode(false), 15000);
    }
  };

  const handleEmergencyPress = () => {
    const confirmed = window.confirm(
      `🚨 EMERGENCY SOS 🚨\n\nAre you sure you want to trigger emergency SOS?\n\nThis will:${
        emergencyContacts.length > 0
          ? `\n• Contact ${emergencyContacts.length} emergency contact${emergencyContacts.length > 1 ? 's' : ''}`
          : '\n• Contact emergency services directly'
      }\n• Share your current location\n• Send emergency alerts\n\nPress OK to continue or Cancel to abort.`
    );
    if (confirmed) triggerEmergency();
  };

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
    navigate(`/notifications/${notification._id}`);
  };

  // ── Derived display values ─────────────────────────────────────────────────
  const firstName = user?.firstName || user?.username || 'there';
  const lastName  = user?.lastName  || '';
  const initials  = getInitials(firstName, lastName);
  const greeting  = getGreeting();

  const mapCenter: [number, number] = userLocation ?? JUJA_COORDINATES;

  // Incidents within NEARBY_RADIUS_KM of the user (fall back to all if no location yet)
  const nearbyIncidents = userLocation
    ? recentIncidents.filter(i => {
        const c = i.location?.coordinates;
        if (!c || c.length < 2) return false;
        return haversineKm(userLocation, [c[1], c[0]]) <= NEARBY_RADIUS_KM;
      })
    : recentIncidents;

  const safetyLevel =
    nearbyIncidents.length === 0 ? 'clear'
    : nearbyIncidents.length <= 2 ? 'caution'
    : 'danger';

  const safetyConfig = {
    clear:   { bg: 'bg-green-50 border-green-200',  iconBg: 'bg-green-100',  icon: 'text-green-600',  dot: 'bg-green-500',                title: 'Area looks clear',                                                                        sub: userLocation ? `No incidents within ${NEARBY_RADIUS_KM} km of you` : 'No active incidents nearby' },
    caution: { bg: 'bg-amber-50 border-amber-200',  iconBg: 'bg-amber-100',  icon: 'text-amber-600',  dot: 'bg-amber-500 animate-pulse',  title: `${nearbyIncidents.length} incident${nearbyIncidents.length > 1 ? 's' : ''} near you`, sub: 'Stay aware of your surroundings' },
    danger:  { bg: 'bg-red-50 border-red-200',      iconBg: 'bg-red-100',    icon: 'text-red-600',    dot: 'bg-red-500 animate-pulse',    title: `${nearbyIncidents.length} active incidents near you`,                                     sub: 'Exercise extra caution' },
  }[safetyLevel];

  const titleColor = { clear: 'text-green-800', caution: 'text-amber-800', danger: 'text-red-800' }[safetyLevel];
  const subColor   = { clear: 'text-green-600', caution: 'text-amber-600', danger: 'text-red-600'  }[safetyLevel];

  const quickActions = [
    { icon: Navigation2, label: 'Plan Route', sub: 'Safe paths',    path: '/route-planner', iconBg: 'bg-cyan-100',   iconColor: 'text-cyan-600' },
    { icon: AlertTriangle, label: 'Report',   sub: 'Incident',      path: '/report',        iconBg: 'bg-orange-100', iconColor: 'text-orange-500' },
    { icon: UserCheck, label: 'Check In',     sub: 'Safe status',   path: '/safe-checkin',  iconBg: 'bg-green-100',  iconColor: 'text-green-600' },
    { icon: Bell, label: 'Alerts',            sub: unreadCount > 0 ? `${unreadCount} unread` : 'All clear', path: '/notifications', iconBg: 'bg-violet-100', iconColor: 'text-violet-500' },
  ];

  // ── Render ─────────────────────────────────────────────────────────────────
  return (
    <div className="min-h-screen bg-gray-50 flex flex-col">
      {showTour && <TourModal onClose={() => setShowTour(false)} />}

      {/* ── Header ── */}
      <header className="bg-white border-b border-gray-100 px-4 pt-3 pb-3">
        <div className="flex items-center justify-between">

          {/* Brand + greeting */}
          <div className="flex items-center gap-3">
            <div className="w-9 h-9 rounded-xl bg-cyan-500 flex items-center justify-center flex-shrink-0 shadow-sm">
              <Shield className="w-[18px] h-[18px] text-white" />
            </div>
            <div>
              <p className="text-[11px] font-semibold text-gray-400 uppercase tracking-widest leading-none mb-0.5">
                SafeRoute
              </p>
              <p className="text-[15px] font-bold text-gray-900 leading-tight">
                {greeting}, {firstName}
              </p>
            </div>
          </div>

          {/* Actions */}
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
      </header>

      {/* ── Scrollable body ── */}
      <div className="flex-1 overflow-y-auto pb-24">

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

                {/* Incident markers */}
                {recentIncidents.map((incident) => {
                  const coords = incident.location?.coordinates;
                  if (!coords || coords.length < 2) return null;
                  const [lng, lat] = coords;
                  return (
                    <Marker key={incident._id} position={[lat, lng]} icon={getSeverityIcon(incident.severity)}>
                      <Popup>
                        <div className="font-semibold">{incident.type}</div>
                        {incident.description && <div className="text-sm">{incident.description}</div>}
                        <div className="text-xs text-gray-500 mt-1">{new Date(incident.createdAt).toLocaleTimeString()}</div>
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

        {/* ── Emergency SOS ── */}
        <div className="px-4 pt-3">
          <button
            onClick={handleEmergencyPress}
            disabled={isTriggeringEmergency || emergencyMode}
            className={`w-full rounded-2xl flex items-center gap-4 px-5 py-4 text-left transition-all active:scale-[0.98] ${
              emergencyMode
                ? 'bg-gradient-to-r from-red-600 to-red-700 ring-4 ring-red-300/60 animate-pulse shadow-lg'
                : 'bg-gradient-to-r from-red-500 to-red-600 shadow-lg hover:from-red-600 hover:to-red-700'
            } ${isTriggeringEmergency ? 'opacity-75 cursor-not-allowed' : ''}`}
          >
            {/* Icon */}
            <div className={`w-12 h-12 rounded-xl bg-white/20 flex items-center justify-center flex-shrink-0 ${emergencyMode ? 'animate-pulse' : ''}`}>
              <Phone className="w-6 h-6 text-white" />
            </div>

            {/* Text */}
            <div className="flex-1 min-w-0">
              <p className="text-white font-bold text-[16px] leading-tight">
                {isTriggeringEmergency ? 'Activating SOS…' : emergencyMode ? 'SOS Activated' : 'Emergency SOS'}
              </p>
              <p className="text-red-200 text-[12px] mt-0.5 leading-snug">
                {emergencyContacts.length > 0
                  ? `Notifies ${emergencyContacts.length} emergency contact${emergencyContacts.length > 1 ? 's' : ''}`
                  : 'Tap to call emergency services'}
              </p>
            </div>

            {/* Indicator */}
            <div className="w-9 h-9 rounded-xl bg-white/20 flex items-center justify-center flex-shrink-0">
              {emergencyMode
                ? <div className="w-3 h-3 rounded-full bg-white animate-ping" />
                : <ChevronRight className="w-5 h-5 text-white/80" />}
            </div>
          </button>
        </div>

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
              <div className="w-12 h-12 rounded-full bg-gray-100 flex items-center justify-center mb-2.5">
                <Bell className="w-5 h-5 text-gray-300" />
              </div>
              <p className="text-[14px] font-semibold text-gray-600">All clear</p>
              <p className="text-[12px] text-gray-400 mt-0.5">No alerts in your area right now</p>
            </div>
          ) : (
            <div className="space-y-2">
              {recentAlerts.map((alert) => (
                <NotificationCard
                  key={alert._id}
                  notification={alert}
                  compact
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
                Walking with friends? Use our group check-in feature to stay connected and safe together.
              </p>
            </div>
          </div>
        </div>

      </div>

      <BottomNavigation />
    </div>
  );
};

export default Dashboard;
