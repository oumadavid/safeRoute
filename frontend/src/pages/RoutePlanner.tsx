import React, { useState, useEffect, useRef } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import axios from '@/lib/api';
import {
  ArrowLeft, Navigation, MapPin, Clock, Shield, AlertTriangle,
  Route, Star, TrendingUp, LocateFixed, Loader2
} from 'lucide-react';
import { Button } from '@/components/ui/button';
import BottomNavigation from '@/components/layout/BottomNavigation';

interface Location { lat: number; lng: number; }
interface RoutePreferences { wellLit: boolean; avoidConstruction: boolean; highTraffic: boolean; emergencyStations: boolean; }
interface RouteOption { id: number; name: string; duration: number; distance: number; safetyScore: number; features: string[]; recommended: boolean; coordinates?: [number, number][]; }
interface LocationSuggestion { name: string; lat: number; lng: number; type: string; description?: string; }

const JUJA_LOCATIONS: LocationSuggestion[] = [
  // JKUAT Campus
  { name: 'JKUAT Main Gate',            lat: -1.0956, lng: 37.0143, type: 'university',   description: 'Main entrance to JKUAT' },
  { name: 'JKUAT Main Campus',          lat: -1.1006, lng: 37.0154, type: 'university',   description: 'Central campus area' },
  { name: 'JKUAT Library',              lat: -1.1008, lng: 37.0151, type: 'university',   description: 'Main university library' },
  { name: 'JKUAT Administration Block', lat: -1.1003, lng: 37.0156, type: 'university',   description: 'Admin offices' },
  { name: 'JKUAT Student Centre',       lat: -1.1012, lng: 37.0149, type: 'university',   description: 'Student union building' },
  { name: 'JKUAT Hostels Complex',      lat: -1.1025, lng: 37.0145, type: 'university',   description: 'Student accommodation' },
  { name: 'JKUAT Gate C',               lat: -1.1042, lng: 37.0138, type: 'university',   description: 'Alternative campus entrance' },
  { name: 'JKUAT School of Engineering',lat: -1.0998, lng: 37.0158, type: 'university',   description: 'Engineering faculty' },
  { name: 'JKUAT Juja Farm',            lat: -1.0920, lng: 37.0165, type: 'university',   description: 'Agricultural research farm' },
  { name: 'JKUAT Hospital',             lat: -1.0995, lng: 37.0162, type: 'hospital',     description: 'University teaching hospital' },
  { name: 'JKUAT Chapel',               lat: -1.1010, lng: 37.0150, type: 'religious',    description: 'University chapel' },
  { name: 'JKUAT Sports Ground',        lat: -1.1015, lng: 37.0153, type: 'sports',       description: 'University sports fields' },
  { name: 'JKUAT Cafeteria',            lat: -1.1007, lng: 37.0152, type: 'restaurant',   description: 'Main campus cafeteria' },
  // Juja Town
  { name: 'Juja Town Centre',           lat: -1.1032, lng: 37.0207, type: 'commercial',   description: 'Main town shopping area' },
  { name: 'Juja City Mall',             lat: -1.1029, lng: 37.0210, type: 'shopping',     description: 'Main shopping mall' },
  { name: 'Juja Square',                lat: -1.1035, lng: 37.0213, type: 'shopping',     description: 'Shopping complex' },
  { name: 'Juja Matatu Stage',          lat: -1.1028, lng: 37.0205, type: 'transport',    description: 'Main matatu terminus' },
  { name: 'Juja Police Station',        lat: -1.1038, lng: 37.0208, type: 'police',       description: 'Police station' },
  { name: 'Juja Post Office',           lat: -1.1031, lng: 37.0209, type: 'services',     description: 'Post office' },
  // Markets
  { name: 'Gachororo Market',           lat: -1.1072, lng: 37.0228, type: 'market',       description: 'Local fresh produce market' },
  { name: 'Kalimoni Market',            lat: -1.1118, lng: 37.0315, type: 'market',       description: 'Large community market' },
  { name: 'Juja Fresh Produce Market',  lat: -1.1025, lng: 37.0202, type: 'market',       description: 'Daily fresh market' },
  // Residential
  { name: 'Juja Kalimoni Estate',       lat: -1.1115, lng: 37.0310, type: 'residential',  description: 'Residential estate' },
  { name: 'Gachororo Estate',           lat: -1.1075, lng: 37.0232, type: 'residential',  description: 'Housing estate' },
  { name: 'Juja Kenyatta Road Area',    lat: -1.1020, lng: 37.0198, type: 'residential',  description: 'Along main road' },
  { name: 'Gate B Area',                lat: -1.1048, lng: 37.0142, type: 'residential',  description: 'Near JKUAT Gate B' },
  { name: 'Theta Estate',               lat: -1.0968, lng: 37.0148, type: 'residential',  description: 'Student housing area' },
  { name: 'Juja Stage Area',            lat: -1.1030, lng: 37.0206, type: 'residential',  description: 'Around transport hub' },
  { name: 'Mirimaini Estate',           lat: -1.1088, lng: 37.0245, type: 'residential',  description: 'Residential neighborhood' },
  { name: 'Mugutha Estate',             lat: -1.1095, lng: 37.0288, type: 'residential',  description: 'Quiet residential area' },
  // Education
  { name: 'Zetech University Juja',     lat: -1.0965, lng: 37.0178, type: 'university',   description: 'Private university' },
  { name: 'Juja Primary School',        lat: -1.1042, lng: 37.0218, type: 'school',       description: 'Public primary school' },
  { name: 'Juja High School',           lat: -1.1078, lng: 37.0242, type: 'school',       description: 'Public secondary school' },
  { name: 'Gachororo Primary School',   lat: -1.1070, lng: 37.0230, type: 'school',       description: 'Community primary school' },
  // Health
  { name: 'Juja Health Centre',         lat: -1.1040, lng: 37.0215, type: 'hospital',     description: 'Public health center' },
  { name: 'Gachororo Dispensary',       lat: -1.1074, lng: 37.0235, type: 'hospital',     description: 'Community dispensary' },
  { name: 'Kalimoni Clinic',            lat: -1.1112, lng: 37.0308, type: 'hospital',     description: 'Private clinic' },
  // Religious
  { name: 'ACK Church Juja',            lat: -1.1033, lng: 37.0211, type: 'religious',    description: 'Anglican church' },
  { name: 'Catholic Church Juja',       lat: -1.1048, lng: 37.0222, type: 'religious',    description: 'St. Francis Catholic Church' },
  { name: 'Juja Mosque',                lat: -1.1027, lng: 37.0208, type: 'religious',    description: 'Main mosque' },
  { name: 'Redeemed Gospel Church',     lat: -1.1062, lng: 37.0225, type: 'religious',    description: 'Pentecostal church' },
  // Banks
  { name: 'Equity Bank Juja',           lat: -1.1028, lng: 37.0207, type: 'bank',         description: 'Bank branch with ATM' },
  { name: 'KCB Juja',                   lat: -1.1030, lng: 37.0209, type: 'bank',         description: 'Bank branch with ATM' },
  { name: 'Co-operative Bank Juja',     lat: -1.1034, lng: 37.0212, type: 'bank',         description: 'Bank branch with ATM' },
  { name: 'Family Bank Juja',           lat: -1.1026, lng: 37.0204, type: 'bank',         description: 'Bank branch' },
  // Food
  { name: 'Java House Juja',            lat: -1.1031, lng: 37.0210, type: 'restaurant',   description: 'Coffee house & restaurant' },
  { name: 'Chicken Inn Juja',           lat: -1.1029, lng: 37.0208, type: 'restaurant',   description: 'Fast food restaurant' },
  { name: 'Galitos Juja',               lat: -1.1032, lng: 37.0211, type: 'restaurant',   description: 'Chicken restaurant' },
  { name: 'Pizza Inn Juja',             lat: -1.1028, lng: 37.0209, type: 'restaurant',   description: 'Pizza restaurant' },
  { name: 'Dormans Juja',               lat: -1.1033, lng: 37.0212, type: 'restaurant',   description: 'Coffee shop' },
  // Pharmacy
  { name: 'Goodlife Pharmacy Juja',     lat: -1.1027, lng: 37.0206, type: 'pharmacy',     description: 'Pharmacy & health store' },
  { name: 'JKUAT Pharmacy',             lat: -1.1000, lng: 37.0160, type: 'pharmacy',     description: 'Campus pharmacy' },
  { name: 'Lifespring Pharmacy',        lat: -1.1036, lng: 37.0214, type: 'pharmacy',     description: 'Community pharmacy' },
  // Fuel
  { name: 'Total Petrol Station Juja',  lat: -1.0988, lng: 37.0185, type: 'fuel',         description: 'Petrol station with shop' },
  { name: 'Shell Juja',                 lat: -1.1045, lng: 37.0220, type: 'fuel',         description: 'Petrol station' },
  { name: 'Rubis Juja',                 lat: -1.0992, lng: 37.0188, type: 'fuel',         description: 'Petrol station' },
  // Sports
  { name: 'Juja Stadium',               lat: -1.1055, lng: 37.0218, type: 'sports',       description: 'Public sports stadium' },
  // Supermarkets
  { name: 'Naivas Supermarket Juja',    lat: -1.1030, lng: 37.0210, type: 'shopping',     description: 'Large supermarket' },
  { name: 'Quickmart Juja',             lat: -1.1032, lng: 37.0211, type: 'shopping',     description: 'Supermarket' },
  { name: 'Tumaini Supermarket',        lat: -1.1025, lng: 37.0205, type: 'shopping',     description: 'Local supermarket' },
  // Services
  { name: 'Juja Cyber Cafe',            lat: -1.1029, lng: 37.0207, type: 'services',     description: 'Internet cafe & printing' },
  { name: 'M-Pesa Agents Juja',         lat: -1.1028, lng: 37.0206, type: 'services',     description: 'Mobile money services' },
];

