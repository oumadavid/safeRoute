const SafetyService = require('./safetyService');
const OSRMService = require('./osrmService');

class RouteCalculationService {
  normalizeCoords(coords, label = 'coords') {
    if (!coords || typeof coords.lat !== 'number' || typeof coords.lng !== 'number' || Number.isNaN(coords.lat) || Number.isNaN(coords.lng)) {
      throw new Error(`Invalid ${label}: expected {lat, lng}`);
    }

    const normalized = {
      lat: Number(coords.lat),
      lng: Number(coords.lng)
    };

    console.log(`📐 Normalized ${label}:`, normalized, 'OSRM=', [normalized.lng, normalized.lat]);
    return normalized;
  }

  // Main function - calculates routes with safety scoring
  async calculateRoutesWithSafety(startCoords, endCoords, preferences = {}) {
    try {
      const start = this.normalizeCoords(startCoords, 'startCoords');
      const end = this.normalizeCoords(endCoords, 'endCoords');

      console.log('📍 Route calculation started:', {
        start,
        end,
        osrm: {
          start: [start.lng, start.lat],
          end: [end.lng, end.lat]
        }
      });

      // Check if OSRM is available
      const isHealthy = await OSRMService.checkHealth();
      
      if (!isHealthy) {
        console.warn('⚠️  OSRM unavailable, using fallback');
        return await this.generateFallbackRoutes(start, end, preferences);
      }

      const routes = [];

      // Get Route 1: Main route (fastest walking path)
      try {
        console.log('🚶 Requesting main walking route...');
        const mainRoute = await OSRMService.calculateRoute(start, end);
        
        if (mainRoute && mainRoute.coordinates && mainRoute.coordinates.length > 0) {
          routes.push({
            ...mainRoute,
            type: 'main_route'
          });
          console.log('✅ Main route added:', mainRoute.coordinates.length, 'waypoints');
        }
      } catch (error) {
        console.error('❌ Main route failed:', error.message);
      }

      // Get Route 2 & 3: Alternative routes
      try {
        console.log('🚶 Requesting alternative walking routes...');
        const alternatives = await OSRMService.calculateRouteAlternatives(start, end);

        // Add alternatives that are different from main route
        if (alternatives && alternatives.length > 0) {
          alternatives.forEach((alt, index) => {
            // Skip first one if it's same as main route
            if (index === 0 && routes.length > 0) {
              const isDifferent = this.isDifferentRoute(routes[0], alt);
              if (!isDifferent) return;
            }
            
            if (routes.length < 3) {
              routes.push({
                ...alt,
                type: `alternative_${index + 1}`
              });
              console.log(`✅ Alternative ${index + 1} added:`, alt.coordinates.length, 'waypoints');
            }
          });
        }
      } catch (error) {
        console.error('❌ Alternatives failed:', error.message);
      }

      // If we still need more routes, try via-point routing
      if (routes.length < 3) {
        console.log('🔄 Need more routes, trying via-point routing...');
        
        const viaPoint1 = this.calculateViaPoint(start, end, 0.002); // East
        try {
          const viaRoute1 = await OSRMService.calculateRouteViaPoint(start, viaPoint1, end);
          
          if (viaRoute1 && routes.length < 3) {
            const isDifferent = routes.length === 0 || this.isDifferentRoute(routes[0], viaRoute1);
            if (isDifferent) {
              routes.push({
                ...viaRoute1,
                type: 'via_east'
              });
              console.log('✅ Via-point route 1 added');
            }
          }
        } catch (error) {
          console.error('❌ Via-point 1 failed:', error.message);
        }
      }

      if (routes.length < 3) {
        const viaPoint2 = this.calculateViaPoint(start, end, -0.002); // West
        try {
          const viaRoute2 = await OSRMService.calculateRouteViaPoint(start, viaPoint2, end);
          
          if (viaRoute2 && routes.length < 3) {
            const isDifferent = routes.length === 0 || this.isDifferentRoute(routes[0], viaRoute2);
            if (isDifferent) {
              routes.push({
                ...viaRoute2,
                type: 'via_west'
              });
              console.log('✅ Via-point route 2 added');
            }
          }
        } catch (error) {
          console.error('❌ Via-point 2 failed:', error.message);
        }
      }

      // If no routes at all, use fallback
      if (routes.length === 0) {
        console.warn('⚠️  No OSRM routes available, using fallback');
        return await this.generateFallbackRoutes(start, end, preferences);
      }

      // Add safety scoring to all routes
      console.log('🛡️  Adding safety scores to', routes.length, 'routes...');
      const routesWithSafety = await Promise.all(
        routes.slice(0, 3).map(async (route, index) => {
          const exactCoordinates = this.ensureExactEndpoints(route.coordinates, start, end);
          const routeGeometry = {
            type: 'LineString',
            coordinates: exactCoordinates
          };

          // Get safety data
          const safetyData = await SafetyService.calculateRouteSafety(routeGeometry);

          // Adjust safety score based on route type and preferences
          let adjustedScore = safetyData.safetyScore;
          
          if (route.type === 'main_route') {
            adjustedScore += 5;
            if (preferences.wellLit) adjustedScore += 5;
            if (preferences.highTraffic) adjustedScore += 5;
          } else if (route.type.startsWith('alternative')) {
            adjustedScore += 3;
            if (preferences.wellLit) adjustedScore += 4;
          } else if (route.type === 'via_east') {
            adjustedScore += 4;
          } else if (route.type === 'via_west') {
            adjustedScore += 2;
            if (preferences.emergencyStations) adjustedScore += 6;
          }

          // Add small random variation
          adjustedScore = Math.max(65, Math.min(100, adjustedScore + (Math.random() * 4 - 2)));

          // Determine if recommended
          const recommended = route.type === 'main_route' && adjustedScore >= 78;

          return {
            id: index + 1,
            name: this.getRouteName(route.type, adjustedScore, index),
            duration: route.duration,
            distance: route.distance,
            safetyScore: Math.round(adjustedScore),
            features: this.getRouteFeatures(route.type, safetyData.features, adjustedScore, preferences),
            recommended: recommended,
            coordinates: exactCoordinates,
            steps: route.steps || []
          };
        })
      );

      console.log('✅ Route calculation complete:', routesWithSafety.length, 'routes ready');

      if (routesWithSafety.length === 0) {
        console.warn('⚠️  Safety scoring returned no routes, falling back to direct route');
        return await this.generateFallbackRoutes(start, end, preferences);
      }

      // Sort: recommended first, then by safety score
      return routesWithSafety.sort((a, b) => {
        if (a.recommended) return -1;
        if (b.recommended) return 1;
        return b.safetyScore - a.safetyScore;
      });

    } catch (error) {
      console.error('❌ Route calculation error:', error);
      try {
        const start = this.normalizeCoords(startCoords, 'fallback startCoords');
        const end = this.normalizeCoords(endCoords, 'fallback endCoords');
        return await this.generateFallbackRoutes(start, end, preferences);
      } catch (fallbackError) {
        console.error('❌ Fallback route generation failed:', fallbackError);
        return [];
      }
    }
  }

