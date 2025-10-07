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
  duration: number; // in seconds
  distance: number; // in meters
  safetyScore: number;
  features: string[];
  recommended: boolean;
}

const RoutePlanner = () => {
  const [startLocation, setStartLocation] = useState('Current Location');
  const [startCoords, setStartCoords] = useState<Location | null>(null);
  const [destination, setDestination] = useState('');
  const [destinationCoords, setDestinationCoords] = useState<Location | null>(null);
  const [showRoutes, setShowRoutes] = useState(false);
  const [isLoading, setIsLoading] = useState(false);
  const [routes, setRoutes] = useState<RouteOption[]>([]);
  const [safetyPreferences, setSafetyPreferences] = useState<RoutePreferences>({
    wellLit: true,
    avoidConstruction: true,
    highTraffic: true,
    emergencyStations: true
  });
  const navigate = useNavigate();

  const suggestedDestinations = [
    'Library', 'Student Union', 'Dining Hall', 'Gym', 'Parking Garage A', 'Main Academic Building'
  ];

  // Get current location on component mount
  useEffect(() => {
    getCurrentLocation()
      .then(coords => {
        setStartCoords(coords);
      })
      .catch(error => {
        console.error('Error getting current location:', error);
        // Fallback to campus center coordinates
        setStartCoords({ lat: -1.1016, lng: 37.0144 });
      });
  }, []);

  // Get current location using browser geolocation
  const getCurrentLocation = (): Promise<Location> => {
    return new Promise((resolve, reject) => {
      if (!navigator.geolocation) {
        reject(new Error('Geolocation is not supported by this browser'));
        return;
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
          timeout: 10000,
          maximumAge: 300000 // 5 minutes
        }
      );
    });
  };

  // Geocode location name to coordinates
  const geocodeLocation = async (locationName: string): Promise<Location> => {
    try {
      // In a real implementation, you would use a proper geocoding service
      // For now, we'll use mock coordinates for campus locations
      const campusLocations: Record<string, Location> = {
        'library': { lat: -1.1020, lng: 37.0150 },
        'student union': { lat: -1.1010, lng: 37.0138 },
        'dining hall': { lat: -1.1005, lng: 37.0145 },
        'gym': { lat: -1.1030, lng: 37.0130 },
        'parking garage a': { lat: -1.1025, lng: 37.0160 },
        'main academic building': { lat: -1.1015, lng: 37.0140 },
        'current location': { lat: -1.1016, lng: 37.0144 }
      };
      
      const normalizedName = locationName.toLowerCase();
      return campusLocations[normalizedName] || campusLocations['current location'];
    } catch (error) {
      console.error('Error geocoding location:', error);
      throw error;
    }
  };

  const handlePreferenceChange = (preference: keyof RoutePreferences) => {
    setSafetyPreferences(prev => ({
      ...prev,
      [preference]: !prev[preference]
    }));
  };

  // Calculate routes using your backend API
  const calculateRoutes = async (start: Location, end: Location, preferences: RoutePreferences): Promise<RouteOption[]> => {
    try {
      const response = await axios.post('/routes/calculate', {
          startCoords: start,
          endCoords: end,
          preferences: preferences
        });

        return response.data.routes;
      } catch (error) {
        console.error('Error calculating routes:', error);
        throw error;
    }
  };

  const handlePlanRoute = async () => {
    if (!destination.trim() || !startCoords) return;
    
    setIsLoading(true);
    
    try {
      // Geocode destination
      const destCoords = await geocodeLocation(destination);
      setDestinationCoords(destCoords);
      
      // Calculate routes using your backend
      const calculatedRoutes = await calculateRoutes(startCoords, destCoords, safetyPreferences);
      
      setRoutes(calculatedRoutes);
      setShowRoutes(true);
    } catch (error) {
      console.error('Error planning route:', error);
      alert('Failed to plan route. Please try again.');
    } finally {
      setIsLoading(false);
    }
  };

  const handleSelectRoute = async (route: RouteOption) => {
    try {
      // Save the selected route to backend
      const response = await axios.post('/routes', {
          name: route.name,
          startLocation: startCoords,
          endLocation: destinationCoords,
          distance: route.distance,
          estimatedTime: route.duration,
          safetyScore: route.safetyScore,
          isPublic: false
      });

      //Navigate to the navigation view with the selected route
      navigate('/navigation', {
        state: {
          route,
          startCoords,
          destinationCoords,
          destination
        }
      });

      alert(`Starting navigation with ${route.name}. Stay safe!`);
      // In a real app, you would navigate to a navigation view with the selected route
    } catch (error) {
      console.error('Error saving route:', error);
      alert('Failed to start navigation. Please try again.');
    }
  };

  const handleUseCurrentLocation = () => {
    getCurrentLocation()
      .then(coords => {
        setStartCoords(coords);
        setStartLocation('Current Location');
      })
      .catch(error => {
        console.error('Error getting current location:', error);
        alert('Unable to get your current location. Please ensure location services are enabled.');
      });
  };

  // Format duration from seconds to minutes
  const formatDuration = (seconds: number): string => {
    const minutes = Math.ceil(seconds / 60);
    return `${minutes} min`;
  };

  // Format distance from meters to kilometers or meters
  const formatDistance = (meters: number): string => {
    if (meters >= 1000) {
      return `${(meters / 1000).toFixed(1)} km`;
    }
    return `${meters} m`;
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
            <h1 className="text-xl font-bold text-gray-900">Route Planner</h1>
            <p className="text-sm text-gray-500">Find the safest path</p>
          </div>
        </div>
      </div>

      {/* Content */}
      <div className="flex-1 p-4 pb-24">
        {!showRoutes ? (
          // Destination Input
          <div className="space-y-6">
            {/* From Location */}
            <div>
              <label className="block text-sm font-medium text-gray-700 mb-2">From</label>
              <div className="bg-white rounded-lg border border-gray-200 p-4">
                <div className="flex items-center justify-between">
                  <div className="flex items-center">
                    <div className="w-3 h-3 bg-blue-500 rounded-full mr-3"></div>
                    <div className="flex-1">
                      <p className="font-medium text-gray-900">{startLocation}</p>
                      <p className="text-sm text-gray-500">Using {startCoords ? 'current GPS location' : 'default location'}</p>
                    </div>
                  </div>
                  <Button 
                    onClick={handleUseCurrentLocation}
                    variant="outline" 
                    size="sm"
                    className="flex items-center"
                  >
                    <LocateFixed className="w-4 h-4 mr-1" />
                    Update
                  </Button>
                </div>
              </div>
            </div>

            {/* To Location */}
            <div>
              <label className="block text-sm font-medium text-gray-700 mb-2">To</label>
              <input
                type="text"
                value={destination}
                onChange={(e) => setDestination(e.target.value)}
                placeholder="Enter destination..."
                className="w-full p-4 border border-gray-200 rounded-lg focus:ring-2 focus:ring-blue-500 focus:border-blue-500"
              />
            </div>

            {/* Suggested Destinations */}
            <div>
              <h3 className="text-sm font-medium text-gray-700 mb-3">Popular Destinations</h3>
              <div className="grid grid-cols-2 gap-2">
                {suggestedDestinations.map((place) => (
                  <button
                    key={place}
                    onClick={() => setDestination(place)}
                    className="p-3 bg-white border border-gray-200 rounded-lg text-left hover:bg-blue-50 hover:border-blue-300 transition-colors"
                  >
                    <div className="flex items-center">
                      <MapPin className="w-4 h-4 text-gray-500 mr-2" />
                      <span className="text-sm font-medium text-gray-700">{place}</span>
                    </div>
                  </button>
                ))}
              </div>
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
              disabled={!destination.trim() || isLoading}
              className="w-full h-12 text-lg font-semibold bg-blue-500 hover:bg-blue-600 disabled:opacity-50"
            >
              {isLoading ? (
                <>
                  <Loader2 className="w-5 h-5 mr-2 animate-spin" />
                  Calculating route...
                </>
              ) : (
                <>
                  <Navigation className="w-5 h-5 mr-2" />
                  Plan Safe Route
                </>
              )}
            </Button>
          </div>
        ) : (
          // Route Options
          <div className="space-y-6">
            {/* Back to Search */}
            <div className="flex items-center justify-between">
              <button
                onClick={() => setShowRoutes(false)}
                className="flex items-center text-blue-600 hover:text-blue-700"
              >
                <ArrowLeft className="w-4 h-4 mr-1" />
                <span className="text-sm font-medium">Change destination</span>
              </button>
              <div className="text-right">
                <p className="text-sm font-medium text-gray-900">To: {destination}</p>
                <p className="text-xs text-gray-500">From: {startLocation}</p>
              </div>
            </div>

            {/* Route Options */}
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
                      {route.features.map((feature) => (
                        <span
                          key={feature}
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

            {/* Safety Notice */}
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
  )
};

export default RoutePlanner;