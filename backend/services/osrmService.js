const axios = require('axios');

// NOTE: router.project-osrm.org is a public demo server — it has rate limits and
// is not intended for production use. Set OSRM_BASE_URL in your environment to
// point to a self-hosted OSRM instance or an alternative routing API (e.g.
// https://api.openrouteservice.org/v2/directions) for reliable production routing.
const OSRM_BASE_URL = process.env.OSRM_BASE_URL || 'https://router.project-osrm.org/route/v1';

const CIRCUIT_BREAKER_THRESHOLD = 3;  // failures before opening
const CIRCUIT_BREAKER_COOLDOWN_MS = 5 * 60 * 1000; // 5 minutes

class OSRMService {
    constructor() {
        this._failures = 0;
        this._cooldownUntil = null;
    }

    _recordFailure() {
        this._failures++;
        if (this._failures >= CIRCUIT_BREAKER_THRESHOLD) {
            this._cooldownUntil = Date.now() + CIRCUIT_BREAKER_COOLDOWN_MS;
            console.warn(`[OSRM] Circuit breaker opened after ${this._failures} consecutive failures. Skipping OSRM until ${new Date(this._cooldownUntil).toISOString()}`);
        }
    }

    _recordSuccess() {
        this._failures = 0;
        this._cooldownUntil = null;
    }

    _isCircuitOpen() {
        if (!this._cooldownUntil) return false;
        if (Date.now() >= this._cooldownUntil) {
            console.log('[OSRM] Circuit breaker cooldown expired, retrying...');
            this._cooldownUntil = null;
            this._failures = 0;
            return false;
        }
        return true;
    }

    normalizeCoords(coords, label = 'coords') {
        if (!coords || typeof coords.lat !== 'number' || typeof coords.lng !== 'number' || Number.isNaN(coords.lat) || Number.isNaN(coords.lng)) {
            throw new Error(`Invalid ${label}: expected {lat, lng}`);
        }

        const normalized = {
            lat: Number(coords.lat),
            lng: Number(coords.lng)
        };

        console.log(`📐 OSRM normalized ${label}:`, normalized, 'url=', [normalized.lng, normalized.lat]);
        return normalized;
    }

    // Calculate WALKING route between two points
    async calculateRoute(startCoords, endCoords, options = {}) {
        try {
            const start = this.normalizeCoords(startCoords, 'startCoords');
            const end = this.normalizeCoords(endCoords, 'endCoords');
            const { lat: startLat, lng: startLng } = start;
            const { lat: endLat, lng: endLng } = end;

            // CRITICAL: Use 'foot' profile for WALKING routes
            const profile = 'foot';
            const url = `${OSRM_BASE_URL}/${profile}/${startLng},${startLat};${endLng},${endLat}`;

            const params = {
                overview: 'full',
                geometries: 'geojson',
                steps: true,
                annotations: true,
            };

            console.log('🗺️  OSRM Request URL:', url, {
                start,
                end
            });

            const response = await axios.get(url, {
                params,
                timeout: 15000,
                validateStatus: () => true,
            });

            if (response.status === 429) {
                this._recordFailure();
                throw new Error('OSRM rate limited (429)');
            }

            if (response.data.code !== 'Ok') {
                this._recordFailure();
                throw new Error(`OSRM routing failed: ${response.data.code}`);
            }

            this._recordSuccess();
            const route = response.data.routes[0];
            const waypoints = response.data.waypoints;

            console.log('✅ OSRM Route received:', {
                waypoints: route.geometry.coordinates.length,
                distance: `${route.distance}m`,
                duration: `${Math.round(route.duration / 60)}min`
            });

            return {
                distance: route.distance, // meters
                duration: route.duration, // seconds
                geometry: route.geometry,
                coordinates: route.geometry.coordinates, // [lng, lat] format
                legs: route.legs,
                steps: this.extractSteps(route.legs),
                waypoints: waypoints.map(wp => ({
                    location: {
                        lat: wp.location[1],
                        lng: wp.location[0]
                    },
                    name: wp.name || ''
                }))
            };
        } catch (error) {
            console.error('❌ OSRM calculateRoute error:', error.message);
            throw error;
        }
    }

