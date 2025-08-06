
import React from 'react';
import { Link } from 'react-router-dom';
import { ArrowLeft, AlertTriangle, Shield, Clock, MapPin } from 'lucide-react';
import BottomNavigation from '@/components/layout/BottomNavigation';

const Notifications = () => {
  const notifications = [
    {
      id: 1,
      type: 'alert',
      title: 'Safety Alert: Suspicious Activity',
      message: 'Reported near Student Union building. Avoid area if possible.',
      time: '15 min ago',
      location: 'Student Union',
      priority: 'high'
    },
    {
      id: 2,
      type: 'safety',
      title: 'Well-lit Path Available',
      message: 'New emergency lighting installed on Main Quad pathway.',
      time: '2 hours ago',
      location: 'Main Quad',
      priority: 'medium'
    },
    {
      id: 3,
      type: 'system',
      title: 'Safety Check-in Reminder',
      message: 'Remember to check in when walking alone at night.',
      time: '1 day ago',
      priority: 'low'
    }
  ];

  const getPriorityColor = (priority: string) => {
    switch (priority) {
      case 'high': return 'text-red-500 bg-red-50 border-red-200';
      case 'medium': return 'text-orange-500 bg-orange-50 border-orange-200';
      case 'low': return 'text-blue-500 bg-blue-50 border-blue-200';
      default: return 'text-gray-500 bg-gray-50 border-gray-200';
    }
  };

  const getIcon = (type: string) => {
    switch (type) {
      case 'alert': return <AlertTriangle className="w-5 h-5" />;
      case 'safety': return <Shield className="w-5 h-5" />;
      default: return <Clock className="w-5 h-5" />;
    }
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
            <h1 className="text-xl font-bold text-gray-900">Safety Alerts</h1>
            <p className="text-sm text-gray-500">Stay informed about campus safety</p>
          </div>
        </div>
      </div>

      {/* Content */}
      <div className="flex-1 p-4 pb-24">
        <div className="space-y-4">
          {notifications.map((notification) => (
            <div 
              key={notification.id}
              className={`bg-white rounded-lg border p-4 ${getPriorityColor(notification.priority)}`}
            >
              <div className="flex items-start">
                <div className="mr-3 mt-1">
                  {getIcon(notification.type)}
                </div>
                <div className="flex-1">
                  <h3 className="font-semibold mb-1">{notification.title}</h3>
                  <p className="text-sm mb-3 opacity-90">{notification.message}</p>
                  <div className="flex items-center justify-between text-xs opacity-75">
                    <div className="flex items-center">
                      <Clock className="w-3 h-3 mr-1" />
                      {notification.time}
                    </div>
                    {notification.location && (
                      <div className="flex items-center">
                        <MapPin className="w-3 h-3 mr-1" />
                        {notification.location}
                      </div>
                    )}
                  </div>
                </div>
              </div>
            </div>
          ))}
        </div>
      </div>

      <BottomNavigation />
    </div>
  );
};

export default Notifications;
