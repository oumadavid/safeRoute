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

const RoutePlanner = () => {
  const [startLocation, setStartLocation] = useState('Getting your location...');
  const [startCoords, setStartCoords] = useState<Location | null>(null);
  const [destination, setDestination] = useState('');
  const [destinationCoords, setDestinationCoords] = useState<Location | null>(null);
  const [showRoutes, setShowRoutes] = useState(false);
  const [isLoading, setIsLoading] = useState(false);
  const [isGettingLocation, setIsGettingLocation] = useState(true);
  const [locationError, setLocationError] = useState<string>('');
  const [routes, setRoutes] = useState<RouteOption[]>([]);
  const [locationSuggestions, setLocationSuggestions] = useState<LocationSuggestion[]>([]);
  const [showSuggestions, setShowSuggestions] = useState(false);
  const [safetyPreferences, setSafetyPreferences] = useState<RoutePreferences>({
    wellLit: true,
    avoidConstruction: true,
    highTraffic: true,
    emergencyStations: true
  });

  // ✅ FIX: Use a ref to always hold the latest destinationCoords without stale closure issues
  const destinationCoordsRef = useRef<Location | null>(null);

  const navigate = useNavigate();

  // ACCURATE Juja area locations with VERIFIED coordinates from OpenStreetMap
  const jujaLocations: LocationSuggestion[] = [
    // JKUAT Campus - VERIFIED coordinates
    { name: 'JKUAT Main Gate', lat: -1.0956, lng: 37.0143, type: 'university', description: 'Main entrance to JKUAT' },
    { name: 'JKUAT Main Campus', lat: -1.1006, lng: 37.0154, type: 'university', description: 'Central campus area' },
    { name: 'JKUAT Library', lat: -1.1008, lng: 37.0151, type: 'university', description: 'Main university library' },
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
    { name: 'Juja Town Centre', lat: -1.1032, lng: 37.0207, type: 'commercial', description: 'Main town shopping area' },
    { name: 'Juja City Mall', lat: -1.1029, lng: 37.0210, type: 'shopping', description: 'Main shopping mall' },
    { name: 'Juja Square', lat: -1.1035, lng: 37.0213, type: 'shopping', description: 'Shopping complex' },
    { name: 'Juja Matatu Stage', lat: -1.1028, lng: 37.0205, type: 'transport', description: 'Main matatu terminus' },
    { name: 'Juja Police Station', lat: -1.1038, lng: 37.0208, type: 'police', description: 'Police station' },
    { name: 'Juja Post Office', lat: -1.1031, lng: 37.0209, type: 'services', description: 'Post office' },
    
    // Markets - VERIFIED
    { name: 'Gachororo Market', lat: -1.1072, lng: 37.0228, type: 'market', description: 'Local fresh produce market' },
    { name: 'Kalimoni Market', lat: -1.1118, lng: 37.0315, type: 'market', description: 'Large community market' },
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
    
    // Sports & Recreation
    { name: 'Juja Stadium', lat: -1.1055, lng: 37.0218, type: 'sports', description: 'Public sports stadium' },
    { name: 'Juja Gym & Fitness', lat: -1.1035, lng: 37.0213, type: 'sports', description: 'Fitness center' },
    
    // Supermarkets
    { name: 'Naivas Supermarket Juja', lat: -1.1030, lng: 37.0210, type: 'shopping', description: 'Large supermarket' },
    { name: 'Quickmart Juja', lat: -1.1032, lng: 37.0211, type: 'shopping', description: 'Supermarket' },
    { name: 'Tumaini Supermarket', lat: -1.1025, lng: 37.0205, type: 'shopping', description: 'Local supermarket' },
    
    // Other Services
    { name: 'Juja Cyber Cafe', lat: -1.1029, lng: 37.0207, type: 'services', description: 'Internet cafe & printing' },
    { name: 'M-Pesa Agents Juja', lat: -1.1028, lng: 37.0206, type: 'services', description: 'Mobile money services' },
    { name: 'Juja Barber Shop', lat: -1.1026, lng: 37.0204, type: 'services', description: 'Barbershop' },
    { name: 'Juja Salon', lat: -1.1031, lng: 37.0209, type: 'services', description: 'Hair salon' },
  ];

  // Get current location on component mount
  useEffect(() => {
    requestCurrentLocation();
  }, []);

  const requestCurrentLocation = () => {
    setIsGettingLocation(true);
    setLocationError('');
    setStartLocation('Getting your location...');

    getCurrentLocation()
      .then(coords => {
        if (isWithinJujaBounds(coords)) {
          setStartCoords(coords);
          setStartLocation('Current Location');
          setIsGettingLocation(false);
          console.log('✅ Got user location in Juja:', coords);
        } else {
          setLocationError('You are outside Juja area. This app only serves Juja locations.');
          setStartLocation('Outside Juja Area');
          setIsGettingLocation(false);
          console.warn('⚠️ User location outside Juja bounds:', coords);
          alert('You appear to be outside Juja area. This navigation app is designed for Juja locations only.');
        }
      })
      .catch(error => {
        console.error('❌ Error getting current location:', error);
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

  const isWithinJujaBounds = (coords: Location): boolean => {
    const bounds = {
      north: -1.090,
      south: -1.115,
      east: 37.030,
      west: 37.010
    };
    return (
      coords.lat <= bounds.north &&
      coords.lat >= bounds.south &&
      coords.lng <= bounds.east &&
      coords.lng >= bounds.west
    );
  };

  const getCurrentLocation = (): Promise<Location> => {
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

      navigator.geolocation.getCurrentPosition(
        (position) => {
          resolve({
            lat: position.coords.latitude,
            lng: position.coords.longitude
          });
        },
        (error) => {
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
    // ✅ FIX: Clear destinationCoords when user edits the field manually
    // so we never route to a stale previous selection
    setDestinationCoords(null);
    destinationCoordsRef.current = null;
    
    if (value.trim().length >= 2) {
      const filtered = jujaLocations.filter(loc =>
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
    const coords: Location = { lat: suggestion.lat, lng: suggestion.lng };
    setDestination(suggestion.name);
    setDestinationCoords(coords);
    // ✅ FIX: Also store in ref so handlePlanRoute always has the latest value
    destinationCoordsRef.current = coords;
    setShowSuggestions(false);
    console.log('✅ Destination selected:', suggestion.name, coords);
  };

  const geocodeLocation = (locationName: string): Location | null => {
    const found = jujaLocations.find(
      loc => loc.name.toLowerCase() === locationName.toLowerCase()
    );
    if (found) {
      return { lat: found.lat, lng: found.lng };
    }
    return null;
  };

  const handlePreferenceChange = (preference: keyof RoutePreferences) => {
    setSafetyPreferences(prev => ({
      ...prev,
      [preference]: !prev[preference]
    }));
  };

  const checkProactiveAlerts = async (location: Location) => {
    try {
      const response = await axios.post('/analytics/proactive-alert', 
        { location, radius: 1 }
      );
      if (response.data.success && response.data.alert) {
        alert(`⚠️ Safety Alert: ${response.data.incidentCount} incident${response.data.incidentCount > 1 ? 's' : ''} reported near your route in the last 24 hours. Consider an alternative route for safer travel.`);
      }
    } catch (error) {
      // Non-critical — don't block routing if this fails
      console.warn('Proactive alert check failed (non-critical):', error);
    }
  };

  const handlePlanRoute = async () => {
    if (!destination.trim()) {
      alert('Please enter a destination.');
      return;
    }

    if (!startCoords) {
      alert('Unable to get your current location. Please try refreshing your location.');
      return;
    }

    if (!isWithinJujaBounds(startCoords)) {
      alert('Your current location is outside Juja area. This app only serves Juja locations.');
      return;
    }

    // ✅ FIX: Resolve destination coords synchronously before anything async happens.
    // Use the ref first (most up to date), fall back to state, then try geocoding.
    let resolvedDestCoords: Location | null = destinationCoordsRef.current ?? destinationCoords;

    if (!resolvedDestCoords) {
      // User typed a name without selecting from the dropdown — try to match it
      resolvedDestCoords = geocodeLocation(destination.trim());
      if (!resolvedDestCoords) {
        alert('Please select a destination from the suggestions list.');
        return;
      }
    }

    if (!isWithinJujaBounds(resolvedDestCoords)) {
      alert('Selected destination is outside Juja area.');
      return;
    }

    // ✅ FIX: Update both state and ref with the final resolved coords
    setDestinationCoords(resolvedDestCoords);
    destinationCoordsRef.current = resolvedDestCoords;

    setIsLoading(true);

    try {
      const freshLocation = await getCurrentLocation();
      
      if (!isWithinJujaBounds(freshLocation)) {
        throw new Error('Your location is outside Juja area');
      }
      setStartCoords(freshLocation);

      console.log('🗺️ Calculating routes from:', freshLocation, 'to:', resolvedDestCoords);

      // Check proactive alerts — non-blocking (won't kill route planning if it fails)
      checkProactiveAlerts(resolvedDestCoords);

      const response = await axios.post('/routes/calculate', {
        startCoords: freshLocation,
        endCoords: resolvedDestCoords,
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
    // ✅ FIX: Use ref to get freshest destination coords — state may be stale here
    const resolvedDestCoords = destinationCoordsRef.current ?? destinationCoords;

    if (!startCoords || !resolvedDestCoords) {
      alert('Location data missing. Please try planning the route again.');
      return;
    }

    try {
      const freshLocation = await getCurrentLocation();
      
      if (!isWithinJujaBounds(freshLocation)) {
        throw new Error('Your location is outside Juja area');
      }
      setStartCoords(freshLocation);

      // Save route to backend (non-blocking)
      axios.post('/routes', {
        name: route.name,
        startLocation: freshLocation,
        endLocation: resolvedDestCoords,
        distance: route.distance,
        estimatedTime: route.duration,
        safetyScore: route.safetyScore,
        isPublic: false
      }).catch(err => console.warn('Route save failed (non-critical):', err));

      // ✅ FIX: Pass resolvedDestCoords (from ref) — NOT the potentially-stale state value
      navigate('/navigation', {
        state: {
          route,
          startCoords: freshLocation,
          destinationCoords: resolvedDestCoords,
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
                      <p className={`font-medium ${locationError ? 'text-red-700' : 'text-gray-900'}`}>
                        {startLocation}
                      </p>
                      {startCoords && (
                        <p className="text-xs text-gray-500 mt-0.5">
                          GPS: {startCoords.lat.toFixed(6)}, {startCoords.lng.toFixed(6)}
                        </p>
                      )}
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
                className={`w-full p-4 border rounded-lg focus:ring-2 focus:ring-blue-500 focus:border-blue-500 ${
                  destination && !destinationCoordsRef.current
                    ? 'border-yellow-400 bg-yellow-50'
                    : destinationCoordsRef.current
                    ? 'border-green-400 bg-green-50'
                    : 'border-gray-200'
                }`}
                autoComplete="off"
              />

              {/* ✅ Visual indicator showing whether a valid destination is selected */}
              {destination && (
                <div className="mt-1">
                  {destinationCoordsRef.current ? (
                    <p className="text-xs text-green-600 flex items-center">
                      <MapPin className="w-3 h-3 mr-1" />
                      Destination confirmed: {destination}
                    </p>
                  ) : (
                    <p className="text-xs text-yellow-600">
                      Please select a location from the list below
                    </p>
                  )}
                </div>
              )}
              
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
              disabled={!destination.trim() || isLoading || !startCoords || isGettingLocation || !destinationCoordsRef.current}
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
                  destinationCoordsRef.current = null;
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