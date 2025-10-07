const Incident = require('../models/Incident');

class SafetyService {
  // Calculate safety score for a route based on nearby incidents
  async calculateRouteSafety(routeGeometry, maxDistance = 100) {
    try {
      // Extract coordinates from route geometry
      const coordinates = routeGeometry.coordinates.map(coord => ({
        lng: coord[0],
        lat: coord[1]
      }));

      // Get incidents near the route
      const nearbyIncidents = await this.getIncidentsNearRoute(coordinates, maxDistance);

      // Calculate safety score (0-100)
      const safetyScore = this.calculateSafetyScore(nearbyIncidents, coordinates.length);

      // Get safety features based on incidents
      const safetyFeatures = this.getSafetyFeatures(nearbyIncidents);

      return {
        safetyScore,
        incidentCount: nearbyIncidents.length,
        incidents: nearbyIncidents,
        features: safetyFeatures
      };
    } catch (error) {
      console.error('Safety calculation error:', error);
      return {
        safetyScore: 85, // Default score if calculation fails
        incidentCount: 0,
        incidents: [],
        features: ['Standard safety precautions advised']
      };
    }
  }

  // Get incidents near a route
  async getIncidentsNearRoute(coordinates, maxDistance) {
    try {
      // Get incidents from the last 30 days
      const thirtyDaysAgo = new Date();
      thirtyDaysAgo.setDate(thirtyDaysAgo.getDate() - 30);

      // For each coordinate point, check for nearby incidents
      const incidentPromises = coordinates.map(async (coord) => {
        const incidents = await Incident.find({
          createdAt: { $gte: thirtyDaysAgo },
          location: {
            $near: {
              $geometry: {
                type: "Point",
                coordinates: [coord.lng, coord.lat]
              },
              $maxDistance: maxDistance
            }
          }
        }).populate('userId', 'username firstName lastName');

        return incidents;
      });

      const incidentArrays = await Promise.all(incidentPromises);

      // Flatten and deduplicate incidents
      const allIncidents = incidentArrays.flat();
      const uniqueIncidents = allIncidents.filter((incident, index, array) =>
        array.findIndex(i => i._id.toString() === incident._id.toString()) === index
      );

      return uniqueIncidents;
    } catch (error) {
      console.error('Error getting incidents near route:', error);
      return [];
    }
  }

  // Calculate safety score based on incidents
  calculateSafetyScore(incidents, routeLength) {
    if (incidents.length === 0) return 95;

    let score = 100;

    incidents.forEach(incident => {
      // Deduct points based on severity
      switch (incident.severity) {
        case 'critical':
          score -= 20;
          break;
        case 'high':
          score -= 15;
          break;
        case 'medium':
          score -= 10;
          break;
        case 'low':
          score -= 5;
          break;
      }

      // Additional deduction for certain incident types
      if (['assault', 'theft'].includes(incident.type)) {
        score -= 5;
      }
    });

    // Adjust for route length (longer routes have more exposure)
    const lengthFactor = Math.min(routeLength / 100, 2); // Cap at 2x
    score = score / lengthFactor;

    // Ensure score is between 0-100
    return Math.max(0, Math.min(100, Math.round(score)));
  }

  // Get safety features based on incidents
  getSafetyFeatures(incidents) {
    const features = new Set();

    if (incidents.length === 0) {
      features.add('Well-lit path');
      features.add('Low incident area');
      return Array.from(features);
    }

    // Add features based on incident types
    const incidentTypes = incidents.map(i => i.type);

    if (incidentTypes.includes('theft')) {
      features.add('Be aware of personal belongings');
    }

    if (incidentTypes.includes('assault') || incidentTypes.includes('harassment')) {
      features.add('Stay in well-populated areas');
      features.add('Consider walking with others');
    }

    if (incidentTypes.includes('suspicious_activity')) {
      features.add('Remain alert and aware of surroundings');
    }

    // Always add general safety features
    features.add('Well-lit path recommended');
    features.add('Emergency stations available');

    return Array.from(features);
  }
}

module.exports = new SafetyService();
