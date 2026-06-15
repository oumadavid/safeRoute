import React, { useState, useEffect, useRef } from 'react';
import { Link, useNavigate } from 'react-router-dom';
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
  TrendingUp,
  LocateFixed,
  Loader2,
  ChevronRight,
  Zap,
  Sun,
  HardHat,
  Users,
  Navigation2,
  History,
  Trash2,
} from 'lucide-react';
import BottomNavigation from '@/components/layout/BottomNavigation';

// ── Types ─────────────────────────────────────────────────────────────────────

interface Location { lat: number; lng: number }

interface RoutePreferences {
  wellLit: boolean;
  avoidConstruction: boolean;
  highTraffic: boolean;
  emergencyStations: boolean;
}

interface RouteOption {
  id: number;
  name: string;
  duration: number;
  distance: number;
  safetyScore: number;
  features: string[];
  recommended: boolean;
  isFallback?: boolean;
  coordinates?: [number, number][];
}

interface LocationSuggestion {
  name: string;
  lat: number;
  lng: number;
  type: string;
  description?: string;
}

interface ReverseGeocodeAddress {
  building?: string; amenity?: string; office?: string; shop?: string;
  school?: string; university?: string; hospital?: string; leisure?: string;
  tourism?: string; public_building?: string; house_number?: string;
  road?: string; suburb?: string; neighbourhood?: string; quarter?: string;
  village?: string; town?: string; city?: string; county?: string; state?: string;
}

interface ReverseGeocodeResult {
  name?: string; category?: string; type?: string; display_name?: string;
  address?: ReverseGeocodeAddress;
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
void haversineMeters; // referenced only if needed by future callers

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

const PREF_CONFIG: { key: keyof RoutePreferences; label: string; Icon: React.ElementType; color: string }[] = [
  { key: 'wellLit',           label: 'Well-lit',       Icon: Sun,       color: 'amber' },
  { key: 'avoidConstruction', label: 'No construction', Icon: HardHat,   color: 'orange' },
  { key: 'highTraffic',       label: 'Busy areas',     Icon: Users,     color: 'blue' },
  { key: 'emergencyStations', label: 'Emergency posts', Icon: Zap,       color: 'red' },
];

const prefActive  = 'bg-cyan-500 text-white border-cyan-500';
const prefInactive = 'bg-white text-gray-600 border-gray-200';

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
  const [safetyPreferences, setSafetyPreferences]         = useState<RoutePreferences>({
    wellLit: true, avoidConstruction: true, highTraffic: true, emergencyStations: true,
  });
  const [routeHistory, setRouteHistory]                   = useState<RouteHistoryItem[]>([]);

  const navigate         = useNavigate();
  const searchTimeoutRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const destInputRef     = useRef<HTMLInputElement>(null);

