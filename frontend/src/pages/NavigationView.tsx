import React, { useState, useEffect, useRef } from 'react';
import { useNavigate, useLocation } from 'react-router-dom';
import {
  ArrowLeft,
  Navigation,
  MapPin,
  Clock,
  Shield,
  Compass,
  RotateCcw,
  Volume2,
  VolumeX,
  AlertCircle,
  TrendingUp,
  ArrowRight
} from 'lucide-react';
import { Button } from '@/components/ui/button';
import BottomNavigation from '@/components/layout/BottomNavigation';

import L from 'leaflet';
import 'leaflet/dist/leaflet.css';

import {
  Location,
  RouteOption,
  NavigationStep,
  NavigationState,
  MapElements
} from '@/types/navigation';

delete (L.Icon.Default.prototype as unknown as { _getIconUrl: () => string })._getIconUrl;

L.Icon.Default.mergeOptions({
  iconRetinaUrl: 'https://cdnjs.cloudflare.com/ajax/libs/leaflet/1.7.1/images/marker-icon-2x.png',
  iconUrl: 'https://cdnjs.cloudflare.com/ajax/libs/leaflet/1.7.1/images/marker-icon.png',
  shadowUrl: 'https://cdnjs.cloudflare.com/ajax/libs/leaflet/1.7.1/images/marker-shadow.png',
});