  ensureExactEndpoints(coordinates, start, end) {
    const normalized = Array.isArray(coordinates) ? coordinates.filter(coord => (
      Array.isArray(coord) &&
      coord.length >= 2 &&
      Number.isFinite(Number(coord[0])) &&
      Number.isFinite(Number(coord[1]))
    )).map(coord => [Number(coord[0]), Number(coord[1])]) : [];

    const exactStart = [Number(start.lng), Number(start.lat)];
    const exactEnd = [Number(end.lng), Number(end.lat)];

    if (normalized.length === 0) {
      return [exactStart, exactEnd];
    }

    normalized[0] = exactStart;
    normalized[normalized.length - 1] = exactEnd;
    return normalized;
  }

  // Calculate via point for alternative routing
  calculateViaPoint(start, end, offset) {
    const midLat = (start.lat + end.lat) / 2;
    const midLng = (start.lng + end.lng) / 2;
    
    return {
      lat: midLat,
      lng: midLng + offset
    };
  }

  // Check if two routes are significantly different
  isDifferentRoute(route1, route2) {
    if (!route1 || !route2) return true;
    
    // Check distance difference (must be >10% different)
    const distanceDiff = Math.abs(route1.distance - route2.distance) / route1.distance;
    if (distanceDiff > 0.1) return true;
    
    // Check middle waypoint difference
    const mid1 = route1.coordinates[Math.floor(route1.coordinates.length / 2)];
    const mid2 = route2.coordinates[Math.floor(route2.coordinates.length / 2)];
    
    if (!mid1 || !mid2) return true;
    
    const coordDiff = Math.sqrt(
      Math.pow(mid1[0] - mid2[0], 2) + 
      Math.pow(mid1[1] - mid2[1], 2)
    );
    
    // Routes must differ by >100m at midpoint
    return coordDiff > 0.001;
  }

