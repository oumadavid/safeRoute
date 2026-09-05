import React, { useEffect, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import { MapContainer, TileLayer, Marker, Polyline, useMap } from 'react-leaflet';
import { io } from 'socket.io-client';
import L from 'leaflet';
import 'leaflet/dist/leaflet.css';
import { AlertCircle, Clock, MapPin, Shield } from 'lucide-react';
import { API_BASE_URL, BACKEND_ORIGIN } from '@/config/backend';
import { lastSeenLabel, kindLabel, type PublicLiveShare } from '@/lib/liveShare';

const JUJA: [number, number] = [-1.1016, 37.0144];

const pinIcon = L.divIcon({
  className: '',
  html: `<div style="position:relative;width:22px;height:22px">
    <div class="animate-ping" style="position:absolute;inset:0;border-radius:9999px;background:#06b6d4;opacity:0.35"></div>
    <div style="position:absolute;inset:4px;border-radius:9999px;background:#06b6d4;border:2.5px solid white;box-shadow:0 1px 5px rgba(0,0,0,0.3)"></div>
  </div>`,
  iconSize: [22, 22],
  iconAnchor: [11, 11],
});

const Recenter = ({ center }: { center: [number, number] }) => {
  const map = useMap();
  useEffect(() => {
    map.setView(center, map.getZoom(), { animate: true });
  }, [center, map]);
  return null;
};

const LiveMapPage = () => {
  const { token } = useParams();
  const [data, setData] = useState<PublicLiveShare | null>(null);
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    let cancelled = false;

    const load = async () => {
      if (!token) return;
      try {
        const res = await fetch(`${API_BASE_URL}/live-share/public/${encodeURIComponent(token)}`);
        const json = await res.json().catch(() => ({}));
        if (!res.ok) {
          if (!cancelled) {
            setError(json.message || 'This live share link is invalid or has expired.');
            setData(null);
          }
          return;
        }
        if (!cancelled) {
          setData(json);
          setError('');
        }
      } catch {
        if (!cancelled) setError('Could not load this live location.');
      } finally {
        if (!cancelled) setLoading(false);
      }
    };

    load();
    const t = window.setInterval(load, 20000);
    const socket = io(BACKEND_ORIGIN, { transports: ['websocket', 'polling'] });
    socket.on('connect', () => {
      if (token) socket.emit('join-live', token);
    });
    socket.on('live-location', (payload: PublicLiveShare) => {
      if (!cancelled && payload) {
        setData((prev) => ({ ...(prev || {}), ...payload }));
        setError('');
        setLoading(false);
      }
    });
    return () => {
      cancelled = true;
      window.clearInterval(t);
      socket.disconnect();
    };
  }, [token]);

  const active = data?.status === 'active';
  const center: [number, number] = data?.location
    ? [data.location.lat, data.location.lng]
    : JUJA;
  const trail = (data?.trail || []).map((p) => [p.lat, p.lng] as [number, number]);

  return (
    <div className="min-h-[100dvh] bg-gray-50 flex flex-col">
      <header className="bg-white border-b border-gray-100 px-4 pt-[max(0.75rem,env(safe-area-inset-top))] pb-3 flex items-center gap-3">
        <div className="w-9 h-9 rounded-xl bg-cyan-500 flex items-center justify-center">
          <Shield className="w-[18px] h-[18px] text-white" />
        </div>
        <div className="flex-1 min-w-0">
          <p className="text-[11px] font-semibold text-gray-400 uppercase tracking-widest">SafeRoute</p>
          <h1 className="text-[16px] font-bold text-gray-900 truncate">
            {data?.sharerName ? `${data.sharerName}'s location` : 'Live location'}
          </h1>
        </div>
      </header>

      <div className="px-4 pt-3 pb-2">
        {loading && <p className="text-[13px] text-gray-500">Loading map…</p>}
        {error && (
          <div className="rounded-xl bg-red-50 border border-red-200 px-3 py-2.5 flex items-start gap-2 text-[13px] text-red-800">
            <AlertCircle className="w-4 h-4 mt-0.5 flex-shrink-0" />
            {error}
          </div>
        )}
        {data && !error && (
          <div className="flex items-center gap-3 text-[12px] text-gray-600">
            <span className="font-semibold text-gray-900">{kindLabel(data.kind)}</span>
            <span className="flex items-center gap-1">
              <MapPin className="w-3.5 h-3.5" />
              {active ? lastSeenLabel(data.location?.updatedAt) : data.status === 'stopped' ? 'Sharing stopped' : 'Link expired'}
            </span>
            <span className="flex items-center gap-1">
              <Clock className="w-3.5 h-3.5" />
              until {new Date(data.expiresAt).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}
            </span>
          </div>
        )}
        {data?.destination && (
          <p className="text-[12px] text-gray-400 mt-1">Heading to {data.destination}</p>
        )}
        {active && data?.location && !data.location.live && (
          <p className="text-[12px] text-amber-700 mt-2">
            Not updating right now — this is the last pin from when they had SafeRoute open.
          </p>
        )}
      </div>

      <div className="flex-1 min-h-[50vh] mx-4 mb-3 rounded-2xl overflow-hidden border border-gray-100 bg-white">
        <MapContainer center={center} zoom={16} style={{ height: '100%', minHeight: 320, width: '100%' }} zoomControl={false}>
          <TileLayer
            attribution='&copy; OpenStreetMap contributors'
            url="https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png"
          />
          <Recenter center={center} />
          {trail.length > 1 && <Polyline positions={trail} pathOptions={{ color: '#06b6d4', weight: 4, opacity: 0.7 }} />}
          {data?.location && (
            <Marker position={[data.location.lat, data.location.lng]} icon={pinIcon} />
          )}
        </MapContainer>
      </div>

      <p className="text-center text-[11px] text-gray-400 px-6 pb-[max(1rem,env(safe-area-inset-bottom))]">
        Keep this page open to follow along.{' '}
        <Link to="/login" className="text-cyan-600 font-semibold">Open SafeRoute</Link>
      </p>
    </div>
  );
};

export default LiveMapPage;
