const axios = require('axios');

const OSRM_BASE_URL = process.env.OSRM_BASE_URL || 'https://router.project-osrm.org/route/v1';

const CIRCUIT_BREAKER_THRESHOLD = 3;
const CIRCUIT_BREAKER_COOLDOWN_MS = 5 * 60 * 1000;
const CACHE_TTL_MS = 60 * 1000;
const CACHE_MAX = 40;

class OSRMService {
  constructor() {
    this._failures = 0;
    this._cooldownUntil = null;
    this._cache = new Map();
  }

  _recordFailure() {
    this._failures += 1;
    if (this._failures >= CIRCUIT_BREAKER_THRESHOLD) {
      this._cooldownUntil = Date.now() + CIRCUIT_BREAKER_COOLDOWN_MS;
      console.warn(
        `[OSRM] Circuit breaker opened after ${this._failures} failures until ${new Date(this._cooldownUntil).toISOString()}`
      );
    }
  }

  _recordSuccess() {
    this._failures = 0;
    this._cooldownUntil = null;
  }

  _isCircuitOpen() {
    if (!this._cooldownUntil) return false;
    if (Date.now() >= this._cooldownUntil) {
      this._cooldownUntil = null;
      this._failures = 0;
      return false;
    }
    return true;
  }

  _cacheKey(start, end) {
    return `${start.lat.toFixed(4)},${start.lng.toFixed(4)}|${end.lat.toFixed(4)},${end.lng.toFixed(4)}`;
  }

  _cacheGet(key) {
    const hit = this._cache.get(key);
    if (!hit) return null;
    if (hit.expires <= Date.now()) {
      this._cache.delete(key);
      return null;
    }
    return hit.routes;
  }

  _cacheSet(key, routes) {
    if (this._cache.size >= CACHE_MAX) {
      const oldest = this._cache.keys().next().value;
      this._cache.delete(oldest);
    }
    this._cache.set(key, { routes, expires: Date.now() + CACHE_TTL_MS });
  }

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

  mapRoute(route, index = 0) {
    return {
      id: index + 1,
      distance: route.distance,
      duration: route.duration,
      geometry: route.geometry,
      coordinates: route.geometry.coordinates,
      legs: route.legs,
      steps: this.extractSteps(route.legs),
    };
  }

  async getWalkingRoutes(startCoords, endCoords) {
    if (this._isCircuitOpen()) {
      throw new Error('OSRM circuit open');
    }

    const start = this.normalizeCoords(startCoords, 'startCoords');
    const end = this.normalizeCoords(endCoords, 'endCoords');
    const key = this._cacheKey(start, end);
    const cached = this._cacheGet(key);
    if (cached) return cached;

    const url = `${OSRM_BASE_URL}/foot/${start.lng},${start.lat};${end.lng},${end.lat}`;
    let response;
    try {
      response = await axios.get(url, {
        params: {
          overview: 'full',
          geometries: 'geojson',
          steps: true,
          alternatives: 3,
        },
        timeout: 12000,
        validateStatus: () => true,
      });
    } catch (error) {
      this._recordFailure();
      throw error;
    }

    if (response.status === 429 || response.status >= 500) {
      this._recordFailure();
      throw new Error(response.status === 429 ? 'OSRM rate limited (429)' : `OSRM ${response.status}`);
    }

    if (response.status !== 200 || response.data?.code !== 'Ok' || !response.data.routes?.length) {
      throw new Error(`OSRM routing failed: ${response.data?.code || response.status}`);
    }

    this._recordSuccess();
    const routes = response.data.routes.map((route, index) => this.mapRoute(route, index));
    this._cacheSet(key, routes);
    return routes;
  }

  extractSteps(legs) {
    const steps = [];
    if (!legs?.length) return steps;

    legs.forEach((leg) => {
      (leg.steps || []).forEach((step) => {
        steps.push({
          instruction: this.formatInstruction(step.maneuver, step.name),
          distance: step.distance,
          duration: step.duration,
          maneuver: step.maneuver,
        });
      });
    });

    return steps;
  }

  formatInstruction(maneuver, streetName) {
    if (!maneuver) return 'Continue';

    const type = maneuver.type;
    const modifier = maneuver.modifier;
    let instruction = '';

    switch (type) {
      case 'depart':
        instruction = `Head ${modifier || 'forward'}`;
        break;
      case 'arrive':
        return 'Arrive at your destination';
      case 'turn':
        if (modifier === 'left') instruction = 'Turn left';
        else if (modifier === 'right') instruction = 'Turn right';
        else if (modifier === 'slight left') instruction = 'Bear left';
        else if (modifier === 'slight right') instruction = 'Bear right';
        else if (modifier === 'sharp left') instruction = 'Sharp left turn';
        else if (modifier === 'sharp right') instruction = 'Sharp right turn';
        else instruction = 'Turn';
        break;
      case 'new name':
      case 'continue':
        instruction = 'Continue';
        break;
      case 'merge':
        instruction = 'Merge';
        break;
      case 'fork':
        instruction = modifier === 'left' ? 'Keep left' : 'Keep right';
        break;
      case 'end of road':
        instruction = modifier === 'left' ? 'Turn left at end' : 'Turn right at end';
        break;
      case 'roundabout':
      case 'rotary':
        instruction = `Take exit ${maneuver.exit || 1}`;
        break;
      default:
        instruction = 'Continue';
    }

    if (streetName && streetName.trim() && streetName !== '-') {
      instruction += ` onto ${streetName}`;
    }

    return instruction;
  }
}

module.exports = new OSRMService();
