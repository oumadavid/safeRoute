import React, { useState, useEffect, useRef } from 'react';
import { useNavigate, useLocation } from 'react-router-dom';
import {
  ArrowLeft, Navigation, MapPin, Clock, Shield,
  Compass, RotateCcw, Volume2, VolumeX, AlertCircle,
  ArrowRight, ExternalLink, CheckCircle
} from 'lucide-react';
import { Button } from '@/components/ui/button';
import BottomNavigation from '@/components/layout/BottomNavigation';

// ─────────────────────────────────────────────────────────────────────────────
// Types
// ─────────────────────────────────────────────────────────────────────────────
interface Coords { lat: number; lng: number; }
interface RouteOption {
  id: number; name: string; duration: number; distance: number;
  safetyScore: number; features: string[]; recommended: boolean;
  coordinates?: [number, number][]; steps?: any[];
}
interface NavStep {
  instruction: string; distance: number; duration: number;
  waypoint: Coords | null; bearing: number | null;
}
interface NavState {
  route: RouteOption;
  startCoords: Coords;
  destinationCoords: Coords;
  destination: string;       // ← the human-readable name e.g. "JKUAT Library"
}

// ─────────────────────────────────────────────────────────────────────────────
// Helpers
// ─────────────────────────────────────────────────────────────────────────────
const haversine = (a: Coords, b: Coords): number => {
  const R = 6371000;
  const dLat = (b.lat - a.lat) * Math.PI / 180;
  const dLng = (b.lng - a.lng) * Math.PI / 180;
  const x =
    Math.sin(dLat / 2) ** 2 +
    Math.cos(a.lat * Math.PI / 180) * Math.cos(b.lat * Math.PI / 180) *
    Math.sin(dLng / 2) ** 2;
  return R * 2 * Math.atan2(Math.sqrt(x), Math.sqrt(1 - x));
};

const getBearing = (a: Coords, b: Coords): number => {
  const dLng = (b.lng - a.lng) * Math.PI / 180;
  const la = a.lat * Math.PI / 180, lb = b.lat * Math.PI / 180;
  const y = Math.sin(dLng) * Math.cos(lb);
  const x = Math.cos(la) * Math.sin(lb) - Math.sin(la) * Math.cos(lb) * Math.cos(dLng);
  return (Math.atan2(y, x) * 180 / Math.PI + 360) % 360;
};

const DIRS = ['N', 'NE', 'E', 'SE', 'S', 'SW', 'W', 'NW'];
const dirLabel  = (b: number) => DIRS[Math.round(b / 45) % 8];
const fmtDist   = (m: number) => m >= 1000 ? `${(m / 1000).toFixed(1)} km` : `${Math.round(m)} m`;
const fmtTime   = (s: number) => { const m = Math.ceil(s / 60); return m >= 60 ? `${Math.floor(m / 60)}h ${m % 60}m` : `${m} min`; };

// ─────────────────────────────────────────────────────────────────────────────
// Map component
//
// KEY INSIGHT from debugging: Our hardcoded lat/lng values are approximate and
// may not match the exact Google Maps place. When we pass coordinates, Google
// Maps reverse-geocodes them and shows whatever business is actually at those
// coords — which may not be what the user selected.
//
// THE FIX: Pass the destination as a SEARCH QUERY (name + "Juja Kenya") so
// Google Maps finds the correct named place using its own verified database.
// This completely bypasses the coordinate accuracy problem.
// ─────────────────────────────────────────────────────────────────────────────
const MapView: React.FC<{
  userLoc: Coords;
  destName: string;
}> = ({ userLoc, destName }) => {

  // Search query: "JKUAT Library, Juja, Kenya"
  // Google Maps resolves this to the actual verified place — far more accurate
  // than our hardcoded lat/lng approximations.
  const destQuery = encodeURIComponent(`${destName}, Juja, Kenya`);
  const originStr = `${userLoc.lat},${userLoc.lng}`;

  // Google Maps walking directions — destination by NAME not coords
  const googleMapsUrl =
    `https://www.google.com/maps/dir/?api=1` +
    `&origin=${originStr}` +
    `&destination=${destQuery}` +
    `&travelmode=walking`;

  // OSM static embed — shows the area around user location
  // (OSM doesn't support place-name search in embed, so we centre on user)
  const osmUrl =
    `https://www.openstreetmap.org/export/embed.html` +
    `?bbox=${userLoc.lng - 0.015},${userLoc.lat - 0.010},${userLoc.lng + 0.015},${userLoc.lat + 0.010}` +
    `&layer=mapnik` +
    `&marker=${userLoc.lat},${userLoc.lng}`;

  return (
    <div className="relative w-full h-full bg-gray-100">
      {/* OSM shows user location while they read the directions panel */}
      <iframe
        title="Your Location"
        src={osmUrl}
        width="100%"
        height="100%"
        style={{ border: 0, display: 'block' }}
        loading="lazy"
      />

      {/* Destination label */}
      <div className="absolute top-2 left-1/2 -translate-x-1/2 z-10
                      bg-white border border-gray-200 shadow-lg rounded-full
                      px-4 py-2 flex items-center gap-2 max-w-[85%]">
        <MapPin className="w-4 h-4 text-red-500 flex-shrink-0" />
        <span className="text-sm font-semibold text-gray-800 truncate">{destName}</span>
      </div>

      {/* Full-screen Google Maps button — the reliable navigation experience */}
      <a
        href={googleMapsUrl}
        target="_blank"
        rel="noopener noreferrer"
        className="absolute bottom-4 left-1/2 -translate-x-1/2 z-10
                   bg-blue-600 hover:bg-blue-700 active:bg-blue-800
                   text-white font-semibold text-sm px-6 py-3 rounded-full
                   shadow-xl flex items-center gap-2 transition-colors
                   whitespace-nowrap"
      >
        <ExternalLink className="w-4 h-4" />
        Open Walking Directions in Google Maps
      </a>
    </div>
  );
};

