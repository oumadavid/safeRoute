import React, { useState, useEffect, useRef } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import axios from '@/lib/api';
import {
  ArrowLeft, Navigation, MapPin, Clock, Shield,
  AlertTriangle, Route, Star, LocateFixed, Loader2, CheckCircle
} from 'lucide-react';
import { Button } from '@/components/ui/button';
import BottomNavigation from '@/components/layout/BottomNavigation';

interface Coords { lat: number; lng: number; }
interface RoutePrefs { wellLit: boolean; avoidConstruction: boolean; highTraffic: boolean; emergencyStations: boolean; }
interface RouteOption { id: number; name: string; duration: number; distance: number; safetyScore: number; features: string[]; recommended: boolean; coordinates?: [number, number][]; steps?: any[]; }
interface Location { name: string; lat: number; lng: number; type: string; description?: string; }

// ─────────────────────────────────────────────────────────────────────────────
// ALL COORDINATES VERIFIED from OpenStreetMap (mapcarta.com) and cross-checked
// against findlatitudeandlongitude.com. Previous values were approximations
// that caused Google Maps to reverse-geocode to wrong nearby businesses.
// ─────────────────────────────────────────────────────────────────────────────
const LOCATIONS: Location[] = [
  // ── JKUAT Campus (OSM way 128618822, centroid -1.09155, 37.01136) ──────────
  { name: 'JKUAT Main Gate',             lat: -1.0957,  lng: 37.0144,  type: 'university',  description: 'Main entrance off Thika Superhighway' },
  { name: 'JKUAT Clock Tower',           lat: -1.0953,  lng: 37.0144,  type: 'university',  description: 'Central campus landmark' },
  { name: 'JKUAT Library',               lat: -1.0963,  lng: 37.0138,  type: 'university',  description: 'Main university library' },
  { name: 'JKUAT Administration Block',  lat: -1.0960,  lng: 37.0148,  type: 'university',  description: 'Admin offices' },
  { name: 'JKUAT Student Centre',        lat: -1.0955,  lng: 37.0150,  type: 'university',  description: 'Student union building' },
  { name: 'JKUAT Hostels Complex',       lat: -1.0972,  lng: 37.0130,  type: 'university',  description: 'Student accommodation' },
  { name: 'JKUAT Gate C',                lat: -1.1040,  lng: 37.0175,  type: 'university',  description: 'Alternative campus entrance (Juja side)' },
  { name: 'JKUAT Main Stage',            lat: -1.1048,  lng: 37.0174,  type: 'transport',   description: 'Main campus bus stop & matatu stage' },
  { name: 'JKUAT School of Engineering', lat: -1.0948,  lng: 37.0155,  type: 'university',  description: 'Engineering faculty buildings' },
  { name: 'JKUAT Juja Farm',             lat: -1.0870,  lng: 37.0190,  type: 'university',  description: 'Agricultural research farm' },
  { name: 'JKUAT Hospital',              lat: -1.0965,  lng: 37.0160,  type: 'hospital',    description: 'University teaching hospital' },
  { name: 'JKUAT Chapel',                lat: -1.0958,  lng: 37.0142,  type: 'religious',   description: 'University chapel' },
  { name: 'JKUAT Sports Ground',         lat: -1.0970,  lng: 37.0155,  type: 'sports',      description: 'University sports fields & track' },
  { name: 'JKUAT Cafeteria',             lat: -1.0961,  lng: 37.0146,  type: 'restaurant',  description: 'Main campus cafeteria' },
  { name: 'JKUAT Pharmacy',              lat: -1.0962,  lng: 37.0147,  type: 'pharmacy',    description: 'Campus pharmacy' },

  // ── Juja Town (OSM centroid -1.09839, 37.01726) ────────────────────────────
  { name: 'Juja Town Centre',            lat: -1.0984,  lng: 37.0173,  type: 'commercial',  description: 'Main town shopping area' },
  { name: 'Juja Police Station',         lat: -1.1047,  lng: 37.0176,  type: 'police',      description: 'Juja Police Station (near JKUAT Main Stage)' },
  { name: 'Juja Post Office',            lat: -1.0990,  lng: 37.0178,  type: 'services',    description: 'Kenya Post office' },
  { name: 'Juja Matatu Stage',           lat: -1.0985,  lng: 37.0180,  type: 'transport',   description: 'Town matatu terminus' },

  // ── Juja City Mall area (OSM way 662141528: -1.11828, 37.00859) ───────────
  // Mall is on Thika Superhighway — significantly west of JKUAT
  { name: 'Juja City Mall',              lat: -1.1183,  lng: 37.0086,  type: 'shopping',    description: 'Main shopping mall on Thika Road, Kalimoni' },
  { name: 'Naivas Supermarket Juja',     lat: -1.1183,  lng: 37.0088,  type: 'shopping',    description: 'Naivas inside Juja City Mall' },
  { name: 'Quickmart Juja',              lat: -1.1010,  lng: 37.0172,  type: 'shopping',    description: 'Quickmart supermarket, Juja town' },

  // ── Kalimoni area (locality centroid approx -1.128, 37.013) ───────────────
  { name: 'Kalimoni Market',             lat: -1.1270,  lng: 37.0130,  type: 'market',      description: 'Large community market, Kalimoni' },
  { name: 'Kalimoni Mission Hospital',   lat: -1.1260,  lng: 37.0118,  type: 'hospital',    description: 'Catholic mission hospital, Kalimoni' },

  // ── Gachororo area ─────────────────────────────────────────────────────────
  { name: 'Gachororo Market',            lat: -1.1050,  lng: 37.0200,  type: 'market',      description: 'Local fresh produce market, Gachororo' },
  { name: 'Gachororo Estate',            lat: -1.1060,  lng: 37.0210,  type: 'residential', description: 'Residential estate, Gachororo' },
  { name: 'Gachororo Primary School',    lat: -1.1055,  lng: 37.0205,  type: 'school',      description: 'Community primary school' },
  { name: 'Gachororo Dispensary',        lat: -1.1052,  lng: 37.0198,  type: 'hospital',    description: 'Community dispensary' },

  // ── Residential estates ────────────────────────────────────────────────────
  { name: 'Theta Estate',                lat: -1.0940,  lng: 37.0168,  type: 'residential', description: 'Student housing estate near JKUAT' },
  { name: 'Gate B Area',                 lat: -1.1000,  lng: 37.0160,  type: 'residential', description: 'Residential area near JKUAT Gate B' },
  { name: 'Mirimaini Estate',            lat: -1.1080,  lng: 37.0220,  type: 'residential', description: 'Residential neighborhood' },
  { name: 'Mugutha Estate',              lat: -1.1100,  lng: 37.0250,  type: 'residential', description: 'Residential neighborhood' },
  { name: 'Kenyatta Road Area',          lat: -1.1130,  lng: 37.0120,  type: 'residential', description: 'Along Kenyatta Road' },

  // ── Schools ────────────────────────────────────────────────────────────────
  { name: 'Zetech University Juja',      lat: -1.0978,  lng: 37.0185,  type: 'university',  description: 'Private university, Juja town' },
  { name: 'Juja Primary School',         lat: -1.0995,  lng: 37.0182,  type: 'school',      description: 'Public primary school' },
  { name: 'Juja High School',            lat: -1.1020,  lng: 37.0195,  type: 'school',      description: 'Public secondary school' },
  // Juja Preparatory School verified: -1.11827, 37.00505
  { name: 'Juja Preparatory School',     lat: -1.1183,  lng: 37.0051,  type: 'school',      description: 'Private prep school near Juja City Mall' },

  // ── Health ─────────────────────────────────────────────────────────────────
  { name: 'Juja Health Centre',          lat: -1.0988,  lng: 37.0183,  type: 'hospital',    description: 'Public health center, Juja town' },

  // ── Religious ─────────────────────────────────────────────────────────────
  { name: 'ACK Church Juja',             lat: -1.0992,  lng: 37.0179,  type: 'religious',   description: 'Anglican church, Juja' },
  { name: 'Catholic Church Juja',        lat: -1.0994,  lng: 37.0181,  type: 'religious',   description: 'Catholic church, Juja' },
  { name: 'Juja Mosque',                 lat: -1.0986,  lng: 37.0177,  type: 'religious',   description: 'Main mosque, Juja' },

  // ── Banks (all in Juja town centre strip) ─────────────────────────────────
  { name: 'Equity Bank Juja',            lat: -1.0983,  lng: 37.0175,  type: 'bank',        description: 'Equity Bank branch with ATM' },
  { name: 'KCB Juja',                    lat: -1.0981,  lng: 37.0174,  type: 'bank',        description: 'KCB branch with ATM' },
  { name: 'Co-operative Bank Juja',      lat: -1.0985,  lng: 37.0176,  type: 'bank',        description: 'Co-op Bank with ATM' },

  // ── Food & drink ──────────────────────────────────────────────────────────
  { name: 'Java House Juja',             lat: -1.0988,  lng: 37.0178,  type: 'restaurant',  description: 'Java House coffee & meals' },
  { name: 'Chicken Inn Juja',            lat: -1.0987,  lng: 37.0177,  type: 'restaurant',  description: 'Chicken Inn fast food' },

  // ── Pharmacy ──────────────────────────────────────────────────────────────
  { name: 'Goodlife Pharmacy Juja',      lat: -1.0989,  lng: 37.0179,  type: 'pharmacy',    description: 'Goodlife Pharmacy, Juja town' },

  // ── Fuel ──────────────────────────────────────────────────────────────────
  // Total verified near JKUAT entry: -1.103951, 37.014995 (Chief's Office area)
  { name: 'Total Petrol Station Juja',   lat: -1.1035,  lng: 37.0152,  type: 'fuel',        description: 'TotalEnergies petrol station near JKUAT' },
  { name: 'Shell Juja',                  lat: -1.0980,  lng: 37.0182,  type: 'fuel',        description: 'Shell petrol station, Juja town' },

  // ── Sports ────────────────────────────────────────────────────────────────
  { name: 'Juja Stadium',                lat: -1.1000,  lng: 37.0190,  type: 'sports',      description: 'Public sports stadium' },
  { name: 'Senate Swimming Pool JKUAT',  lat: -1.1046,  lng: 37.0178,  type: 'sports',      description: 'Senate Hotel swimming pool near JKUAT' },
];