    // Calculate multiple route alternatives for WALKING
    async calculateRouteAlternatives(startCoords, endCoords, alternatives = 2) {
        try {
            const start = this.normalizeCoords(startCoords, 'startCoords');
            const end = this.normalizeCoords(endCoords, 'endCoords');
            const { lat: startLat, lng: startLng } = start;
            const { lat: endLat, lng: endLng } = end;

            const profile = 'foot'; // WALKING
            const url = `${OSRM_BASE_URL}/${profile}/${startLng},${startLat};${endLng},${endLat}`;

            const params = {
                overview: 'full',
                geometries: 'geojson',
                steps: true,
                alternatives: true // Request alternatives
            };

            console.log('🗺️  OSRM Alternatives Request:', url, { start, end });

            const response = await axios.get(url, {
                params,
                timeout: 15000,
                validateStatus: () => true,
            });

            if (response.status === 429) {
                this._recordFailure();
                throw new Error('OSRM rate limited (429)');
            }

            if (response.data.code !== 'Ok') {
                this._recordFailure();
                throw new Error(`OSRM alternatives failed: ${response.data.code}`);
            }

            this._recordSuccess();
            console.log('✅ OSRM Alternatives received:', response.data.routes.length, 'routes');

            return response.data.routes.map((route, index) => ({
                id: index + 1,
                distance: route.distance,
                duration: route.duration,
                geometry: route.geometry,
                coordinates: route.geometry.coordinates,
                legs: route.legs,
                steps: this.extractSteps(route.legs)
            }));
        
        } catch (error) {
            console.error('❌ OSRM alternatives error:', error.message);
            throw error;
        }
    }

    // Calculate route via intermediate waypoint for more variety
    async calculateRouteViaPoint(startCoords, viaCoords, endCoords) {
        try {
            const start = this.normalizeCoords(startCoords, 'startCoords');
            const via = this.normalizeCoords(viaCoords, 'viaCoords');
            const end = this.normalizeCoords(endCoords, 'endCoords');
            const { lat: startLat, lng: startLng } = start;
            const { lat: viaLat, lng: viaLng } = via;
            const { lat: endLat, lng: endLng } = end;

            const profile = 'foot'; // WALKING
            const url = `${OSRM_BASE_URL}/${profile}/${startLng},${startLat};${viaLng},${viaLat};${endLng},${endLat}`;

            const params = {
                overview: 'full',
                geometries: 'geojson',
                steps: true
            };

            console.log('🗺️  OSRM Via-point Request:', url, { start, via, end });

            const response = await axios.get(url, {
                params,
                timeout: 15000,
                validateStatus: () => true,
            });

            if (response.status === 429) {
                this._recordFailure();
                throw new Error('OSRM rate limited (429)');
            }

            if (response.data.code !== 'Ok') {
                this._recordFailure();
                throw new Error(`OSRM via-point failed: ${response.data.code}`);
            }

            this._recordSuccess();
            const route = response.data.routes[0];

            console.log('✅ OSRM Via-point received:', route.geometry.coordinates.length, 'waypoints');

            return {
                distance: route.distance,
                duration: route.duration,
                geometry: route.geometry,
                coordinates: route.geometry.coordinates,
                legs: route.legs,
                steps: this.extractSteps(route.legs)
            };
        
        } catch (error) {
            console.error('❌ OSRM via-point error:', error.message);
            throw error;
        }
    }

    // Extract turn-by-turn steps from OSRM legs
    extractSteps(legs) {
        const steps = [];
        
        if (!legs || legs.length === 0) return steps;

        legs.forEach(leg => {
            if (leg.steps && leg.steps.length > 0) {
                leg.steps.forEach(step => {
                    steps.push({
                        instruction: this.formatInstruction(step.maneuver, step.name),
                        distance: step.distance,
                        duration: step.duration,
                        maneuver: step.maneuver
                    });
                });
            }
        });

        return steps;
    }

    // Format OSRM maneuver into readable instruction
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
                const exit = maneuver.exit || 1;
                instruction = `Take exit ${exit}`;
                break;
            default:
                instruction = 'Continue';
        }
        
        // Add street name if available
        if (streetName && streetName.trim() !== '' && streetName !== '-') {
            instruction += ` onto ${streetName}`;
        }
        
        return instruction;
    }

    // Check if OSRM service is available
    async checkHealth() {
        // Honour circuit breaker — skip the network call during cooldown
        if (this._isCircuitOpen()) {
            console.warn('[OSRM] Circuit breaker open, falling back without calling OSRM');
            return false;
        }

        try {
            const testUrl = `${OSRM_BASE_URL}/foot/37.0142,-1.0969;37.0198,-1.1012`;
            const response = await axios.get(testUrl, {
                params: { overview: 'simplified' },
                timeout: 5000,
                validateStatus: () => true, // handle status codes ourselves
            });

            if (response.status === 429) {
                console.warn('[OSRM] Rate limited (429) — server is throttling requests');
                this._recordFailure();
                return false;
            }

            const isHealthy = response.status === 200 && response.data.code === 'Ok';
            if (isHealthy) {
                this._recordSuccess();
                console.log('✅ OSRM service is available');
            } else {
                this._recordFailure();
                console.warn('❌ OSRM service returned unexpected response:', response.status, response.data?.code);
            }
            return isHealthy;
        } catch (error) {
            this._recordFailure();
            console.error('[OSRM] Health check failed:', error.message);
            return false;
        }
    }
}

module.exports = new OSRMService();
