
import React, { useState } from 'react';
import { Link } from 'react-router-dom';
import { 
  ArrowLeft, 
  Shield, 
  Clock, 
  Users, 
  MapPin, 
  CheckCircle,
  AlertCircle,
  Plus
} from 'lucide-react';
import { Button } from '@/components/ui/button';
import BottomNavigation from '@/components/layout/BottomNavigation';

const SafeCheckin = () => {
  const [activeCheckin, setActiveCheckin] = useState(null);
  const [showNewCheckin, setShowNewCheckin] = useState(false);

  const emergencyContacts = [
    { id: 1, name: 'Mom', phone: '+1234567890', selected: true },
    { id: 2, name: 'Dad', phone: '+1234567891', selected: false },
    { id: 3, name: 'Roommate Sarah', phone: '+1234567892', selected: true }
  ];

  const recentCheckins = [
    { id: 1, location: 'Library', time: '2 hours ago', status: 'completed' },
    { id: 2, location: 'Gym', time: '1 day ago', status: 'completed' },
    { id: 3, location: 'Downtown', time: '3 days ago', status: 'missed' }
  ];

  const handleStartCheckin = () => {
    setActiveCheckin({
      id: Date.now(),
      location: 'Current Location',
      startTime: new Date(),
      duration: 30 // minutes
    });
    setShowNewCheckin(false);
  };

  const handleCompleteCheckin = () => {
    setActiveCheckin(null);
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
            <h1 className="text-xl font-bold text-gray-900">Safe Check-in</h1>
            <p className="text-sm text-gray-500">Stay connected with trusted contacts</p>
          </div>
        </div>
      </div>

      {/* Content */}
      <div className="flex-1 p-4 pb-24">
        {/* Active Check-in */}
        {activeCheckin ? (
          <div className="mb-6 bg-green-50 border border-green-200 rounded-lg p-4">
            <div className="flex items-start justify-between mb-4">
              <div>
                <div className="flex items-center mb-2">
                  <Shield className="w-5 h-5 text-green-600 mr-2" />
                  <h3 className="font-semibold text-green-900">Active Check-in</h3>
                </div>
                <div className="flex items-center text-sm text-green-700 mb-1">
                  <MapPin className="w-4 h-4 mr-1" />
                  <span>{activeCheckin.location}</span>
                </div>
                <div className="flex items-center text-sm text-green-700">
                  <Clock className="w-4 h-4 mr-1" />
                  <span>Started at {activeCheckin.startTime.toLocaleTimeString()}</span>
                </div>
              </div>
              <div className="text-right">
                <div className="text-2xl font-bold text-green-600">25:00</div>
                <div className="text-xs text-green-700">Time remaining</div>
              </div>
            </div>
            
            <div className="space-y-2">
              <Button
                onClick={handleCompleteCheckin}
                className="w-full bg-green-600 hover:bg-green-700"
              >
                <CheckCircle className="w-4 h-4 mr-2" />
                I'm Safe - Complete Check-in
              </Button>
              <Button
                variant="outline"
                className="w-full border-green-300 text-green-700 hover:bg-green-50"
              >
                Extend Check-in Time
              </Button>
            </div>
          </div>
        ) : (
          // Start New Check-in
          <div className="mb-6">
            <Button
              onClick={() => setShowNewCheckin(true)}
              className="w-full h-16 bg-blue-500 hover:bg-blue-600 text-lg font-semibold"
            >
              <Shield className="w-6 h-6 mr-2" />
              Start Safe Check-in
            </Button>
          </div>
        )}

        {/* New Check-in Setup */}
        {showNewCheckin && (
          <div className="mb-6 bg-white rounded-lg border border-gray-200 p-4">
            <h3 className="font-semibold text-gray-900 mb-4">Setup Check-in</h3>
            
            <div className="space-y-4">
              <div>
                <label className="block text-sm font-medium text-gray-700 mb-2">Check-in Duration</label>
                <select className="w-full p-3 border border-gray-200 rounded-lg">
                  <option value="15">15 minutes</option>
                  <option value="30" selected>30 minutes</option>
                  <option value="60">1 hour</option>
                  <option value="120">2 hours</option>
                </select>
              </div>

              <div>
                <label className="block text-sm font-medium text-gray-700 mb-2">Location</label>
                <div className="flex items-center p-3 bg-gray-50 rounded-lg">
                  <MapPin className="w-5 h-5 text-gray-500 mr-2" />
                  <span className="text-gray-700">Current Location (GPS)</span>
                </div>
              </div>

              <div>
                <label className="block text-sm font-medium text-gray-700 mb-3">Notify Contacts</label>
                <div className="space-y-2">
                  {emergencyContacts.map((contact) => (
                    <label key={contact.id} className="flex items-center p-3 bg-gray-50 rounded-lg">
                      <input 
                        type="checkbox" 
                        defaultChecked={contact.selected}
                        className="rounded text-blue-600 mr-3" 
                      />
                      <div className="flex-1">
                        <span className="font-medium text-gray-900">{contact.name}</span>
                        <span className="text-sm text-gray-500 ml-2">{contact.phone}</span>
                      </div>
                    </label>
                  ))}
                </div>
              </div>

              <div className="flex space-x-3 pt-2">
                <Button
                  onClick={handleStartCheckin}
                  className="flex-1 bg-green-500 hover:bg-green-600"
                >
                  Start Check-in
                </Button>
                <Button
                  onClick={() => setShowNewCheckin(false)}
                  variant="outline"
                  className="flex-1"
                >
                  Cancel
                </Button>
              </div>
            </div>
          </div>
        )}

        {/* Emergency Contacts */}
        <div className="mb-6">
          <div className="flex items-center justify-between mb-4">
            <h3 className="text-lg font-semibold text-gray-900">Emergency Contacts</h3>
            <Button variant="outline" size="sm">
              <Plus className="w-4 h-4 mr-1" />
              Add Contact
            </Button>
          </div>
          
          <div className="space-y-2">
            {emergencyContacts.map((contact) => (
              <div key={contact.id} className="bg-white rounded-lg border border-gray-200 p-4">
                <div className="flex items-center justify-between">
                  <div>
                    <h4 className="font-medium text-gray-900">{contact.name}</h4>
                    <p className="text-sm text-gray-500">{contact.phone}</p>
                  </div>
                  <div className="flex items-center space-x-2">
                    <span className={`w-3 h-3 rounded-full ${contact.selected ? 'bg-green-500' : 'bg-gray-300'}`}></span>
                    <span className="text-sm text-gray-600">
                      {contact.selected ? 'Active' : 'Inactive'}
                    </span>
                  </div>
                </div>
              </div>
            ))}
          </div>
        </div>

        {/* Recent Check-ins */}
        <div>
          <h3 className="text-lg font-semibold text-gray-900 mb-4">Recent Check-ins</h3>
          <div className="space-y-3">
            {recentCheckins.map((checkin) => (
              <div key={checkin.id} className="bg-white rounded-lg border border-gray-200 p-4">
                <div className="flex items-center justify-between">
                  <div className="flex items-center">
                    {checkin.status === 'completed' ? (
                      <CheckCircle className="w-5 h-5 text-green-500 mr-3" />
                    ) : (
                      <AlertCircle className="w-5 h-5 text-orange-500 mr-3" />
                    )}
                    <div>
                      <h4 className="font-medium text-gray-900">{checkin.location}</h4>
                      <p className="text-sm text-gray-500">{checkin.time}</p>
                    </div>
                  </div>
                  <span className={`px-2 py-1 rounded-full text-xs font-medium ${
                    checkin.status === 'completed' 
                      ? 'text-green-700 bg-green-100' 
                      : 'text-orange-700 bg-orange-100'
                  }`}>
                    {checkin.status === 'completed' ? 'Completed' : 'Missed'}
                  </span>
                </div>
              </div>
            ))}
          </div>
        </div>
      </div>

      <BottomNavigation />
    </div>
  );
};

export default SafeCheckin;
