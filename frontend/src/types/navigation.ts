// src/types/navigation.ts
// Shared types for the navigation flow (RoutePlanner -> NavigationView)

export interface Location {
  lat: number;
  lng: number;
}

export interface RouteOption {
  id: number;
  name: string;
  duration: number;   // seconds
  distance: number;   // metres
  safetyScore: number;
  incidentCount?: number;
  features: string[];
  recommended: boolean;
  coordinates?: [number, number][]; // OSRM format: [lng, lat]
  steps?: NavigationStepRaw[];
}

export interface NavigationStepRaw {
  instruction: string;
  distance: number;
  duration: number;
  maneuver?: any;
}

export interface NavigationStep {
  instruction: string;
  distance: number;
  duration: number;
  waypoint: Location | null;
  bearing: number | null;
}

export interface NavigationState {
  route: RouteOption;
  startCoords: Location;
  destinationCoords: Location;
  destination: string;
  routePriority?: 'safest' | 'fastest' | 'balanced';
}

// Kept for backward compat — NavigationView uses a plain ref object now
export interface MapElements {
  map: any | null;
  routeLayer: any | null;
  userMarker: any | null;
  destinationMarker: any | null;
}