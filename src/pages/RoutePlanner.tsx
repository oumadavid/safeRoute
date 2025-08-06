
import React, { useState } from 'react';
import { Link } from 'react-router-dom';
import { 
  ArrowLeft, 
  Navigation, 
  MapPin, 
  Clock, 
  Shield, 
  AlertTriangle,
  Route,
  Star,
  TrendingUp
} from 'lucide-react';
import { Button } from '@/components/ui/button';
import BottomNavigation from '@/components/layout/BottomNavigation';

const RoutePlanner = () => {
  const [startLocation, setStartLocation] = useState('Current Location');
  const [destination, setDestination] = useState('');
  const [showRoutes, setShowRoutes] = useState(false);

  const suggestedDestinations = [
    'Library', 'Student Union', 'Dining Hall', 'Gym', 'Parking Garage A', 'Main Academic Building'
  ];

  const routes = [
    {
      id: 1,
      name: 'Safest Route',
      duration: '8 min',
      distance: '0.6 mi',
      safetyScore: 95,
      features: ['Well-lit path', 'Emergency stations', 'High foot traffic'],
      color: 'text-green-600 bg-green-50 border-green-200',
      recommended: true
    },
    {
      id: 2,
      name: 'Fastest Route',
      duration: '5 min',
      distance: '0.4 mi',
      safetyScore: 78,
      features: ['Direct path', 'Some unlit areas'],
      color: 'text-blue-600 bg-blue-50 border-blue-200',
      recommended: false
    },
    {
      id: 3,
      name: 'Scenic Route',
      duration: '12 min',
      distance: '0.8 mi',
      safetyScore: 88,
      features: ['Well-lit', 'Campus landmarks', 'Longer walk'],
      color: 'text-purple-600 bg-purple-50 border-purple-200',
      recommended: false
    }
  ];

  const handlePlanRoute = () => {
    if (destination.trim()) {
      setShowRoutes(true);
    }
  };

  const handleSelectRoute = (routeId: number) => {
    const route = routes.find(r => r.id === routeId);
    alert(`Starting navigation with ${route?.name}. Stay safe!`);
  };

  return (
    <div className="min-h-screen bg-gray-50 flex flex-col">
      {/* Header */}
      <div className="bg-white shadow-sm border-b border-gray-200 px-4 py-3">
        <div className="flex items-center">
          <Link to="/dashboard" className="p-2 -ml-2 hover:bg-gray-100 rounded-lg">
            <ArrowLeft className="w-6 h-6 text-gray-600" />
          </Link>
          <div className="ml-2">
            <h1 className="text-xl font-bold text-gray-900">Route Planner</h1>
            <p className="text-sm text-gray-500">Find the safest path</p>
          </div>
        </div>
      </div>

      {/* Content */}
      <div className="flex-1 p-4 pb-24">
        {!showRoutes ? (
          // Destination Input
          <div className="space-y-6">
            {/* From Location */}
            <div>
              <label className="block text-sm font-medium text-gray-700 mb-2">From</label>
              <div className="bg-white rounded-lg border border-gray-200 p-4">
                <div className="flex items-center">
                  <div className="w-3 h-3 bg-blue-500 rounded-full mr-3"></div>
                  <div className="flex-1">
                    <p className="font-medium text-gray-900">{startLocation}</p>
                    <p className="text-sm text-gray-500">Using current GPS location</p>
                  </div>
                </div>
              </div>
            </div>

            {/* To Location */}
            <div>
              <label className="block text-sm font-medium text-gray-700 mb-2">To</label>
              <input
                type="text"
                value={destination}
                onChange={(e) => setDestination(e.target.value)}
                placeholder="Enter destination..."
                className="w-full p-4 border border-gray-200 rounded-lg focus:ring-2 focus:ring-blue-500 focus:border-blue-500"
              />
            </div>

            {/* Suggested Destinations */}
            <div>
              <h3 className="text-sm font-medium text-gray-700 mb-3">Popular Destinations</h3>
              <div className="grid grid-cols-2 gap-2">
                {suggestedDestinations.map((place) => (
                  <button
                    key={place}
                    onClick={() => setDestination(place)}
                    className="p-3 bg-white border border-gray-200 rounded-lg text-left hover:bg-blue-50 hover:border-blue-300 transition-colors"
                  >
                    <div className="flex items-center">
                      <MapPin className="w-4 h-4 text-gray-500 mr-2" />
                      <span className="text-sm font-medium text-gray-700">{place}</span>
                    </div>
                  </button>
                ))}
              </div>
            </div>

            {/* Safety Preferences */}
            <div className="bg-blue-50 border border-blue-200 rounded-lg p-4">
              <h3 className="font-medium text-blue-900 mb-3">Safety Preferences</h3>
              <div className="space-y-2">
                {[
                  'Prefer well-lit paths',
                  'Avoid construction zones',
                  'Stay in high-traffic areas',
                  'Include emergency stations'
                ].map((pref) => (
                  <label key={pref} className="flex items-center">
                    <input type="checkbox" defaultChecked className="rounded text-blue-600 mr-3" />
                    <span className="text-sm text-blue-800">{pref}</span>
                  </label>
                ))}
              </div>
            </div>

            {/* Plan Route Button */}
            <Button
              onClick={handlePlanRoute}
              disabled={!destination.trim()}
              className="w-full h-12 text-lg font-semibold bg-blue-500 hover:bg-blue-600 disabled:opacity-50"
            >
              <Navigation className="w-5 h-5 mr-2" />
              Plan Safe Route
            </Button>
          </div>
        ) : (
          // Route Options
          <div className="space-y-6">
            {/* Back to Search */}
            <div className="flex items-center justify-between">
              <button
                onClick={() => setShowRoutes(false)}
                className="flex items-center text-blue-600 hover:text-blue-700"
              >
                <ArrowLeft className="w-4 h-4 mr-1" />
                <span className="text-sm font-medium">Change destination</span>
              </button>
              <div className="text-right">
                <p className="text-sm font-medium text-gray-900">To: {destination}</p>
                <p className="text-xs text-gray-500">From: {startLocation}</p>
              </div>
            </div>

            {/* Route Options */}
            <div className="space-y-4">
              {routes.map((route) => (
                <div
                  key={route.id}
                  className={`bg-white rounded-lg border-2 p-4 ${
                    route.recommended ? 'border-green-500' : 'border-gray-200'
                  }`}
                >
                  {route.recommended && (
                    <div className="flex items-center mb-2">
                      <Star className="w-4 h-4 text-green-500 mr-1" />
                      <span className="text-sm font-medium text-green-700">Recommended</span>
                    </div>
                  )}
                  
                  <div className="flex items-start justify-between mb-3">
                    <div>
                      <h3 className="font-semibold text-gray-900 flex items-center">
                        <Route className="w-5 h-5 mr-2 text-gray-600" />
                        {route.name}
                      </h3>
                      <div className="flex items-center mt-1 space-x-4">
                        <div className="flex items-center text-sm text-gray-600">
                          <Clock className="w-4 h-4 mr-1" />
                          {route.duration}
                        </div>
                        <div className="flex items-center text-sm text-gray-600">
                          <MapPin className="w-4 h-4 mr-1" />
                          {route.distance}
                        </div>
                      </div>
                    </div>
                    
                    <div className="text-right">
                      <div className={`inline-flex items-center px-2 py-1 rounded-full text-xs font-medium ${
                        route.safetyScore >= 90 ? 'text-green-700 bg-green-100' :
                        route.safetyScore >= 80 ? 'text-yellow-700 bg-yellow-100' :
                        'text-orange-700 bg-orange-100'
                      }`}>
                        <Shield className="w-3 h-3 mr-1" />
                        {route.safetyScore}% Safe
                      </div>
                    </div>
                  </div>

                  <div className="mb-4">
                    <div className="flex flex-wrap gap-1">
                      {route.features.map((feature) => (
                        <span
                          key={feature}
                          className="inline-flex items-center px-2 py-1 bg-gray-100 text-gray-700 text-xs rounded-full"
                        >
                          {feature.includes('Emergency') && <AlertTriangle className="w-3 h-3 mr-1" />}
                          {feature.includes('Well-lit') && <Shield className="w-3 h-3 mr-1" />}
                          {feature.includes('traffic') && <TrendingUp className="w-3 h-3 mr-1" />}
                          {feature}
                        </span>
                      ))}
                    </div>
                  </div>

                  <Button
                    onClick={() => handleSelectRoute(route.id)}
                    className={`w-full ${
                      route.recommended 
                        ? 'bg-green-500 hover:bg-green-600' 
                        : 'bg-blue-500 hover:bg-blue-600'
                    }`}
                  >
                    <Navigation className="w-4 h-4 mr-2" />
                    Start Navigation
                  </Button>
                </div>
              ))}
            </div>

            {/* Safety Notice */}
            <div className="bg-yellow-50 border border-yellow-200 rounded-lg p-4">
              <div className="flex items-start">
                <AlertTriangle className="w-5 h-5 text-yellow-600 mr-3 mt-0.5 flex-shrink-0" />
                <div>
                  <h3 className="font-medium text-yellow-900 mb-1">Safety Reminder</h3>
                  <p className="text-sm text-yellow-800">
                    Stay alert, walk with confidence, and trust your instincts. 
                    If something feels unsafe, find a public area or call for help.
                  </p>
                </div>
              </div>
            </div>
          </div>
        )}
      </div>

      <BottomNavigation />
    </div>
  );
};

export default RoutePlanner;
