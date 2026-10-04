import React, { useState, useEffect, useRef } from 'react';
import { useNavigate, useLocation } from 'react-router-dom';
import {
  ArrowLeft, Navigation, MapPin, Clock, Shield,
  RotateCcw, Volume2, VolumeX, AlertCircle, ArrowRight, CheckCircle2, Share2,
} from 'lucide-react';
import PageHeader from '@/components/layout/PageHeader';
import { fetchActiveShare, startWalkShare, stopShare, whatsAppShareUrl } from '@/lib/liveShare';
import api from '@/lib/api';
import L from 'leaflet';
import 'leaflet/dist/leaflet.css';

import markerIcon2x from 'leaflet/dist/images/marker-icon-2x.png';
import markerIcon   from 'leaflet/dist/images/marker-icon.png';
import markerShadow from 'leaflet/dist/images/marker-shadow.png';
delete (L.Icon.Default.prototype as any)._getIconUrl;
L.Icon.Default.mergeOptions({ iconRetinaUrl: markerIcon2x, iconUrl: markerIcon, shadowUrl: markerShadow });

// ── Types ─────────────────────────────────────────────────────────────────────

interface Coords { lat: number; lng: number }
interface RouteOption {
  id: number; name: string; duration: number; distance: number;
  safetyScore: number; features: string[]; recommended: boolean;
  coordinates?: [number, number][]; steps?: any[]; incidentCount?: number;
}
interface NavStep { instruction: string; distance: number; duration: number; waypoint: Coords | null; bearing: number | null }
interface NavState { route: RouteOption; startCoords: Coords; destinationCoords: Coords; destination: string; routePriority?: 'safest' | 'fastest' | 'balanced' }

// ── Pure helpers ───────────────────────────────────────────────────────────────

const haversine = (a: Coords, b: Coords): number => {
  const R = 6371000;
  const dLat = (b.lat - a.lat) * Math.PI / 180;
  const dLng = (b.lng - a.lng) * Math.PI / 180;
  const x = Math.sin(dLat/2)**2 + Math.cos(a.lat*Math.PI/180)*Math.cos(b.lat*Math.PI/180)*Math.sin(dLng/2)**2;
  return R * 2 * Math.atan2(Math.sqrt(x), Math.sqrt(1-x));
};
const getBearing = (a: Coords, b: Coords): number => {
  const dLng = (b.lng-a.lng)*Math.PI/180;
  const la=a.lat*Math.PI/180, lb=b.lat*Math.PI/180;
  return (Math.atan2(Math.sin(dLng)*Math.cos(lb), Math.cos(la)*Math.sin(lb)-Math.sin(la)*Math.cos(lb)*Math.cos(dLng))*180/Math.PI+360)%360;
};
const DIRS = ['N','NE','E','SE','S','SW','W','NW'];
const dirLabel  = (b: number) => DIRS[Math.round(b/45)%8];
const fmtDist   = (m: number) => m>=1000 ? `${(m/1000).toFixed(1)} km` : `${Math.round(m)} m`;
const fmtTime   = (s: number) => { const m=Math.ceil(s/60); return m>=60 ? `${Math.floor(m/60)}h ${m%60}m` : `${m} min`; };
const toLeaflet = (c: Coords): [number,number] => [c.lat, c.lng];
const toOsrm    = (c: Coords): [number,number] => [c.lng, c.lat];
void toOsrm; // kept for parity with original helpers

const normCoords = (coords?: [number,number][]) =>
  Array.isArray(coords)
    ? coords.filter(c=>Array.isArray(c)&&c.length>=2).map(c=>[Number(c[1]),Number(c[0])] as [number,number])
    : [];

const NAV_STORAGE_KEY = 'saferoute-nav';
const OFF_ROUTE_METERS = 40;
const OFF_ROUTE_FIXES = 4;

