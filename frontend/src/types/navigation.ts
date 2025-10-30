export interface Location {
  lat: number;
  lng: number;
}

export interface RouteOption {
  id: number;
  name: string;
  duration: number; // in seconds
  distance: number; // in meters
  safetyScore: number;
  features: string[];
  recommended: boolean;
  coordinates?: [number, number][]; // [lng, lat] pairs for map display
}

export interface NavigationStep {
  instruction: string;
  distance: number; // in meters
  duration: number; // in seconds
  waypoint?: Location; // The target waypoint for this step
  bearing?: number; // Direction in degrees (0-360)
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