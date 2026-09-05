import React, { useState, useEffect, useRef } from 'react';
import { useNavigate } from 'react-router-dom';
import axios from '@/lib/api';
import {
  ArrowLeft,
  Navigation,
  MapPin,
  Clock,
  Shield,
  AlertTriangle,
  Route,
  Star,
  LocateFixed,
  Loader2,
  ChevronRight,
  Navigation2,
  History,
  Trash2,
} from 'lucide-react';
import PageHeader from '@/components/layout/PageHeader';

// ── Types ─────────────────────────────────────────────────────────────────────

interface Location { lat: number; lng: number }

interface RouteOption {
  id: number;
  name: string;
  duration: number;
  distance: number;
  safetyScore: number;
  incidentCount?: number;
  features: string[];
  recommended: boolean;
  isFallback?: boolean;
  coordinates?: [number, number][];
  steps?: unknown[];
}

type RoutePriority = 'safest' | 'fastest' | 'balanced';

interface LocationSuggestion {
  name: string;
  lat: number;
  lng: number;
  type: string;
  description?: string;
  isVerified?: boolean;
}

interface CurrentLocationResult { coords: Location; accuracy: number }

interface RouteHistoryItem {
  _id: string;
  destinationName: string;
  endLocation: { type: string; coordinates: [number, number] }; // GeoJSON [lng, lat]
  distance: number;
  estimatedTime: number;
  safetyScore: number;
  createdAt: string;
}

type JujaDebugRow = {
  name: string; exists: boolean; lat: number | null; lng: number | null;
  withinBounds: boolean | null; distanceFromJKUATm: number | null; source?: string;
};

declare global {
  interface Window {
    __testJujaLocations?: () => JujaDebugRow[];
    __debugJujaLocation?: (query: string) => JujaDebugRow | null;
  }
}

// ── Constants ──────────────────────────────────────────────────────────────────

const JUJA_BOUNDS = { north: -1.085, south: -1.13, east: 37.040, west: 36.960 };

// ── Pure helpers ───────────────────────────────────────────────────────────────

const isWithinJujaBounds = (coords: Location, padding = 0): boolean => (
  coords.lat <= JUJA_BOUNDS.north + padding &&
  coords.lat >= JUJA_BOUNDS.south - padding &&
  coords.lng <= JUJA_BOUNDS.east + padding &&
  coords.lng >= JUJA_BOUNDS.west - padding
);

const normalizePlaceName = (value: string) =>
  value.toLowerCase().trim().replace(/[^a-z0-9]+/g, ' ').replace(/\s+/g, ' ');

const haversineMeters = (a: Location, b: Location) => {
  const R = 6371000;
  const toRad = (deg: number) => (deg * Math.PI) / 180;
  const dLat = toRad(b.lat - a.lat);
  const dLng = toRad(b.lng - a.lng);
  const lat1 = toRad(a.lat), lat2 = toRad(b.lat);
  const sinLat = Math.sin(dLat / 2), sinLng = Math.sin(dLng / 2);
  const c = 2 * Math.atan2(
    Math.sqrt(sinLat * sinLat + Math.cos(lat1) * Math.cos(lat2) * sinLng * sinLng),
    Math.sqrt(1 - (sinLat * sinLat + Math.cos(lat1) * Math.cos(lat2) * sinLng * sinLng))
  );
  return R * c;
};

const assertWithinJujaBounds = (coords: Location, label: string, padding = 0.0015) => {
  const allowed = isWithinJujaBounds(coords, padding);
  console.debug(`[RoutePlanner] ${label} bounds check`, { coords, allowed, padding, osrm: [coords.lng, coords.lat] });
  return allowed;
};

const formatDuration = (seconds: number) => `${Math.ceil(seconds / 60)} min`;

const formatDistance = (meters: number) =>
  meters >= 1000 ? `${(meters / 1000).toFixed(1)} km` : `${Math.round(meters)} m`;

const formatAccuracy = (meters: number) =>
  meters >= 1000 ? `${(meters / 1000).toFixed(1)} km` : `${Math.round(meters)} m`;

const safetyColor = (score: number) =>
  score >= 90 ? { bar: 'bg-green-500', text: 'text-green-700', badge: 'bg-green-100 text-green-700' }
  : score >= 80 ? { bar: 'bg-amber-400', text: 'text-amber-700', badge: 'bg-amber-100 text-amber-700' }
  : { bar: 'bg-orange-500', text: 'text-orange-700', badge: 'bg-orange-100 text-orange-700' };