const readNavState = (locationState: unknown): NavState | undefined => {
  const fromLoc = locationState as NavState | undefined;
  if (fromLoc?.route && fromLoc.startCoords && fromLoc.destinationCoords) return fromLoc;
  try {
    const raw = sessionStorage.getItem(NAV_STORAGE_KEY);
    if (!raw) return undefined;
    const parsed = JSON.parse(raw) as NavState;
    if (parsed?.route && parsed.startCoords && parsed.destinationCoords) return parsed;
  } catch { /* ignore */ }
  return undefined;
};

const buildCum = (routeCoords: [number, number][]) => {
  const cumDist: number[] = [0];
  for (let i = 1; i < routeCoords.length; i++) {
    const a: Coords = { lat: routeCoords[i-1][0], lng: routeCoords[i-1][1] };
    const b: Coords = { lat: routeCoords[i][0], lng: routeCoords[i][1] };
    cumDist.push(cumDist[i-1] + haversine(a, b));
  }
  return cumDist;
};

// ── Map icons (cyan theme) ─────────────────────────────────────────────────────

const userIcon = L.divIcon({
  html: `<div style="width:20px;height:20px;background:#06b6d4;border:3px solid white;border-radius:50%;box-shadow:0 2px 8px rgba(0,0,0,.35)"></div>`,
  className:'', iconSize:[20,20], iconAnchor:[10,10],
});

const destIcon = L.divIcon({
  html: `<div style="position:relative;width:32px;height:40px">
    <div style="width:32px;height:32px;background:#ef4444;border:3px solid white;border-radius:50% 50% 50% 0;transform:rotate(-45deg);box-shadow:0 2px 8px rgba(0,0,0,.35)"></div>
  </div>`,
  className:'', iconSize:[32,40], iconAnchor:[16,40],
});

// ── Component ─────────────────────────────────────────────────────────────────