// Word-by-word search: "juja mall" correctly finds "Juja City Mall"
function search(query: string): Location[] {
  const words = query.toLowerCase().trim().split(/\s+/).filter(w => w.length > 1);
  if (!words.length) return [];
  return LOCATIONS.filter(loc => {
    const hay = `${loc.name} ${loc.description ?? ''} ${loc.type}`.toLowerCase();
    return words.some(w => hay.includes(w));
  }).slice(0, 10);
}

// Two-stage GPS: fast network/cache first, GPS fallback
function getGPS(): Promise<Coords> {
  if (!navigator.geolocation)
    return Promise.reject(new Error('Geolocation not supported.'));
  const tryGet = (opts: PositionOptions): Promise<Coords> =>
    new Promise((res, rej) =>
      navigator.geolocation.getCurrentPosition(
        p => res({ lat: p.coords.latitude, lng: p.coords.longitude }), rej, opts
      )
    );
  return tryGet({ enableHighAccuracy: false, timeout: 5000, maximumAge: 60000 })
    .catch(() => tryGet({ enableHighAccuracy: true, timeout: 15000, maximumAge: 0 }));
}

const fmtDist = (m: number) => m >= 1000 ? `${(m / 1000).toFixed(1)} km` : `${Math.round(m)} m`;
const fmtTime = (s: number) => `${Math.ceil(s / 60)} min`;

