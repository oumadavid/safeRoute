const axios = require('axios');
const { steps } = require('framer-motion');

const OSRM_BASE_URL = process.env.OSRM_BASE_URL || 'http://router.project-osrm.org/route/v1';

class OSRMService {
    //calculate route between two points
    async calculateRoute(startcoords, endCoords, options = {}) {
        try {
            const { lat: startLat, lng: startLng } = startCoords;
            const { lat: endLat, lng: endLng } = endCoords;

            const url = `${OSRM_BASE_URL}/driving/${startLng},${startLat};${endLng},${endLat}`;

            const params = {
                overview: 'full',
                geometries: 'geojson',
                steps: true,
                annotations: true,
            };

            const response = await axios.get(url, { params });

            if (response.data.code !== 'Ok') {
                throw new Error('OSRM route calculation error');
            }

            const route = response.data.routes[0];
            const waypoints = response.data.waypoints;

            return {
                distance: route.distance, // in meters
                duration: route.duration, // in seconds
                geometry: route.geometry, // geojson format
                legs: route.legs,
                waypoints: waypoints.map(wp => ({
                    location: {
                        lat: wp.location[1],
                        lng: wp.location[0]
                    },
                    name: wp.name
                }))
            };
        } catch (error) {
            console.error('OSRM route calculation error:', error);
            throw new Error('Failed to calculate route');
            
        }
    }

    //calculate multiple route alternatives
    async calculateRouteAlternatives(startCoords, endCoords, alternatives = 2) {
        try {
            const { lat: startLat, lng: startLng } = startCoords;
            const { lat: endLat, lng: endLng } = endCoords;

            const url = `${OSRM_BASE_URL}/driving/${startLng},${startLat};${endLng},${endLat}`;

            const params = {
                overview: 'full',
                geometries: 'geojson',
                steps: true,
                alternatives: alternatives
            };

            const response = await axios.get(url, { params });

            if (response.data.code !== 'Ok') {
                throw new Error('OSRM route claculation failed');
            }

            return response.data.routes.map((route, index) => ({
                id: index + 1,
                distance: route.distance,
                duration: route.duration,
                geometry: route.geometry,
                legs: route.legs
            }));
        
        } catch (error) {
            console.error('OSRM alternatives calculation error:', error);
            throw new Error('Failed to calculate route alternatives');
        }
    }
}

module.exports = new OSRMService();