const NavigationView: React.FC = () => {
  const location = useLocation();
  const navigate = useNavigate();
  const mapRef = useRef<HTMLDivElement>(null);

  const mapElements = useRef<MapElements>({
    map: null,
    routeLayer: null,
    userMarker: null,
    destinationMarker: null
  });

  const navigationState = location.state as NavigationState | undefined;

  if (!navigationState) {
    return (
      <div className="p-6 text-center text-red-600">
        Invalid navigation data. Please go back and select a route.
        <Button className="mt-4" onClick={() => navigate(-1)}>Go Back</Button>
      </div>
    );
  }

  const { route, startCoords, destinationCoords, destination } = navigationState;

  const [currentStep, setCurrentStep] = useState<number>(0);
  const [isNavigating, setIsNavigating] = useState<boolean>(true);
  const [isMuted, setIsMuted] = useState<boolean>(false);
  const [userLocation, setUserLocation] = useState<Location>(startCoords);
  const [remainingDistance, setRemainingDistance] = useState<number>(route.distance);
  const [remainingTime, setRemainingTime] = useState<number>(route.duration);
  const [locationError, setLocationError] = useState<string>('');
  const [hasLocationPermission, setHasLocationPermission] = useState<boolean>(true);
  const [navigationSteps, setNavigationSteps] = useState<NavigationStep[]>([]);
  const [currentBearing, setCurrentBearing] = useState<number>(0);
  const [nextWaypoint, setNextWaypoint] = useState<Location | null>(null);

  // Check geolocation permission
  useEffect(() => {
    if (!navigator.geolocation) {
      setLocationError('Geolocation is not supported by your browser');
      setHasLocationPermission(false);
      return;
    }

    navigator.permissions?.query({ name: 'geolocation' as any }).then((status) => {
      setHasLocationPermission(status.state === 'granted');
      if (status.state === 'denied') {
        setLocationError('Location access denied. Please enable location services.');
      }

      status.onchange = () => {
        setHasLocationPermission(status.state === 'granted');
      };
    });
  }, []);

  // Generate navigation steps from route coordinates
  useEffect(() => {
    // First check if route has pre-generated steps from backend (OSRM API)
    if (route.steps && route.steps.length > 0) {
      // Use the real turn-by-turn steps from OSRM
      const enhancedSteps = route.steps.map((step, index) => ({
        instruction: step.instruction,
        distance: step.distance,
        duration: step.duration,
        waypoint: route.coordinates && route.coordinates[index] ? {
          lat: route.coordinates[index][1],
          lng: route.coordinates[index][0]
        } : null,
        bearing: null
      }));
      
      setNavigationSteps(enhancedSteps);
      if (enhancedSteps.length > 0 && enhancedSteps[0].waypoint) {
        setNextWaypoint(enhancedSteps[0].waypoint);
      }
      console.log('✅ Using real OSRM navigation steps:', enhancedSteps.length);
    } else if (route.coordinates && route.coordinates.length > 0) {
      // Generate steps from coordinates if no pre-generated steps
      const steps = generateNavigationSteps(route.coordinates);
      setNavigationSteps(steps);
      if (steps.length > 0) {
        setNextWaypoint({ lat: steps[0].waypoint.lat, lng: steps[0].waypoint.lng });
      }
      console.log('✅ Generated navigation steps from coordinates:', steps.length);
    } else {
      // Fallback to basic steps if no coordinates
      const basicSteps = generateBasicSteps(startCoords, destinationCoords, route.distance);
      setNavigationSteps(basicSteps);
      console.log('⚠️ Using fallback basic steps');
    }
  }, [route]);

  // Initialize map and start navigation
  useEffect(() => {
    if (mapRef.current && !mapElements.current.map) {
      initializeMap();
    }

    if (hasLocationPermission) {
      const stop = startNavigation();
      return stop;
    }
  }, [hasLocationPermission]);

  // Generate navigation steps from coordinates
  const generateNavigationSteps = (coordinates: [number, number][]): NavigationStep[] => {
    const steps: NavigationStep[] = [];
    
    for (let i = 0; i < coordinates.length - 1; i++) {
      const current = { lat: coordinates[i][1], lng: coordinates[i][0] };
      const next = { lat: coordinates[i + 1][1], lng: coordinates[i + 1][0] };
      
      const distance = calculateHaversineDistance(current, next);
      const duration = Math.ceil(distance / 1.4); // Walking speed ~1.4 m/s
      const bearing = calculateBearing(current, next);
      const direction = getDirectionFromBearing(bearing);
      
      let instruction = '';
      if (i === 0) {
        instruction = `Head ${direction}`;
      } else if (i === coordinates.length - 2) {
        instruction = `Continue ${direction} to destination`;
      } else {
        const prevBearing = i > 0 ? calculateBearing(
          { lat: coordinates[i - 1][1], lng: coordinates[i - 1][0] },
          current
        ) : 0;
        const turn = getTurnDirection(prevBearing, bearing);
        instruction = turn ? `${turn} and continue ${direction}` : `Continue ${direction}`;
      }
      
      steps.push({
        instruction,
        distance,
        duration,
        waypoint: next,
        bearing
      });
    }
    
    return steps;
  };

  // Generate basic navigation steps when detailed coordinates aren't available
  const generateBasicSteps = (start: Location, end: Location, totalDistance: number): NavigationStep[] => {
    const bearing = calculateBearing(start, end);
    const direction = getDirectionFromBearing(bearing);
    
    const segmentCount = Math.max(3, Math.ceil(totalDistance / 500)); // Segment every ~500m
    const steps: NavigationStep[] = [];
    
    for (let i = 0; i < segmentCount; i++) {
      const progress = (i + 1) / segmentCount;
      const waypoint = {
        lat: start.lat + (end.lat - start.lat) * progress,
        lng: start.lng + (end.lng - start.lng) * progress
      };
      
      const segmentDistance = totalDistance / segmentCount;
      const segmentDuration = Math.ceil(segmentDistance / 1.4);
      
      let instruction = '';
      if (i === 0) {
        instruction = `Head ${direction} towards ${destination}`;
      } else if (i === segmentCount - 1) {
        instruction = `Continue straight to reach ${destination}`;
      } else {
        instruction = `Continue ${direction}`;
      }
      
      steps.push({
        instruction,
        distance: segmentDistance,
        duration: segmentDuration,
        waypoint,
        bearing
      });
    }
    
    return steps;
  };

  // Calculate bearing between two points
  const calculateBearing = (start: Location, end: Location): number => {
    const startLat = start.lat * Math.PI / 180;
    const startLng = start.lng * Math.PI / 180;
    const endLat = end.lat * Math.PI / 180;
    const endLng = end.lng * Math.PI / 180;

    const dLng = endLng - startLng;

    const y = Math.sin(dLng) * Math.cos(endLat);
    const x = Math.cos(startLat) * Math.sin(endLat) -
              Math.sin(startLat) * Math.cos(endLat) * Math.cos(dLng);

    let bearing = Math.atan2(y, x) * 180 / Math.PI;
    bearing = (bearing + 360) % 360; // Normalize to 0-360

    return bearing;
  };

  // Get direction name from bearing
  const getDirectionFromBearing = (bearing: number): string => {
    const directions = ['north', 'northeast', 'east', 'southeast', 'south', 'southwest', 'west', 'northwest'];
    const index = Math.round(bearing / 45) % 8;
    return directions[index];
  };

  // Get turn direction
  const getTurnDirection = (prevBearing: number, newBearing: number): string => {
    let angle = newBearing - prevBearing;
    if (angle < 0) angle += 360;
    if (angle > 180) angle -= 360;

    if (Math.abs(angle) < 30) return '';
    if (angle > 0 && angle < 120) return 'Turn right';
    if (angle >= 120) return 'Make a U-turn';
    if (angle < 0 && angle > -120) return 'Turn left';
    return 'Make a U-turn';
  };

  const initializeMap = (): void => {
    if (!mapRef.current) return;

    console.log('🗺️ Initializing map with:', {
      start: startCoords,
      destination: destinationCoords,
      destinationName: destination
    });

    const map = L.map(mapRef.current, {
      zoomControl: true,
      attributionControl: true
    }).setView([startCoords.lat, startCoords.lng], 16);
    
    mapElements.current.map = map;

    L.tileLayer('https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png', {
      attribution: '© OpenStreetMap contributors',
      maxZoom: 19,
    }).addTo(map);

    // Create custom user marker with direction indicator
    const userIcon = L.divIcon({
      html: `
        <div class="relative">
          <div class="w-8 h-8 bg-blue-500 border-4 border-white rounded-full shadow-lg flex items-center justify-center">
            <svg class="w-4 h-4 text-white" fill="currentColor" viewBox="0 0 24 24">
              <path d="M12 2L4 20h8l8-18z"/>
            </svg>
          </div>
          <div class="absolute -bottom-1 left-1/2 transform -translate-x-1/2 w-3 h-3 bg-blue-400 rounded-full animate-ping"></div>
        </div>
      `,
      className: 'user-location-marker',
      iconSize: [32, 32],
      iconAnchor: [16, 16]
    });

    const destinationIcon = L.divIcon({
      html: `
        <div class="w-10 h-10 bg-red-500 border-4 border-white rounded-full shadow-lg flex items-center justify-center">
          <svg class="w-5 h-5 text-white" fill="currentColor" viewBox="0 0 24 24">
            <path d="M12 2C8.13 2 5 5.13 5 9c0 5.25 7 13 7 13s7-7.75 7-13c0-3.87-3.13-7-7-7z"/>
          </svg>
        </div>
      `,
      className: 'destination-marker',
      iconSize: [40, 40],
      iconAnchor: [20, 40]
    });

    // IMPORTANT: Place user marker at START
    const userMarker = L.marker([startCoords.lat, startCoords.lng], { 
      icon: userIcon,
      zIndexOffset: 1000 
    }).addTo(map);
    
    // IMPORTANT: Place destination marker at DESTINATION
    // Use the actual destinationCoords passed from RoutePlanner
    const destinationMarker = L.marker([destinationCoords.lat, destinationCoords.lng], { 
      icon: destinationIcon 
    }).addTo(map)
      .bindPopup(`<b>${destination}</b><br>Destination`)
      .openPopup();

    console.log('✅ Markers placed:', {
      userMarker: [startCoords.lat, startCoords.lng],
      destinationMarker: [destinationCoords.lat, destinationCoords.lng]
    });

    mapElements.current.userMarker = userMarker;
    mapElements.current.destinationMarker = destinationMarker;

    // Draw route - CRITICAL: Route coordinates are in [lng, lat] format from OSRM
    // Must convert to [lat, lng] for Leaflet
    const routeCoordinates = route.coordinates && route.coordinates.length > 0
      ? route.coordinates.map(coord => {
          // OSRM returns [lng, lat], Leaflet needs [lat, lng]
          return [coord[1], coord[0]] as L.LatLngExpression;
        })
      : [[startCoords.lat, startCoords.lng], [destinationCoords.lat, destinationCoords.lng]];
    
    console.log('🛣️ Drawing route with', routeCoordinates.length, 'waypoints');
    console.log('Route start:', routeCoordinates[0]);
    console.log('Route end:', routeCoordinates[routeCoordinates.length - 1]);
    
    drawRoute(routeCoordinates);

    // ✅ FIX: fitBounds must always include BOTH the route polyline AND the destination
    // marker. Without this, the destination marker (placed at the exact selected coords)
    // could be off-screen because OSRM snaps route endpoints to the nearest road —
    // which may differ slightly from the selected destination coords.
    const allPoints: L.LatLngExpression[] = [
      ...routeCoordinates,
      [destinationCoords.lat, destinationCoords.lng], // ensure destination marker is always visible
      [startCoords.lat, startCoords.lng]              // ensure user marker is always visible
    ];
    map.fitBounds(L.latLngBounds(allPoints), { padding: [60, 60] });
  };

  const drawRoute = (coordinates: L.LatLngExpression[]): void => {
    const { map, routeLayer } = mapElements.current;

    if (routeLayer && map) {
      map.removeLayer(routeLayer);
    }

    if (map) {
      const newRouteLayer = L.polyline(coordinates, {
        color: '#3b82f6',
        weight: 5,
        opacity: 0.7,
        lineJoin: 'round',
        lineCap: 'round'
      }).addTo(map);
      mapElements.current.routeLayer = newRouteLayer;
    }
  };

  const startNavigation = () => {
    console.log('📍 Starting continuous location tracking...');
    
    const watchId = navigator.geolocation.watchPosition(
      (position) => {
        const newLocation: Location = {
          lat: position.coords.latitude,
          lng: position.coords.longitude
        };
        
        console.log('📍 Location update:', {
          lat: newLocation.lat,
          lng: newLocation.lng,
          accuracy: position.coords.accuracy,
          timestamp: new Date(position.timestamp).toLocaleTimeString()
        });
        
        setUserLocation(newLocation);
        updateUserPositionOnMap(newLocation);
        
        // Calculate bearing to next waypoint
        if (nextWaypoint) {
          const bearing = calculateBearing(newLocation, nextWaypoint);
          setCurrentBearing(bearing);
        }
        
        checkProximityToNextStep(newLocation);
        updateRemainingDistanceAndTime(newLocation);
        setLocationError('');
      },
      (error) => {
        handleGeolocationError(error);
      },
      {
        enableHighAccuracy: true, // Use GPS for best accuracy
        timeout: 10000, // 10 second timeout
        maximumAge: 0 // Always get fresh location, never use cache
      }
    );

    return () => {
      console.log('🛑 Stopping location tracking');
      navigator.geolocation.clearWatch(watchId);
    };
  };

  const handleGeolocationError = (error: GeolocationPositionError) => {
    let msg = 'Location error';
    switch (error.code) {
      case error.PERMISSION_DENIED:
        msg = 'Location access denied. Please enable location permissions.';
        setHasLocationPermission(false);
        break;
      case error.POSITION_UNAVAILABLE:
        msg = 'Location unavailable. Check your GPS signal.';
        break;
      case error.TIMEOUT:
        msg = 'Location request timed out. Retrying...';
        break;
    }
    setLocationError(msg);
  };

  const updateUserPositionOnMap = (loc: Location) => {
    const { userMarker, map } = mapElements.current;
    if (userMarker) {
      userMarker.setLatLng([loc.lat, loc.lng]);
      // Rotate marker based on bearing
      const markerElement = userMarker.getElement();
      if (markerElement && currentBearing) {
        const svg = markerElement.querySelector('svg');
        if (svg) {
          svg.style.transform = `rotate(${currentBearing}deg)`;
        }
      }
    }
    if (map && isNavigating) {
      map.panTo([loc.lat, loc.lng], { animate: true, duration: 0.5 });
    }
  };

  const updateRemainingDistanceAndTime = (loc: Location) => {
    const distance = calculateHaversineDistance(loc, destinationCoords);
    setRemainingDistance(distance);
    setRemainingTime(Math.ceil(distance / 1.4)); // Walking speed ~1.4 m/s
  };

  const checkProximityToNextStep = (loc: Location) => {
    if (currentStep >= navigationSteps.length) return;

    const currentStepData = navigationSteps[currentStep];
    if (!currentStepData.waypoint) return;

    const distanceToWaypoint = calculateHaversineDistance(loc, currentStepData.waypoint);

    // Move to next step when within 30m of waypoint
    if (distanceToWaypoint < 30) {
      goToNextStep();
    }

    // Check if arrived at destination
    const distanceToDestination = calculateHaversineDistance(loc, destinationCoords);
    if (distanceToDestination < 20) {
      setIsNavigating(false);
      speakInstruction(`You have arrived at ${destination}. Navigation complete.`);
    }
  };

  const calculateHaversineDistance = (coord1: Location, coord2: Location): number => {
    const R = 6371000; // Earth's radius in meters
    const dLat = (coord2.lat - coord1.lat) * Math.PI / 180;
    const dLng = (coord2.lng - coord1.lng) * Math.PI / 180;
    
    const lat1 = coord1.lat * Math.PI / 180;
    const lat2 = coord2.lat * Math.PI / 180;
    
    const a =
      Math.sin(dLat / 2) * Math.sin(dLat / 2) +
      Math.cos(lat1) * Math.cos(lat2) *
      Math.sin(dLng / 2) * Math.sin(dLng / 2);
    
    const c = 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
    return R * c;
  };

  const goToNextStep = () => {
    if (currentStep < navigationSteps.length - 1) {
      const next = currentStep + 1;
      setCurrentStep(next);
      setNextWaypoint(navigationSteps[next].waypoint || null);
      if (!isMuted) {
        speakInstruction(navigationSteps[next].instruction);
      }
    } else {
      setIsNavigating(false);
      speakInstruction(`You have arrived at ${destination}.`);
    }
  };

  const speakInstruction = (instruction: string) => {
    if ('speechSynthesis' in window && !isMuted) {
      // Cancel any ongoing speech
      speechSynthesis.cancel();
      
      const utterance = new SpeechSynthesisUtterance(instruction);
      utterance.rate = 0.9;
      utterance.pitch = 1.0;
      utterance.volume = 1.0;
      utterance.lang = 'en-US';
      
      speechSynthesis.speak(utterance);
    }
  };

  const toggleMute = () => {
    setIsMuted(!isMuted);
    if (speechSynthesis.speaking) {
      speechSynthesis.cancel();
    }
  };

  const restartNavigation = () => {
    setCurrentStep(0);
    setIsNavigating(true);
    setUserLocation(startCoords);
    setRemainingDistance(route.distance);
    setRemainingTime(route.duration);
    if (navigationSteps.length > 0) {
      setNextWaypoint(navigationSteps[0].waypoint || null);
      speakInstruction(navigationSteps[0].instruction);
    }
  };

  const formatDistance = (meters: number): string => {
    if (meters >= 1000) {
      return `${(meters / 1000).toFixed(1)} km`;
    }
    return `${Math.round(meters)} m`;
  };

  const formatDuration = (seconds: number): string => {
    const minutes = Math.ceil(seconds / 60);
    if (minutes >= 60) {
      const hours = Math.floor(minutes / 60);
      const rem = minutes % 60;
      return `${hours}h ${rem}m`;
    }
    return `${minutes} min`;
  };

  return (
    <div className="min-h-screen flex flex-col">
      {/* Header */}
      <div className="bg-white shadow px-4 py-3 border-b z-10">
        <div className="flex justify-between items-center">
          <button 
            onClick={() => navigate(-1)} 
            className="text-gray-600 hover:text-gray-800 flex items-center"
          >
            <ArrowLeft className="w-5 h-5 mr-1" />
            Exit
          </button>
          <div className="text-center flex-1">
            <h1 className="font-bold text-gray-800">Navigation</h1>
            <p className="text-xs text-gray-500">{destination}</p>
          </div>
          <div className="flex items-center space-x-2">
            <Button size="sm" variant="outline" onClick={toggleMute}>
              {isMuted ? <VolumeX className="w-4 h-4" /> : <Volume2 className="w-4 h-4" />}
            </Button>
          </div>
        </div>
      </div>

      {/* Map */}
      <div className="relative flex-1">
        <div ref={mapRef} className="w-full h-full min-h-[400px] z-0" />

        {/* Location Error Alert */}
        {locationError && (
          <div className="absolute top-4 left-4 right-4 bg-red-100 border border-red-400 text-red-700 px-4 py-3 rounded z-20">
            <div className="flex items-center">
              <AlertCircle className="w-5 h-5 mr-2" />
              <span className="text-sm">{locationError}</span>
            </div>
          </div>
        )}

        {/* Direction Indicator */}
        <div className="absolute top-20 left-1/2 transform -translate-x-1/2 bg-blue-600 text-white px-6 py-3 rounded-full shadow-lg z-10">
          <div className="flex items-center space-x-2">
            <ArrowRight 
              className="w-6 h-6" 
              style={{ transform: `rotate(${currentBearing}deg)` }}
            />
            <span className="font-bold text-lg">{getDirectionFromBearing(currentBearing)}</span>
          </div>
        </div>

        {/* Navigation Info Overlay */}
        <div className="absolute bottom-4 left-4 right-4 bg-white rounded-lg shadow-xl z-10 max-h-64 overflow-y-auto">
          <div className="p-4">
            {/* Current Instruction */}
            <div className="mb-3 pb-3 border-b border-gray-200">
              <div className="flex items-start">
                <Compass className="w-5 h-5 text-blue-600 mr-2 mt-1 flex-shrink-0" />
                <div className="flex-1">
                  <p className="text-sm text-gray-500 mb-1">Current instruction:</p>
                  <p className="font-bold text-gray-900">
                    {navigationSteps[currentStep]?.instruction || 'Calculating route...'}
                  </p>
                  {navigationSteps[currentStep] && (
                    <p className="text-sm text-gray-600 mt-1">
                      in {formatDistance(navigationSteps[currentStep].distance)}
                    </p>
                  )}
                </div>
              </div>
            </div>

            {/* Stats */}
            <div className="grid grid-cols-2 gap-3 mb-3">
              <div className="flex items-center">
                <MapPin className="w-4 h-4 text-gray-500 mr-2" />
                <div>
                  <p className="text-xs text-gray-500">Remaining</p>
                  <p className="font-semibold text-gray-900">{formatDistance(remainingDistance)}</p>
                </div>
              </div>
              <div className="flex items-center">
                <Clock className="w-4 h-4 text-gray-500 mr-2" />
                <div>
                  <p className="text-xs text-gray-500">ETA</p>
                  <p className="font-semibold text-gray-900">{formatDuration(remainingTime)}</p>
                </div>
              </div>
            </div>

            {/* Safety Score */}
            <div className="bg-blue-50 p-2 rounded flex items-center justify-between mb-3">
              <div className="flex items-center">
                <Shield className="w-4 h-4 text-blue-600 mr-2" />
                <span className="text-sm text-blue-900">Safety Score: {route.safetyScore}%</span>
              </div>
              {route.recommended && (
                <span className="bg-green-100 text-green-700 px-2 py-0.5 rounded text-xs font-medium">
                  Recommended
                </span>
              )}
            </div>

            {/* Progress */}
            <div className="mb-3">
              <div className="flex justify-between text-xs text-gray-600 mb-1">
                <span>Step {currentStep + 1} of {navigationSteps.length}</span>
                <span>{Math.round(((currentStep + 1) / navigationSteps.length) * 100)}%</span>
              </div>
              <div className="w-full bg-gray-200 rounded-full h-2">
                <div 
                  className="bg-blue-600 h-2 rounded-full transition-all duration-300"
                  style={{ width: `${((currentStep + 1) / navigationSteps.length) * 100}%` }}
                />
              </div>
            </div>

            {/* Controls */}
            <div className="flex space-x-2">
              <Button 
                onClick={restartNavigation} 
                variant="outline" 
                size="sm"
                className="flex-1"
              >
                <RotateCcw className="w-4 h-4 mr-1" /> Restart
              </Button>
              <Button 
                onClick={() => setIsNavigating(!isNavigating)} 
                size="sm"
                className="flex-1"
              >
                <Navigation className="w-4 h-4 mr-1" />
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