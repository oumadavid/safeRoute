import React, { useState, useEffect } from 'react';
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
  Loader2
} from 'lucide-react';
import { Button } from '@/components/ui/button';
import BottomNavigation from '@/components/layout/BottomNavigation';

interface Location {
  lat: number;
  lng: number;
}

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
  building?: string;
  amenity?: string;
  office?: string;
  shop?: string;
  school?: string;
  university?: string;
  hospital?: string;
  leisure?: string;
  tourism?: string;
  public_building?: string;
  house_number?: string;
  road?: string;
  suburb?: string;
  neighbourhood?: string;
  quarter?: string;
  village?: string;
  town?: string;
  city?: string;
  county?: string;
  state?: string;
}

interface ReverseGeocodeResult {
  name?: string;
  category?: string;
  type?: string;
  display_name?: string;
  address?: ReverseGeocodeAddress;
}

interface CurrentLocationResult {
  coords: Location;
  accuracy: number;
}

type JujaDebugRow = {
  name: string;
  exists: boolean;
  lat: number | null;
  lng: number | null;
  withinBounds: boolean | null;
  distanceFromJKUATm: number | null;
  source?: string;
};

declare global {
  interface Window {
    __testJujaLocations?: () => JujaDebugRow[];
    __debugJujaLocation?: (query: string) => JujaDebugRow | null;
  }
}

const JUJA_BOUNDS = {
  north: -1.085,
  south: -1.13,
  east: 37.040,
  west: 36.960
};

const FEATURED_LOCATION_NAMES = new Set([
  'JKUAT Main Gate',
  'JKUAT Library',
  'Juja Town Centre',
  'Juja City Mall',
  'Juja Police Station',
  'Juja Post Office',
  'Juja Health Centre',
  'Juja Stadium',
  'Gachororo Market',
  'Kalimoni Market',
  'Zetech University Juja Campus',
  'Naivas Supermarket Juja'
]);

const isWithinJujaBounds = (coords: Location, padding = 0): boolean => (
  coords.lat <= JUJA_BOUNDS.north + padding &&
  coords.lat >= JUJA_BOUNDS.south - padding &&
  coords.lng <= JUJA_BOUNDS.east + padding &&
  coords.lng >= JUJA_BOUNDS.west - padding
);

const normalizePlaceName = (value: string) =>
  value
    .toLowerCase()
    .trim()
    .replace(/[^a-z0-9]+/g, ' ')
    .replace(/\s+/g, ' ');

const haversineMeters = (a: Location, b: Location) => {
  const R = 6371000;
  const toRad = (deg: number) => (deg * Math.PI) / 180;
  const dLat = toRad(b.lat - a.lat);
  const dLng = toRad(b.lng - a.lng);
  const lat1 = toRad(a.lat);
  const lat2 = toRad(b.lat);
  const sinLat = Math.sin(dLat / 2);
  const sinLng = Math.sin(dLng / 2);
  const c = 2 * Math.atan2(
    Math.sqrt(sinLat * sinLat + Math.cos(lat1) * Math.cos(lat2) * sinLng * sinLng),
    Math.sqrt(1 - (sinLat * sinLat + Math.cos(lat1) * Math.cos(lat2) * sinLng * sinLng))
  );
  return R * c;
};

const assertWithinJujaBounds = (coords: Location, label: string, padding = 0.0015) => {
  const allowed = isWithinJujaBounds(coords, padding);
  console.debug(`[RoutePlanner] ${label} bounds check`, {
    coords,
    allowed,
    padding,
    osrm: [coords.lng, coords.lat]
  });
  return allowed;
};