  // ── Load nearby locations when GPS resolves ──────────────────────────────
  useEffect(() => {
    if (!startCoords) return;
    axios.get('/locations/search', { params: { lat: startCoords.lat, lng: startCoords.lng, limit: 10 } })
      .then(r => setLocationSuggestions(r.data.locations || []))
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

  // ── Reverse geocoding ────────────────────────────────────────────────────
  const reverseGeocodeCurrentLocation = async (coords: Location): Promise<string> => {
    try {
      const url = new URL('https://nominatim.openstreetmap.org/reverse');
      url.searchParams.set('format', 'jsonv2');
      url.searchParams.set('lat', String(coords.lat));
      url.searchParams.set('lon', String(coords.lng));
      url.searchParams.set('zoom', '18');
      url.searchParams.set('addressdetails', '1');
      const response = await fetch(url.toString(), { headers: { Accept: 'application/json', 'Accept-Language': 'en' } });
      if (!response.ok) throw new Error(`Reverse geocode failed ${response.status}`);
      const data = (await response.json()) as ReverseGeocodeResult;
      const address = data.address || {};

      // Reject administrative/boundary names — these are not useful as location labels
      const isAdminName = (s: string) =>
        /\b(ward|sub.?county|county|division|location|sublocation|province|region|district|municipality)\b/i.test(s);

      // 1. Named POI or building (most specific and useful)
      const poiName = [
        data.name, address.building, address.amenity, address.university,
        address.school, address.hospital, address.office, address.shop,
        address.leisure, address.tourism, address.public_building,
      ].find((c): c is string => !!c && !isAdminName(c));
      if (poiName) return poiName;

      // 2. Street address
      if (address.road) {
        return address.house_number ? `${address.house_number} ${address.road}` : address.road;
      }

      // 3. Local area names, filtering out anything that looks like a ward
      const localArea = [address.neighbourhood, address.quarter, address.suburb]
        .find((c): c is string => !!c && !isAdminName(c));
      if (localArea) return localArea;

      // 4. Settlement name
      if (address.village) return address.village;
      if (address.town) return address.town;

      // 5. First segment of display_name as last resort
      const firstSegment = data.display_name?.split(',')[0]?.trim();
      if (firstSegment && !isAdminName(firstSegment)) return firstSegment;

      return 'Current Location';
    } catch {
      return 'Current Location';
    }
  };

  useEffect(() => { requestCurrentLocation(); }, []);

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
        { enableHighAccuracy: true, timeout: 15000, maximumAge: 0 }
      );
    });

  const requestCurrentLocation = () => {
    setIsGettingLocation(true);
    setLocationError('');
    setStartLocation('Getting your location...');
    getCurrentLocation()
      .then(async ({ coords, accuracy }) => {
        if (assertWithinJujaBounds(coords, 'current location', 0.0025)) {
          setStartCoords(coords);
          setCurrentLocationAccuracy(accuracy);
          setStartLocation(await reverseGeocodeCurrentLocation(coords));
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

  // ── Destination search ───────────────────────────────────────────────────
  const handleDestinationChange = (value: string) => {
    setDestination(value);
    setDestinationCoords(null);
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
    setDestination(suggestion.name);
    setDestinationCoords({ lat: suggestion.lat, lng: suggestion.lng });
    setShowSuggestions(false);
  };

  const geocodeLocation = async (locationName: string): Promise<Location> => {
    try {
      const r = await axios.get('/locations/search', { params: { q: locationName, limit: '1' } });
      const locs: LocationSuggestion[] = r.data.locations || [];
      if (locs.length > 0) return { lat: locs[0].lat, lng: locs[0].lng };
    } catch { /* fall through */ }
    throw new Error('Location not found in Juja area. Please select from suggestions.');
  };

  const handlePreferenceChange = (preference: keyof RoutePreferences) =>
    setSafetyPreferences(prev => ({ ...prev, [preference]: !prev[preference] }));

  // ── Proactive alerts ─────────────────────────────────────────────────────
  const checkProactiveAlerts = async (location: Location) => {
    try {
      const token = localStorage.getItem('token');
      if (!token) return;
      const response = await axios.post('/analytics/proactive-alert',
        { location, radius: 1 },
        { headers: { Authorization: `Bearer ${token}` } }
      );
      if (response.data.success && response.data.alert) {
        alert(`⚠️ Safety Alert: ${response.data.incidentCount} incident${response.data.incidentCount > 1 ? 's' : ''} reported near your route in the last 24 hours. Consider an alternative route.`);
      }
    } catch { /* silent */ }
  };

  // ── Plan route ───────────────────────────────────────────────────────────
  const handlePlanRoute = async () => {
    if (!destination.trim()) { alert('Please enter a destination'); return; }
    if (!startCoords) { alert('Unable to get your location. Try refreshing.'); return; }
    if (!assertWithinJujaBounds(startCoords, 'stored start location', 0.0025)) {
      alert('Your location is outside Juja area.'); return;
    }
    setIsLoading(true);
    try {
      const { coords: freshLocation, accuracy } = await getCurrentLocation();
      if (!assertWithinJujaBounds(freshLocation, 'fresh location', 0.0025)) throw new Error('Your location is outside Juja area');
      setStartCoords(freshLocation);
      setCurrentLocationAccuracy(accuracy);
      let destCoords = destinationCoords;
      if (!destCoords) { destCoords = await geocodeLocation(destination); setDestinationCoords(destCoords); }
      if (!assertWithinJujaBounds(destCoords, 'destination', 0.003)) throw new Error('Destination is outside Juja area');
      await checkProactiveAlerts(destCoords);
      const response = await axios.post('/routes/calculate', {
        startCoords: freshLocation, endCoords: destCoords, preferences: safetyPreferences,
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
  const handleSelectRoute = async (route: RouteOption) => {
    if (!startCoords || !destinationCoords) { alert('Location data missing. Try planning again.'); return; }
    try {
      const { coords: freshLocation, accuracy } = await getCurrentLocation();
      if (!assertWithinJujaBounds(freshLocation, 'fresh location for navigation', 0.0025)) throw new Error('Your location is outside Juja area');
      setStartCoords(freshLocation);
      setCurrentLocationAccuracy(accuracy);
      await axios.post('/routes', {
        name: route.name, destinationName: destination,
        startLocation: freshLocation, endLocation: destinationCoords,
        distance: route.distance, estimatedTime: route.duration, safetyScore: route.safetyScore, isPublic: false,
      });
      axios.post('/locations/log-visit', { name: destination, lat: destinationCoords.lat, lng: destinationCoords.lng }).catch(() => {});
      loadHistory();
      navigate('/navigation', { state: { route, startCoords: freshLocation, destinationCoords, destination } });
    } catch (error: unknown) {
      alert((error as Error).message || 'Failed to start navigation. Please try again.');
    }
  };

  const handleReNavigate = (item: RouteHistoryItem) => {
    const [lng, lat] = item.endLocation.coordinates;
    const dest = item.destinationName;
    const coords = { lat, lng };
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
    getCurrentLocation()
      .then(async ({ coords: freshLocation, accuracy }) => {
        if (!assertWithinJujaBounds(freshLocation, 'fresh location for re-navigate', 0.0025)) {
          throw new Error('Your location is outside Juja area');
        }
        setStartCoords(freshLocation);
        setCurrentLocationAccuracy(accuracy);
        if (!assertWithinJujaBounds(coords, 're-navigate destination', 0.003)) {
          throw new Error('Destination is outside Juja area');
        }
        await checkProactiveAlerts(coords);
        const response = await axios.post('/routes/calculate', {
          startCoords: freshLocation, endCoords: coords, preferences: safetyPreferences,
        });
        setRoutes(response.data.routes);
        setShowRoutes(true);
      })
      .catch(error => alert((error as Error).message || 'Failed to plan route. Please try again.'))
      .finally(() => setIsLoading(false));
  };

  const canPlan = !!destination.trim() && !isLoading && !!startCoords && !isGettingLocation;

  // ── Render ─────────────────────────────────────────────────────────────────
  return (
    <div className="min-h-screen bg-gray-50 flex flex-col">

      {/* ── Header ── */}
      <header className="bg-white border-b border-gray-100 px-4 pt-3 pb-3">
        <div className="flex items-center gap-3">
          <Link to="/dashboard">
            <button className="w-9 h-9 rounded-xl hover:bg-gray-100 active:bg-gray-200 flex items-center justify-center transition-colors">
              <ArrowLeft className="w-5 h-5 text-gray-600" />
            </button>
          </Link>
          <div>
            <p className="text-[15px] font-bold text-gray-900 leading-tight">Plan Route</p>
            <p className="text-[11px] text-gray-400 leading-none mt-0.5">Safe navigation · Juja</p>
          </div>
        </div>
      </header>

      {/* ── Scrollable body ── */}
      <div className="flex-1 overflow-y-auto pb-24">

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
                      onClick={() => { setDestination(''); setDestinationCoords(null); setShowSuggestions(false); destInputRef.current?.focus(); }}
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
                        <span className="text-[10px] font-semibold text-cyan-600 capitalize bg-cyan-50 px-1.5 py-0.5 rounded-full flex-shrink-0">
                          {s.type}
                        </span>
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

            {/* Safety preference pills */}
            <div className="bg-white rounded-2xl shadow-sm px-4 py-3.5">
              <p className="text-[11px] font-semibold text-gray-400 uppercase tracking-widest mb-3">
                Safety filters
              </p>
              <div className="flex flex-wrap gap-2">
                {PREF_CONFIG.map(({ key, label, Icon }) => {
                  const active = safetyPreferences[key];
                  return (
                    <button
                      key={key}
                      onClick={() => handlePreferenceChange(key)}
                      className={`flex items-center gap-1.5 px-3 py-1.5 rounded-full border text-[12px] font-semibold transition-all active:scale-95 ${active ? prefActive : prefInactive}`}
                    >
                      <Icon className="w-3.5 h-3.5" />
                      {label}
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
                onClick={() => { setShowRoutes(false); setDestination(''); setDestinationCoords(null); }}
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
                      {route.features.map((feature, idx) => (
                        <span key={idx} className="flex items-center gap-1 text-[11px] font-semibold bg-gray-100 text-gray-600 px-2 py-0.5 rounded-full">
                          {feature.includes('Emergency') && <AlertTriangle className="w-3 h-3" />}
                          {feature.includes('Well-lit')  && <Sun className="w-3 h-3" />}
                          {feature.includes('traffic')   && <TrendingUp className="w-3 h-3" />}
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

      <BottomNavigation />
    </div>
  );
};

export default RoutePlanner;