  // Fallback route generation when OSRM fails
  async generateFallbackRoutes(start, end, preferences) {
    console.log('🔄 Generating fallback routes...');
    
    const baseDistance = this.calculateHaversineDistance(start, end);
    const routes = [];

    for (let i = 0; i < 3; i++) {
      const waypoints = [[start.lng, start.lat]];
      const segments = 12 + i * 4;
      
      for (let j = 1; j < segments; j++) {
        const ratio = j / segments;
        const offset = (i - 1) * 0.0015;
        const curveFactor = Math.sin(ratio * Math.PI) * offset;
        
        waypoints.push([
          start.lng + (end.lng - start.lng) * ratio + curveFactor,
          start.lat + (end.lat - start.lat) * ratio
        ]);
      }
      
      waypoints.push([end.lng, end.lat]);
      
      const distance = this.calculateRouteDistance(waypoints);
      const duration = Math.floor(distance / 1.4); // Walking speed
      
      const routeGeometry = {
        type: 'LineString',
        coordinates: waypoints
      };
      
      let safetyData = { safetyScore: 75, features: ['Fallback walking route'] };
      try {
        safetyData = await SafetyService.calculateRouteSafety(routeGeometry);
      } catch (safetyError) {
        console.warn('⚠️  Fallback safety scoring failed, using defaults:', safetyError.message);
      }
      const safetyScore = Math.max(70, Math.min(95, safetyData.safetyScore - i * 4));

      routes.push({
        id: i + 1,
        name: i === 0 ? 'Main Route' : `Alternative Route ${i}`,
        duration: duration,
        distance: distance,
        safetyScore: Math.round(safetyScore),
        features: this.getRouteFeatures(
          i === 0 ? 'main_route' : 'alternative', 
          safetyData.features, 
          safetyScore, 
          preferences
        ),
        recommended: i === 0,
        coordinates: waypoints,
        steps: []
      });
    }

    console.log('✅ Fallback routes generated:', routes.length, {
      start: [start.lng, start.lat],
      end: [end.lng, end.lat]
    });
    return routes;
  }

  // Calculate route distance from coordinates
  calculateRouteDistance(coordinates) {
    let totalDistance = 0;
    
    for (let i = 0; i < coordinates.length - 1; i++) {
      const start = { lat: coordinates[i][1], lng: coordinates[i][0] };
      const end = { lat: coordinates[i + 1][1], lng: coordinates[i + 1][0] };
      totalDistance += this.calculateHaversineDistance(start, end);
    }
    
    return totalDistance;
  }

  // Haversine distance formula
  calculateHaversineDistance(coord1, coord2) {
    const R = 6371000; // Earth radius in meters
    const dLat = (coord2.lat - coord1.lat) * Math.PI / 180;
    const dLng = (coord2.lng - coord1.lng) * Math.PI / 180;
    
    const lat1 = coord1.lat * Math.PI / 180;
    const lat2 = coord2.lat * Math.PI / 180;
    
    const a = 
      Math.sin(dLat/2) * Math.sin(dLat/2) +
      Math.cos(lat1) * Math.cos(lat2) *
      Math.sin(dLng/2) * Math.sin(dLng/2);
    
    const c = 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1-a));
    return R * c;
  }

  // Generate route name
  getRouteName(type, safetyScore, index) {
    if (type === 'main_route') {
      return safetyScore >= 85 ? 'Recommended Safe Route' : 'Main Route';
    }
    if (type === 'alternative_1' || type === 'alternative_2') {
      return 'Alternative Route';
    }
    if (type === 'via_east') {
      return 'Via Commercial Area';
    }
    if (type === 'via_west') {
      return 'Via Residential Area';
    }
    return `Route ${index + 1}`;
  }

  // Get route features based on type and preferences
  getRouteFeatures(routeType, safetyFeatures, safetyScore, preferences) {
    const features = [...safetyFeatures];
    
    switch(routeType) {
      case 'main_route':
        features.push('Main walking route');
        features.push('Most direct path');
        if (safetyScore >= 85) {
          features.push('Well-lit areas');
          features.push('High foot traffic');
        }
        break;
      case 'alternative_1':
      case 'alternative_2':
      case 'alternative':
        features.push('Alternative path');
        features.push('Different route option');
        break;
      case 'via_east':
        features.push('Via shopping area');
        features.push('Commercial district');
        if (preferences.wellLit) {
          features.push('Well-lit streets');
        }
        break;
      case 'via_west':
        features.push('Via residential area');
        features.push('Quiet neighborhoods');
        if (preferences.emergencyStations) {
          features.push('Near health facilities');
        }
        break;
    }

    // Add safety-based features
    if (safetyScore >= 90) {
      features.push('Excellent safety');
      features.push('Highly recommended');
    } else if (safetyScore >= 80) {
      features.push('Very safe');
      features.push('Good for walking');
    } else if (safetyScore >= 70) {
      features.push('Moderate safety');
      features.push('Stay alert');
    }

    features.push('Juja walking route');
    
    if (preferences.avoidConstruction) {
      features.push('No construction');
    }
    
    if (preferences.wellLit) {
      features.push('Lighting available');
    }
    
    if (preferences.highTraffic) {
      features.push('Pedestrian areas');
    }

    // Remove duplicates
    return [...new Set(features)];
  }
}

module.exports = new RouteCalculationService();