// ─────────────────────────────────────────────────────────────────────────────
// Main NavigationView
// ─────────────────────────────────────────────────────────────────────────────
const NavigationView: React.FC = () => {
  const location = useLocation();
  const navigate  = useNavigate();
  const watchId   = useRef<number | null>(null);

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

  // ── State ──────────────────────────────────────────────────────────────────
  const [userLoc,       setUserLoc]       = useState<Coords>(startCoords);
  const [remainingDist, setRemainingDist] = useState(route.distance);
  const [remainingTime, setRemainingTime] = useState(route.duration);
  const [locationError, setLocationError] = useState('');
  const [currentStep,   setCurrentStep]   = useState(0);
  const [isNavigating,  setIsNavigating]  = useState(true);
  const [isMuted,       setIsMuted]       = useState(false);
  const [steps,         setSteps]         = useState<NavStep[]>([]);
  const [bearing,       setBearing]       = useState(0);
  const [nextWpt,       setNextWpt]       = useState<Coords | null>(null);
  const [arrived,       setArrived]       = useState(false);

  // ── Build steps once ───────────────────────────────────────────────────────
  useEffect(() => {
    let built: NavStep[] = [];

    if (route.steps && route.steps.length > 0) {
      built = route.steps.map((s: any, i: number) => ({
        instruction: s.instruction,
        distance: s.distance,
        duration: s.duration,
        bearing: null,
        waypoint: route.coordinates?.[i]
          ? { lat: route.coordinates![i][1], lng: route.coordinates![i][0] }
          : null,
      }));
    } else if (route.coordinates && route.coordinates.length > 1) {
      const coords = route.coordinates;
      for (let i = 0; i < coords.length - 1; i++) {
        const cur: Coords = { lat: coords[i][1],   lng: coords[i][0] };
        const nxt: Coords = { lat: coords[i+1][1], lng: coords[i+1][0] };
        const dist = haversine(cur, nxt);
        const b    = getBearing(cur, nxt);
        built.push({
          instruction: i === 0 ? `Head ${dirLabel(b)}`
            : i === coords.length - 2 ? `Continue ${dirLabel(b)} — destination ahead`
            : `Continue ${dirLabel(b)}`,
          distance: dist, duration: Math.ceil(dist / 1.4), bearing: b, waypoint: nxt,
        });
      }
    } else {
      const b = getBearing(startCoords, destinationCoords);
      const seg = Math.max(3, Math.ceil(route.distance / 400));
      for (let i = 0; i < seg; i++) {
        const p = (i + 1) / seg;
        built.push({
          instruction: i === 0 ? `Head ${dirLabel(b)}`
            : i === seg - 1 ? `Arriving at ${destination}`
            : `Continue ${dirLabel(b)}`,
          distance: route.distance / seg,
          duration: Math.ceil((route.distance / seg) / 1.4),
          bearing: b,
          waypoint: {
            lat: startCoords.lat + (destinationCoords.lat - startCoords.lat) * p,
            lng: startCoords.lng + (destinationCoords.lng - startCoords.lng) * p,
          },
        });
      }
    }

    setSteps(built);
    if (built[0]?.waypoint) setNextWpt(built[0].waypoint);
  }, []);

  // ── GPS ────────────────────────────────────────────────────────────────────
  useEffect(() => {
    if (!navigator.geolocation) {
      setLocationError('Geolocation not supported.');
      return;
    }
    watchId.current = navigator.geolocation.watchPosition(
      pos => {
        const loc: Coords = { lat: pos.coords.latitude, lng: pos.coords.longitude };
        setUserLoc(loc);
        setLocationError('');
        if (nextWpt) setBearing(getBearing(loc, nextWpt));
        const dist = haversine(loc, destinationCoords);
        setRemainingDist(dist);
        setRemainingTime(Math.ceil(dist / 1.4));
        if (dist < 20 && !arrived) {
          setArrived(true);
          setIsNavigating(false);
          speak(`You have arrived at ${destination}.`);
        }
      },
      err => {
        const m: Record<number,string> = { 1:'Location permission denied.', 2:'GPS unavailable.', 3:'Location timed out.' };
        setLocationError(m[err.code] ?? 'Location error.');
      },
      { enableHighAccuracy: true, timeout: 15000, maximumAge: 5000 }
    );
    return () => { if (watchId.current !== null) navigator.geolocation.clearWatch(watchId.current); };
  }, []);

  useEffect(() => {
    if (!nextWpt || steps.length === 0 || arrived) return;
    if (haversine(userLoc, nextWpt) < 30 && currentStep < steps.length - 1) {
      const n = currentStep + 1;
      setCurrentStep(n);
      setNextWpt(steps[n]?.waypoint ?? null);
      if (!isMuted && steps[n]) speak(steps[n].instruction);
    }
  }, [userLoc]);

  const speak = (text: string) => {
    if ('speechSynthesis' in window && !isMuted) {
      speechSynthesis.cancel();
      const u = new SpeechSynthesisUtterance(text);
      u.rate = 0.9; u.lang = 'en-US';
      speechSynthesis.speak(u);
    }
  };

  const restart = () => {
    setCurrentStep(0); setIsNavigating(true); setArrived(false);
    setUserLoc(startCoords); setRemainingDist(route.distance); setRemainingTime(route.duration);
    if (steps[0]) { setNextWpt(steps[0].waypoint ?? null); speak(steps[0].instruction); }
  };

  const pct = steps.length > 0 ? Math.round(((currentStep + 1) / steps.length) * 100) : 0;

  // ── Render ─────────────────────────────────────────────────────────────────
  return (
    <div className="min-h-screen flex flex-col bg-gray-50">

      {/* Header */}
      <div className="bg-white border-b shadow-sm px-4 py-3 flex items-center justify-between flex-shrink-0">
        <button onClick={() => navigate(-1)} className="flex items-center text-gray-600 hover:text-gray-800 gap-1">
          <ArrowLeft className="w-5 h-5" /> Exit
        </button>
        <div className="text-center flex-1 min-w-0 mx-3">
          <p className="font-bold text-gray-900 text-sm leading-tight truncate">→ {destination}</p>
          <p className="text-xs text-gray-500">{fmtDist(remainingDist)} · {fmtTime(remainingTime)}</p>
        </div>
        <button
          onClick={() => { setIsMuted(m => !m); speechSynthesis.cancel(); }}
          className="p-2 rounded-lg border border-gray-200 hover:bg-gray-50"
        >
          {isMuted ? <VolumeX className="w-4 h-4 text-gray-600" /> : <Volume2 className="w-4 h-4 text-gray-600" />}
        </button>
      </div>

      {/* Map */}
      <div className="relative flex-1 min-h-0" style={{ minHeight: '40vh' }}>
        <MapView userLoc={userLoc} destName={destination} />

        {locationError && (
          <div className="absolute top-12 left-2 right-2 z-20 bg-red-100 border border-red-300
                          text-red-700 px-3 py-2 rounded-lg flex items-center gap-2 text-sm shadow">
            <AlertCircle className="w-4 h-4 flex-shrink-0" /> {locationError}
          </div>
        )}

        {arrived && (
          <div className="absolute inset-0 z-30 flex items-center justify-center bg-black/50">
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
              <p className="font-bold text-gray-900 text-sm">
                {steps[currentStep]?.instruction ?? 'Follow the route on the map'}
              </p>
              {steps[currentStep] && (
                <p className="text-xs text-gray-500 mt-0.5">in {fmtDist(steps[currentStep].distance)}</p>
              )}
            </div>
            <div className="text-right flex-shrink-0">
              <p className="text-xs text-gray-400">Heading</p>
              <p className="font-bold text-blue-600 text-sm">{dirLabel(bearing)}</p>
            </div>
          </div>

          {/* Stats */}
          <div className="grid grid-cols-3 gap-3 text-center">
            <div>
              <p className="text-xs text-gray-400">Remaining</p>
              <p className="font-bold text-gray-900 text-sm">{fmtDist(remainingDist)}</p>
            </div>
            <div className="border-x border-gray-100">
              <p className="text-xs text-gray-400">ETA</p>
              <p className="font-bold text-gray-900 text-sm">{fmtTime(remainingTime)}</p>
            </div>
            <div>
              <p className="text-xs text-gray-400">Safety</p>
              <p className="font-bold text-green-600 text-sm">{route.safetyScore}%</p>
            </div>
          </div>

          {/* Progress */}
          <div>
            <div className="flex justify-between text-xs text-gray-400 mb-1">
              <span>Step {currentStep + 1}/{Math.max(steps.length, 1)}</span>
              <span>{pct}%</span>
            </div>
            <div className="w-full bg-gray-100 rounded-full h-1.5">
              <div className="bg-blue-500 h-1.5 rounded-full transition-all" style={{ width: `${pct}%` }} />
            </div>
          </div>

          {/* Controls */}
          <div className="flex gap-2">
            <Button onClick={restart} variant="outline" size="sm" className="flex-1 text-xs">
              <RotateCcw className="w-3 h-3 mr-1" /> Restart
            </Button>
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