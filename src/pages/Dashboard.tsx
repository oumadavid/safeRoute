
import React, { useState } from 'react';
import { Link } from 'react-router-dom';
import { 
  MapPin, 
  AlertTriangle, 
  Shield, 
  Phone, 
  Navigation, 
  Bell, 
  User, 
  Plus,
  Menu,
  Clock,
  Users
} from 'lucide-react';
import { Button } from '@/components/ui/button';
import BottomNavigation from '@/components/layout/BottomNavigation';

const Dashboard = () => {
  const [emergencyMode, setEmergencyMode] = useState(false);
  const [showMenu, setShowMenu] = useState(false);

  const recentIncidents = [
    { id: 1, type: 'Poor Lighting', location: 'Library Parking', time: '15 min ago', severity: 'medium' },
    { id: 2, type: 'Suspicious Activity', location: 'Student Union', time: '1 hour ago', severity: 'high' },
    { id: 3, type: 'Construction Zone', location: 'Main Quad', time: '2 hours ago', severity: 'low' }
  ];

  const handleEmergencyPress = () => {
    setEmergencyMode(true);
    // In a real app, this would trigger emergency protocols
    setTimeout(() => setEmergencyMode(false), 3000);
  };

  const getSeverityColor = (severity: string) => {
    switch (severity) {
      case 'high': return 'text-red-500 bg-red-50 border-red-200';
      case 'medium': return 'text-orange-500 bg-orange-50 border-orange-200';
      case 'low': return 'text-yellow-600 bg-yellow-50 border-yellow-200';
      default: return 'text-gray-500 bg-gray-50 border-gray-200';
    }
  };

  return (
    <div className="min-h-screen bg-gray-50 flex flex-col">
      {/* Header */}
      <div className="bg-white shadow-sm border-b border-gray-200 px-4 py-3">
        <div className="flex items-center justify-between">
          <div className="flex items-center space-x-3">
            <button 
              onClick={() => setShowMenu(!showMenu)}
              className="p-2 hover:bg-gray-100 rounded-lg"
            >
              <Menu className="w-6 h-6 text-gray-600" />
            </button>
            <div>
              <h1 className="text-xl font-bold text-gray-900">SafeRoute</h1>
              <p className="text-sm text-gray-500">Campus Safety</p>
            </div>
          </div>
          <div className="flex items-center space-x-2">
            <Link to="/notifications">
              <button className="p-2 hover:bg-gray-100 rounded-lg relative">
                <Bell className="w-6 h-6 text-gray-600" />
                <div className="absolute -top-1 -right-1 w-3 h-3 bg-red-500 rounded-full"></div>
              </button>
            </Link>
            <Link to="/profile">
              <button className="p-2 hover:bg-gray-100 rounded-lg">
                <User className="w-6 h-6 text-gray-600" />
              </button>
            </Link>
          </div>
        </div>
      </div>

      {/* Map Section */}
      <div className="flex-1 relative">
        <div className="h-64 bg-gradient-to-br from-blue-100 to-green-100 relative overflow-hidden">
          {/* Mock Map */}
          <div className="absolute inset-0 bg-gradient-to-br from-blue-200 to-green-200 opacity-50"></div>
          <div className="absolute inset-0 flex items-center justify-center">
            <div className="text-center">
              <MapPin className="w-12 h-12 text-blue-600 mx-auto mb-2" />
              <p className="text-blue-800 font-medium">Interactive Campus Map</p>
              <p className="text-blue-600 text-sm">Tap to plan your route</p>
            </div>
          </div>
          
          {/* Safe Route Indicators */}
          <div className="absolute top-4 left-4">
            <div className="bg-green-500 text-white px-3 py-1 rounded-full text-sm font-medium flex items-center">
              <Shield className="w-4 h-4 mr-1" />
              Safe Zone
            </div>
          </div>
          
          {/* Recent Incident Markers */}
          <div className="absolute bottom-16 right-6">
            <div className="bg-orange-500 w-3 h-3 rounded-full animate-pulse"></div>
          </div>
          <div className="absolute top-12 right-12">
            <div className="bg-red-500 w-3 h-3 rounded-full animate-pulse"></div>
          </div>
        </div>

        {/* Quick Actions */}
        <div className="px-4 py-4">
          <div className="grid grid-cols-2 gap-3 mb-6">
            <Link to="/route-planner">
              <Button className="w-full h-16 bg-blue-500 hover:bg-blue-600 flex flex-col items-center justify-center">
                <Navigation className="w-6 h-6 mb-1" />
                <span className="text-sm font-medium">Plan Route</span>
              </Button>
            </Link>
            <Link to="/report">
              <Button className="w-full h-16 bg-purple-500 hover:bg-purple-600 flex flex-col items-center justify-center">
                <Plus className="w-6 h-6 mb-1" />
                <span className="text-sm font-medium">Report Issue</span>
              </Button>
            </Link>
          </div>

          {/* Emergency SOS Button */}
          <div className="mb-6">
            <Button
              onClick={handleEmergencyPress}
              className={`w-full h-20 text-lg font-bold transition-all duration-300 ${
                emergencyMode 
                  ? 'bg-red-600 hover:bg-red-700 animate-pulse' 
                  : 'bg-red-500 hover:bg-red-600'
              }`}
              disabled={emergencyMode}
            >
              <Phone className="w-8 h-8 mr-3" />
              {emergencyMode ? 'EMERGENCY ACTIVATED...' : 'EMERGENCY SOS'}
            </Button>
            <p className="text-center text-sm text-gray-500 mt-2">
              Press and hold for emergency assistance
            </p>
          </div>

          {/* Recent Incidents */}
          <div>
            <div className="flex items-center justify-between mb-4">
              <h2 className="text-lg font-semibold text-gray-900">Recent Alerts</h2>
              <Link to="/notifications" className="text-blue-500 text-sm font-medium">
                View All
              </Link>
            </div>
            
            <div className="space-y-3">
              {recentIncidents.map((incident) => (
                <div 
                  key={incident.id} 
                  className={`p-4 rounded-lg border ${getSeverityColor(incident.severity)}`}
                >
                  <div className="flex items-start justify-between">
                    <div className="flex-1">
                      <div className="flex items-center mb-1">
                        <AlertTriangle className="w-4 h-4 mr-2" />
                        <h3 className="font-medium">{incident.type}</h3>
                      </div>
                      <p className="text-sm opacity-80 mb-1">{incident.location}</p>
                      <div className="flex items-center text-xs opacity-70">
                        <Clock className="w-3 h-3 mr-1" />
                        {incident.time}
                      </div>
                    </div>
                  </div>
                </div>
              ))}
            </div>
          </div>

          {/* Safety Tip */}
          <div className="mt-6 bg-blue-50 border border-blue-200 rounded-lg p-4">
            <div className="flex items-start">
              <Shield className="w-5 h-5 text-blue-500 mr-3 mt-0.5 flex-shrink-0" />
              <div>
                <h3 className="font-medium text-blue-900 mb-1">Safety Tip</h3>
                <p className="text-sm text-blue-800">
                  Walking with friends? Use our group check-in feature to stay connected and safe together.
                </p>
              </div>
            </div>
          </div>
        </div>
      </div>

      <BottomNavigation />
    </div>
  );
};

export default Dashboard;