const NavigationView: React.FC = () => {
  const location = useLocation();
  const navigate  = useNavigate();
  const mapRef    = useRef<HTMLDivElement>(null);
  const mapObj    = useRef<L.Map | null>(null);
  const userMkr   = useRef<L.Marker | null>(null);
  const watchId   = useRef<number | null>(null);
  const didInit   = useRef(false);

  const navState = readNavState(location.state);

  // ── Guard: missing state ──────────────────────────────────────────────────
  if (!navState) {
    return (
      <div className="app-page items-center justify-center px-6">
        <div className="w-14 h-14 rounded-full bg-red-100 flex items-center justify-center mb-4">
          <AlertCircle className="w-7 h-7 text-red-500" />
        </div>
        <p className="text-[16px] font-bold text-gray-900 mb-1">Navigation data missing</p>
        <p className="text-[13px] text-gray-400 text-center mb-6">Please go back and select a route first.</p>
        <button
          onClick={() => navigate(-1)}
          className="flex items-center gap-2 px-5 py-2.5 rounded-xl bg-white border border-gray-200 text-[13px] font-semibold text-gray-700 hover:bg-gray-50 transition-colors"
        >
          <ArrowLeft className="w-4 h-4" /> Go back
        </button>
      </div>
    );
  }

  const { route, startCoords, destinationCoords, destination, routePriority = 'safest' } = navState;

  const valid = (c: any) => c && typeof c.lat==='number' && typeof c.lng==='number' && !isNaN(c.lat) && !isNaN(c.lng);
  if (!valid(startCoords) || !valid(destinationCoords)) {
    return (
      <div className="app-page items-center justify-center px-6">
        <div className="w-14 h-14 rounded-full bg-red-100 flex items-center justify-center mb-4">
          <MapPin className="w-7 h-7 text-red-500" />
        </div>
        <p className="text-[16px] font-bold text-gray-900 mb-1">Invalid coordinates</p>
        <p className="text-[11px] text-gray-400 font-mono text-center mb-6">
          start: {JSON.stringify(startCoords)}<br/>dest: {JSON.stringify(destinationCoords)}
        </p>
        <button
          onClick={() => navigate(-1)}
          className="flex items-center gap-2 px-5 py-2.5 rounded-xl bg-white border border-gray-200 text-[13px] font-semibold text-gray-700 hover:bg-gray-50 transition-colors"
        >
          <ArrowLeft className="w-4 h-4" /> Go back
        </button>
      </div>
    );
  }

  // ── State ──────────────────────────────────────────────────────────────────
  const [userLoc,       setUserLoc]       = useState<Coords>(startCoords);
  const [remainingDist, setRemainingDist] = useState(route.distance);
  const [remainingTime, setRemainingTime] = useState(route.duration);
  const [locationError, setLocationError] = useState('');
  const [currentStep,   setCurrentStep]   = useState(0);
  const [isNavigating,  setIsNavigating]  = useState(true);
  const [isMuted,       setIsMuted]       = useState(false);
  const [steps,         setSteps]         = useState<NavStep[]>([]);
  const [bearing,       setBearing]       = useState(getBearing(startCoords, destinationCoords));
  const [nextWpt,       setNextWpt]       = useState<Coords | null>(null);
  const [arrived,       setArrived]       = useState(false);
  const [shareId,       setShareId]       = useState<string | null>(null);
  const [shareUrl,      setShareUrl]      = useState<string | null>(null);
  const [shareUntil,    setShareUntil]    = useState('');
  const [shareBusy,     setShareBusy]     = useState(false);
  const [liveRoute,     setLiveRoute]     = useState(route);
  const [replanning,    setReplanning]    = useState(false);

  // Refs that mirror state so the long-lived watchPosition callback (registered
  // once with empty deps) always reads current values instead of stale closures.
  const isNavigatingRef = useRef(true);
  const arrivedRef      = useRef(false);
  const nextWptRef      = useRef<Coords | null>(null);
  const isMutedRef      = useRef(false);
  const polylineRef     = useRef<L.Polyline | null>(null);
  const pathRef         = useRef({
    coords: normCoords(route.coordinates),
    cum: buildCum(normCoords(route.coordinates)),
    total: route.distance,
  });
  const offRouteStreakRef = useRef(0);
  const replanningRef   = useRef(false);
  const replanFromRef   = useRef<(loc: Coords) => void>(() => undefined);
  const lastPanAt = useRef(0);
  const nearestIdxRef = useRef(0);
  const liveRouteRef = useRef(route);
  useEffect(() => { liveRouteRef.current = liveRoute; }, [liveRoute]);

  useEffect(() => {
    try {
      sessionStorage.setItem(NAV_STORAGE_KEY, JSON.stringify({
        route: liveRoute,
        startCoords: userLoc,
        destinationCoords,
        destination,
        routePriority,
      }));
    } catch { /* quota */ }
  }, [liveRoute, userLoc, destinationCoords, destination, routePriority]);
  useEffect(() => { isNavigatingRef.current = isNavigating; }, [isNavigating]);
  useEffect(() => { arrivedRef.current = arrived; },          [arrived]);
  useEffect(() => { nextWptRef.current = nextWpt; },          [nextWpt]);
  useEffect(() => { isMutedRef.current = isMuted; },          [isMuted]);

  useEffect(() => {
    const leaflet = normCoords(liveRoute.coordinates);
    pathRef.current = {
      coords: leaflet,
      cum: buildCum(leaflet),
      total: liveRoute.distance,
    };
    if (polylineRef.current && leaflet.length > 1) {
      polylineRef.current.setLatLngs(leaflet as L.LatLngExpression[]);
    }
    setRemainingDist(liveRoute.distance);
    setRemainingTime(liveRoute.duration);
    nearestIdxRef.current = 0;
  }, [liveRoute]);

  useEffect(() => {
    replanFromRef.current = (loc: Coords) => {
      if (replanningRef.current || arrivedRef.current) return;
      replanningRef.current = true;
      setReplanning(true);
      api.post('/routes/calculate', {
        startCoords: loc,
        endCoords: destinationCoords,
        preferences: { routePriority },
      })
        .then((res) => {
          const routes = (res.data.routes || []) as RouteOption[];
          const prev = liveRouteRef.current;
          const next = routes.find((r) => r.id === prev.id || r.name === prev.name) || routes[0];
          if (next?.coordinates?.length) {
            setLiveRoute(next);
            setCurrentStep(0);
            if ('speechSynthesis' in window && !isMutedRef.current) {
              speechSynthesis.cancel();
              const u = new SpeechSynthesisUtterance('Rerouting');
              u.rate = 0.9; u.lang = 'en-US';
              speechSynthesis.speak(u);
            }
          }
        })
        .catch(() => setLocationError('Could not recalculate the route.'))
        .finally(() => {
          replanningRef.current = false;
          setReplanning(false);
        });
    };
  }, [destinationCoords, routePriority]);

  // ── Log route state once ──────────────────────────────────────────────────
  useEffect(() => {
    console.debug('[NavigationView] route state received', {
      startCoords, destinationCoords, destination,
      route: { id: route.id, name: route.name, distance: route.distance, duration: route.duration, coordinates: route.coordinates?.length ?? 0 },
    });
  }, [startCoords, destinationCoords, destination, route]);

  // ── Build nav steps ───────────────────────────────────────────────────────
  useEffect(() => {
    let built: NavStep[] = [];
    if (liveRoute.steps && liveRoute.steps.length > 0) {
      built = liveRoute.steps.map((s: any) => ({
        instruction: s.instruction, distance: s.distance, duration: s.duration, bearing: null,
        waypoint: s.maneuver?.location
          ? { lat: s.maneuver.location[1], lng: s.maneuver.location[0] }
          : null,
      }));
    } else if (liveRoute.coordinates && liveRoute.coordinates.length > 1) {
      const coords = liveRoute.coordinates;
      for (let i = 0; i < coords.length - 1; i++) {
        const cur: Coords = { lat: coords[i][1],   lng: coords[i][0] };
        const nxt: Coords = { lat: coords[i+1][1], lng: coords[i+1][0] };
        const dist = haversine(cur, nxt), b = getBearing(cur, nxt);
        built.push({
          instruction: i===0 ? `Head ${dirLabel(b)}` : i===coords.length-2 ? `Destination ahead` : `Continue ${dirLabel(b)}`,
          distance: dist, duration: Math.ceil(dist/1.4), bearing: b, waypoint: nxt,
        });
      }
    } else {
      const b = getBearing(startCoords, destinationCoords);
      const seg = Math.max(3, Math.ceil(liveRoute.distance/400));
      for (let i = 0; i < seg; i++) {
        const p = (i+1)/seg;
        built.push({
          instruction: i===0 ? `Head ${dirLabel(b)}` : i===seg-1 ? `Arriving at ${destination}` : `Continue ${dirLabel(b)}`,
          distance: liveRoute.distance/seg, duration: Math.ceil((liveRoute.distance/seg)/1.4), bearing: b,
          waypoint: { lat: startCoords.lat+(destinationCoords.lat-startCoords.lat)*p, lng: startCoords.lng+(destinationCoords.lng-startCoords.lng)*p },
        });
      }
    }
    setSteps(built);
    if (built[0]?.waypoint) setNextWpt(built[0].waypoint);
  }, [liveRoute, destination, startCoords, destinationCoords]);

  // ── Map init (once, 150ms after mount) ───────────────────────────────────
  useEffect(() => {
    const t = setTimeout(() => {
      if (didInit.current || !mapRef.current) return;
      didInit.current = true;

      const map = L.map(mapRef.current!, { zoomControl: false }).setView(toLeaflet(startCoords), 16);
      mapObj.current = map;

      L.tileLayer('https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png', {
        attribution: '© <a href="https://openstreetmap.org">OpenStreetMap</a> contributors', maxZoom: 19,
      }).addTo(map);

      userMkr.current = L.marker(toLeaflet(startCoords), { icon: userIcon, zIndexOffset: 1000 }).addTo(map);
      L.marker(toLeaflet(destinationCoords), { icon: destIcon }).addTo(map)
        .bindPopup(`<strong>${destination}</strong><br/>Destination`).openPopup();

      const pts: L.LatLngExpression[] = normCoords(route.coordinates).length > 1
        ? normCoords(route.coordinates).map(c => c as L.LatLngExpression)
        : [toLeaflet(startCoords), toLeaflet(destinationCoords)];

      // Cyan polyline to match app theme
      polylineRef.current = L.polyline(pts, { color: '#06b6d4', weight: 5, opacity: 0.85 }).addTo(map);

      map.fitBounds(L.latLngBounds([toLeaflet(startCoords), toLeaflet(destinationCoords), ...pts]), { padding: [60,60], maxZoom: 17 });
    }, 150);

    return () => {
      clearTimeout(t);
      if (watchId.current !== null) { navigator.geolocation.clearWatch(watchId.current); watchId.current = null; }
      if (mapObj.current) { mapObj.current.remove(); mapObj.current = null; didInit.current = false; }
    };
  }, []);

  // ── GPS tracking ──────────────────────────────────────────────────────────
  useEffect(() => {
    if (!navigator.geolocation) { setLocationError('Geolocation not supported.'); return; }

    const t = setTimeout(() => {
      watchId.current = navigator.geolocation.watchPosition(
        pos => {
          const loc: Coords = { lat: pos.coords.latitude, lng: pos.coords.longitude };
          const acc = Number.isFinite(pos.coords.accuracy) ? pos.coords.accuracy : 40;
          const offRouteM = Math.max(OFF_ROUTE_METERS, Math.min(acc * 1.5, 120));
          const arriveM = Math.max(20, Math.min(acc, 80));
          setUserLoc(loc); setLocationError('');
          userMkr.current?.setLatLng([loc.lat, loc.lng]);
          const now = Date.now();
          if (isNavigatingRef.current && mapObj.current && now - lastPanAt.current > 800) {
            lastPanAt.current = now;
            mapObj.current.panTo([loc.lat, loc.lng], { animate: true, duration: 0.4 });
          }
          if (nextWptRef.current) setBearing(getBearing(loc, nextWptRef.current));

          const { coords: routeCoords, cum: cumDist, total: totalPathDist } = pathRef.current;
          const window = 40;
          let nearestIdx = nearestIdxRef.current;
          let nearestDist = Infinity;
          const scan = (from: number, to: number) => {
            for (let i = from; i < to; i++) {
              const d = haversine(loc, { lat: routeCoords[i][0], lng: routeCoords[i][1] });
              if (d < nearestDist) { nearestDist = d; nearestIdx = i; }
            }
          };
          const start = Math.max(0, nearestIdx - window);
          const end = Math.min(routeCoords.length, nearestIdx + window + 1);
          scan(start, end);
          if (nearestDist > offRouteM && routeCoords.length > 0) {
            nearestDist = Infinity;
            scan(0, routeCoords.length);
          }
          nearestIdxRef.current = nearestIdx;
          const pathRemaining = routeCoords.length > 1
            ? totalPathDist - (cumDist[nearestIdx] || 0)
            : haversine(loc, destinationCoords);

          setRemainingDist(pathRemaining);
          setRemainingTime(Math.ceil(pathRemaining / 1.4));

          if (
            routeCoords.length > 1 &&
            nearestDist > offRouteM &&
            isNavigatingRef.current &&
            !arrivedRef.current &&
            !replanningRef.current
          ) {
            offRouteStreakRef.current += 1;
            if (offRouteStreakRef.current >= OFF_ROUTE_FIXES) {
              offRouteStreakRef.current = 0;
              replanFromRef.current(loc);
            }
          } else {
            offRouteStreakRef.current = 0;
          }

          const distToDest = haversine(loc, destinationCoords);
          if (distToDest < arriveM && !arrivedRef.current) {
            arrivedRef.current = true;
            setArrived(true);
            setIsNavigating(false);
            if ('speechSynthesis' in window && !isMutedRef.current) {
              speechSynthesis.cancel();
              const u = new SpeechSynthesisUtterance(`You have arrived at ${destination}.`);
              u.rate = 0.9; u.lang = 'en-US';
              speechSynthesis.speak(u);
            }
          }
        },
        err => { const m: Record<number,string>={1:'Location permission denied.',2:'GPS unavailable.',3:'Location timed out.'}; setLocationError(m[err.code]??'Location error.'); },
        { enableHighAccuracy: true, timeout: 15000, maximumAge: 5000 }
      );
    }, 200);
    return () => { clearTimeout(t); if (watchId.current!==null) { navigator.geolocation.clearWatch(watchId.current); watchId.current=null; } };
  }, []);

  // ── Step proximity check ──────────────────────────────────────────────────
  // 50m threshold gives headroom for typical urban GPS error (±20-50m).
  useEffect(() => {
    if (!nextWpt || steps.length === 0 || arrived) return;
    if (haversine(userLoc, nextWpt) < 50 && currentStep < steps.length - 1) {
      const n = currentStep + 1;
      setCurrentStep(n);
      setNextWpt(steps[n]?.waypoint ?? null);
      if (!isMuted && steps[n]) speak(steps[n].instruction);
    }
  }, [userLoc]);

  const speak = (text: string) => {
    if ('speechSynthesis' in window && !isMuted) { speechSynthesis.cancel(); const u=new SpeechSynthesisUtterance(text); u.rate=0.9; u.lang='en-US'; speechSynthesis.speak(u); }
  };

  const restart = () => {
    offRouteStreakRef.current = 0;
    arrivedRef.current = false;
    setLiveRoute(route);
    setCurrentStep(0); setIsNavigating(true); setArrived(false); setUserLoc(startCoords);
    setRemainingDist(route.distance); setRemainingTime(route.duration);
    if (steps[0]) { setNextWpt(steps[0].waypoint??null); speak(steps[0].instruction); }
    if (mapObj.current) mapObj.current.setView(toLeaflet(startCoords), 16);
  };

  const pct = steps.length > 0 ? Math.round(((currentStep+1)/steps.length)*100) : 0;

  useEffect(() => {
    fetchActiveShare()
      .then((s) => {
        if (s?.kind === 'walk' && s.liveUrl) {
          setShareId(s._id);
          setShareUrl(s.liveUrl);
          setShareUntil(new Date(s.expiresAt).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }));
        }
      })
      .catch(() => undefined);
  }, []);

  useEffect(() => {
    if (!arrived || !shareId) return;
    stopShare(shareId).then(() => {
      setShareId(null);
      setShareUrl(null);
    }).catch(() => undefined);
  }, [arrived, shareId]);

  const toggleShare = async () => {
    if (shareBusy) return;
    setShareBusy(true);
    try {
      if (shareId) {
        await stopShare(shareId);
        setShareId(null);
        setShareUrl(null);
      } else {
        const session = await startWalkShare(destination, userLoc);
        setShareId(session._id);
        setShareUrl(session.liveUrl);
        setShareUntil(new Date(session.expiresAt).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }));
      }
    } finally {
      setShareBusy(false);
    }
  };

  const safetyColor = liveRoute.safetyScore >= 90 ? 'text-green-600'
    : liveRoute.safetyScore >= 80 ? 'text-amber-600' : 'text-orange-600';

  // ── Render ─────────────────────────────────────────────────────────────────
  return (
    <div className="app-page !bg-gray-900">
      <PageHeader>
        <div className="flex items-center gap-2 min-h-9">
          <button
            onClick={() => navigate(-1)}
            className="w-9 h-9 -ml-1 rounded-xl hover:bg-gray-100 active:bg-gray-200 flex items-center justify-center flex-shrink-0 transition-colors"
            aria-label="Back"
          >
            <ArrowLeft className="w-5 h-5 text-gray-600" />
          </button>
          <div className="flex-1 min-w-0 text-center">
            <div className="flex items-center justify-center gap-1.5">
              <MapPin className="w-3.5 h-3.5 text-rose-500 flex-shrink-0" />
              <p className="text-[14px] font-bold text-gray-900 truncate">{destination}</p>
            </div>
            <p className="text-[11px] text-gray-400 mt-0.5">
              {fmtDist(remainingDist)} · {fmtTime(remainingTime)}
            </p>
          </div>
          <button
            onClick={() => { setIsMuted(m => !m); speechSynthesis.cancel(); }}
            className="w-9 h-9 rounded-xl hover:bg-gray-100 active:bg-gray-200 flex items-center justify-center flex-shrink-0 transition-colors"
            aria-label={isMuted ? 'Unmute voice guidance' : 'Mute voice guidance'}
          >
            {isMuted
              ? <VolumeX className="text-gray-400" style={{ width: 18, height: 18 }} />
              : <Volume2 className="text-gray-600" style={{ width: 18, height: 18 }} />}
          </button>
        </div>
      </PageHeader>

      {/* ── Map ── */}
      <div className="relative flex-1 min-h-0" style={{ minHeight: '48vh' }}>
        <div ref={mapRef} style={{ width: '100%', height: '100%', minHeight: '48vh' }} />

        {(replanning || locationError) && (
          <div className={`absolute top-3 left-3 right-3 z-[1000] px-3.5 py-2.5 rounded-xl flex items-center gap-2 text-[12px] font-semibold shadow-lg ${
            replanning ? 'bg-cyan-600 text-white' : 'bg-red-500 text-white'
          }`}>
            <AlertCircle className="w-4 h-4 flex-shrink-0" />
            {replanning ? 'Rerouting from your location…' : locationError}
          </div>
        )}

        {/* Arrived overlay */}
        {arrived && (
          <div className="absolute inset-0 z-[2000] flex items-end justify-center pb-8 bg-black/40 backdrop-blur-sm">
            <div className="bg-white rounded-3xl shadow-2xl px-6 py-6 mx-4 w-full max-w-sm text-center">
              <div className="w-16 h-16 bg-green-100 rounded-full flex items-center justify-center mx-auto mb-3">
                <CheckCircle2 className="w-9 h-9 text-green-500" />
              </div>
              <p className="text-[20px] font-bold text-gray-900 leading-tight">You've arrived!</p>
              <p className="text-[13px] text-gray-400 mt-1 mb-5">{destination}</p>
              <div className="flex gap-2">
                <button
                  onClick={restart}
                  className="flex-1 h-11 rounded-xl border border-gray-200 text-[13px] font-semibold text-gray-700 hover:bg-gray-50 active:scale-[0.97] transition-all"
                >
                  Navigate again
                </button>
                <button
                  onClick={() => navigate(-1)}
                  className="flex-1 h-11 rounded-xl bg-gradient-to-r from-cyan-500 to-sky-500 text-white text-[13px] font-bold hover:from-cyan-600 hover:to-sky-600 active:scale-[0.97] transition-all"
                >
                  Done
                </button>
              </div>
            </div>
          </div>
        )}
      </div>

      {/* ── Navigation panel ── */}
      <div className="bg-white flex-shrink-0 z-10">

        {/* Current instruction */}
        <div className="flex items-center gap-3.5 px-4 py-3.5 border-b border-gray-100">
          {/* Compass arrow */}
          <div className="w-12 h-12 rounded-2xl bg-cyan-100 flex items-center justify-center flex-shrink-0">
            <ArrowRight
              className="w-6 h-6 text-cyan-600 transition-transform duration-500"
              style={{ transform: `rotate(${bearing}deg)` }}
            />
          </div>

          <div className="flex-1 min-w-0">
            <p className="text-[14px] font-bold text-gray-900 leading-tight">
              {steps[currentStep]?.instruction ?? 'Follow the route on the map'}
            </p>
            {steps[currentStep] && (
              <p className="text-[12px] text-gray-400 mt-0.5">
                in {fmtDist(steps[currentStep].distance)}
              </p>
            )}
          </div>

          {/* Heading badge */}
          <div className="flex flex-col items-center gap-0.5 flex-shrink-0">
            <p className="text-[10px] font-semibold text-gray-400 uppercase tracking-widest">Heading</p>
            <p className="text-[16px] font-bold text-cyan-600">{dirLabel(bearing)}</p>
          </div>
        </div>

        {/* Stats row */}
        <div className="grid grid-cols-3 px-4 py-3 border-b border-gray-100">
          <div className="text-center">
            <div className="flex items-center justify-center gap-1 mb-0.5">
              <MapPin className="w-3 h-3 text-gray-400" />
              <p className="text-[10px] font-semibold text-gray-400 uppercase tracking-widest">Distance</p>
            </div>
            <p className="text-[15px] font-bold text-gray-900">{fmtDist(remainingDist)}</p>
          </div>

          <div className="text-center border-x border-gray-100">
            <div className="flex items-center justify-center gap-1 mb-0.5">
              <Clock className="w-3 h-3 text-gray-400" />
              <p className="text-[10px] font-semibold text-gray-400 uppercase tracking-widest">ETA</p>
            </div>
            <p className="text-[15px] font-bold text-gray-900">{fmtTime(remainingTime)}</p>
          </div>

          <div className="text-center">
            <div className="flex items-center justify-center gap-1 mb-0.5">
              <Shield className="w-3 h-3 text-gray-400" />
              <p className="text-[10px] font-semibold text-gray-400 uppercase tracking-widest">Safety</p>
            </div>
            <p className={`text-[15px] font-bold ${safetyColor}`}>{liveRoute.safetyScore}%</p>
          </div>
        </div>

        {/* Progress bar + controls */}
        <div className="px-4 pt-3 pb-3">
          {/* Progress */}
          <div className="flex items-center justify-between mb-1.5">
            <p className="text-[11px] font-semibold text-gray-400">
              Step {currentStep + 1} of {Math.max(steps.length, 1)}
            </p>
            <p className="text-[11px] font-bold text-cyan-600">{pct}%</p>
          </div>
          <div className="w-full h-2 bg-gray-100 rounded-full overflow-hidden mb-3">
            <div
              className="h-full bg-gradient-to-r from-cyan-500 to-sky-400 rounded-full transition-all duration-700"
              style={{ width: `${pct}%` }}
            />
          </div>

          {/* Control buttons */}
          <div className="flex gap-2">
            <button
              onClick={restart}
              className="flex-1 h-10 rounded-xl border border-gray-200 text-[12px] font-bold text-gray-600 flex items-center justify-center gap-1.5 hover:bg-gray-50 active:scale-[0.97] transition-all"
            >
              <RotateCcw className="w-3.5 h-3.5" />
              Restart
            </button>
            <button
              onClick={() => setIsNavigating(n => !n)}
              className="flex-1 h-10 rounded-xl bg-gradient-to-r from-cyan-500 to-sky-500 text-white text-[12px] font-bold flex items-center justify-center gap-1.5 hover:from-cyan-600 hover:to-sky-600 active:scale-[0.97] transition-all"
            >
              <Navigation className="w-3.5 h-3.5" />
              {isNavigating ? 'Pause' : 'Resume'}
            </button>
          </div>
          <button
            type="button"
            onClick={toggleShare}
            disabled={shareBusy || arrived}
            className="mt-2 w-full h-10 rounded-xl border border-cyan-200 bg-cyan-50 text-cyan-700 text-[12px] font-bold flex items-center justify-center gap-1.5 disabled:opacity-50"
          >
            <Share2 className="w-3.5 h-3.5" />
            {shareBusy ? 'Please wait…' : shareId ? 'Stop sharing this walk' : 'Share this walk with a friend'}
          </button>
          {shareUrl && (
            <a
              href={whatsAppShareUrl(shareUrl, shareUntil)}
              target="_blank"
              rel="noopener noreferrer"
              className="mt-2 w-full h-10 rounded-xl bg-[#25D366] text-white text-[12px] font-bold flex items-center justify-center gap-1.5"
            >
              Send live link on WhatsApp
            </a>
          )}
        </div>
      </div>
    </div>
  );
};

export default NavigationView;
