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
  AlertCircle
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

  // Check for invalid state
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

  const navigationSteps: NavigationStep[] = [
    { instruction: 'Head north on Main Path', distance: 200, duration: 120 },
    { instruction: 'Turn left onto Campus Road', distance: 150, duration: 90 },
    { instruction: 'Continue straight to destination', distance: 100, duration: 60 },
  ];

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
        setLocationError('Location access denied.');
      }

      status.onchange = () => {
        setHasLocationPermission(status.state === 'granted');
      };
    });
  }, []);

  // Initialize map
  useEffect(() => {
    if (mapRef.current && !mapElements.current.map) {
      initializeMap();
    }

    if (hasLocationPermission) {
      const stop = startNavigation();
      return stop;
    }
  }, [hasLocationPermission]);

  const initializeMap = (): void => {
    if (!mapRef.current) return;

    const map = L.map(mapRef.current).setView(
      [startCoords.lat, startCoords.lng],
      15
    );
    mapElements.current.map = map;

    L.tileLayer('https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png', {
      attribution: '© OpenStreetMap contributors',
      maxZoom: 19,
    }).addTo(map);

    const userIcon = L.divIcon({
      html: '<div class="animate-pulse"><div class="w-6 h-6 bg-blue-500 border-2 border-white rounded-full shadow-lg"></div></div>',
      className: 'user-location-marker',
      iconSize: [24, 24],
      iconAnchor: [12, 12]
    });

    const destinationIcon = L.divIcon({
      html: '<div class="w-6 h-6 bg-red-500 border-2 border-white rounded-full shadow-lg"></div>',
      className: 'destination-marker',
      iconSize: [24, 24],
      iconAnchor: [12, 12]
    });

    const userMarker = L.marker([startCoords.lat, startCoords.lng], { icon: userIcon }).addTo(map);
    const destinationMarker = L.marker([destinationCoords.lat, destinationCoords.lng], { icon: destinationIcon }).addTo(map);

    mapElements.current.userMarker = userMarker;
    mapElements.current.destinationMarker = destinationMarker;

    const routeCoordinates = generateRouteCoordinates(startCoords, destinationCoords);
    drawRoute(routeCoordinates);

    map.fitBounds(L.latLngBounds(routeCoordinates), { padding: [20, 20] });
  };

  const generateRouteCoordinates = (start: Location, end: Location): L.LatLngExpression[] => {
    return [
      [start.lat, start.lng],
      [start.lat + 0.001, start.lng + 0.001],
      [start.lat + 0.002, start.lng + 0.002],
      [end.lat, end.lng]
    ];
  };

  const drawRoute = (coordinates: L.LatLngExpression[]): void => {
    const { map, routeLayer } = mapElements.current;

    if (routeLayer && map) {
      map.removeLayer(routeLayer);
    }

    if (map) {
      const newRouteLayer = L.polyline(coordinates, {
        color: '#3b82f6',
        weight: 6,
        opacity: 0.8,
        lineJoin: 'round'
      }).addTo(map);
      mapElements.current.routeLayer = newRouteLayer;
    }
  };

  const startNavigation = () => {
    const watchId = navigator.geolocation.watchPosition(
      (position) => {
        const newLocation: Location = {
          lat: position.coords.latitude,
          lng: position.coords.longitude
        };
        setUserLocation(newLocation);
        updateUserPositionOnMap(newLocation);
        checkProximityToNextStep(newLocation);
        updateRemainingDistanceAndTime(newLocation);
        setLocationError('');
      },
      (error) => {
        handleGeolocationError(error);
      },
      {
        enableHighAccuracy: true,
        timeout: 10000,
        maximumAge: 30000
      }
    );

    return () => navigator.geolocation.clearWatch(watchId);
  };

  const handleGeolocationError = (error: GeolocationPositionError) => {
    let msg = 'Location error';
    switch (error.code) {
      case error.PERMISSION_DENIED:
        msg = 'Location access denied.';
        setHasLocationPermission(false);
        break;
      case error.POSITION_UNAVAILABLE:
        msg = 'Location unavailable.';
        break;
      case error.TIMEOUT:
        msg = 'Location request timed out.';
        break;
    }
    setLocationError(msg);
  };

  const updateUserPositionOnMap = (loc: Location) => {
    const { userMarker } = mapElements.current;
    userMarker?.setLatLng([loc.lat, loc.lng]);
  };

  const updateRemainingDistanceAndTime = (loc: Location) => {
    const distance = calculateHaversineDistance(loc, destinationCoords);
    setRemainingDistance(distance);
    setRemainingTime(Math.ceil(distance / 1.4));
  };

  const checkProximityToNextStep = (loc: Location) => {
    const distance = calculateHaversineDistance(loc, destinationCoords);
    if (distance < 50) {
      goToNextStep();
    } else if (distance < route.distance * 0.3 && currentStep === 0) {
      setCurrentStep(1);
      speakInstruction(navigationSteps[1].instruction);
    } else if (distance < route.distance * 0.6 && currentStep === 1) {
      setCurrentStep(2);
      speakInstruction(navigationSteps[2].instruction);
    }
  };

  const calculateHaversineDistance = (coord1: Location, coord2: Location): number => {
    const R = 6371000;
    const dLat = (coord2.lat - coord1.lat) * Math.PI / 180;
    const dLng = (coord2.lng - coord1.lng) * Math.PI / 180;
    const a =
      Math.sin(dLat / 2) ** 2 +
      Math.cos(coord1.lat * Math.PI / 180) * Math.cos(coord2.lat * Math.PI / 180) *
      Math.sin(dLng / 2) ** 2;
    const c = 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
    return R * c;
  };

  const goToNextStep = () => {
    if (currentStep < navigationSteps.length - 1) {
      const next = currentStep + 1;
      setCurrentStep(next);
      if (!isMuted) speakInstruction(navigationSteps[next].instruction);
    } else {
      setIsNavigating(false);
      speakInstruction("You have reached your destination.");
    }
  };

  const speakInstruction = (instruction: string) => {
    if ('speechSynthesis' in window && !isMuted) {
      const utterance = new SpeechSynthesisUtterance(instruction);
      utterance.rate = 0.9;
      utterance.volume = 0.9;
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
  };

  const formatDistance = (meters: number): string => {
    return meters >= 1000 ? `${(meters / 1000).toFixed(1)} km` : `${Math.round(meters)} m`;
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
      <div className="bg-white shadow px-4 py-3 border-b">
        <div className="flex justify-between items-center">
          <button onClick={() => navigate(-1)} className="text-gray-600 hover:text-gray-800 flex items-center">
            <ArrowLeft className="w-5 h-5 mr-1" />
            Back
          </button>
          <div className="text-center">
            <h1 className="font-bold text-gray-800">Navigation</h1>
            <p className="text-sm text-gray-500">To: {destination}</p>
          </div>
          <div className="flex items-center space-x-2">
            <Button size="sm" variant="outline" onClick={toggleMute}>
              {isMuted ? <VolumeX className="w-4 h-4" /> : <Volume2 className="w-4 h-4" />}
            </Button>
            <Button size="sm" onClick={() => speakInstruction("Test instruction")}>Test Audio</Button>
          </div>
        </div>
      </div>

      {/* Map */}
      <div className="relative flex-1">
        <div ref={mapRef} className="w-full h-full min-h-[500px] z-0" />

        {/* Overlay Info */}
        <div className="absolute bottom-4 left-4 right-4 bg-white p-4 rounded-lg shadow-md z-10">
          <div className="mb-2">
            <Compass className="inline w-4 h-4 mr-2 text-blue-600" />
            <span className="font-medium">Instruction: </span>
            {navigationSteps[currentStep]?.instruction}
          </div>
          <div className="flex justify-between text-sm text-gray-700 mb-2">
            <div>
              <MapPin className="inline w-4 h-4 mr-1" />
              {formatDistance(remainingDistance)}
            </div>
            <div>
              <Clock className="inline w-4 h-4 mr-1" />
              {formatDuration(remainingTime)}
            </div>
          </div>
          <div className="text-sm text-blue-900 bg-blue-50 p-2 rounded flex items-center justify-between">
            <span><Shield className="inline w-4 h-4 mr-1" /> Safety Score: {route.safetyScore}%</span>
            {route.recommended && (
              <span className="bg-green-100 text-green-700 px-2 py-0.5 rounded text-xs">Recommended</span>
            )}
          </div>

          {/* Controls */}
          <div className="mt-3 flex space-x-2">
            <Button onClick={restartNavigation} variant="outline" className="flex-1">
              <RotateCcw className="w-4 h-4 mr-1" /> Restart
            </Button>
            <Button onClick={() => setIsNavigating(!isNavigating)} className="flex-1">
              <Navigation className="w-4 h-4 mr-1" />
              {isNavigating ? 'Pause' : 'Resume'}
            </Button>
          </div>
        </div>
      </div>

      <BottomNavigation />
    </div>
  );
};

export default NavigationView;