// ── Safety preference config ───────────────────────────────────────────────────

const PRIORITY_OPTIONS: { value: RoutePriority; label: string; hint: string }[] = [
  { value: 'safest', label: 'Safest', hint: 'Fewest recent incidents' },
  { value: 'balanced', label: 'Balanced', hint: 'Safety and time' },
  { value: 'fastest', label: 'Fastest', hint: 'Shortest walk' },
];

// ── Component ─────────────────────────────────────────────────────────────────

const RoutePlanner = () => {
  const [startLocation, setStartLocation]                 = useState('Getting your location...');
  const [startCoords, setStartCoords]                     = useState<Location | null>(null);
  const [destination, setDestination]                     = useState('');
  const [destinationCoords, setDestinationCoords]         = useState<Location | null>(null);
  const [showRoutes, setShowRoutes]                       = useState(false);
  const [isLoading, setIsLoading]                         = useState(false);
  const [isGettingLocation, setIsGettingLocation]         = useState(true);
  const [locationError, setLocationError]                 = useState<string>('');
  const [currentLocationAccuracy, setCurrentLocationAccuracy] = useState<number | null>(null);
  const [routes, setRoutes]                               = useState<RouteOption[]>([]);
  const [locationSuggestions, setLocationSuggestions]     = useState<LocationSuggestion[]>([]);
  const [showSuggestions, setShowSuggestions]             = useState(false);
  const [safeMode, setSafeMode] = useState(false);
  const [routePriority, setRoutePriority] = useState<RoutePriority>('safest');
  const [saveHistory, setSaveHistory]                     = useState(true);
  const [routeHistory, setRouteHistory]                   = useState<RouteHistoryItem[]>([]);

  const navigate         = useNavigate();
  const searchTimeoutRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const destInputRef     = useRef<HTMLInputElement>(null);
  const selectedDestRef  = useRef<string | null>(null);
  const gpsAtRef         = useRef(0);

  const GPS_FRESH_MS = 25000;
  const GPS_FRESH_ACCURACY = 60;

  // ── Load nearby locations when GPS resolves ──────────────────────────────
  useEffect(() => {
    if (!startCoords) return;
    axios.get('/locations/search', { params: { lat: startCoords.lat, lng: startCoords.lng, limit: 10 } })
      .then(r => {
        const locs: LocationSuggestion[] = r.data.locations || [];
        setLocationSuggestions(locs);
        const nearest = locs[0];
        if (nearest && haversineMeters(startCoords, { lat: nearest.lat, lng: nearest.lng }) <= 80) {
          setStartLocation(nearest.name);
        }
      })
      .catch(() => {});
  }, [startCoords]);

  // ── Load route history on mount ──────────────────────────────────────────
  const loadHistory = () => {
    axios.get('/routes', { params: { limit: 10 } })
      .then(r => {
        const items: RouteHistoryItem[] = (r.data.routes || []).filter(
          (rt: RouteHistoryItem) => rt.destinationName
        );
        setRouteHistory(items);
      })
      .catch(() => {});
  };

  useEffect(() => { loadHistory(); }, []);

  useEffect(() => {
    Promise.all([
      axios.get('/user/settings').catch(() => ({ data: {} })),
      axios.get('/user/preferences').catch(() => ({ data: {} })),
    ]).then(([settingsRes, prefRes]) => {
      const locked = !!prefRes.data?.safeMode;
      setSafeMode(locked);
      if (locked) {
        setRoutePriority('safest');
      } else if (['safest', 'fastest', 'balanced'].includes(settingsRes.data?.routePriority)) {
        setRoutePriority(settingsRes.data.routePriority);
      }
      if (typeof settingsRes.data?.saveRouteHistory === 'boolean') {
        setSaveHistory(settingsRes.data.saveRouteHistory);
      }
    });
  }, []);

  const handleDeleteHistoryItem = async (id: string) => {
    try {
      await axios.delete(`/routes/${id}`);
      setRouteHistory(prev => prev.filter(r => r._id !== id));
    } catch { /* silent */ }
  };

  const handleClearHistory = async () => {
    try {
      await axios.delete('/routes/all');
      setRouteHistory([]);
    } catch { /* silent */ }
  };

  useEffect(() => {
    return () => { if (searchTimeoutRef.current) clearTimeout(searchTimeoutRef.current); };
  }, []);

  const getCurrentLocation = (): Promise<CurrentLocationResult> =>
    new Promise((resolve, reject) => {
      if (!navigator.geolocation) { reject(new Error('Geolocation not supported')); return; }
      if (navigator.permissions) {
        navigator.permissions.query({ name: 'geolocation' as PermissionName }).then(r => {
          if (r.state === 'denied') reject({ code: 1, message: 'Location permission denied' });
        });
      }
      navigator.geolocation.getCurrentPosition(
        pos => resolve({ coords: { lat: pos.coords.latitude, lng: pos.coords.longitude }, accuracy: pos.coords.accuracy }),
        err => reject(err),
        { enableHighAccuracy: true, timeout: 15000, maximumAge: 20000 }
      );
    });

  const resolveStartLocation = async (): Promise<CurrentLocationResult> => {
    if (
      startCoords &&
      currentLocationAccuracy !== null &&
      currentLocationAccuracy <= GPS_FRESH_ACCURACY &&
      Date.now() - gpsAtRef.current < GPS_FRESH_MS
    ) {
      return { coords: startCoords, accuracy: currentLocationAccuracy };
    }
    return getCurrentLocation();
  };

  const requestCurrentLocation = () => {
    setIsGettingLocation(true);
    setLocationError('');
    setStartLocation('Getting your location...');
    getCurrentLocation()
      .then(({ coords, accuracy }) => {
        if (assertWithinJujaBounds(coords, 'current location', 0.0025)) {
          gpsAtRef.current = Date.now();
          setStartCoords(coords);
          setCurrentLocationAccuracy(accuracy);
          setStartLocation('Current location');
        } else {
          setLocationError('You are outside Juja area.');
          setStartLocation('Outside Juja Area');
          alert('You appear to be outside Juja area. This app is designed for Juja only.');
        }
        setIsGettingLocation(false);
      })
      .catch(error => {
        setLocationError(error.message || 'Unable to get your location');
        setStartLocation('Location unavailable');
        setIsGettingLocation(false);
        if (error.code === 1) alert('Location access denied. Enable location permissions to use navigation.');
        else if (error.code === 2) alert('Location unavailable. Check your GPS/network connection.');
        else if (error.code === 3) alert('Location request timed out. Please try again.');
      });
  };

  useEffect(() => { requestCurrentLocation(); }, []);

  // ── Destination search ───────────────────────────────────────────────────
  const handleDestinationChange = (value: string) => {
    setDestination(value);
    if (selectedDestRef.current && value === selectedDestRef.current) {
      // Keep the selected pin if the user hasn't edited the chosen name.
    } else {
      setDestinationCoords(null);
      selectedDestRef.current = null;
    }
    if (searchTimeoutRef.current) clearTimeout(searchTimeoutRef.current);
    if (value.trim().length >= 2) {
      setShowSuggestions(true);
      searchTimeoutRef.current = setTimeout(async () => {
        try {
          const params: Record<string, string> = { q: value.trim(), limit: '10' };
          if (startCoords) { params.lat = String(startCoords.lat); params.lng = String(startCoords.lng); }
          const r = await axios.get('/locations/search', { params });
          setLocationSuggestions(r.data.locations || []);
        } catch { setLocationSuggestions([]); }
      }, 300);
    } else {
      setLocationSuggestions([]);
      setShowSuggestions(false);
    }
  };

  const handleSelectSuggestion = (suggestion: LocationSuggestion) => {
    selectedDestRef.current = suggestion.name;
    setDestination(suggestion.name);
    setDestinationCoords({ lat: suggestion.lat, lng: suggestion.lng });
    setShowSuggestions(false);
  };

  const geocodeLocation = async (locationName: string): Promise<Location> => {
    try {
      const r = await axios.get('/locations/search', { params: { q: locationName, limit: '10' } });
      const locs: LocationSuggestion[] = r.data.locations || [];
      const exact = locs.find(
        (loc) => loc.name.trim().toLowerCase() === locationName.trim().toLowerCase()
      );
      if (exact) return { lat: exact.lat, lng: exact.lng };
    } catch { /* fall through */ }
    throw new Error('Please select a destination from the suggestions so the map pin matches that place.');
  };

  const handlePlanRoute = async () => {
    if (!destination.trim()) { alert('Please enter a destination'); return; }
    if (!startCoords) { alert('Unable to get your location. Try refreshing.'); return; }
    if (!assertWithinJujaBounds(startCoords, 'stored start location', 0.0025)) {
      alert('Your location is outside Juja area.'); return;
    }
    setIsLoading(true);
    try {
      const { coords: freshLocation, accuracy } = await resolveStartLocation();
      if (!assertWithinJujaBounds(freshLocation, 'fresh location', 0.0025)) throw new Error('Your location is outside Juja area');
      gpsAtRef.current = Date.now();
      setStartCoords(freshLocation);
      setCurrentLocationAccuracy(accuracy);
      let destCoords = destinationCoords;
      if (!destCoords) { destCoords = await geocodeLocation(destination); setDestinationCoords(destCoords); }
      if (!assertWithinJujaBounds(destCoords, 'destination', 0.003)) throw new Error('Destination is outside Juja area');
      const response = await axios.post('/routes/calculate', {
        startCoords: freshLocation, endCoords: destCoords, preferences: { routePriority: safeMode ? 'safest' : routePriority },
      });
      setRoutes(response.data.routes);
      setShowRoutes(true);
    } catch (error: unknown) {
      alert((error as Error).message || 'Failed to plan route. Please try again.');
    } finally {
      setIsLoading(false);
    }
  };

  // ── Select route → navigate ──────────────────────────────────────────────
  const handleSelectRoute = (route: RouteOption) => {
    if (!startCoords || !destinationCoords) { alert('Location data missing. Try planning again.'); return; }
    if (!assertWithinJujaBounds(startCoords, 'start location for navigation', 0.0025)) {
      alert('Your location is outside Juja area.');
      return;
    }
    navigate('/navigation', { state: { route, startCoords, destinationCoords, destination, routePriority } });
    if (saveHistory) {
      axios.post('/routes', {
        name: route.name, destinationName: destination,
        startLocation: startCoords, endLocation: destinationCoords,
        distance: route.distance, estimatedTime: route.duration, safetyScore: route.safetyScore,
        coordinates: route.coordinates, isPublic: false,
      }).then(() => loadHistory()).catch(() => undefined);
    }
    axios.post('/locations/log-visit', { name: destination, lat: destinationCoords.lat, lng: destinationCoords.lng }).catch(() => {});
  };

  const handleReNavigate = (item: RouteHistoryItem) => {
    const [lng, lat] = item.endLocation.coordinates;
    const dest = item.destinationName;
    const coords = { lat, lng };
    selectedDestRef.current = dest;
    setDestination(dest);
    setDestinationCoords(coords);
    setShowRoutes(false);
    setShowSuggestions(false);
    // Auto-plan immediately — user already chose this destination once
    if (!startCoords || isGettingLocation) {
      window.scrollTo({ top: 0, behavior: 'smooth' });
      return;
    }
    setIsLoading(true);
    resolveStartLocation()
      .then(async ({ coords: freshLocation, accuracy }) => {
        if (!assertWithinJujaBounds(freshLocation, 'fresh location for re-navigate', 0.0025)) {
          throw new Error('Your location is outside Juja area');
        }
        gpsAtRef.current = Date.now();
        setStartCoords(freshLocation);
        setCurrentLocationAccuracy(accuracy);
        if (!assertWithinJujaBounds(coords, 're-navigate destination', 0.003)) {
          throw new Error('Destination is outside Juja area');
        }
        const response = await axios.post('/routes/calculate', {
          startCoords: freshLocation, endCoords: coords, preferences: { routePriority: safeMode ? 'safest' : routePriority },
        });
        setRoutes(response.data.routes);
        setShowRoutes(true);
      })
      .catch(error => alert((error as Error).message || 'Failed to plan route. Please try again.'))
      .finally(() => setIsLoading(false));
  };

  const canPlan = !!destinationCoords && !isLoading && !!startCoords && !isGettingLocation;

  // ── Render ─────────────────────────────────────────────────────────────────
  return (
    <div className="app-page">
      <PageHeader title="Plan Route" subtitle="Safe navigation · Juja" />

      <div className="flex-1 overflow-y-auto pb-4">

        {!showRoutes ? (
          /* ── Search form view ── */
          <div className="px-4 pt-4 space-y-3">

            {/* Journey card */}
            <div className="bg-white rounded-2xl shadow-sm overflow-visible">

              {/* Origin row */}
              <div className="flex items-center gap-3 px-4 py-3.5">
                <div className="flex flex-col items-center gap-1 flex-shrink-0 w-5">
                  <div className={`w-3 h-3 rounded-full border-2 ${
                    isGettingLocation ? 'border-amber-400 bg-amber-200' :
                    startCoords       ? 'border-cyan-500 bg-cyan-500'  :
                    'border-red-400 bg-red-300'
                  }`} />
                  {/* Dashed connector */}
                  <div className="w-px h-6 border-l-2 border-dashed border-gray-200" />
                </div>

                <div className="flex-1 min-w-0">
                  <p className="text-[10px] font-semibold text-gray-400 uppercase tracking-widest mb-0.5">From</p>
                  <div className="flex items-center gap-2 flex-wrap">
                    <p className={`text-[14px] font-semibold leading-tight ${locationError ? 'text-red-600' : 'text-gray-800'}`}>
                      {startLocation}
                    </p>
                    {currentLocationAccuracy !== null && (
                      <span className={`text-[10px] font-semibold px-1.5 py-0.5 rounded-full border ${
                        currentLocationAccuracy <= 20 ? 'bg-green-50 text-green-700 border-green-200' :
                        currentLocationAccuracy <= 50 ? 'bg-amber-50 text-amber-700 border-amber-200' :
                        'bg-orange-50 text-orange-700 border-orange-200'
                      }`}>
                        GPS ±{formatAccuracy(currentLocationAccuracy)}
                      </span>
                    )}
                  </div>
                  {locationError && <p className="text-[11px] text-red-500 mt-0.5">{locationError}</p>}
                </div>

                <button
                  onClick={requestCurrentLocation}
                  disabled={isGettingLocation}
                  className="w-8 h-8 rounded-xl bg-cyan-50 hover:bg-cyan-100 active:scale-95 flex items-center justify-center flex-shrink-0 transition-all disabled:opacity-50"
                >
                  <LocateFixed className={`w-4 h-4 text-cyan-600 ${isGettingLocation ? 'animate-spin' : ''}`} />
                </button>
              </div>

              {/* Destination row */}
              <div className="relative border-t border-gray-100">
                <div className="flex items-center gap-3 px-4 py-3.5">
                  <div className="flex-shrink-0 w-5 flex items-center justify-center">
                    <MapPin className="w-3.5 h-3.5 text-rose-500" />
                  </div>
                  <div className="flex-1 min-w-0">
                    <p className="text-[10px] font-semibold text-gray-400 uppercase tracking-widest mb-0.5">To</p>
                    <input
                      ref={destInputRef}
                      type="text"
                      value={destination}
                      onChange={e => handleDestinationChange(e.target.value)}
                      onFocus={() => destination.length >= 2 && setShowSuggestions(true)}
                      placeholder="Search Juja locations…"
                      autoComplete="off"
                      className="w-full text-[14px] font-semibold text-gray-800 placeholder:font-normal placeholder:text-gray-300 bg-transparent outline-none"
                    />
                  </div>
                  {destination && (
                    <button
                      onClick={() => { setDestination(''); setDestinationCoords(null); selectedDestRef.current = null; setShowSuggestions(false); destInputRef.current?.focus(); }}
                      className="w-6 h-6 rounded-full bg-gray-100 flex items-center justify-center flex-shrink-0 hover:bg-gray-200 transition-colors"
                    >
                      <span className="text-[12px] font-bold text-gray-400 leading-none">✕</span>
                    </button>
                  )}
                </div>

                {/* Autocomplete dropdown */}
                {showSuggestions && (
                  <div className="absolute left-0 right-0 top-full z-50 bg-white rounded-b-2xl shadow-lg border-t border-gray-100 overflow-hidden max-h-72 overflow-y-auto">
                    {locationSuggestions.length > 0 ? locationSuggestions.map((s, i) => (
                      <button
                        key={i}
                        onClick={() => handleSelectSuggestion(s)}
                        className="w-full flex items-center gap-3 px-4 py-3 hover:bg-gray-50 active:bg-gray-100 border-b border-gray-50 last:border-b-0 transition-colors text-left"
                      >
                        <div className="w-8 h-8 rounded-xl bg-cyan-50 flex items-center justify-center flex-shrink-0">
                          <MapPin className="w-4 h-4 text-cyan-600" />
                        </div>
                        <div className="flex-1 min-w-0">
                          <p className="text-[13px] font-semibold text-gray-900 truncate">{s.name}</p>
                          {s.description && <p className="text-[11px] text-gray-400 truncate mt-0.5">{s.description}</p>}
                        </div>
                        <div className="flex flex-col items-end gap-1 flex-shrink-0">
                          {s.isVerified === false && (
                            <span className="text-[10px] font-semibold text-amber-700 bg-amber-50 px-1.5 py-0.5 rounded-full">
                              Approx.
                            </span>
                          )}
                          <span className="text-[10px] font-semibold text-cyan-600 capitalize bg-cyan-50 px-1.5 py-0.5 rounded-full">
                            {s.type}
                          </span>
                        </div>
                      </button>
                    )) : (
                      <div className="py-5 text-center">
                        <p className="text-[13px] text-gray-500">No locations found</p>
                        <p className="text-[11px] text-gray-400 mt-0.5">Try different keywords</p>
                      </div>
                    )}
                  </div>
                )}
              </div>
            </div>

            {destination.trim() && !destinationCoords && (
              <p className="text-[12px] text-gray-500 px-1">
                Select a place from the list so the map pin matches that destination.
              </p>
            )}

            <div className="bg-white rounded-2xl shadow-sm px-4 py-3.5">
              <p className="text-[11px] font-semibold text-gray-400 uppercase tracking-widest mb-3">
                Rank by
              </p>
              {safeMode && (
                <p className="text-[12px] text-orange-600 mb-2">Safe Mode is on — ranking safest first.</p>
              )}
              <div className="grid grid-cols-3 gap-2">
                {PRIORITY_OPTIONS.map((opt) => {
                  const active = routePriority === opt.value;
                  const locked = safeMode && opt.value !== 'safest';
                  return (
                    <button
                      key={opt.value}
                      disabled={locked}
                      onClick={() => { if (!locked) setRoutePriority(opt.value); }}
                      className={`rounded-xl border px-2 py-2.5 text-center transition-all active:scale-95 disabled:opacity-40 ${
                        active ? 'bg-cyan-500 text-white border-cyan-500' : 'bg-white text-gray-600 border-gray-200'
                      }`}
                    >
                      <p className="text-[12px] font-bold leading-tight">{opt.label}</p>
                      <p className={`text-[10px] mt-0.5 leading-snug ${active ? 'text-cyan-50' : 'text-gray-400'}`}>{opt.hint}</p>
                    </button>
                  );
                })}
              </div>
            </div>

            {/* Location error help card */}
            {locationError && (
              <div className="bg-amber-50 border border-amber-100 rounded-2xl px-4 py-3.5 flex items-start gap-3">
                <div className="w-8 h-8 rounded-xl bg-amber-100 flex items-center justify-center flex-shrink-0 mt-0.5">
                  <AlertTriangle className="w-4 h-4 text-amber-600" />
                </div>
                <div>
                  <p className="text-[13px] font-bold text-amber-900">Location required</p>
                  <ul className="text-[12px] text-amber-700 mt-1 space-y-0.5 list-disc list-inside">
                    <li>Enable location services on your device</li>
                    <li>Allow location access when prompted</li>
                    <li>Ensure GPS is on and you're within Juja</li>
                  </ul>
                </div>
              </div>
            )}

            {/* Plan button */}
            <button
              onClick={handlePlanRoute}
              disabled={!canPlan}
              className={`w-full h-14 rounded-2xl flex items-center justify-center gap-2.5 text-[15px] font-bold shadow-sm transition-all active:scale-[0.98] ${
                canPlan
                  ? 'bg-gradient-to-r from-cyan-500 to-sky-500 text-white hover:from-cyan-600 hover:to-sky-600'
                  : 'bg-gray-100 text-gray-400 cursor-not-allowed'
              }`}
            >
              {isLoading ? (
                <>
                  <Loader2 className="w-5 h-5 animate-spin" />
                  Calculating routes…
                </>
              ) : (
                <>
                  <Navigation2 className="w-5 h-5" />
                  Plan Safe Route
                </>
              )}
            </button>

            {/* Route history */}
            {routeHistory.length > 0 && (
              <div className="bg-white rounded-2xl shadow-sm overflow-hidden">
                <div className="flex items-center justify-between px-4 py-3 border-b border-gray-100">
                  <div className="flex items-center gap-2">
                    <History className="w-4 h-4 text-gray-400" />
                    <p className="text-[11px] font-semibold text-gray-400 uppercase tracking-widest">Recent</p>
                  </div>
                  <button
                    onClick={handleClearHistory}
                    className="flex items-center gap-1 text-[11px] font-semibold text-red-400 hover:text-red-600 transition-colors"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                    Clear all
                  </button>
                </div>
                {routeHistory.map(item => (
                  <div
                    key={item._id}
                    className="flex items-center gap-3 px-4 py-3 border-b border-gray-50 last:border-b-0 hover:bg-gray-50 active:bg-gray-100 transition-colors"
                  >
                    <button
                      className="flex items-center gap-3 flex-1 min-w-0 text-left"
                      onClick={() => handleReNavigate(item)}
                    >
                      <div className="w-8 h-8 rounded-xl bg-cyan-50 flex items-center justify-center flex-shrink-0">
                        <MapPin className="w-4 h-4 text-cyan-600" />
                      </div>
                      <div className="flex-1 min-w-0">
                        <p className="text-[13px] font-semibold text-gray-900 truncate">{item.destinationName}</p>
                        <p className="text-[11px] text-gray-400 mt-0.5">
                          {formatDistance(item.distance)} · {formatDuration(item.estimatedTime)}
                        </p>
                      </div>
                    </button>
                    <button
                      onClick={() => handleDeleteHistoryItem(item._id)}
                      className="w-7 h-7 flex items-center justify-center rounded-lg hover:bg-red-50 flex-shrink-0 transition-colors"
                      aria-label="Remove from history"
                    >
                      <Trash2 className="w-3.5 h-3.5 text-gray-300 hover:text-red-400 transition-colors" />
                    </button>
                  </div>
                ))}
              </div>
            )}

          </div>
        ) : (
          /* ── Route results view ── */
          <div className="px-4 pt-4 space-y-3">

            {/* Journey summary bar */}
            <div className="bg-white rounded-2xl shadow-sm px-4 py-3 flex items-center gap-3">
              <button
                onClick={() => { setShowRoutes(false); setDestination(''); setDestinationCoords(null); selectedDestRef.current = null; }}
                className="w-8 h-8 rounded-xl bg-gray-100 hover:bg-gray-200 flex items-center justify-center flex-shrink-0 transition-colors"
              >
                <ArrowLeft className="w-4 h-4 text-gray-600" />
              </button>
              <div className="flex-1 min-w-0">
                <div className="flex items-center gap-1.5">
                  <div className="w-2 h-2 rounded-full bg-cyan-500 flex-shrink-0" />
                  <p className="text-[12px] text-gray-500 truncate">Your location</p>
                </div>
                <div className="flex items-center gap-1.5 mt-0.5">
                  <div className="w-2 h-2 rounded-full bg-rose-500 flex-shrink-0" />
                  <p className="text-[13px] font-bold text-gray-900 truncate">{destination}</p>
                </div>
              </div>
              <span className="text-[11px] font-semibold text-cyan-600 bg-cyan-50 px-2 py-1 rounded-full flex-shrink-0">
                {routes.length} route{routes.length !== 1 ? 's' : ''}
              </span>
            </div>

            {/* Fallback warning — shown when routing service is unavailable */}
            {routes.some(r => r.isFallback) && (
              <div className="bg-amber-50 border border-amber-200 rounded-2xl px-4 py-3.5 flex items-start gap-3">
                <div className="w-8 h-8 rounded-xl bg-amber-100 flex items-center justify-center flex-shrink-0 mt-0.5">
                  <AlertTriangle className="w-4 h-4 text-amber-600" />
                </div>
                <div>
                  <p className="text-[13px] font-bold text-amber-900">Estimated routes only</p>
                  <p className="text-[12px] text-amber-700 mt-0.5 leading-snug">
                    The routing service is temporarily unavailable. These paths are straight-line estimates and may not follow actual walkable roads. Use your judgement and follow signposted paths.
                  </p>
                </div>
              </div>
            )}

            {/* Route cards */}
            {routes.map(route => {
              const sc = safetyColor(route.safetyScore);
              return (
                <div key={route.id} className={`bg-white rounded-2xl shadow-sm overflow-hidden ${route.recommended ? 'ring-2 ring-green-400' : ''}`}>

                  {/* Recommended banner */}
                  {route.recommended && (
                    <div className="bg-green-500 flex items-center gap-1.5 px-4 py-1.5">
                      <Star className="w-3.5 h-3.5 text-white" />
                      <span className="text-[11px] font-bold text-white uppercase tracking-widest">Recommended</span>
                    </div>
                  )}

                  <div className="px-4 py-3.5">
                    {/* Route name + metrics */}
                    <div className="flex items-start justify-between mb-2.5">
                      <div>
                        <div className="flex items-center gap-2">
                          <div className="w-7 h-7 rounded-lg bg-gray-100 flex items-center justify-center">
                            <Route className="w-3.5 h-3.5 text-gray-600" />
                          </div>
                          <p className="text-[14px] font-bold text-gray-900">{route.name}</p>
                        </div>
                        <div className="flex items-center gap-4 mt-1.5 ml-9">
                          <div className="flex items-center gap-1">
                            <Clock className="w-3.5 h-3.5 text-gray-400" />
                            <span className="text-[12px] font-semibold text-gray-700">{formatDuration(route.duration)}</span>
                          </div>
                          <div className="flex items-center gap-1">
                            <MapPin className="w-3.5 h-3.5 text-gray-400" />
                            <span className="text-[12px] font-semibold text-gray-700">{formatDistance(route.distance)}</span>
                          </div>
                        </div>
                      </div>

                      {/* Safety score pill */}
                      <div className={`flex items-center gap-1 px-2.5 py-1 rounded-full text-[12px] font-bold flex-shrink-0 ${sc.badge}`}>
                        <Shield className="w-3.5 h-3.5" />
                        {route.safetyScore}%
                      </div>
                    </div>

                    {/* Safety progress bar */}
                    <div className="h-1.5 bg-gray-100 rounded-full mb-3 overflow-hidden">
                      <div
                        className={`h-full rounded-full transition-all ${sc.bar}`}
                        style={{ width: `${route.safetyScore}%` }}
                      />
                    </div>

                    {/* Feature chips */}
                    <div className="flex flex-wrap gap-1.5 mb-3.5">
                      {(route.incidentCount ?? 0) > 0 && (
                        <span className="flex items-center gap-1 text-[11px] font-semibold bg-red-50 text-red-600 px-2 py-0.5 rounded-full">
                          <AlertTriangle className="w-3 h-3" />
                          {route.incidentCount} nearby
                        </span>
                      )}
                      {route.features.slice(0, 3).map((feature, idx) => (
                        <span key={idx} className="text-[11px] font-semibold bg-gray-100 text-gray-600 px-2 py-0.5 rounded-full">
                          {feature}
                        </span>
                      ))}
                    </div>

                    {/* CTA */}
                    <button
                      onClick={() => handleSelectRoute(route)}
                      className={`w-full h-11 rounded-xl flex items-center justify-center gap-2 text-[13px] font-bold transition-all active:scale-[0.98] text-white ${
                        route.recommended
                          ? 'bg-gradient-to-r from-green-500 to-emerald-500 hover:from-green-600 hover:to-emerald-600'
                          : 'bg-gradient-to-r from-cyan-500 to-sky-500 hover:from-cyan-600 hover:to-sky-600'
                      }`}
                    >
                      <Navigation className="w-4 h-4" />
                      Start Navigation
                      <ChevronRight className="w-4 h-4 opacity-80" />
                    </button>
                  </div>
                </div>
              );
            })}

            {/* Safety reminder */}
            <div className="bg-amber-50 border border-amber-100 rounded-2xl px-4 py-3.5 flex items-start gap-3">
              <div className="w-8 h-8 rounded-xl bg-amber-100 flex items-center justify-center flex-shrink-0 mt-0.5">
                <Shield className="w-4 h-4 text-amber-600" />
              </div>
              <div>
                <p className="text-[13px] font-bold text-amber-900">Stay aware</p>
                <p className="text-[12px] text-amber-700 mt-0.5 leading-snug">
                  Walk with confidence and trust your instincts. If something feels wrong, find a public area or call for help.
                </p>
              </div>
            </div>

          </div>
        )}
      </div>
    </div>
  );
};

export default RoutePlanner;
