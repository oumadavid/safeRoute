const Incident = require('../models/Incident');

const CORRIDOR_METERS = 120;
const DOWNSAMPLE_METERS = 50;
const INCIDENT_DAYS = 30;
const CACHE_TTL_MS = 60 * 1000;

const JUJA_BOUNDS = {
  north: -1.072,
  south: -1.143,
  east: 37.053,
  west: 36.947,
};

const haversineMeters = (a, b) => {
  const R = 6371000;
  const toRad = (d) => (d * Math.PI) / 180;
  const dLat = toRad(b.lat - a.lat);
  const dLng = toRad(b.lng - a.lng);
  const x =
    Math.sin(dLat / 2) ** 2 +
    Math.cos(toRad(a.lat)) * Math.cos(toRad(b.lat)) * Math.sin(dLng / 2) ** 2;
  return R * 2 * Math.atan2(Math.sqrt(x), Math.sqrt(1 - x));
};

const toLatLng = (coord) => ({ lng: Number(coord[0]), lat: Number(coord[1]) });

const downsample = (coordinates) => {
  if (!Array.isArray(coordinates) || coordinates.length <= 2) return coordinates || [];
  const out = [coordinates[0]];
  for (let i = 1; i < coordinates.length - 1; i += 1) {
    const prev = toLatLng(out[out.length - 1]);
    const cur = toLatLng(coordinates[i]);
    if (haversineMeters(prev, cur) >= DOWNSAMPLE_METERS) out.push(coordinates[i]);
  }
  out.push(coordinates[coordinates.length - 1]);
  return out;
};

class SafetyService {
  constructor() {
    this._incidentCache = null;
    this._incidentCacheUntil = 0;
  }

  clearIncidentCache() {
    this._incidentCache = null;
    this._incidentCacheUntil = 0;
  }

  async getRecentIncidents() {
    if (this._incidentCache && Date.now() < this._incidentCacheUntil) {
      return this._incidentCache;
    }

    const since = new Date();
    since.setDate(since.getDate() - INCIDENT_DAYS);

    const incidents = await Incident.find({
      createdAt: { $gte: since },
      location: {
        $geoWithin: {
          $geometry: {
            type: 'Polygon',
            coordinates: [[
              [JUJA_BOUNDS.west, JUJA_BOUNDS.south],
              [JUJA_BOUNDS.east, JUJA_BOUNDS.south],
              [JUJA_BOUNDS.east, JUJA_BOUNDS.north],
              [JUJA_BOUNDS.west, JUJA_BOUNDS.north],
              [JUJA_BOUNDS.west, JUJA_BOUNDS.south],
            ]],
          },
        },
      },
    })
      .select('type severity location createdAt')
      .lean();

    this._incidentCache = incidents;
    this._incidentCacheUntil = Date.now() + CACHE_TTL_MS;
    return incidents;
  }

  incidentsNearCoordinates(coordinates, incidents) {
    const sampled = downsample(coordinates).map(toLatLng);
    if (!sampled.length) return [];

    return incidents.filter((incident) => {
      const loc = incident.location?.coordinates;
      if (!Array.isArray(loc) || loc.length < 2) return false;
      const point = { lng: loc[0], lat: loc[1] };
      return sampled.some((vertex) => haversineMeters(point, vertex) <= CORRIDOR_METERS);
    });
  }

  async calculateRouteSafety(routeGeometry, preloadedIncidents) {
    try {
      const coordinates = routeGeometry?.coordinates || [];
      const incidents = preloadedIncidents || (await this.getRecentIncidents());
      const nearbyIncidents = this.incidentsNearCoordinates(coordinates, incidents);
      const safetyScore = this.calculateSafetyScore(nearbyIncidents);

      return {
        safetyScore,
        incidentCount: nearbyIncidents.length,
        incidents: nearbyIncidents,
        features: this.getSafetyFeatures(nearbyIncidents),
      };
    } catch (error) {
      console.error('Safety calculation error:', error);
      return {
        safetyScore: 70,
        incidentCount: 0,
        incidents: [],
        features: ['Safety score unavailable for this path'],
      };
    }
  }

  calculateSafetyScore(incidents) {
    if (!incidents.length) return 95;

    let score = 100;
    const now = Date.now();
    incidents.forEach((incident) => {
      let penalty = 6;
      switch (incident.severity) {
        case 'critical':
          penalty = 20;
          break;
        case 'high':
          penalty = 15;
          break;
        case 'medium':
          penalty = 8;
          break;
        case 'low':
          penalty = 4;
          break;
        default:
          penalty = 6;
      }
      if (incident.type === 'theft') penalty += 4;

      const created = incident.createdAt ? new Date(incident.createdAt).getTime() : now;
      const ageDays = Math.max(0, (now - created) / 86400000);
      const ageFactor = ageDays > 14 ? 0.35 : ageDays > 7 ? 0.6 : 1;
      const verifyFactor = incident.isVerified === false || incident.isVerified == null ? 0.7 : 1;
      score -= penalty * ageFactor * verifyFactor;
    });

    return Math.max(15, Math.min(100, Math.round(score)));
  }

  getSafetyFeatures(incidents) {
    if (!incidents.length) return ['No recent incidents on this path'];

    const features = new Set();
    const types = incidents.map((i) => i.type);

    if (incidents.length === 1) features.add('1 recent incident nearby');
    else features.add(`${incidents.length} recent incidents nearby`);

    if (types.includes('theft')) features.add('Watch belongings');
    if (types.includes('suspicious_activity')) features.add('Stay alert');
    if (types.includes('vandalism') || types.includes('unauthorized_access')) {
      features.add('Avoid lingering');
    }

    return Array.from(features);
  }
}

module.exports = new SafetyService();
