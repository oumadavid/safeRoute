const SafetyService = require('./safetyService');
const OSRMService = require('./osrmService');

const SNAP_METERS = 35;

class RouteCalculationService {
  normalizeCoords(coords, label = 'coords') {
    if (
      !coords ||
      typeof coords.lat !== 'number' ||
      typeof coords.lng !== 'number' ||
      Number.isNaN(coords.lat) ||
      Number.isNaN(coords.lng)
    ) {
      throw new Error(`Invalid ${label}: expected {lat, lng}`);
    }
    return { lat: Number(coords.lat), lng: Number(coords.lng) };
  }

  async calculateRoutesWithSafety(startCoords, endCoords, preferences = {}) {
    const start = this.normalizeCoords(startCoords, 'startCoords');
    const end = this.normalizeCoords(endCoords, 'endCoords');
    const priority = ['safest', 'fastest', 'balanced'].includes(preferences.routePriority)
      ? preferences.routePriority
      : 'safest';

    let osrmRoutes = [];
    try {
      osrmRoutes = await OSRMService.getWalkingRoutes(start, end);
    } catch (error) {
      console.warn('[routes] OSRM unavailable:', error.message);
      return this.generateFallbackRoutes(start, end, priority);
    }

    const unique = [];
    for (const candidate of osrmRoutes) {
      if (unique.some((existing) => !this.isDifferentRoute(existing, candidate))) continue;
      unique.push(candidate);
      if (unique.length >= 3) break;
    }

    if (!unique.length) {
      return this.generateFallbackRoutes(start, end, priority);
    }

    let incidents = [];
    try {
      incidents = await SafetyService.getRecentIncidents();
    } catch (error) {
      console.warn('[routes] incident load failed:', error.message);
    }

    const scored = await Promise.all(
      unique.map(async (route, index) => {
        const coordinates = this.ensureExactEndpoints(route.coordinates, start, end);
        const safetyData = await SafetyService.calculateRouteSafety(
          { type: 'LineString', coordinates },
          incidents
        );

        return {
          id: index + 1,
          name: '',
          duration: route.duration,
          distance: route.distance,
          safetyScore: Math.round(safetyData.safetyScore),
          incidentCount: safetyData.incidentCount,
          features: safetyData.features,
          recommended: false,
          coordinates,
          steps: route.steps || [],
        };
      })
    );

    this.sortByPriority(scored, priority);
    const fastestIndex = scored.reduce(
      (best, route, index) => (route.duration < scored[best].duration ? index : best),
      0
    );
    scored.forEach((route, index) => {
      route.id = index + 1;
      route.name = this.nameForRank(index, priority, fastestIndex);
      route.recommended = index === 0;
    });

    return scored;
  }

  nameForRank(index, priority, fastestIndex) {
    if (index === 0) {
      if (priority === 'fastest') return 'Fastest';
      if (priority === 'balanced') return 'Best match';
      return 'Safest';
    }
    if (index === fastestIndex && priority !== 'fastest') return 'Fastest';
    return `Alternative ${index}`;
  }

  sortByPriority(routes, priority) {
    const durationScore = (route) => {
      const max = Math.max(...routes.map((r) => r.duration), 1);
      const min = Math.min(...routes.map((r) => r.duration), 1);
      if (max === min) return 100;
      return 100 - ((route.duration - min) / (max - min)) * 100;
    };

    routes.sort((a, b) => {
      if (priority === 'fastest') {
        return a.duration - b.duration || b.safetyScore - a.safetyScore;
      }
      if (priority === 'balanced') {
        const aMix = a.safetyScore * 0.6 + durationScore(a) * 0.4;
        const bMix = b.safetyScore * 0.6 + durationScore(b) * 0.4;
        return bMix - aMix;
      }
      return b.safetyScore - a.safetyScore || a.duration - b.duration;
    });
  }

  ensureExactEndpoints(coordinates, start, end) {
    const normalized = Array.isArray(coordinates)
      ? coordinates
          .filter(
            (coord) =>
              Array.isArray(coord) &&
              coord.length >= 2 &&
              Number.isFinite(Number(coord[0])) &&
              Number.isFinite(Number(coord[1]))
          )
          .map((coord) => [Number(coord[0]), Number(coord[1])])
      : [];

    const exactStart = [Number(start.lng), Number(start.lat)];
    const exactEnd = [Number(end.lng), Number(end.lat)];

    if (normalized.length === 0) return [exactStart, exactEnd];

    const first = { lng: normalized[0][0], lat: normalized[0][1] };
    const last = {
      lng: normalized[normalized.length - 1][0],
      lat: normalized[normalized.length - 1][1],
    };

    if (this.calculateHaversineDistance(first, start) <= SNAP_METERS) {
      normalized[0] = exactStart;
    }
    if (this.calculateHaversineDistance(last, end) <= SNAP_METERS) {
      normalized[normalized.length - 1] = exactEnd;
    } else {
      normalized.push(exactEnd);
    }
    return normalized;
  }

