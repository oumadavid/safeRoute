export interface Location {
  lat: number;
  lng: number;
}

export interface RouteOption {
  id: number;
  name: string;
  duration: number;
  distance: number;
  safetyScore: number;
  features: string[];
  recommended: boolean;
  coordinates?: [number, number][]; // For map display
}

export interface NavigationStep {
  instruction: string;
  distance: number;
  duration: number;
}

export interface NavigationState {
  route: RouteOption;
  startCoords: Location;
  destinationCoords: Location;
  destination: string;
}

export interface MapElements {
  map: L.Map | null;
  routeLayer: L.Polyline | null;
  userMarker: L.Marker | null;
  destinationMarker: L.Marker | null;
}