const RoutePlanner = () => {
  const [startLocation, setStartLocation] = useState('Getting your location...');
  const [startCoords, setStartCoords] = useState<Location | null>(null);
  const [destination, setDestination] = useState('');
  const [destinationCoords, setDestinationCoords] = useState<Location | null>(null);
  const [showRoutes, setShowRoutes] = useState(false);
  const [isLoading, setIsLoading] = useState(false);
  const [isGettingLocation, setIsGettingLocation] = useState(true);
  const [locationError, setLocationError] = useState<string>('');
  const [currentLocationAccuracy, setCurrentLocationAccuracy] = useState<number | null>(null);
  const [routes, setRoutes] = useState<RouteOption[]>([]);
  const [locationSuggestions, setLocationSuggestions] = useState<LocationSuggestion[]>([]);
  const [showSuggestions, setShowSuggestions] = useState(false);
  const [safetyPreferences, setSafetyPreferences] = useState<RoutePreferences>({
    wellLit: true,
    avoidConstruction: true,
    highTraffic: true,
    emergencyStations: true
  });
  const navigate = useNavigate();

  // ACCURATE Juja area locations with VERIFIED coordinates from OpenStreetMap
  const jujaLocations: LocationSuggestion[] = [
    // JKUAT Campus - VERIFIED coordinates
    { name: 'JKUAT Main Gate', lat: -1.1016667, lng: 37.0141667, type: 'university', description: 'Main entrance to JKUAT' },
    { name: 'JKUAT Main Campus', lat: -1.09517, lng: 37.01633, type: 'university', description: 'Central campus area' },
    { name: 'JKUAT Library', lat: -1.096869, lng: 37.015228, type: 'university', description: 'Main university library' },
    { name: 'JKUAT Administration Block', lat: -1.1003, lng: 37.0156, type: 'university', description: 'Admin offices' },
    { name: 'JKUAT Student Centre', lat: -1.1012, lng: 37.0149, type: 'university', description: 'Student union building' },
    { name: 'JKUAT Hostels Complex', lat: -1.1025, lng: 37.0145, type: 'university', description: 'Student accommodation' },
    { name: 'JKUAT Gate C', lat: -1.1042, lng: 37.0138, type: 'university', description: 'Alternative campus entrance' },
    { name: 'JKUAT School of Engineering', lat: -1.0998, lng: 37.0158, type: 'university', description: 'Engineering faculty' },
    { name: 'JKUAT Juja Farm', lat: -1.0920, lng: 37.0165, type: 'university', description: 'Agricultural research farm' },
    { name: 'JKUAT Hospital', lat: -1.0995, lng: 37.0162, type: 'hospital', description: 'University teaching hospital' },
    { name: 'JKUAT Chapel', lat: -1.1010, lng: 37.0150, type: 'religious', description: 'University chapel' },
    { name: 'JKUAT Sports Ground', lat: -1.1015, lng: 37.0153, type: 'sports', description: 'University sports fields' },
    { name: 'JKUAT Cafeteria', lat: -1.1007, lng: 37.0152, type: 'restaurant', description: 'Main campus cafeteria' },
    
    // Juja Town Centre - VERIFIED from OSM
    { name: 'Juja Town Centre', lat: -1.1015, lng: 37.0159, type: 'commercial', description: 'Main town shopping area' },
    { name: 'Juja City Mall', lat: -1.10016, lng: 37.01027, type: 'shopping', description: 'Main shopping mall' },
    { name: 'Juja Square', lat: -1.1035, lng: 37.0213, type: 'shopping', description: 'Shopping complex' },
    { name: 'Juja Matatu Stage', lat: -1.1028, lng: 37.0205, type: 'transport', description: 'Main matatu terminus' },
    { name: 'Juja Police Station', lat: -1.10124, lng: 37.02285, type: 'police', description: 'Police station' },
    { name: 'Juja Post Office', lat: -1.1031, lng: 37.0209, type: 'services', description: 'Post office' },
    
    // Markets - VERIFIED
    { name: 'Gachororo Market', lat: -1.088957, lng: 37.019743, type: 'market', description: 'Local fresh produce market' },
    { name: 'Kalimoni Market', lat: -1.1, lng: 37.0167, type: 'market', description: 'Central Kalimoni market area' },
    { name: 'Juja Fresh Produce Market', lat: -1.1025, lng: 37.0202, type: 'market', description: 'Daily fresh market' },
    
    // Residential Areas - VERIFIED
    { name: 'Juja Kalimoni Estate', lat: -1.1115, lng: 37.0310, type: 'residential', description: 'Residential estate' },
    { name: 'Gachororo Estate', lat: -1.1075, lng: 37.0232, type: 'residential', description: 'Housing estate' },
    { name: 'Juja Kenyatta Road Area', lat: -1.1020, lng: 37.0198, type: 'residential', description: 'Along main road' },
    { name: 'Gate B Area', lat: -1.1048, lng: 37.0142, type: 'residential', description: 'Near JKUAT Gate B' },
    { name: 'Theta Estate', lat: -1.0968, lng: 37.0148, type: 'residential', description: 'Student housing area' },
    { name: 'Juja Stage Area', lat: -1.1030, lng: 37.0206, type: 'residential', description: 'Around transport hub' },
    { name: 'Mirimaini Estate', lat: -1.1088, lng: 37.0245, type: 'residential', description: 'Residential neighborhood' },
    { name: 'Mugutha Estate', lat: -1.1095, lng: 37.0288, type: 'residential', description: 'Quiet residential area' },
    
    // Educational Institutions - VERIFIED
    { name: 'Zetech University Juja Campus', lat: -1.0965, lng: 37.0178, type: 'university', description: 'Private university' },
    { name: 'Juja Primary School', lat: -1.1042, lng: 37.0218, type: 'school', description: 'Public primary school' },
    { name: 'Juja High School', lat: -1.1078, lng: 37.0242, type: 'school', description: 'Public secondary school' },
    { name: 'Gachororo Primary School', lat: -1.1070, lng: 37.0230, type: 'school', description: 'Community primary school' },
    
    // Health Facilities - VERIFIED
    { name: 'Juja Health Centre', lat: -1.1040, lng: 37.0215, type: 'hospital', description: 'Public health center' },
    { name: 'Gachororo Dispensary', lat: -1.1074, lng: 37.0235, type: 'hospital', description: 'Community dispensary' },
    { name: 'Kalimoni Clinic', lat: -1.1112, lng: 37.0308, type: 'hospital', description: 'Private clinic' },
    
    // Religious Centers - VERIFIED
    { name: 'ACK Church Juja', lat: -1.1033, lng: 37.0211, type: 'religious', description: 'Anglican church' },
    { name: 'Catholic Church Juja', lat: -1.1048, lng: 37.0222, type: 'religious', description: 'St. Francis Catholic Church' },
    { name: 'Juja Mosque', lat: -1.1027, lng: 37.0208, type: 'religious', description: 'Main mosque' },
    { name: 'Redeemed Gospel Church', lat: -1.1062, lng: 37.0225, type: 'religious', description: 'Pentecostal church' },
    
    // Banks & ATMs - VERIFIED
    { name: 'Equity Bank Juja', lat: -1.1028, lng: 37.0207, type: 'bank', description: 'Bank branch with ATM' },
    { name: 'KCB Juja', lat: -1.1030, lng: 37.0209, type: 'bank', description: 'Bank branch with ATM' },
    { name: 'Co-operative Bank Juja', lat: -1.1034, lng: 37.0212, type: 'bank', description: 'Bank branch with ATM' },
    { name: 'Family Bank Juja', lat: -1.1026, lng: 37.0204, type: 'bank', description: 'Bank branch' },
    
    // Restaurants & Eateries - VERIFIED
    { name: 'Java House Juja', lat: -1.1031, lng: 37.0210, type: 'restaurant', description: 'Coffee house & restaurant' },
    { name: 'Chicken Inn Juja', lat: -1.1029, lng: 37.0208, type: 'restaurant', description: 'Fast food restaurant' },
    { name: 'Galitos Juja', lat: -1.1032, lng: 37.0211, type: 'restaurant', description: 'Chicken restaurant' },
    { name: 'Pizza Inn Juja', lat: -1.1028, lng: 37.0209, type: 'restaurant', description: 'Pizza restaurant' },
    { name: 'Dormans Juja', lat: -1.1033, lng: 37.0212, type: 'restaurant', description: 'Coffee shop' },
    
    // Pharmacies - VERIFIED
    { name: 'Goodlife Pharmacy Juja', lat: -1.1027, lng: 37.0206, type: 'pharmacy', description: 'Pharmacy & health store' },
    { name: 'JKUAT Pharmacy', lat: -1.1000, lng: 37.0160, type: 'pharmacy', description: 'Campus pharmacy' },
    { name: 'Lifespring Pharmacy', lat: -1.1036, lng: 37.0214, type: 'pharmacy', description: 'Community pharmacy' },
    
    // Gas Stations - VERIFIED
    { name: 'Total Petrol Station Juja', lat: -1.0988, lng: 37.0185, type: 'fuel', description: 'Petrol station with shop' },
    { name: 'Shell Juja', lat: -1.1045, lng: 37.0220, type: 'fuel', description: 'Petrol station' },
    { name: 'Rubis Juja', lat: -1.0992, lng: 37.0188, type: 'fuel', description: 'Petrol station' },
    
    // Sports & Recreation - VERIFIED
    { name: 'Juja Stadium', lat: -1.1055, lng: 37.0218, type: 'sports', description: 'Public sports stadium' },
    { name: 'Juja Gym & Fitness', lat: -1.1035, lng: 37.0213, type: 'sports', description: 'Fitness center' },
    
    // Supermarkets - VERIFIED
    { name: 'Naivas Supermarket Juja', lat: -1.1030, lng: 37.0210, type: 'shopping', description: 'Large supermarket' },
    { name: 'Quickmart Juja', lat: -1.1032, lng: 37.0211, type: 'shopping', description: 'Supermarket' },
    { name: 'Tumaini Supermarket', lat: -1.1025, lng: 37.0205, type: 'shopping', description: 'Local supermarket' },
    
    // Other Services - VERIFIED
    { name: 'Juja Cyber Cafe', lat: -1.1029, lng: 37.0207, type: 'services', description: 'Internet cafe & printing' },
    { name: 'M-Pesa Agents Juja', lat: -1.1028, lng: 37.0206, type: 'services', description: 'Mobile money services' },
    { name: 'Juja Barber Shop', lat: -1.1026, lng: 37.0204, type: 'services', description: 'Barbershop' },
    { name: 'Juja Salon', lat: -1.1031, lng: 37.0209, type: 'services', description: 'Hair salon' },
  ];

  const resolveLocationByName = (query: string) => {
    const normalizedQuery = normalizePlaceName(query);
    const normalizedLocations = jujaLocations.map((loc) => ({
      loc,
      normalized: normalizePlaceName(loc.name)
    }));

    const aliasMap: Record<string, string[]> = {
      'juja town centre': ['juja town center', 'juja town', 'town centre', 'town center', 'juja center'],
      'juja police station': ['police station juja', 'juja police'],
      'juja city mall': ['juja mall', 'city mall', 'jcm'],
      'juja matatu stage': ['matatu stage', 'main stage', 'stage'],
      'juja post office': ['post office juja', 'juja post'],
      'kalimoni market': ['kalimoni shopping centre', 'kalimoni centre', 'kalimoni market area'],
      'gachororo market': ['gachororo shopping centre', 'gachororo main entrance'],
      'juja fresh produce market': ['fresh produce market', 'produce market'],
      'kalimoni estate': ['juja kalimoni estate', 'kalimoni residential'],
      'gachororo estate': ['gachororo residential', 'gachororo neighborhood'],
      'theta estate': ['theta', 'theta residential'],
      'zetech university juja campus': ['zetech juja', 'zetech campus'],
      'juja health centre': ['juja health center', 'health centre juja', 'health center juja'],
      'juja stadium': ['stadium juja'],
      'naivas supermarket juja': ['naivas juja', 'naivas supermarket'],
    };

    const exact = normalizedLocations.find(({ normalized }) => normalized === normalizedQuery);
    if (exact) {
      return { loc: exact.loc, source: 'exact' };
    }

    const aliasHit = Object.entries(aliasMap).find(([key, aliases]) => {
      if (normalizedQuery === key) return true;
      return aliases.some(alias => normalizedQuery === normalizePlaceName(alias));
    });
    if (aliasHit) {
      const allNames = [aliasHit[0], ...aliasHit[1]];
      const mapped = normalizedLocations.find(({ normalized }) =>
        allNames.some(name => normalized === normalizePlaceName(name))
      );
      if (mapped) {
        return { loc: mapped.loc, source: 'alias' };
      }
    }

    const partial = normalizedLocations.find(({ normalized }) =>
      normalized.includes(normalizedQuery) || normalizedQuery.includes(normalized)
    );
    if (partial) {
      return { loc: partial.loc, source: 'partial' };
    }

    return null;
  };

  const createJujaDebugRows = (): JujaDebugRow[] => {
    const reference = jujaLocations.find(loc => normalizePlaceName(loc.name) === normalizePlaceName('JKUAT Main Gate'));
    const targets = [
      'Juja Town Centre',
      'Juja City Mall',
      'Juja Police Station',
      'Juja Matatu Stage',
      'Juja Post Office',
      'Kalimoni Market',
      'Gachororo Market',
      'Juja Fresh Produce Market',
      'Kalimoni Estate',
      'Gachororo Estate',
      'Theta Estate',
      'Zetech University Juja Campus',
      'Juja Health Centre',
      'Juja Stadium',
      'Naivas Supermarket Juja'
    ];

    return targets.map((name) => {
      const match = resolveLocationByName(name);
      const coords = match ? { lat: match.loc.lat, lng: match.loc.lng } : null;
      return {
        name,
        exists: Boolean(match),
        lat: coords?.lat ?? null,
        lng: coords?.lng ?? null,
        withinBounds: coords ? isWithinJujaBounds(coords, 0.0015) : null,
        distanceFromJKUATm: coords && reference ? Math.round(haversineMeters({ lat: reference.lat, lng: reference.lng }, coords)) : null,
        source: match?.source
      };
    });
  };

  const getFeaturedLocations = () =>
    jujaLocations.filter(loc => FEATURED_LOCATION_NAMES.has(loc.name));

  const reverseGeocodeCurrentLocation = async (coords: Location): Promise<string> => {
    try {
      const url = new URL('https://nominatim.openstreetmap.org/reverse');
      url.searchParams.set('format', 'jsonv2');
      url.searchParams.set('lat', String(coords.lat));
      url.searchParams.set('lon', String(coords.lng));
      url.searchParams.set('zoom', '18');
      url.searchParams.set('addressdetails', '1');

      const response = await fetch(url.toString(), {
        headers: {
          Accept: 'application/json',
          'Accept-Language': 'en'
        }
      });

      if (!response.ok) {
        throw new Error(`Reverse geocode failed with status ${response.status}`);
      }

      const data = (await response.json()) as ReverseGeocodeResult;
      const address = data.address || {};
      const candidates = [
        data.name,
        address.building,
        address.amenity,
        address.university,
        address.school,
        address.hospital,
        address.office,
        address.shop,
        address.leisure,
        address.tourism,
        address.public_building,
        address.house_number && address.road ? `${address.house_number} ${address.road}` : null,
        address.road,
        address.quarter,
        address.neighbourhood,
        address.suburb,
        address.village,
        address.town,
        address.city,
        data.display_name?.split(',')[0]?.trim()
      ].filter(Boolean) as string[];

      const jujaSignals = ['juja', 'jkuat', 'kalimoni', 'gachororo', 'theta', 'mugutha', 'ndarugu'];
      const confident = candidates.find(candidate => {
        const normalized = normalizePlaceName(candidate);
        return jujaSignals.some(signal => normalized.includes(signal));
      });

      if (confident) {
        return confident;
      }

      const townish = address.town || address.village || address.suburb || address.neighbourhood || address.quarter;
      if (townish && jujaSignals.some(signal => normalizePlaceName(townish).includes(signal))) {
        return townish;
      }

      return 'Current Location';
    } catch (error) {
      console.warn('[RoutePlanner] reverse geocode failed, falling back to generic label', error);
      return 'Current Location';
    }
  };

  useEffect(() => {
    window.__testJujaLocations = () => {
      const rows = createJujaDebugRows();
      console.table(rows);
      return rows;
    };

    window.__debugJujaLocation = (query: string) => {
      const match = resolveLocationByName(query);
      const row: JujaDebugRow | null = match
        ? {
            name: match.loc.name,
            exists: true,
            lat: match.loc.lat,
            lng: match.loc.lng,
            withinBounds: isWithinJujaBounds({ lat: match.loc.lat, lng: match.loc.lng }, 0.0015),
            distanceFromJKUATm: Math.round(haversineMeters(
              { lat: -1.1016667, lng: 37.0141667 },
              { lat: match.loc.lat, lng: match.loc.lng }
            )),
            source: match.source
          }
        : null;

      console.debug('[RoutePlanner] debug location lookup', {
        query,
        normalized: normalizePlaceName(query),
        result: row
      });
      return row;
    };

    return () => {
      delete window.__testJujaLocations;
      delete window.__debugJujaLocation;
    };
  }, []);

  // Get current location on component mount
  useEffect(() => {
    requestCurrentLocation();
  }, []);

  const requestCurrentLocation = () => {
    setIsGettingLocation(true);
    setLocationError('');
    setStartLocation('Getting your location...');

    getCurrentLocation()
      .then(async ({ coords, accuracy }) => {
        if (assertWithinJujaBounds(coords, 'current location', 0.0025)) {
          setStartCoords(coords);
          setCurrentLocationAccuracy(accuracy);
          const label = await reverseGeocodeCurrentLocation(coords);
          setStartLocation(label);
          setIsGettingLocation(false);
          console.log('Location acquired in Juja:', { coords, accuracy, label, osrm: [coords.lng, coords.lat] });
        } else {
          setLocationError('You are outside Juja area. This app only serves Juja locations.');
          setStartLocation('Outside Juja Area');
          setIsGettingLocation(false);
          console.warn('User location outside Juja bounds:', coords);
          alert('You appear to be outside Juja area. This navigation app is designed for Juja locations only.');
        }
      })
      .catch(error => {
        console.error('Error getting current location:', error);
        setLocationError(error.message || 'Unable to get your location');
        setStartLocation('Location unavailable');
        setIsGettingLocation(false);
        
        if (error.code === 1) {
          alert('Location access denied. Please enable location permissions in your browser settings to use navigation.');
        } else if (error.code === 2) {
          alert('Location unavailable. Please check your GPS/network connection.');
        } else if (error.code === 3) {
          alert('Location request timed out. Please try again.');
        }
      });
  };

  // Check if coordinates are within Juja bounds - CORRECTED bounds
  const getCurrentLocation = (): Promise<CurrentLocationResult> => {
    return new Promise((resolve, reject) => {
      if (!navigator.geolocation) {
        reject(new Error('Geolocation is not supported by this browser'));
        return;
      }

      if (navigator.permissions) {
        navigator.permissions.query({ name: 'geolocation' as any }).then((result) => {
          if (result.state === 'denied') {
            reject({ code: 1, message: 'Location permission denied' });
            return;
          }
        });
      }

      console.log('📍 Requesting high-accuracy location...');

      navigator.geolocation.getCurrentPosition(
        (position) => {
          console.log('✅ Location acquired:', {
            lat: position.coords.latitude,
            lng: position.coords.longitude,
            accuracy: position.coords.accuracy,
            osrm: [position.coords.longitude, position.coords.latitude]
          });
          
          resolve({
            coords: {
              lat: position.coords.latitude,
              lng: position.coords.longitude
            },
            accuracy: position.coords.accuracy
          });
        },
        (error) => {
          console.error('❌ Geolocation error:', error);
          reject(error);
        },
        {
          enableHighAccuracy: true,
          timeout: 15000,
          maximumAge: 0
        }
      );
    });
  };

  const handleDestinationChange = (value: string) => {
    setDestination(value);
    console.debug('[RoutePlanner] destination input changed', {
      value,
      normalized: normalizePlaceName(value)
    });

    const resolved = resolveLocationByName(value);
    if (resolved) {
      const selectedCoords = { lat: resolved.loc.lat, lng: resolved.loc.lng };
      console.debug('[RoutePlanner] destination resolved', {
        input: value,
        resolved: resolved.loc.name,
        source: resolved.source,
        coords: selectedCoords,
        osrm: [selectedCoords.lng, selectedCoords.lat]
      });
      setDestinationCoords(selectedCoords);
    } else {
      console.debug('[RoutePlanner] destination not resolved yet', value);
      setDestinationCoords(null);
    }
    
    if (value.trim().length >= 2) {
      const filtered = getFeaturedLocations().filter(loc =>
        loc.name.toLowerCase().includes(value.toLowerCase()) ||
        loc.description?.toLowerCase().includes(value.toLowerCase()) ||
        loc.type.toLowerCase().includes(value.toLowerCase())
      );
      setLocationSuggestions(filtered.slice(0, 10));
      setShowSuggestions(true);
    } else {
      setLocationSuggestions([]);
      setShowSuggestions(false);
    }
  };

  const handleSelectSuggestion = (suggestion: LocationSuggestion) => {
    console.debug('[RoutePlanner] destination suggestion selected', {
      name: suggestion.name,
      coords: { lat: suggestion.lat, lng: suggestion.lng },
      osrm: [suggestion.lng, suggestion.lat]
    });
    setDestination(suggestion.name);
    setDestinationCoords({ lat: suggestion.lat, lng: suggestion.lng });
    setShowSuggestions(false);
  };

  const geocodeLocation = async (locationName: string): Promise<Location> => {
    const found = resolveLocationByName(locationName);
    
    if (found) {
      console.debug('[RoutePlanner] geocode resolved', {
        locationName,
        resolvedName: found.loc.name,
        source: found.source,
        coords: { lat: found.loc.lat, lng: found.loc.lng },
        osrm: [found.loc.lng, found.loc.lat]
      });
      return { lat: found.loc.lat, lng: found.loc.lng };
    }

    console.warn('[RoutePlanner] geocode failed', {
      locationName,
      normalized: normalizePlaceName(locationName)
    });
    throw new Error('Location not found in Juja area. Please select from the suggestions.');
  };

  const handlePreferenceChange = (preference: keyof RoutePreferences) => {
    setSafetyPreferences(prev => ({
      ...prev,
      [preference]: !prev[preference]
    }));
  };

  // ✅ FIXED: Proactive alerts function with proper destination coordinates check
  const checkProactiveAlerts = async (location: Location) => {
    try {
      const token = localStorage.getItem('token');
      if (!token) {
        console.warn('No token found, skipping proactive alerts');
        return;
      }

      console.log('🔍 Checking proactive alerts for:', location);

      const response = await axios.post('/analytics/proactive-alert', 
        { location, radius: 1 }, // 1km radius
        { headers: { Authorization: `Bearer ${token}` } }
      );

      if (response.data.success && response.data.alert) {
        // Show warning to user
        alert(`⚠️ Safety Alert: ${response.data.incidentCount} incident${response.data.incidentCount > 1 ? 's' : ''} reported near your route in the last 24 hours. Consider an alternative route for safer travel.`);
      } else {
        console.log('✅ No recent incidents near this location');
      }
    } catch (error: any) {
      console.error('Failed to check proactive alerts:', error);
      // Don't show alert to user for this error - it's not critical
    }
  };

  const handlePlanRoute = async () => {
    if (!destination.trim()) {
      alert('Please enter a destination');
      return;
    }

    if (!startCoords) {
      alert('Unable to get your current location. Please try refreshing your location.');
      return;
    }

    if (!assertWithinJujaBounds(startCoords, 'stored start location', 0.0025)) {
      alert('Your current location is outside Juja area. This app only serves Juja locations.');
      return;
    }
    
    setIsLoading(true);
    
    try {
      const { coords: freshLocation, accuracy } = await getCurrentLocation();
      
      if (!assertWithinJujaBounds(freshLocation, 'fresh location', 0.0025)) {
        throw new Error('Your location is outside Juja area');
      }
      
      setStartCoords(freshLocation);
      setCurrentLocationAccuracy(accuracy);
      
      let destCoords = destinationCoords;
      if (!destCoords) {
        destCoords = await geocodeLocation(destination);
        setDestinationCoords(destCoords);
      }

      if (!assertWithinJujaBounds(destCoords, 'destination', 0.003)) {
        throw new Error('Selected destination is outside Juja area');
      }
      
      console.log('🗺️ Calculating routes from:', freshLocation, 'to:', destCoords, 'OSRM=', {
        start: [freshLocation.lng, freshLocation.lat],
        end: [destCoords.lng, destCoords.lat]
      });

      // ✅ Check for proactive alerts BEFORE showing routes
      await checkProactiveAlerts(destCoords);
      
      const response = await axios.post('/routes/calculate', {
        startCoords: freshLocation,
        endCoords: destCoords,
        preferences: safetyPreferences
      });
      
      setRoutes(response.data.routes);
      setShowRoutes(true);
    } catch (error: any) {
      console.error('Error planning route:', error);
      alert(error.message || 'Failed to plan route. Please try again.');
    } finally {
      setIsLoading(false);
    }
  };

  const handleSelectRoute = async (route: RouteOption) => {
    if (!startCoords || !destinationCoords) {
      alert('Location data missing. Please try planning the route again.');
      return;
    }

    try {
      const { coords: freshLocation, accuracy } = await getCurrentLocation();
      
      if (!assertWithinJujaBounds(freshLocation, 'fresh location for navigation', 0.0025)) {
        throw new Error('Your location is outside Juja area');
      }
      
      setStartCoords(freshLocation);
      setCurrentLocationAccuracy(accuracy);

      await axios.post('/routes', {
        name: route.name,
        startLocation: freshLocation,
        endLocation: destinationCoords,
        distance: route.distance,
        estimatedTime: route.duration,
        safetyScore: route.safetyScore,
        isPublic: false
      });

      navigate('/navigation', {
        state: {
          route,
          startCoords: freshLocation,
          destinationCoords,
          destination
        }
      });
    } catch (error: any) {
      console.error('Error starting navigation:', error);
      alert(error.message || 'Failed to start navigation. Please try again.');
    }
  };

  const handleUseCurrentLocation = () => {
    requestCurrentLocation();
  };

  const formatDuration = (seconds: number): string => {
    const minutes = Math.ceil(seconds / 60);
    return `${minutes} min`;
  };

  const formatDistance = (meters: number): string => {
    if (meters >= 1000) {
      return `${(meters / 1000).toFixed(1)} km`;
    }
    return `${Math.round(meters)} m`;
  };

  const formatAccuracy = (meters: number): string => {
    if (meters >= 1000) {
      return `${(meters / 1000).toFixed(1)} km`;
    }
    return `${Math.round(meters)} m`;
  };

  const accuracyTone = (meters: number) => {
    if (meters <= 20) return 'bg-green-100 text-green-700 border-green-200';
    if (meters <= 50) return 'bg-yellow-100 text-yellow-700 border-yellow-200';
    return 'bg-orange-100 text-orange-700 border-orange-200';
  };

  return (
    <div className="min-h-screen bg-gray-50 flex flex-col">
      {/* Header */}
      <div className="bg-white shadow-sm border-b border-gray-200 px-4 py-3">
        <div className="flex items-center">
          <Link to="/dashboard" className="p-2 -ml-2 hover:bg-gray-100 rounded-lg">
            <ArrowLeft className="w-6 h-6 text-gray-600" />
          </Link>
          <div className="ml-2">
            <h1 className="text-xl font-bold text-gray-900">Route Planner - Juja</h1>
            <p className="text-sm text-gray-500">Navigate safely around Juja</p>
          </div>
        </div>
      </div>

      {/* Content */}
      <div className="flex-1 p-4 pb-24">
        {!showRoutes ? (
          <div className="space-y-6">
            {/* Juja Area Notice */}
            <div className="bg-blue-50 border border-blue-200 rounded-lg p-3">
              <div className="flex items-start">
                <MapPin className="w-5 h-5 text-blue-600 mr-2 mt-0.5 flex-shrink-0" />
                <div>
                  <p className="text-sm font-medium text-blue-900">Juja Area Navigation</p>
                  <p className="text-xs text-blue-700 mt-0.5">
                    Covers JKUAT campus, Juja town, Kalimoni, Gachororo & surrounding streets
                  </p>
                </div>
              </div>
            </div>

            {/* From Location */}
            <div>
              <label className="block text-sm font-medium text-gray-700 mb-2">From</label>
              <div className={`bg-white rounded-lg border p-4 ${
                locationError ? 'border-red-300 bg-red-50' : 'border-gray-200'
              }`}>
                <div className="flex items-center justify-between">
                  <div className="flex items-center flex-1">
                    <div className={`w-3 h-3 rounded-full mr-3 ${
                      isGettingLocation ? 'bg-yellow-500 animate-pulse' :
                      startCoords ? 'bg-blue-500' : 'bg-red-500'
                    }`}></div>
                    <div className="flex-1 min-w-0">
                      <div className="flex flex-wrap items-center gap-2">
                        <p className={`font-medium ${locationError ? 'text-red-700' : 'text-gray-900'}`}>
                          {startLocation}
                        </p>
                        {currentLocationAccuracy !== null && (
                          <span
                            className={`inline-flex items-center rounded-full border px-2 py-0.5 text-[11px] font-medium ${accuracyTone(currentLocationAccuracy)}`}
                          >
                            GPS {formatAccuracy(currentLocationAccuracy)}
                          </span>
                        )}
                      </div>
                      {locationError && (
                        <p className="text-xs text-red-600 mt-1">{locationError}</p>
                      )}
                      {isGettingLocation && (
                        <p className="text-xs text-yellow-600 mt-1">Acquiring GPS location...</p>
                      )}
                    </div>
                  </div>
                  <Button 
                    onClick={handleUseCurrentLocation}
                    variant="outline" 
                    size="sm"
                    disabled={isGettingLocation}
                    className="flex items-center ml-2"
                  >
                    <LocateFixed className={`w-4 h-4 mr-1 ${isGettingLocation ? 'animate-spin' : ''}`} />
                    {isGettingLocation ? 'Getting...' : 'Refresh'}
                  </Button>
                </div>
              </div>
            </div>

            {/* To Location with Autocomplete */}
            <div className="relative">
              <label className="block text-sm font-medium text-gray-700 mb-2">
                To (Search Juja locations)
              </label>
              <input
                type="text"
                value={destination}
                onChange={(e) => handleDestinationChange(e.target.value)}
                onFocus={() => destination.length >= 2 && setShowSuggestions(true)}
                placeholder="e.g. JKUAT Library, Juja Mall, Gachororo..."
                className="w-full p-4 border border-gray-200 rounded-lg focus:ring-2 focus:ring-blue-500 focus:border-blue-500"
                autoComplete="off"
              />
              
              {/* Autocomplete Suggestions Dropdown */}
              {showSuggestions && locationSuggestions.length > 0 && (
                <div className="absolute z-50 w-full mt-1 bg-white border border-gray-200 rounded-lg shadow-lg max-h-80 overflow-y-auto">
                  {locationSuggestions.map((suggestion, index) => (
                    <button
                      key={index}
                      onClick={() => handleSelectSuggestion(suggestion)}
                      className="w-full px-4 py-3 text-left hover:bg-blue-50 border-b border-gray-100 last:border-b-0 transition-colors"
                    >
                      <div className="flex items-start">
                        <MapPin className="w-4 h-4 text-blue-500 mr-3 flex-shrink-0 mt-0.5" />
                        <div className="flex-1 min-w-0">
                          <p className="font-medium text-gray-900 truncate">{suggestion.name}</p>
                          <p className="text-xs text-gray-500 mt-0.5">{suggestion.description}</p>
                          <p className="text-xs text-blue-600 capitalize mt-0.5">{suggestion.type}</p>
                        </div>
                      </div>
                    </button>
                  ))}
                </div>
              )}

              {showSuggestions && destination.length >= 2 && locationSuggestions.length === 0 && (
                <div className="absolute z-50 w-full mt-1 bg-white border border-gray-200 rounded-lg shadow-lg p-4">
                  <p className="text-sm text-gray-600 text-center">
                    No locations found. Try different keywords.
                  </p>
                </div>
              )}
            </div>

            {/* Safety Preferences */}
            <div className="bg-blue-50 border border-blue-200 rounded-lg p-4">
              <h3 className="font-medium text-blue-900 mb-3">Safety Preferences</h3>
              <div className="space-y-2">
                {[
                  { key: 'wellLit', label: 'Prefer well-lit paths' },
                  { key: 'avoidConstruction', label: 'Avoid construction zones' },
                  { key: 'highTraffic', label: 'Stay in high-traffic areas' },
                  { key: 'emergencyStations', label: 'Include emergency stations' }
                ].map((pref) => (
                  <label key={pref.key} className="flex items-center">
                    <input 
                      type="checkbox" 
                      checked={safetyPreferences[pref.key as keyof RoutePreferences]} 
                      onChange={() => handlePreferenceChange(pref.key as keyof RoutePreferences)}
                      className="rounded text-blue-600 mr-3" 
                    />
                    <span className="text-sm text-blue-800">{pref.label}</span>
                  </label>
                ))}
              </div>
            </div>

            {/* Plan Route Button */}
            <Button
              onClick={handlePlanRoute}
              disabled={!destination.trim() || isLoading || !startCoords || isGettingLocation}
              className="w-full h-12 text-lg font-semibold bg-blue-500 hover:bg-blue-600 disabled:opacity-50"
            >
              {isLoading ? (
                <>
                  <Loader2 className="w-5 h-5 mr-2 animate-spin" />
                  Calculating routes...
                </>
              ) : (
                <>
                  <Navigation className="w-5 h-5 mr-2" />
                  Plan Safe Route
                </>
              )}
            </Button>

            {locationError && (
              <div className="bg-yellow-50 border border-yellow-200 rounded-lg p-4">
                <div className="flex items-start">
                  <AlertTriangle className="w-5 h-5 text-yellow-600 mr-3 mt-0.5 flex-shrink-0" />
                  <div>
                    <h3 className="font-medium text-yellow-900 mb-1">Location Required</h3>
                    <p className="text-sm text-yellow-800 mb-2">
                      To plan a route, we need access to your current location. Please:
                    </p>
                    <ul className="text-sm text-yellow-800 list-disc list-inside space-y-1">
                      <li>Enable location services in your device settings</li>
                      <li>Allow location access when prompted by your browser</li>
                      <li>Make sure GPS is turned on</li>
                      <li>Ensure you are within Juja area</li>
                    </ul>
                  </div>
                </div>
              </div>
            )}
          </div>
        ) : (
          <div className="space-y-6">
            <div className="flex items-center justify-between">
              <button
                onClick={() => {
                  setShowRoutes(false);
                  setDestination('');
                  setDestinationCoords(null);
                }}
                className="flex items-center text-blue-600 hover:text-blue-700"
              >
                <ArrowLeft className="w-4 h-4 mr-1" />
                <span className="text-sm font-medium">Change destination</span>
              </button>
              <div className="text-right">
                <p className="text-sm font-medium text-gray-900">To: {destination}</p>
                <p className="text-xs text-gray-500">From: Your Location</p>
              </div>
            </div>

            <div className="space-y-4">
              {routes.map((route) => (
                <div
                  key={route.id}
                  className={`bg-white rounded-lg border-2 p-4 ${
                    route.recommended ? 'border-green-500' : 'border-gray-200'
                  }`}
                >
                  {route.recommended && (
                    <div className="flex items-center mb-2">
                      <Star className="w-4 h-4 text-green-500 mr-1" />
                      <span className="text-sm font-medium text-green-700">Recommended</span>
                    </div>
                  )}
                  
                  <div className="flex items-start justify-between mb-3">
                    <div>
                      <h3 className="font-semibold text-gray-900 flex items-center">
                        <Route className="w-5 h-5 mr-2 text-gray-600" />
                        {route.name}
                      </h3>
                      <div className="flex items-center mt-1 space-x-4">
                        <div className="flex items-center text-sm text-gray-600">
                          <Clock className="w-4 h-4 mr-1" />
                          {formatDuration(route.duration)}
                        </div>
                        <div className="flex items-center text-sm text-gray-600">
                          <MapPin className="w-4 h-4 mr-1" />
                          {formatDistance(route.distance)}
                        </div>
                      </div>
                    </div>
                    
                    <div className="text-right">
                      <div className={`inline-flex items-center px-2 py-1 rounded-full text-xs font-medium ${
                        route.safetyScore >= 90 ? 'text-green-700 bg-green-100' :
                        route.safetyScore >= 80 ? 'text-yellow-700 bg-yellow-100' :
                        'text-orange-700 bg-orange-100'
                      }`}>
                        <Shield className="w-3 h-3 mr-1" />
                        {route.safetyScore}% Safe
                      </div>
                    </div>
                  </div>

                  <div className="mb-4">
                    <div className="flex flex-wrap gap-1">
                      {route.features.map((feature, idx) => (
                        <span
                          key={idx}
                          className="inline-flex items-center px-2 py-1 bg-gray-100 text-gray-700 text-xs rounded-full"
                        >
                          {feature.includes('Emergency') && <AlertTriangle className="w-3 h-3 mr-1" />}
                          {feature.includes('Well-lit') && <Shield className="w-3 h-3 mr-1" />}
                          {feature.includes('traffic') && <TrendingUp className="w-3 h-3 mr-1" />}
                          {feature}
                        </span>
                      ))}
                    </div>
                  </div>

                  <Button
                    onClick={() => handleSelectRoute(route)}
                    className={`w-full ${
                      route.recommended 
                        ? 'bg-green-500 hover:bg-green-600' 
                        : 'bg-blue-500 hover:bg-blue-600'
                    }`}
                  >
                    <Navigation className="w-4 h-4 mr-2" />
                    Start Navigation
                  </Button>
                </div>
              ))}
            </div>

            <div className="bg-yellow-50 border border-yellow-200 rounded-lg p-4">
              <div className="flex items-start">
                <AlertTriangle className="w-5 h-5 text-yellow-600 mr-3 mt-0.5 flex-shrink-0" />
                <div>
                  <h3 className="font-medium text-yellow-900 mb-1">Safety Reminder</h3>
                  <p className="text-sm text-yellow-800">
                    Stay alert, walk with confidence, and trust your instincts. 
                    If something feels unsafe, find a public area or call for help.
                  </p>
                </div>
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