  isDifferentRoute(route1, route2) {
    if (!route1 || !route2) return true;
    const distanceDiff = Math.abs(route1.distance - route2.distance) / Math.max(route1.distance, 1);
    if (distanceDiff > 0.08) return true;

    const mid1 = route1.coordinates[Math.floor(route1.coordinates.length / 2)];
    const mid2 = route2.coordinates[Math.floor(route2.coordinates.length / 2)];
    if (!mid1 || !mid2) return true;

    const coordDiff = Math.sqrt((mid1[0] - mid2[0]) ** 2 + (mid1[1] - mid2[1]) ** 2);
    return coordDiff > 0.0008;
  }

  async generateFallbackRoutes(start, end, priority) {
    const routes = [];
    const offsets = [0, 0.0012, -0.0012];
    let incidents = [];
    try {
      incidents = await SafetyService.getRecentIncidents();
    } catch {
      incidents = [];
    }

    for (let i = 0; i < 3; i += 1) {
      const offset = offsets[i];
      const segments = 16;
      const waypoints = [[start.lng, start.lat]];
      const dLat = end.lat - start.lat;
      const dLng = end.lng - start.lng;
      const len = Math.sqrt(dLat * dLat + dLng * dLng) || 1;
      const perpLat = -dLng / len;
      const perpLng = dLat / len;

      for (let j = 1; j < segments; j += 1) {
        const ratio = j / segments;
        const bow = Math.sin(ratio * Math.PI) * offset;
        waypoints.push([
          start.lng + (end.lng - start.lng) * ratio + perpLng * bow,
          start.lat + (end.lat - start.lat) * ratio + perpLat * bow,
        ]);
      }
      waypoints.push([end.lng, end.lat]);

      const distance = this.calculateRouteDistance(waypoints);
      const duration = Math.floor(distance / 1.4);
      const safetyData = await SafetyService.calculateRouteSafety(
        { type: 'LineString', coordinates: waypoints },
        incidents
      );

      routes.push({
        id: i + 1,
        name: '',
        duration,
        distance,
        safetyScore: Math.min(80, Math.round(safetyData.safetyScore)),
        incidentCount: safetyData.incidentCount,
        features: [
          'Routing service unavailable — estimated path',
          'May not follow walkable roads',
          ...safetyData.features,
        ],
        recommended: false,
        isFallback: true,
        coordinates: waypoints,
        steps: [],
      });
    }

    this.sortByPriority(routes, priority);
    const fastestIndex = routes.reduce(
      (best, route, index) => (route.duration < routes[best].duration ? index : best),
      0
    );
    routes.forEach((route, index) => {
      route.id = index + 1;
      route.name = this.nameForRank(index, priority, fastestIndex);
      route.recommended = index === 0;
    });
    return routes;
  }

  calculateRouteDistance(coordinates) {
    let totalDistance = 0;
    for (let i = 0; i < coordinates.length - 1; i += 1) {
      totalDistance += this.calculateHaversineDistance(
        { lat: coordinates[i][1], lng: coordinates[i][0] },
        { lat: coordinates[i + 1][1], lng: coordinates[i + 1][0] }
      );
    }
    return totalDistance;
  }

  calculateHaversineDistance(coord1, coord2) {
    const R = 6371000;
    const dLat = ((coord2.lat - coord1.lat) * Math.PI) / 180;
    const dLng = ((coord2.lng - coord1.lng) * Math.PI) / 180;
    const lat1 = (coord1.lat * Math.PI) / 180;
    const lat2 = (coord2.lat * Math.PI) / 180;
    const a =
      Math.sin(dLat / 2) * Math.sin(dLat / 2) +
      Math.cos(lat1) * Math.cos(lat2) * Math.sin(dLng / 2) * Math.sin(dLng / 2);
    return R * 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
  }
}

module.exports = new RouteCalculationService();
