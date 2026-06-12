import React, { useState, useEffect, useRef } from 'react';
import { useNavigate, useLocation } from 'react-router-dom';
import {
  ArrowLeft, Navigation, MapPin, Clock, Shield,
  RotateCcw, Volume2, VolumeX, AlertCircle, ArrowRight, CheckCircle
} from 'lucide-react';
import { Button } from '@/components/ui/button';
import BottomNavigation from '@/components/layout/BottomNavigation';
import L from 'leaflet';
import 'leaflet/dist/leaflet.css';

// Fix Leaflet's broken default icon paths in Vite/webpack builds
import markerIcon2x from 'leaflet/dist/images/marker-icon-2x.png';
import markerIcon   from 'leaflet/dist/images/marker-icon.png';
import markerShadow from 'leaflet/dist/images/marker-shadow.png';
delete (L.Icon.Default.prototype as any)._getIconUrl;
L.Icon.Default.mergeOptions({ iconRetinaUrl: markerIcon2x, iconUrl: markerIcon, shadowUrl: markerShadow });

// ─────────────────────────────────────────────────────────────────────────────
// Types
// ─────────────────────────────────────────────────────────────────────────────
interface Coords { lat: number; lng: number; }
interface RouteOption {
  id: number; name: string; duration: number; distance: number;
  safetyScore: number; features: string[]; recommended: boolean;
  coordinates?: [number, number][]; steps?: any[];
}
interface NavStep { instruction: string; distance: number; duration: number; waypoint: Coords | null; bearing: number | null; }
interface NavState { route: RouteOption; startCoords: Coords; destinationCoords: Coords; destination: string; }

// ─────────────────────────────────────────────────────────────────────────────
// Helpers
// ─────────────────────────────────────────────────────────────────────────────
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
const dirLabel = (b: number) => DIRS[Math.round(b/45)%8];
const fmtDist  = (m: number) => m>=1000 ? `${(m/1000).toFixed(1)} km` : `${Math.round(m)} m`;
const fmtTime  = (s: number) => { const m=Math.ceil(s/60); return m>=60 ? `${Math.floor(m/60)}h ${m%60}m` : `${m} min`; };
const toLeafletPoint = (coord: Coords): [number, number] => [coord.lat, coord.lng];
const toOsrmPoint = (coord: Coords): [number, number] => [coord.lng, coord.lat];
const normalizeRouteCoordinates = (coords?: [number, number][]) =>
  Array.isArray(coords)
    ? coords
        .filter((coord) => Array.isArray(coord) && coord.length >= 2)
        .map((coord) => [Number(coord[1]), Number(coord[0])] as [number, number])
    : [];

// ─────────────────────────────────────────────────────────────────────────────
// Custom map icons
// ─────────────────────────────────────────────────────────────────────────────
const userIcon = L.divIcon({
  html: `<div style="width:20px;height:20px;background:#3b82f6;border:3px solid white;border-radius:50%;box-shadow:0 2px 6px rgba(0,0,0,0.4)"></div>`,
  className: '', iconSize: [20,20], iconAnchor: [10,10],
});

const destIcon = L.divIcon({
  html: `<div style="position:relative;width:32px;height:40px">
    <div style="width:32px;height:32px;background:#ef4444;border:3px solid white;border-radius:50% 50% 50% 0;transform:rotate(-45deg);box-shadow:0 2px 6px rgba(0,0,0,0.4)"></div>
  </div>`,
  className: '', iconSize: [32,40], iconAnchor: [16,40],
});

