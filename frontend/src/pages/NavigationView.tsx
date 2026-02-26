import React, { useState, useEffect, useRef } from 'react';
import { useNavigate, useLocation } from 'react-router-dom';
import {
  ArrowLeft, Navigation, MapPin, Clock, Shield,
  Compass, RotateCcw, Volume2, VolumeX, AlertCircle, ArrowRight
} from 'lucide-react';
import { Button } from '@/components/ui/button';
import BottomNavigation from '@/components/layout/BottomNavigation';
import L from 'leaflet';
import 'leaflet/dist/leaflet.css';

// ── Inline types (no external import needed) ──────────────────────────────────
interface Location { lat: number; lng: number; }
interface RouteOption {
  id: number; name: string; duration: number; distance: number;
  safetyScore: number; features: string[]; recommended: boolean;
  coordinates?: [number, number][]; steps?: any[];
}
interface NavigationStep {
  instruction: string; distance: number; duration: number;
  waypoint: Location | null; bearing: number | null;
}
interface NavigationState {
  route: RouteOption; startCoords: Location;
  destinationCoords: Location; destination: string;
}

// Fix Leaflet default icon
delete (L.Icon.Default.prototype as any)._getIconUrl;
L.Icon.Default.mergeOptions({
  iconRetinaUrl: 'https://cdnjs.cloudflare.com/ajax/libs/leaflet/1.7.1/images/marker-icon-2x.png',
  iconUrl:       'https://cdnjs.cloudflare.com/ajax/libs/leaflet/1.7.1/images/marker-icon.png',
  shadowUrl:     'https://cdnjs.cloudflare.com/ajax/libs/leaflet/1.7.1/images/marker-shadow.png',
});

const DEV = process.env.NODE_ENV !== 'production';

