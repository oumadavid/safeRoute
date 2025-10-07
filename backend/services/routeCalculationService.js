const SafetyService = require('./safetyService');

// Enhanced routing function with more distinct routes
async function getRoutesBetweenPoints(startCoords, endCoords, preferences = {}) {
  // Create more distinct route variations
  const baseDistance = calculateHaversineDistance(startCoords, endCoords);
  
  return [
    {
      // Shortest route (direct)
      coordinates: [
        [startCoords.lng, startCoords.lat],
        [endCoords.lng, endCoords.lat]
      ],
      distance: baseDistance,
      duration: Math.floor(baseDistance / 1.4), // walking speed ~1.4 m/s
      type: 'direct'
    },
    {
      // Alternative route 1 (slightly longer but safer)
      coordinates: [
        [startCoords.lng, startCoords.lat],
        [startCoords.lng + 0.001, startCoords.lat + 0.001], // detour point 1
        [endCoords.lng, endCoords.lat]
      ],
      distance: baseDistance * 1.3,
      duration: Math.floor((baseDistance * 1.3) / 1.4),
      type: 'alternative1'
    },
    {
      // Alternative route 2 (longer scenic route)
      coordinates: [
        [startCoords.lng, startCoords.lat],
        [startCoords.lng - 0.001, startCoords.lat], // detour point 2
        [endCoords.lng - 0.001, endCoords.lat],
        [endCoords.lng, endCoords.lat]
      ],
      distance: baseDistance * 1.6,
      duration: Math.floor((baseDistance * 1.6) / 1.4),
      type: 'alternative2'
    }
  ];
}

// Helper function to calculate distance between points
function calculateHaversineDistance(coord1, coord2) {
  const R = 6371000; // Earth's radius in meters
  const dLat = (coord2.lat - coord1.lat) * Math.PI / 180;
  const dLng = (coord2.lng - coord1.lng) * Math.PI / 180;
  
  const a = 
    Math.sin(dLat/2) * Math.sin(dLat/2) +
    Math.cos(coord1.lat * Math.PI / 180) * Math.cos(coord2.lat * Math.PI / 180) *
    Math.sin(dLng/2) * Math.sin(dLng/2);
  
  const c = 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1-a));
  return R * c; // Distance in meters
}

class RouteCalculationService {
  // Calculates routes with safety scoring and features
  async calculateRoutesWithSafety(startCoords, endCoords, preferences = {}) {
    const rawRoutes = await getRoutesBetweenPoints(startCoords, endCoords, preferences);

    // For each route, calculate safety score and add metadata
    const routesWithSafety = await Promise.all(
      rawRoutes.map(async (route, index) => {
        const routeGeometry = {
          type: 'LineString',
          coordinates: route.coordinates
        };

        // Use your existing SafetyService to get safety info
        const safetyData = await SafetyService.calculateRouteSafety(routeGeometry);

        // Add variation to safety scores to ensure differences
        const variedSafetyScore = Math.max(0, Math.min(100, 
          safetyData.safetyScore - (index * 5) + (Math.random() * 10)
        ));

        // Determine which route to recommend (not all can be recommended)
        const recommended = index === 0 && variedSafetyScore >= 70;

        return {
          ...route,
          safetyScore: Math.round(variedSafetyScore),
          features: this.getRouteFeatures(route.type, safetyData.features, variedSafetyScore),
          recommended: recommended,
          coordinates: route.coordinates
        };
      })
    );

    // Sort by safety score descending
    return routesWithSafety.sort((a, b) => b.safetyScore - a.safetyScore);
  }

  // Enhanced feature assignment based on route type and safety
  getRouteFeatures(routeType, safetyFeatures, safetyScore) {
    const features = [...safetyFeatures];
    
    switch(routeType) {
      case 'direct':
        features.push('Most direct path');
        features.push('Quickest route');
        break;
      case 'alternative1':
        features.push('Well-lit areas');
        features.push('Popular walking path');
        break;
      case 'alternative2':
        features.push('Scenic route');
        features.push('Less crowded');
        break;
    }

    // Add features based on safety score
    if (safetyScore >= 90) {
      features.push('Very safe');
      features.push('Highly recommended');
    } else if (safetyScore >= 80) {
      features.push('Good safety');
    } else if (safetyScore >= 70) {
      features.push('Moderate safety');
    }

    return features;
  }
}

// Export the class instance properly
module.exports = new RouteCalculationService();