// ─────────────────────────────────────────────────────────────────────────────
// Component
// ─────────────────────────────────────────────────────────────────────────────
const NavigationView: React.FC = () => {
  const location = useLocation();
  const navigate  = useNavigate();
  const mapRef    = useRef<HTMLDivElement>(null);
  const mapObj    = useRef<L.Map | null>(null);
  const userMkr   = useRef<L.Marker | null>(null);
  const watchId   = useRef<number | null>(null);
  const didInit   = useRef(false);

  const navState = location.state as NavState | undefined;
  if (!navState) {
    return (
      <div className="p-6 text-center">
        <p className="text-red-600 font-medium mb-4">Navigation data missing.</p>
        <Button onClick={() => navigate(-1)}>← Go Back</Button>
      </div>
    );
  }

  const { route, startCoords, destinationCoords, destination } = navState;

  const valid = (c: any) => c && typeof c.lat==='number' && typeof c.lng==='number' && !isNaN(c.lat) && !isNaN(c.lng);
  if (!valid(startCoords) || !valid(destinationCoords)) {
    return (
      <div className="p-6 text-center">
        <p className="text-red-600 font-medium mb-2">Invalid coordinates received.</p>
        <p className="text-xs text-gray-500 mb-4 font-mono">
          start: {JSON.stringify(startCoords)}<br/>dest: {JSON.stringify(destinationCoords)}
        </p>
        <Button onClick={() => navigate(-1)}>← Go Back</Button>
      </div>
    );
  }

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

  useEffect(() => {
    console.debug('[NavigationView] route state received', {
      startCoords,
      destinationCoords,
      destination,
      route: {
        id: route.id,
        name: route.name,
        distance: route.distance,
        duration: route.duration,
        coordinates: route.coordinates?.length ?? 0
      },
      osrm: {
        start: toOsrmPoint(startCoords),
        destination: toOsrmPoint(destinationCoords)
      }
    });
  }, [startCoords, destinationCoords, destination, route]);

  // ── Build steps ────────────────────────────────────────────────────────────
  useEffect(() => {
    let built: NavStep[] = [];
    if (route.steps && route.steps.length > 0) {
      built = route.steps.map((s: any, i: number) => ({
        instruction: s.instruction, distance: s.distance, duration: s.duration, bearing: null,
        waypoint: route.coordinates?.[i] ? { lat: route.coordinates![i][1], lng: route.coordinates![i][0] } : null,
      }));
    } else if (route.coordinates && route.coordinates.length > 1) {
      const coords = route.coordinates;
      for (let i = 0; i < coords.length-1; i++) {
        const cur: Coords = { lat: coords[i][1],   lng: coords[i][0] };
        const nxt: Coords = { lat: coords[i+1][1], lng: coords[i+1][0] };
        const dist = haversine(cur, nxt), b = getBearing(cur, nxt);
        built.push({ instruction: i===0?`Head ${dirLabel(b)}`:i===coords.length-2?`Destination ahead`:`Continue ${dirLabel(b)}`, distance: dist, duration: Math.ceil(dist/1.4), bearing: b, waypoint: nxt });
      }
    } else {
      const b = getBearing(startCoords, destinationCoords);
      const seg = Math.max(3, Math.ceil(route.distance/400));
      for (let i = 0; i < seg; i++) {
        const p = (i+1)/seg;
        built.push({ instruction: i===0?`Head ${dirLabel(b)}`:i===seg-1?`Arriving at ${destination}`:`Continue ${dirLabel(b)}`, distance: route.distance/seg, duration: Math.ceil((route.distance/seg)/1.4), bearing: b, waypoint: { lat: startCoords.lat+(destinationCoords.lat-startCoords.lat)*p, lng: startCoords.lng+(destinationCoords.lng-startCoords.lng)*p } });
      }
    }
    setSteps(built);
    if (built[0]?.waypoint) setNextWpt(built[0].waypoint);
  }, []);

  // ── Map init — runs ONCE, 150ms after mount ────────────────────────────────
  useEffect(() => {
    const t = setTimeout(() => {
      if (didInit.current || !mapRef.current) return;
      didInit.current = true;

      console.debug('[NavigationView] initializing map', {
        startCoords,
        destinationCoords,
        routeCoordinates: route.coordinates?.length ?? 0,
        routeCoordinatesLeaflet: normalizeRouteCoordinates(route.coordinates)
      });

      const map = L.map(mapRef.current!, { zoomControl: true }).setView(toLeafletPoint(startCoords), 16);
      mapObj.current = map;

      L.tileLayer('https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png', {
        attribution: '© <a href="https://openstreetmap.org">OpenStreetMap</a> contributors', maxZoom: 19,
      }).addTo(map);

      // User position marker
      userMkr.current = L.marker(toLeafletPoint(startCoords), { icon: userIcon, zIndexOffset: 1000 }).addTo(map);

      // ── Destination marker — uses verified OSM coordinates ─────────────────
      L.marker(toLeafletPoint(destinationCoords), { icon: destIcon })
        .addTo(map)
        .bindPopup(`<strong>${destination}</strong><br/>Destination`)
        .openPopup();

      // Route polyline — OSRM returns [lng,lat], Leaflet needs [lat,lng]
      const pts: L.LatLngExpression[] = normalizeRouteCoordinates(route.coordinates).length > 1
        ? normalizeRouteCoordinates(route.coordinates).map(c => c as L.LatLngExpression)
        : [toLeafletPoint(startCoords), toLeafletPoint(destinationCoords)];

      L.polyline(pts, { color: '#3b82f6', weight: 5, opacity: 0.85 }).addTo(map);

      // Fit bounds to show full route AND destination marker
      const allPts: L.LatLngExpression[] = [
        toLeafletPoint(startCoords),
        toLeafletPoint(destinationCoords),
        ...pts,
      ];
      map.fitBounds(L.latLngBounds(allPts), { padding: [60, 60], maxZoom: 17 });
    }, 150);

    return () => {
      clearTimeout(t);
      if (watchId.current !== null) { navigator.geolocation.clearWatch(watchId.current); watchId.current = null; }
      if (mapObj.current) { mapObj.current.remove(); mapObj.current = null; didInit.current = false; }
    };
  }, []);

  // ── GPS tracking ───────────────────────────────────────────────────────────
  useEffect(() => {
    if (!navigator.geolocation) { setLocationError('Geolocation not supported.'); return; }
    const t = setTimeout(() => {
      watchId.current = navigator.geolocation.watchPosition(
        pos => {
          const loc: Coords = { lat: pos.coords.latitude, lng: pos.coords.longitude };
          setUserLoc(loc); setLocationError('');
          userMkr.current?.setLatLng([loc.lat, loc.lng]);
          if (isNavigating && mapObj.current) mapObj.current.panTo([loc.lat, loc.lng], { animate: true, duration: 0.5 });
          if (nextWpt) setBearing(getBearing(loc, nextWpt));
          const dist = haversine(loc, destinationCoords);
          setRemainingDist(dist); setRemainingTime(Math.ceil(dist/1.4));
          if (dist < 20 && !arrived) { setArrived(true); setIsNavigating(false); speak(`You have arrived at ${destination}.`); }
        },
        err => { const m: Record<number,string>={1:'Location permission denied.',2:'GPS unavailable.',3:'Location timed out.'}; setLocationError(m[err.code]??'Location error.'); },
        { enableHighAccuracy: true, timeout: 15000, maximumAge: 5000 }
      );
    }, 200);
    return () => { clearTimeout(t); if (watchId.current!==null) { navigator.geolocation.clearWatch(watchId.current); watchId.current=null; } };
  }, []);

  // Step proximity check
  useEffect(() => {
    if (!nextWpt || steps.length===0 || arrived) return;
    if (haversine(userLoc, nextWpt)<30 && currentStep<steps.length-1) {
      const n = currentStep+1; setCurrentStep(n); setNextWpt(steps[n]?.waypoint??null);
      if (!isMuted && steps[n]) speak(steps[n].instruction);
    }
  }, [userLoc]);

  const speak = (text: string) => {
    if ('speechSynthesis' in window && !isMuted) { speechSynthesis.cancel(); const u=new SpeechSynthesisUtterance(text); u.rate=0.9; u.lang='en-US'; speechSynthesis.speak(u); }
  };

  const restart = () => {
    setCurrentStep(0); setIsNavigating(true); setArrived(false); setUserLoc(startCoords);
    setRemainingDist(route.distance); setRemainingTime(route.duration);
    if (steps[0]) { setNextWpt(steps[0].waypoint??null); speak(steps[0].instruction); }
    if (mapObj.current) mapObj.current.setView(toLeafletPoint(startCoords), 16);
  };

  const pct = steps.length>0 ? Math.round(((currentStep+1)/steps.length)*100) : 0;

  return (
    <div className="min-h-screen flex flex-col bg-gray-50">
      {/* Header */}
      <div className="bg-white border-b shadow-sm px-4 py-3 flex items-center justify-between flex-shrink-0">
        <button onClick={() => navigate(-1)} className="flex items-center text-gray-600 hover:text-gray-800 gap-1">
          <ArrowLeft className="w-5 h-5" /> Exit
        </button>
        <div className="text-center flex-1 min-w-0 mx-3">
          <p className="font-bold text-gray-900 text-sm truncate">→ {destination}</p>
          <p className="text-xs text-gray-500">{fmtDist(remainingDist)} · {fmtTime(remainingTime)}</p>
        </div>
        <button onClick={() => { setIsMuted(m => !m); speechSynthesis.cancel(); }} className="p-2 rounded-lg border border-gray-200 hover:bg-gray-50">
          {isMuted ? <VolumeX className="w-4 h-4 text-gray-600" /> : <Volume2 className="w-4 h-4 text-gray-600" />}
        </button>
      </div>

      {/* Map */}
      <div className="relative flex-1 min-h-0" style={{ minHeight: '45vh' }}>
        <div ref={mapRef} style={{ width: '100%', height: '100%', minHeight: '45vh' }} />

        {/* Destination label */}
        <div className="absolute top-2 left-1/2 -translate-x-1/2 z-[1000] bg-white border border-gray-200 shadow-lg rounded-full px-3 py-1.5 flex items-center gap-2 max-w-[80%]">
          <MapPin className="w-4 h-4 text-red-500 flex-shrink-0" />
          <span className="text-sm font-semibold text-gray-800 truncate">{destination}</span>
        </div>

        {locationError && (
          <div className="absolute top-12 left-2 right-2 z-[1000] bg-red-100 border border-red-300 text-red-700 px-3 py-2 rounded-lg flex items-center gap-2 text-sm shadow">
            <AlertCircle className="w-4 h-4 flex-shrink-0" /> {locationError}
          </div>
        )}

        {arrived && (
          <div className="absolute inset-0 z-[2000] flex items-center justify-center bg-black/50">
            <div className="bg-white rounded-2xl shadow-2xl p-6 mx-4 text-center max-w-xs">
              <div className="w-16 h-16 bg-green-100 rounded-full flex items-center justify-center mx-auto mb-3">
                <CheckCircle className="w-8 h-8 text-green-600" />
              </div>
              <h2 className="text-xl font-bold text-gray-900 mb-1">You've arrived!</h2>
              <p className="text-gray-500 text-sm mb-4">{destination}</p>
              <div className="flex gap-2">
                <Button onClick={restart} variant="outline" className="flex-1 text-sm">Again</Button>
                <Button onClick={() => navigate(-1)} className="flex-1 text-sm">Done</Button>
              </div>
            </div>
          </div>
        )}
      </div>

      {/* Navigation panel */}
      <div className="bg-white border-t shadow-lg flex-shrink-0">
        <div className="p-4 space-y-3">
          {/* Instruction */}
          <div className="flex items-start gap-3 pb-3 border-b border-gray-100">
            <div className="w-10 h-10 bg-blue-100 rounded-full flex items-center justify-center flex-shrink-0">
              <ArrowRight className="w-5 h-5 text-blue-600" style={{ transform: `rotate(${bearing}deg)` }} />
            </div>
            <div className="flex-1 min-w-0">
              <p className="font-bold text-gray-900 text-sm">{steps[currentStep]?.instruction ?? 'Follow the route on the map'}</p>
              {steps[currentStep] && <p className="text-xs text-gray-500 mt-0.5">in {fmtDist(steps[currentStep].distance)}</p>}
            </div>
            <div className="text-right flex-shrink-0">
              <p className="text-xs text-gray-400">Heading</p>
              <p className="font-bold text-blue-600 text-sm">{dirLabel(bearing)}</p>
            </div>
          </div>

          {/* Stats */}
          <div className="grid grid-cols-3 gap-3 text-center">
            <div><p className="text-xs text-gray-400">Remaining</p><p className="font-bold text-gray-900 text-sm">{fmtDist(remainingDist)}</p></div>
            <div className="border-x border-gray-100"><p className="text-xs text-gray-400">ETA</p><p className="font-bold text-gray-900 text-sm">{fmtTime(remainingTime)}</p></div>
            <div><p className="text-xs text-gray-400">Safety</p><p className="font-bold text-green-600 text-sm">{route.safetyScore}%</p></div>
          </div>

          {/* Progress */}
          <div>
            <div className="flex justify-between text-xs text-gray-400 mb-1">
              <span>Step {currentStep+1}/{Math.max(steps.length,1)}</span><span>{pct}%</span>
            </div>
            <div className="w-full bg-gray-100 rounded-full h-1.5">
              <div className="bg-blue-500 h-1.5 rounded-full transition-all" style={{ width: `${pct}%` }} />
            </div>
          </div>

          {/* Controls */}
          <div className="flex gap-2">
            <Button onClick={restart} variant="outline" size="sm" className="flex-1 text-xs"><RotateCcw className="w-3 h-3 mr-1" /> Restart</Button>
            <Button onClick={() => setIsNavigating(n => !n)} size="sm" className="flex-1 text-xs bg-blue-600 hover:bg-blue-700">
              <Navigation className="w-3 h-3 mr-1" /> {isNavigating ? 'Pause' : 'Resume'}
            </Button>
          </div>
        </div>
      </div>
      <BottomNavigation />
    </div>
  );
};

export default NavigationView;