const NavigationView: React.FC = () => {
  const location  = useLocation();
  const navigate  = useNavigate();
  const mapRef    = useRef<HTMLDivElement>(null);
  const mapObj    = useRef<L.Map | null>(null);
  const userMkr   = useRef<L.Marker | null>(null);
  const watchId   = useRef<number | null>(null);
  const initialised = useRef(false);

  // ── Guard ─────────────────────────────────────────────────────────────────
  const navState = location.state as NavigationState | undefined;
  if (!navState) {
    return (
      <div className="p-6 text-center text-red-600">
        Navigation data missing — please go back and select a route.
        <Button className="mt-4 block mx-auto" onClick={() => navigate(-1)}>Go Back</Button>
      </div>
    );
  }

  // Destructure once — these are constants for the lifetime of this component
  const { route, startCoords, destinationCoords, destination } = navState;

  // ── Validate coords before using them ─────────────────────────────────────
  const startValid = startCoords &&
    typeof startCoords.lat === 'number' && typeof startCoords.lng === 'number' &&
    !isNaN(startCoords.lat) && !isNaN(startCoords.lng);

  const destValid = destinationCoords &&
    typeof destinationCoords.lat === 'number' && typeof destinationCoords.lng === 'number' &&
    !isNaN(destinationCoords.lat) && !isNaN(destinationCoords.lng);

  if (!startValid || !destValid) {
    console.error('❌ Invalid coordinates received:', { startCoords, destinationCoords });
    return (
      <div className="p-6 text-center text-red-600">
        <p className="font-bold mb-2">Invalid location coordinates.</p>
        <p className="text-sm mb-4 text-gray-600">
          start: {JSON.stringify(startCoords)}<br/>
          dest: {JSON.stringify(destinationCoords)}
        </p>
        <Button onClick={() => navigate(-1)}>Go Back</Button>
      </div>
    );
  }

  // ── State ─────────────────────────────────────────────────────────────────
  const [currentStep,    setCurrentStep]    = useState(0);
  const [isNavigating,   setIsNavigating]   = useState(true);
  const [isMuted,        setIsMuted]        = useState(false);
  const [userLocation,   setUserLocation]   = useState<Location>(startCoords);
  const [remainingDist,  setRemainingDist]  = useState(route.distance);
  const [remainingTime,  setRemainingTime]  = useState(route.duration);
  const [locationError,  setLocationError]  = useState('');
  const [steps,          setSteps]          = useState<NavigationStep[]>([]);
  const [bearing,        setBearing]        = useState(0);
  const [nextWaypoint,   setNextWaypoint]   = useState<Location | null>(null);

  // ── Helpers ───────────────────────────────────────────────────────────────
  const haversine = (a: Location, b: Location): number => {
    const R = 6371000;
    const dLat = (b.lat - a.lat) * Math.PI / 180;
    const dLng = (b.lng - a.lng) * Math.PI / 180;
    const x =
      Math.sin(dLat / 2) ** 2 +
      Math.cos(a.lat * Math.PI / 180) * Math.cos(b.lat * Math.PI / 180) *
      Math.sin(dLng / 2) ** 2;
    return R * 2 * Math.atan2(Math.sqrt(x), Math.sqrt(1 - x));
  };

  const getBearing = (a: Location, b: Location): number => {
    const dLng = (b.lng - a.lng) * Math.PI / 180;
    const la = a.lat * Math.PI / 180, lb = b.lat * Math.PI / 180;
    const y = Math.sin(dLng) * Math.cos(lb);
    const x = Math.cos(la) * Math.sin(lb) - Math.sin(la) * Math.cos(lb) * Math.cos(dLng);
    return (Math.atan2(y, x) * 180 / Math.PI + 360) % 360;
  };

  const directionLabel = (b: number) =>
    ['N', 'NE', 'E', 'SE', 'S', 'SW', 'W', 'NW'][Math.round(b / 45) % 8];

  const fmtDist = (m: number) =>
    m >= 1000 ? `${(m / 1000).toFixed(1)} km` : `${Math.round(m)} m`;

  const fmtTime = (s: number) => {
    const m = Math.ceil(s / 60);
    return m >= 60 ? `${Math.floor(m / 60)}h ${m % 60}m` : `${m} min`;
  };

  // ── Build steps once ──────────────────────────────────────────────────────
  useEffect(() => {
    let built: NavigationStep[] = [];

    if (route.steps && route.steps.length > 0) {
      // Real OSRM turn-by-turn
      built = route.steps.map((s: any, i: number) => ({
        instruction: s.instruction,
        distance:    s.distance,
        duration:    s.duration,
        bearing:     null,
        waypoint: route.coordinates?.[i]
          ? { lat: route.coordinates[i][1], lng: route.coordinates[i][0] }
          : null,
      }));
    } else if (route.coordinates && route.coordinates.length > 0) {
      // Generate from OSRM geometry ([lng,lat] -> {lat,lng})
      const coords = route.coordinates;
      for (let i = 0; i < coords.length - 1; i++) {
        const cur:  Location = { lat: coords[i][1],     lng: coords[i][0] };
        const nxt:  Location = { lat: coords[i + 1][1], lng: coords[i + 1][0] };
        const dist = haversine(cur, nxt);
        const b    = getBearing(cur, nxt);
        const dir  = directionLabel(b);
        let instr  = `Continue ${dir}`;
        if (i === 0) instr = `Head ${dir}`;
        if (i === coords.length - 2) instr = `Continue ${dir} to destination`;
        built.push({ instruction: instr, distance: dist, duration: Math.ceil(dist / 1.4), bearing: b, waypoint: nxt });
      }
    } else {
      // Straight-line fallback
      const b   = getBearing(startCoords, destinationCoords);
      const dir = directionLabel(b);
      const seg = Math.max(3, Math.ceil(route.distance / 500));
      for (let i = 0; i < seg; i++) {
        const p = (i + 1) / seg;
        built.push({
          instruction: i === 0 ? `Head ${dir} towards ${destination}`
            : i === seg - 1 ? `You are arriving at ${destination}`
            : `Continue ${dir}`,
          distance: route.distance / seg,
          duration: Math.ceil((route.distance / seg) / 1.4),
          bearing:  b,
          waypoint: {
            lat: startCoords.lat + (destinationCoords.lat - startCoords.lat) * p,
            lng: startCoords.lng + (destinationCoords.lng - startCoords.lng) * p,
          },
        });
      }
    }

    setSteps(built);
    if (built[0]?.waypoint) setNextWaypoint(built[0].waypoint);
    console.log(`✅ Navigation steps: ${built.length}`);
  }, []);

  // ── Map — initialise exactly once, 150ms after mount ──────────────────────
  useEffect(() => {
    const t = setTimeout(() => {
      if (initialised.current || !mapRef.current) return;
      initialised.current = true;

      // Log exactly what we're working with so we can see in DevTools
      console.log('🗺️  initializeMap()');
      console.log('   destination     :', destination);
      console.log('   destinationCoords:', destinationCoords);
      console.log('   startCoords      :', startCoords);
      console.log('   route.coordinates:', route.coordinates?.length ?? 0, 'points');

      const map = L.map(mapRef.current!, {
        zoomControl: true,
        attributionControl: true,
      }).setView([startCoords.lat, startCoords.lng], 16);

      mapObj.current = map;

      L.tileLayer('https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png', {
        attribution: '© OpenStreetMap contributors',
        maxZoom: 19,
      }).addTo(map);

      // ── User marker (blue) ──
      const userIcon = L.divIcon({
        html: `<div style="
          width:24px;height:24px;
          background:#3b82f6;
          border:3px solid white;
          border-radius:50%;
          box-shadow:0 2px 6px rgba(0,0,0,0.4);
        "></div>`,
        className: '',
        iconSize:   [24, 24],
        iconAnchor: [12, 12],
      });
      userMkr.current = L.marker([startCoords.lat, startCoords.lng], { icon: userIcon, zIndexOffset: 1000 }).addTo(map);

      // ── Destination marker (red pin) ──
      // Uses destinationCoords directly from navigation state — not OSRM snapped coords
      const destIcon = L.divIcon({
        html: `<div style="
          width:28px;height:28px;
          background:#ef4444;
          border:3px solid white;
          border-radius:50% 50% 50% 0;
          transform:rotate(-45deg);
          box-shadow:0 2px 6px rgba(0,0,0,0.4);
        "></div>`,
        className: '',
        iconSize:   [28, 28],
        iconAnchor: [14, 28],
      });

      console.log('📍 Placing destination marker at:', destinationCoords.lat, destinationCoords.lng, `(${destination})`);

      L.marker([destinationCoords.lat, destinationCoords.lng], { icon: destIcon })
        .addTo(map)
        .bindPopup(`<strong>${destination}</strong><br/>Destination`)
        .openPopup();

      // ── Route polyline ──
      // OSRM returns [lng, lat] — Leaflet needs [lat, lng]
      let polylinePoints: L.LatLngExpression[];

      if (route.coordinates && route.coordinates.length >= 2) {
        polylinePoints = route.coordinates.map(
          (c: [number, number]) => [c[1], c[0]] as L.LatLngExpression
        );
        console.log('🛣️  Route polyline:', polylinePoints.length, 'points');
        console.log('   polyline[0]  (lat,lng):', polylinePoints[0]);
        console.log('   polyline[-1] (lat,lng):', polylinePoints[polylinePoints.length - 1]);
      } else {
        // Straight line when no coordinates available
        polylinePoints = [
          [startCoords.lat, startCoords.lng],
          [destinationCoords.lat, destinationCoords.lng],
        ];
        console.log('⚠️  No route coordinates — drawing straight line');
      }

      L.polyline(polylinePoints, { color: '#3b82f6', weight: 5, opacity: 0.8 }).addTo(map);

      // ── Fit bounds to include both markers AND the full route ──
      // This is the key fix: bounds must cover both the exact destination
      // marker AND the route polyline (which may be OSRM-snapped slightly away)
      const boundsPoints: L.LatLngExpression[] = [
        [startCoords.lat,       startCoords.lng],
        [destinationCoords.lat, destinationCoords.lng],
        ...polylinePoints,
      ];
      map.fitBounds(L.latLngBounds(boundsPoints), { padding: [60, 60], maxZoom: 17 });

    }, 150);

    return () => {
      clearTimeout(t);
      if (watchId.current !== null) {
        navigator.geolocation.clearWatch(watchId.current);
        watchId.current = null;
      }
      if (mapObj.current) {
        mapObj.current.remove();
        mapObj.current = null;
        initialised.current = false;
      }
    };
  }, []);

  // ── GPS tracking — starts once ────────────────────────────────────────────
  useEffect(() => {
    if (!navigator.geolocation) {
      setLocationError('Geolocation not supported by this browser.');
      return;
    }

    const t = setTimeout(() => {
      watchId.current = navigator.geolocation.watchPosition(
        (pos) => {
          const loc: Location = { lat: pos.coords.latitude, lng: pos.coords.longitude };
          setUserLocation(loc);
          setLocationError('');
          userMkr.current?.setLatLng([loc.lat, loc.lng]);
          if (nextWaypoint) setBearing(getBearing(loc, nextWaypoint));
          setRemainingDist(haversine(loc, destinationCoords));
          setRemainingTime(Math.ceil(haversine(loc, destinationCoords) / 1.4));
        },
        (err) => {
          const m: Record<number, string> = {
            1: 'Location access denied. Enable permissions.',
            2: 'Location unavailable. Check GPS.',
            3: 'Location timed out. Retrying...',
          };
          setLocationError(m[err.code] ?? 'Location error.');
        },
        { enableHighAccuracy: true, timeout: 10000, maximumAge: 0 }
      );
    }, 250);

    return () => {
      clearTimeout(t);
      if (watchId.current !== null) {
        navigator.geolocation.clearWatch(watchId.current);
        watchId.current = null;
      }
    };
  }, []);

  // ── Proximity check on location change ───────────────────────────────────
  useEffect(() => {
    if (!nextWaypoint || steps.length === 0) return;
    if (haversine(userLocation, nextWaypoint) < 30 && currentStep < steps.length - 1) {
      const n = currentStep + 1;
      setCurrentStep(n);
      setNextWaypoint(steps[n]?.waypoint ?? null);
      if (!isMuted && steps[n]) speak(steps[n].instruction);
    }
    if (haversine(userLocation, destinationCoords) < 20) {
      setIsNavigating(false);
      speak(`You have arrived at ${destination}.`);
    }
  }, [userLocation]);

  const speak = (text: string) => {
    if ('speechSynthesis' in window && !isMuted) {
      speechSynthesis.cancel();
      const u = new SpeechSynthesisUtterance(text);
      u.rate = 0.9; u.lang = 'en-US';
      speechSynthesis.speak(u);
    }
  };

  const restart = () => {
    setCurrentStep(0); setIsNavigating(true);
    setUserLocation(startCoords); setRemainingDist(route.distance); setRemainingTime(route.duration);
    if (steps[0]) { setNextWaypoint(steps[0].waypoint ?? null); speak(steps[0].instruction); }
  };

  const pct = steps.length > 0 ? ((currentStep + 1) / steps.length) * 100 : 0;

  // ── Render ────────────────────────────────────────────────────────────────
  return (
    <div className="min-h-screen flex flex-col bg-gray-50">

      {/* Header */}
      <div className="bg-white shadow px-4 py-3 border-b z-10 flex-shrink-0">
        <div className="flex justify-between items-center">
          <button onClick={() => navigate(-1)} className="flex items-center text-gray-600 hover:text-gray-800">
            <ArrowLeft className="w-5 h-5 mr-1" /> Exit
          </button>
          <div className="text-center flex-1 min-w-0 mx-2">
            <h1 className="font-bold text-gray-800 text-sm">Navigation</h1>
            <p className="text-xs text-gray-500 truncate">→ {destination}</p>
          </div>
          <Button size="sm" variant="outline" onClick={() => { setIsMuted(m => !m); speechSynthesis.cancel(); }}>
            {isMuted ? <VolumeX className="w-4 h-4" /> : <Volume2 className="w-4 h-4" />}
          </Button>
        </div>
      </div>

      {/* Map */}
      <div className="relative flex-1 min-h-0">
        {/* The map div must have an explicit height */}
        <div ref={mapRef} style={{ height: '100%', minHeight: '400px', width: '100%' }} />

        {/* Location error */}
        {locationError && (
          <div className="absolute top-2 left-2 right-2 bg-red-100 border border-red-400 text-red-700 px-3 py-2 rounded z-[1000] text-sm flex items-center">
            <AlertCircle className="w-4 h-4 mr-2 flex-shrink-0" />
            {locationError}
          </div>
        )}

        {/* Destination confirmation pill — always visible so user can see where they're going */}
        <div className="absolute top-2 left-1/2 -translate-x-1/2 z-[1000] bg-white border border-gray-200 shadow-lg rounded-full px-3 py-1.5 flex items-center gap-2 max-w-[80%]">
          <MapPin className="w-4 h-4 text-red-500 flex-shrink-0" />
          <span className="text-sm font-semibold text-gray-800 truncate">{destination}</span>
        </div>

        {/* Bearing indicator */}
        <div className="absolute bottom-72 left-1/2 -translate-x-1/2 z-[1000] bg-blue-600 text-white px-5 py-2.5 rounded-full shadow-lg flex items-center gap-2">
          <ArrowRight className="w-5 h-5" style={{ transform: `rotate(${bearing}deg)` }} />
          <span className="font-bold">{directionLabel(bearing)}</span>
        </div>

        {/* DEV: Coordinate debug overlay */}
        {DEV && (
          <div className="absolute top-12 left-2 z-[1000] bg-black bg-opacity-70 text-white text-xs p-2 rounded font-mono max-w-[250px]">
            <div>dest: {destinationCoords.lat.toFixed(5)}, {destinationCoords.lng.toFixed(5)}</div>
            <div>user: {userLocation.lat.toFixed(5)}, {userLocation.lng.toFixed(5)}</div>
            <div>dist: {fmtDist(remainingDist)}</div>
          </div>
        )}

        {/* Info panel */}
        <div className="absolute bottom-0 left-0 right-0 z-[1000] bg-white rounded-t-xl shadow-2xl max-h-72 overflow-y-auto">
          <div className="p-4">

            {/* Current instruction */}
            <div className="mb-3 pb-3 border-b border-gray-100">
              <div className="flex items-start gap-2">
                <Compass className="w-5 h-5 text-blue-600 mt-0.5 flex-shrink-0" />
                <div>
                  <p className="text-xs text-gray-500 mb-0.5">Next:</p>
                  <p className="font-bold text-gray-900 text-sm">
                    {steps[currentStep]?.instruction ?? 'Calculating...'}
                  </p>
                  {steps[currentStep] && (
                    <p className="text-xs text-gray-500 mt-0.5">{fmtDist(steps[currentStep].distance)} ahead</p>
                  )}
                </div>
              </div>
            </div>

            {/* Stats row */}
            <div className="grid grid-cols-2 gap-3 mb-3">
              <div className="flex items-center gap-2">
                <MapPin className="w-4 h-4 text-gray-400" />
                <div>
                  <p className="text-xs text-gray-500">Remaining</p>
                  <p className="font-semibold text-sm text-gray-900">{fmtDist(remainingDist)}</p>
                </div>
              </div>
              <div className="flex items-center gap-2">
                <Clock className="w-4 h-4 text-gray-400" />
                <div>
                  <p className="text-xs text-gray-500">ETA</p>
                  <p className="font-semibold text-sm text-gray-900">{fmtTime(remainingTime)}</p>
                </div>
              </div>
            </div>

            {/* Safety + progress */}
            <div className="flex items-center justify-between bg-blue-50 rounded px-3 py-1.5 mb-3">
              <div className="flex items-center gap-1.5">
                <Shield className="w-4 h-4 text-blue-600" />
                <span className="text-xs text-blue-800 font-medium">Safety {route.safetyScore}%</span>
              </div>
              {route.recommended && (
                <span className="text-xs bg-green-100 text-green-700 px-2 py-0.5 rounded-full font-medium">
                  Recommended
                </span>
              )}
            </div>

            {/* Progress bar */}
            <div className="mb-3">
              <div className="flex justify-between text-xs text-gray-400 mb-1">
                <span>Step {currentStep + 1}/{steps.length}</span>
                <span>{Math.round(pct)}%</span>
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
              <Button onClick={() => setIsNavigating(n => !n)} size="sm" className="flex-1 text-xs">
                <Navigation className="w-3 h-3 mr-1" />
                {isNavigating ? 'Pause' : 'Resume'}
              </Button>
            </div>

          </div>
        </div>
      </div>

      <BottomNavigation />
    </div>
  );
};

export default NavigationView;