// ── FIXED SEARCH: splits query into words and matches any of them ─────────────
// Old bug: "juja mall" wouldn't find "Juja City Mall" because
// "juja city mall".includes("juja mall") = false
// New approach: each word is matched independently so "juja mall" finds
// anything containing "juja" OR "mall"
function searchLocations(query: string, locations: LocationSuggestion[]): LocationSuggestion[] {
  const words = query.toLowerCase().trim().split(/\s+/).filter(w => w.length > 1);
  if (words.length === 0) return [];
  return locations.filter(loc => {
    const haystack = `${loc.name} ${loc.description ?? ''} ${loc.type}`.toLowerCase();
    return words.some(w => haystack.includes(w));
  });
}

const RoutePlanner: React.FC = () => {
  const [startLocation,   setStartLocation]   = useState('Getting your location...');
  const [startCoords,     setStartCoords]     = useState<Location | null>(null);
  const [destination,     setDestination]     = useState('');
  const [showRoutes,      setShowRoutes]      = useState(false);
  const [isLoading,       setIsLoading]       = useState(false);
  const [isGettingLoc,    setIsGettingLoc]    = useState(true);
  const [locationError,   setLocationError]   = useState('');
  const [routes,          setRoutes]          = useState<RouteOption[]>([]);
  const [suggestions,     setSuggestions]     = useState<LocationSuggestion[]>([]);
  const [showSuggestions, setShowSuggestions] = useState(false);
  const [preferences,     setPreferences]     = useState<RoutePreferences>({
    wellLit: true, avoidConstruction: true, highTraffic: true, emergencyStations: true,
  });

  // ── KEY FIX: store destination coords in a ref so it's ALWAYS current
  // regardless of when React re-renders ─────────────────────────────────────
  const destCoordsRef   = useRef<Location | null>(null);
  const destNameRef     = useRef<string>('');

  const navigate = useNavigate();

  useEffect(() => { requestCurrentLocation(); }, []);

  const isWithinBounds = (c: Location) =>
    c.lat >= -1.115 && c.lat <= -1.090 && c.lng >= 37.010 && c.lng <= 37.030;

  // ── Two-stage location fetch ───────────────────────────────────────────────
  // Stage 1: Fast — accepts a cached/network position (maximumAge up to 60s,
  //          low accuracy). Usually resolves in under 1 second.
  // Stage 2: Accurate — requests fresh GPS fix. Only runs if stage 1 fails.
  //
  // This avoids the common PWA problem where enableHighAccuracy+maximumAge:0
  // causes the device to wait for a cold GPS fix (can take 30s+ or time out).
  const fetchLocation = (): Promise<Location> => {
    if (!navigator.geolocation) {
      return Promise.reject(new Error('Geolocation is not supported by this browser.'));
    }

    const tryGet = (opts: PositionOptions): Promise<Location> =>
      new Promise((resolve, reject) => {
        navigator.geolocation.getCurrentPosition(
          p => resolve({ lat: p.coords.latitude, lng: p.coords.longitude }),
          reject,
          opts
        );
      });

    // Stage 1: quick, low-accuracy, accepts cached fix
    return tryGet({ enableHighAccuracy: false, timeout: 5000, maximumAge: 60000 })
      .catch(() =>
        // Stage 2: slower, high-accuracy, fresh fix
        tryGet({ enableHighAccuracy: true, timeout: 15000, maximumAge: 0 })
      );
  };

  const applyCoords = (coords: Location) => {
    setIsGettingLoc(false);
    if (isWithinBounds(coords)) {
      setStartCoords(coords);
      setStartLocation('Current Location');
      setLocationError('');
    } else {
      // ── Outside bounds but still let the user proceed ──────────────────────
      // Don't block navigation — just warn. The user might be on campus edge
      // or the GPS fix might be slightly off. They can still plan a route.
      setStartCoords(coords);
      setStartLocation('Current Location (check area)');
      setLocationError('Your GPS position appears outside Juja area. Routes may be inaccurate.');
    }
  };

  const requestCurrentLocation = () => {
    setIsGettingLoc(true);
    setLocationError('');
    setStartLocation('Getting your location...');

    fetchLocation()
      .then(applyCoords)
      .catch(err => {
        setIsGettingLoc(false);

        // ── Friendly error messages per error code ─────────────────────────
        if (err.code === 1) {
          // PERMISSION_DENIED
          setLocationError(
            'Location permission denied. Please enable location in your browser/device settings, then tap Refresh.'
          );
          setStartLocation('Permission denied');
        } else if (err.code === 2) {
          // POSITION_UNAVAILABLE
          setLocationError(
            'GPS signal unavailable. Check that location is enabled on your device, then tap Refresh.'
          );
          setStartLocation('Location unavailable');
        } else if (err.code === 3) {
          // TIMEOUT
          setLocationError(
            'Location timed out. Tap Refresh to try again, or use "Set location manually" below.'
          );
          setStartLocation('Timed out — tap Refresh');
        } else {
          setLocationError(err.message || 'Unable to get your location.');
          setStartLocation('Location error');
        }
      });
  };

  const handleDestinationChange = (value: string) => {
    setDestination(value);
    // Clear the confirmed selection whenever user edits the text
    destCoordsRef.current = null;
    destNameRef.current = '';

    if (value.trim().length >= 2) {
      const results = searchLocations(value, JUJA_LOCATIONS);
      setSuggestions(results.slice(0, 10));
      setShowSuggestions(true);
    } else {
      setSuggestions([]);
      setShowSuggestions(false);
    }
  };

  const handleSelectSuggestion = (s: LocationSuggestion) => {
    const coords: Location = { lat: s.lat, lng: s.lng };
    // ── Write to BOTH state AND ref simultaneously ──
    setDestination(s.name);
    destCoordsRef.current = coords;   // ref is always in sync, no async delay
    destNameRef.current   = s.name;
    setShowSuggestions(false);
    setSuggestions([]);
    console.log('✅ Destination selected:', s.name, coords);
  };

  const handlePlanRoute = async () => {
    const destCoords = destCoordsRef.current;
    const destName   = destNameRef.current || destination;

    if (!destCoords) {
      alert('Please select a destination from the suggestions list.');
      return;
    }
    if (!startCoords) {
      alert('Unable to get your location. Please tap Refresh and try again.');
      return;
    }

    setIsLoading(true);
    try {
      // Try to get a fresh position — fall back to last known if GPS fails
      let freshStart = startCoords;
      try {
        freshStart = await fetchLocation();
        setStartCoords(freshStart);
      } catch {
        console.warn('⚠️ GPS refresh failed — using last known position');
      }

      console.log('🗺️ Planning route:', freshStart, '->', destCoords, `(${destName})`);

      const res = await axios.post('/routes/calculate', {
        startCoords: freshStart,
        endCoords:   destCoords,
        preferences,
      });

      setRoutes(res.data.routes);
      setShowRoutes(true);

      // Non-blocking safety alert check
      axios.post('/analytics/proactive-alert', { location: destCoords, radius: 1 })
        .then(r => {
          if (r.data.success && r.data.alert) {
            alert(`⚠️ Safety Alert: ${r.data.incidentCount} incident(s) reported near this destination in the last 24 hours.`);
          }
        })
        .catch(() => {}); // Silently ignore — not critical

    } catch (err: any) {
      console.error('Route planning failed:', err);
      alert(err.message || 'Failed to plan route. Please try again.');
    } finally {
      setIsLoading(false);
    }
  };

  const handleSelectRoute = async (route: RouteOption) => {
    const destCoords = destCoordsRef.current;
    const destName   = destNameRef.current || destination;

    if (!destCoords || !startCoords) {
      alert('Location data missing. Please go back and plan the route again.');
      return;
    }

    try {
      // Try fresh GPS — fall back to last known
      let freshStart = startCoords;
      try {
        freshStart = await fetchLocation();
        setStartCoords(freshStart);
      } catch {
        console.warn('⚠️ GPS refresh failed — using last known position');
      }

      // Save to backend (non-blocking, non-critical)
      axios.post('/routes', {
        name:          route.name,
        startLocation: freshStart,
        endLocation:   destCoords,
        distance:      route.distance,
        estimatedTime: route.duration,
        safetyScore:   route.safetyScore,
        isPublic:      false,
      }).catch(e => console.warn('Route save failed (non-critical):', e));

      console.log('🚀 Starting navigation to:', destName, destCoords);

      // ── Pass EXACT coords from ref — not stale React state ──
      navigate('/navigation', {
        state: {
          route,
          startCoords:      freshStart,
          destinationCoords: destCoords,
          destination:       destName,
        },
      });
    } catch (err: any) {
      console.error('Start navigation failed:', err);
      alert(err.message || 'Failed to start navigation.');
    }
  };

  const fmtDuration = (s: number) => `${Math.ceil(s / 60)} min`;
  const fmtDistance = (m: number) => m >= 1000 ? `${(m / 1000).toFixed(1)} km` : `${Math.round(m)} m`;

  const destConfirmed = destCoordsRef.current !== null;

  return (
    <div className="min-h-screen bg-gray-50 flex flex-col">

      {/* Header */}
      <div className="bg-white shadow-sm border-b border-gray-200 px-4 py-3 flex-shrink-0">
        <div className="flex items-center">
          <Link to="/dashboard" className="p-2 -ml-2 hover:bg-gray-100 rounded-lg">
            <ArrowLeft className="w-6 h-6 text-gray-600" />
          </Link>
          <div className="ml-2">
            <h1 className="text-xl font-bold text-gray-900">Route Planner</h1>
            <p className="text-sm text-gray-500">Navigate safely around Juja</p>
          </div>
        </div>
      </div>

      <div className="flex-1 p-4 pb-24 overflow-y-auto">
        {!showRoutes ? (
          <div className="space-y-5">

            {/* Info banner */}
            <div className="bg-blue-50 border border-blue-200 rounded-lg p-3 flex items-start gap-2">
              <MapPin className="w-5 h-5 text-blue-600 mt-0.5 flex-shrink-0" />
              <div>
                <p className="text-sm font-medium text-blue-900">Juja Area Navigation</p>
                <p className="text-xs text-blue-700 mt-0.5">Covers JKUAT campus, Juja town, Kalimoni, Gachororo & surrounding streets</p>
              </div>
            </div>

            {/* From */}
            <div>
              <label className="block text-sm font-medium text-gray-700 mb-2">From</label>
              <div className={`bg-white rounded-lg border p-4 ${locationError ? 'border-red-300 bg-red-50' : 'border-gray-200'}`}>
                <div className="flex items-center justify-between">
                  <div className="flex items-center flex-1 min-w-0">
                    <div className={`w-3 h-3 rounded-full mr-3 flex-shrink-0 ${
                      isGettingLoc ? 'bg-yellow-500 animate-pulse' : startCoords ? 'bg-blue-500' : 'bg-red-500'
                    }`} />
                    <div className="flex-1 min-w-0">
                      <p className={`font-medium truncate ${locationError ? 'text-red-700' : 'text-gray-900'}`}>
                        {startLocation}
                      </p>
                      {startCoords && (
                        <p className="text-xs text-gray-400 mt-0.5">
                          {startCoords.lat.toFixed(5)}, {startCoords.lng.toFixed(5)}
                        </p>
                      )}
                      {locationError && <p className="text-xs text-red-600 mt-1">{locationError}</p>}
                    </div>
                  </div>
                  <Button
                    onClick={requestCurrentLocation}
                    variant="outline" size="sm" disabled={isGettingLoc}
                    className="ml-3 flex-shrink-0 flex items-center"
                  >
                    <LocateFixed className={`w-4 h-4 mr-1 ${isGettingLoc ? 'animate-spin' : ''}`} />
                    {isGettingLoc ? 'Getting...' : 'Refresh'}
                  </Button>
                </div>
              </div>

              {/* ── Manual location fallback ───────────────────────────────────
                  If GPS is stuck, user can pick their location from the same
                  known-locations list so they can still plan a route. ────── */}
              {!isGettingLoc && !startCoords && (
                <div className="mt-2 bg-orange-50 border border-orange-200 rounded-lg p-3">
                  <p className="text-xs font-medium text-orange-900 mb-2">
                    Can't get GPS? Set your location manually:
                  </p>
                  <select
                    className="w-full text-sm border border-orange-300 rounded-lg p-2 bg-white"
                    defaultValue=""
                    onChange={e => {
                      const loc = JUJA_LOCATIONS.find(l => l.name === e.target.value);
                      if (loc) {
                        setStartCoords({ lat: loc.lat, lng: loc.lng });
                        setStartLocation(`📍 ${loc.name}`);
                        setLocationError('');
                      }
                    }}
                  >
                    <option value="" disabled>Select your current location…</option>
                    {JUJA_LOCATIONS.map((l, i) => (
                      <option key={i} value={l.name}>{l.name}</option>
                    ))}
                  </select>
                </div>
              )}
            </div>

            {/* To */}
            <div className="relative">
              <label className="block text-sm font-medium text-gray-700 mb-2">
                To <span className="text-gray-400 font-normal">(search Juja locations)</span>
              </label>
              <input
                type="text"
                value={destination}
                onChange={e => handleDestinationChange(e.target.value)}
                onFocus={() => destination.length >= 2 && setShowSuggestions(suggestions.length > 0)}
                placeholder="e.g. Library, City Mall, Gachororo..."
                autoComplete="off"
                className={`w-full p-4 border rounded-lg focus:ring-2 focus:ring-blue-500 focus:border-blue-500 ${
                  destConfirmed ? 'border-green-400 bg-green-50' : 'border-gray-200'
                }`}
              />

              {/* Confirmation indicator */}
              {destination.length > 0 && (
                <p className={`text-xs mt-1 flex items-center gap-1 ${destConfirmed ? 'text-green-600' : 'text-yellow-600'}`}>
                  <MapPin className="w-3 h-3" />
                  {destConfirmed
                    ? `✓ Confirmed: ${destNameRef.current}`
                    : 'Select a location from the list below'}
                </p>
              )}

              {/* Dropdown */}
              {showSuggestions && suggestions.length > 0 && (
                <div className="absolute z-50 w-full mt-1 bg-white border border-gray-200 rounded-lg shadow-lg max-h-72 overflow-y-auto">
                  {suggestions.map((s, i) => (
                    <button
                      key={i}
                      type="button"
                      onClick={() => handleSelectSuggestion(s)}
                      className="w-full px-4 py-3 text-left hover:bg-blue-50 border-b border-gray-100 last:border-0 transition-colors"
                    >
                      <div className="flex items-start gap-3">
                        <MapPin className="w-4 h-4 text-blue-500 mt-0.5 flex-shrink-0" />
                        <div className="min-w-0">
                          <p className="font-medium text-gray-900 truncate">{s.name}</p>
                          <p className="text-xs text-gray-500">{s.description}</p>
                          <p className="text-xs text-blue-500 capitalize">{s.type}</p>
                        </div>
                      </div>
                    </button>
                  ))}
                </div>
              )}

              {showSuggestions && suggestions.length === 0 && destination.length >= 2 && (
                <div className="absolute z-50 w-full mt-1 bg-white border border-gray-200 rounded-lg shadow-lg p-4 text-center text-sm text-gray-500">
                  No locations found. Try shorter or different keywords.
                </div>
              )}
            </div>

            {/* Preferences */}
            <div className="bg-blue-50 border border-blue-200 rounded-lg p-4">
              <h3 className="font-medium text-blue-900 mb-3">Safety Preferences</h3>
              <div className="space-y-2">
                {([
                  ['wellLit',           'Prefer well-lit paths'],
                  ['avoidConstruction', 'Avoid construction zones'],
                  ['highTraffic',       'Stay in high-traffic areas'],
                  ['emergencyStations', 'Include emergency stations'],
                ] as [keyof RoutePreferences, string][]).map(([key, label]) => (
                  <label key={key} className="flex items-center gap-2 cursor-pointer">
                    <input
                      type="checkbox"
                      checked={preferences[key]}
                      onChange={() => setPreferences(p => ({ ...p, [key]: !p[key] }))}
                      className="rounded text-blue-600"
                    />
                    <span className="text-sm text-blue-800">{label}</span>
                  </label>
                ))}
              </div>
            </div>

            {/* Plan button */}
            <Button
              onClick={handlePlanRoute}
              disabled={!destConfirmed || isLoading || !startCoords || isGettingLoc}
              className="w-full h-12 text-base font-semibold bg-blue-500 hover:bg-blue-600 disabled:opacity-50"
            >
              {isLoading
                ? <><Loader2 className="w-5 h-5 mr-2 animate-spin" />Calculating routes...</>
                : <><Navigation className="w-5 h-5 mr-2" />Plan Safe Route</>
              }
            </Button>

            {locationError && (
              <div className="bg-yellow-50 border border-yellow-200 rounded-lg p-4">
                <div className="flex items-start gap-3">
                  <AlertTriangle className="w-5 h-5 text-yellow-600 mt-0.5 flex-shrink-0" />
                  <div>
                    <h3 className="font-medium text-yellow-900 mb-1">Location Required</h3>
                    <ul className="text-sm text-yellow-800 list-disc list-inside space-y-1">
                      <li>Enable location services in device settings</li>
                      <li>Allow location access when browser prompts</li>
                      <li>Make sure GPS is on</li>
                    </ul>
                  </div>
                </div>
              </div>
            )}

          </div>
        ) : (
          <div className="space-y-5">

            {/* Back + summary */}
            <div className="flex items-center justify-between">
              <button
                onClick={() => { setShowRoutes(false); }}
                className="flex items-center text-blue-600 hover:text-blue-700 text-sm font-medium"
              >
                <ArrowLeft className="w-4 h-4 mr-1" /> Change destination
              </button>
              <div className="text-right">
                <p className="text-sm font-medium text-gray-900 truncate max-w-[180px]">→ {destNameRef.current || destination}</p>
                <p className="text-xs text-gray-500">From: Your Location</p>
              </div>
            </div>

            {/* Route cards */}
            {routes.map(route => (
              <div
                key={route.id}
                className={`bg-white rounded-lg border-2 p-4 ${route.recommended ? 'border-green-500' : 'border-gray-200'}`}
              >
                {route.recommended && (
                  <div className="flex items-center mb-2">
                    <Star className="w-4 h-4 text-green-500 mr-1" />
                    <span className="text-sm font-medium text-green-700">Recommended</span>
                  </div>
                )}
                <div className="flex items-start justify-between mb-3">
                  <div>
                    <h3 className="font-semibold text-gray-900 flex items-center gap-2">
                      <Route className="w-5 h-5 text-gray-500" />
                      {route.name}
                    </h3>
                    <div className="flex items-center mt-1 gap-4">
                      <span className="flex items-center text-sm text-gray-600">
                        <Clock className="w-4 h-4 mr-1" />{fmtDuration(route.duration)}
                      </span>
                      <span className="flex items-center text-sm text-gray-600">
                        <MapPin className="w-4 h-4 mr-1" />{fmtDistance(route.distance)}
                      </span>
                    </div>
                  </div>
                  <div className={`inline-flex items-center px-2 py-1 rounded-full text-xs font-medium ${
                    route.safetyScore >= 90 ? 'text-green-700 bg-green-100' :
                    route.safetyScore >= 80 ? 'text-yellow-700 bg-yellow-100' :
                    'text-orange-700 bg-orange-100'
                  }`}>
                    <Shield className="w-3 h-3 mr-1" />{route.safetyScore}% Safe
                  </div>
                </div>

                <div className="flex flex-wrap gap-1 mb-4">
                  {route.features.map((f, i) => (
                    <span key={i} className="inline-flex items-center px-2 py-0.5 bg-gray-100 text-gray-700 text-xs rounded-full">
                      {f.includes('traffic') && <TrendingUp className="w-3 h-3 mr-1" />}
                      {f}
                    </span>
                  ))}
                </div>

                <Button
                  onClick={() => handleSelectRoute(route)}
                  className={`w-full ${route.recommended ? 'bg-green-500 hover:bg-green-600' : 'bg-blue-500 hover:bg-blue-600'}`}
                >
                  <Navigation className="w-4 h-4 mr-2" />Start Navigation
                </Button>
              </div>
            ))}

            <div className="bg-yellow-50 border border-yellow-200 rounded-lg p-4 flex items-start gap-3">
              <AlertTriangle className="w-5 h-5 text-yellow-600 mt-0.5 flex-shrink-0" />
              <p className="text-sm text-yellow-800">
                Stay alert, walk with confidence, and trust your instincts. If something feels unsafe, find a public area or call for help.
              </p>
            </div>

          </div>
        )}
      </div>

      <BottomNavigation />
    </div>
  );
};

export default RoutePlanner;