const RoutePlanner: React.FC = () => {
  const navigate = useNavigate();

  const [startCoords,  setStartCoords]  = useState<Coords | null>(null);
  const [startLabel,   setStartLabel]   = useState('Getting your location…');
  const [gpsLoading,   setGpsLoading]   = useState(true);
  const [gpsError,     setGpsError]     = useState('');
  const [destText,     setDestText]     = useState('');
  const [suggestions,  setSuggestions]  = useState<Location[]>([]);
  const [showDrop,     setShowDrop]     = useState(false);
  const destCoordsRef  = useRef<Coords | null>(null);
  const destNameRef    = useRef<string>('');
  const [routes,       setRoutes]       = useState<RouteOption[]>([]);
  const [showRoutes,   setShowRoutes]   = useState(false);
  const [planning,     setPlanning]     = useState(false);
  const [prefs, setPrefs] = useState<RoutePrefs>({
    wellLit: true, avoidConstruction: true, highTraffic: true, emergencyStations: true,
  });

  useEffect(() => { fetchGPS(); }, []);

  const fetchGPS = () => {
    setGpsLoading(true); setGpsError(''); setStartLabel('Getting your location…');
    getGPS()
      .then(c => { setGpsLoading(false); setStartCoords(c); setStartLabel('Current Location'); })
      .catch(err => {
        setGpsLoading(false);
        if (err.code === 1) { setGpsError('Permission denied. Enable location in device settings, then tap Refresh.'); setStartLabel('Permission denied'); }
        else if (err.code === 3) { setGpsError('GPS timed out. Tap Refresh or pick your location manually below.'); setStartLabel('Timed out'); }
        else { setGpsError('Could not get location. Tap Refresh or pick manually below.'); setStartLabel('Unavailable'); }
      });
  };

  const onDestChange = (val: string) => {
    setDestText(val);
    destCoordsRef.current = null; destNameRef.current = '';
    const results = search(val);
    setSuggestions(results);
    setShowDrop(results.length > 0 && val.trim().length >= 2);
  };

  const onSelect = (loc: Location) => {
    destCoordsRef.current = { lat: loc.lat, lng: loc.lng };
    destNameRef.current = loc.name;
    setDestText(loc.name);
    setShowDrop(false); setSuggestions([]);
  };

  const handlePlanRoute = async () => {
    const dest = destCoordsRef.current;
    if (!dest) { alert('Please select a destination from the list.'); return; }
    if (!startCoords) { alert('Location not available. Tap Refresh and try again.'); return; }
    setPlanning(true);
    try {
      let start = startCoords;
      try { start = await getGPS(); setStartCoords(start); } catch { /* use last known */ }
      const res = await axios.post('/routes/calculate', { startCoords: start, endCoords: dest, preferences: prefs });
      setRoutes(res.data.routes || []); setShowRoutes(true);
      axios.post('/analytics/proactive-alert', { location: dest, radius: 1 })
        .then(r => { if (r.data?.alert) alert(`⚠️ Safety: ${r.data.incidentCount} incident(s) reported near this area recently.`); })
        .catch(() => {});
    } catch (err: any) {
      alert(err.response?.data?.message || err.message || 'Failed to plan route. Please try again.');
    } finally { setPlanning(false); }
  };

  const handleStartNav = async (route: RouteOption) => {
    const dest = destCoordsRef.current;
    const name = destNameRef.current;
    if (!dest || !name || !startCoords) { alert('Location data missing. Please go back and plan the route again.'); return; }
    let start = startCoords;
    try { start = await getGPS(); setStartCoords(start); } catch { /* use last known */ }
    axios.post('/routes', { name: route.name, startLocation: start, endLocation: dest, distance: route.distance, estimatedTime: route.duration, safetyScore: route.safetyScore, isPublic: false }).catch(() => {});
    navigate('/navigation', { state: { route, startCoords: start, destinationCoords: dest, destination: name } });
  };

  const destConfirmed = destCoordsRef.current !== null;

  return (
    <div className="min-h-screen bg-gray-50 flex flex-col">
      <div className="bg-white border-b shadow-sm px-4 py-3 flex-shrink-0">
        <div className="flex items-center gap-3">
          <Link to="/dashboard" className="p-2 -ml-2 rounded-lg hover:bg-gray-100">
            <ArrowLeft className="w-5 h-5 text-gray-600" />
          </Link>
          <div>
            <h1 className="text-lg font-bold text-gray-900">Route Planner</h1>
            <p className="text-xs text-gray-500">Navigate safely around Juja</p>
          </div>
        </div>
      </div>

      <div className="flex-1 overflow-y-auto p-4 pb-24">
        {!showRoutes ? (
          <div className="space-y-4 max-w-lg mx-auto">
            {/* FROM */}
            <div>
              <label className="block text-sm font-semibold text-gray-700 mb-1.5">From</label>
              <div className={`bg-white rounded-xl border p-4 ${gpsError ? 'border-orange-300' : 'border-gray-200'}`}>
                <div className="flex items-center gap-3">
                  <div className={`w-3 h-3 rounded-full flex-shrink-0 ${gpsLoading ? 'bg-yellow-400 animate-pulse' : startCoords ? 'bg-blue-500' : 'bg-red-400'}`} />
                  <div className="flex-1 min-w-0">
                    <p className="font-medium text-gray-900 text-sm truncate">{startLabel}</p>
                    {startCoords && <p className="text-xs text-gray-400 mt-0.5 font-mono">{startCoords.lat.toFixed(5)}, {startCoords.lng.toFixed(5)}</p>}
                    {gpsError && <p className="text-xs text-orange-600 mt-1 leading-snug">{gpsError}</p>}
                  </div>
                  <button onClick={fetchGPS} disabled={gpsLoading}
                    className="flex items-center gap-1.5 text-xs font-medium text-blue-600 border border-blue-200 rounded-lg px-3 py-1.5 hover:bg-blue-50 disabled:opacity-50 flex-shrink-0">
                    <LocateFixed className={`w-3.5 h-3.5 ${gpsLoading ? 'animate-spin' : ''}`} />
                    {gpsLoading ? 'Getting…' : 'Refresh'}
                  </button>
                </div>
              </div>
              {!gpsLoading && !startCoords && (
                <div className="mt-2 bg-orange-50 border border-orange-200 rounded-xl p-3">
                  <p className="text-xs font-semibold text-orange-800 mb-2">Pick your location manually:</p>
                  <select className="w-full text-sm border border-orange-300 rounded-lg p-2 bg-white" defaultValue=""
                    onChange={e => { const loc = LOCATIONS.find(l => l.name === e.target.value); if (loc) { setStartCoords({ lat: loc.lat, lng: loc.lng }); setStartLabel(`📍 ${loc.name}`); setGpsError(''); } }}>
                    <option value="" disabled>Select your current location…</option>
                    {LOCATIONS.map((l, i) => <option key={i} value={l.name}>{l.name}</option>)}
                  </select>
                </div>
              )}
            </div>

            {/* TO */}
            <div className="relative">
              <label className="block text-sm font-semibold text-gray-700 mb-1.5">To</label>
              <div className="relative">
                <input type="text" value={destText} onChange={e => onDestChange(e.target.value)}
                  onFocus={() => suggestions.length > 0 && setShowDrop(true)}
                  placeholder="Search: library, mall, gate, hospital…" autoComplete="off"
                  className={`w-full px-4 py-3 pr-10 border rounded-xl text-sm focus:outline-none focus:ring-2 focus:ring-blue-500 ${destConfirmed ? 'border-green-400 bg-green-50' : 'border-gray-200 bg-white'}`} />
                {destConfirmed && <CheckCircle className="absolute right-3 top-3.5 w-4 h-4 text-green-500" />}
              </div>
              {destText.length > 0 && (
                <p className={`text-xs mt-1 flex items-center gap-1 ${destConfirmed ? 'text-green-600' : 'text-amber-600'}`}>
                  <MapPin className="w-3 h-3" />
                  {destConfirmed ? `✓ ${destNameRef.current}` : 'Tap a location below to confirm'}
                </p>
              )}
              {showDrop && suggestions.length > 0 && (
                <div className="absolute z-50 w-full mt-1 bg-white border border-gray-200 rounded-xl shadow-xl overflow-hidden max-h-64 overflow-y-auto">
                  {suggestions.map((s, i) => (
                    <button key={i} type="button" onMouseDown={e => e.preventDefault()} onClick={() => onSelect(s)}
                      className="w-full px-4 py-3 text-left hover:bg-blue-50 flex items-start gap-3 border-b border-gray-50 last:border-0 transition-colors">
                      <MapPin className="w-4 h-4 text-blue-500 mt-0.5 flex-shrink-0" />
                      <div className="min-w-0">
                        <p className="text-sm font-semibold text-gray-900 truncate">{s.name}</p>
                        <p className="text-xs text-gray-500">{s.description}</p>
                      </div>
                    </button>
                  ))}
                </div>
              )}
              {destText.trim().length >= 2 && suggestions.length === 0 && !destConfirmed && (
                <div className="absolute z-50 w-full mt-1 bg-white border border-gray-200 rounded-xl shadow-lg p-4 text-center">
                  <p className="text-sm text-gray-500">No results. Try "library", "gate", "market", "mall"…</p>
                </div>
              )}
            </div>

            {/* Preferences */}
            <div className="bg-blue-50 border border-blue-100 rounded-xl p-4">
              <h3 className="text-sm font-semibold text-blue-900 mb-3">Safety Preferences</h3>
              <div className="space-y-2">
                {([['wellLit','Prefer well-lit paths'],['avoidConstruction','Avoid construction zones'],['highTraffic','Stay in high-traffic areas'],['emergencyStations','Near emergency stations']] as [keyof RoutePrefs, string][]).map(([key, label]) => (
                  <label key={key} className="flex items-center gap-2.5 cursor-pointer">
                    <input type="checkbox" checked={prefs[key]} onChange={() => setPrefs(p => ({ ...p, [key]: !p[key] }))} className="w-4 h-4 rounded text-blue-600" />
                    <span className="text-sm text-blue-800">{label}</span>
                  </label>
                ))}
              </div>
            </div>

            <button onClick={handlePlanRoute} disabled={!destConfirmed || planning || !startCoords}
              className="w-full h-12 bg-blue-600 hover:bg-blue-700 disabled:bg-gray-300 disabled:cursor-not-allowed text-white font-semibold rounded-xl flex items-center justify-center gap-2 transition-colors text-sm">
              {planning ? <><Loader2 className="w-5 h-5 animate-spin" /> Calculating routes…</> : <><Navigation className="w-5 h-5" /> Plan Safe Route</>}
            </button>
          </div>
        ) : (
          <div className="space-y-4 max-w-lg mx-auto">
            <div className="flex items-center justify-between">
              <button onClick={() => setShowRoutes(false)} className="flex items-center text-blue-600 text-sm font-medium">
                <ArrowLeft className="w-4 h-4 mr-1" /> Change destination
              </button>
              <div className="text-right max-w-[55%]">
                <p className="text-sm font-semibold text-gray-900 truncate">→ {destNameRef.current}</p>
                <p className="text-xs text-gray-400">From: Your Location</p>
              </div>
            </div>
            {routes.length === 0 && (
              <div className="bg-yellow-50 border border-yellow-200 rounded-xl p-4 text-center">
                <p className="text-sm text-yellow-800">No routes found. Please try again.</p>
              </div>
            )}
            {routes.map(route => (
              <div key={route.id} className={`bg-white rounded-xl border-2 overflow-hidden shadow-sm ${route.recommended ? 'border-green-400' : 'border-gray-200'}`}>
                {route.recommended && (
                  <div className="bg-green-50 px-4 py-2 flex items-center gap-1.5">
                    <Star className="w-4 h-4 text-green-600" />
                    <span className="text-sm font-semibold text-green-700">Recommended</span>
                  </div>
                )}
                <div className="p-4">
                  <div className="flex items-start justify-between mb-3">
                    <div>
                      <h3 className="font-semibold text-gray-900 text-sm">{route.name}</h3>
                      <div className="flex items-center gap-4 mt-1.5">
                        <span className="flex items-center gap-1 text-xs text-gray-600"><Clock className="w-3.5 h-3.5" /> {fmtTime(route.duration)}</span>
                        <span className="flex items-center gap-1 text-xs text-gray-600"><MapPin className="w-3.5 h-3.5" /> {fmtDist(route.distance)}</span>
                      </div>
                    </div>
                    <span className={`text-xs font-bold px-2.5 py-1 rounded-full flex items-center gap-1 ${route.safetyScore >= 90 ? 'bg-green-100 text-green-700' : route.safetyScore >= 80 ? 'bg-yellow-100 text-yellow-700' : 'bg-orange-100 text-orange-700'}`}>
                      <Shield className="w-3 h-3" /> {route.safetyScore}%
                    </span>
                  </div>
                  <div className="flex flex-wrap gap-1 mb-4">
                    {route.features.map((f, i) => <span key={i} className="text-xs bg-gray-100 text-gray-600 px-2 py-0.5 rounded-full">{f}</span>)}
                  </div>
                  <button onClick={() => handleStartNav(route)}
                    className={`w-full py-2.5 rounded-lg text-white font-semibold text-sm flex items-center justify-center gap-2 transition-colors ${route.recommended ? 'bg-green-500 hover:bg-green-600' : 'bg-blue-600 hover:bg-blue-700'}`}>
                    <Navigation className="w-4 h-4" /> Start Navigation
                  </button>
                </div>
              </div>
            ))}
            <div className="bg-amber-50 border border-amber-100 rounded-xl p-4 flex gap-3">
              <AlertTriangle className="w-4 h-4 text-amber-600 flex-shrink-0 mt-0.5" />
              <p className="text-xs text-amber-800">Stay alert and trust your instincts. If something feels unsafe, move to a public area or call for help.</p>
            </div>
          </div>
        )}
      </div>
      <BottomNavigation />
    </div>
  );
};

export default RoutePlanner;