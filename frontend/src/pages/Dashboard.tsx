import React, { useState, useEffect } from 'react';
import { Link } from 'react-router-dom';
import api from '../lib/api';
import socketService from '../lib/socket';
import { getCurrentUserId } from '../lib/auth';
import {
  AlertTriangle,
  Shield,
  Phone,
  Navigation,
  Bell,
  User,
  Plus,
  Clock
} from 'lucide-react';
import { TrendingUp } from 'lucide-react';
import { Button } from '@/components/ui/button';
import BottomNavigation from '@/components/layout/BottomNavigation';

import { MapContainer, TileLayer, Marker, Popup } from 'react-leaflet';
import L from 'leaflet';
import 'leaflet/dist/leaflet.css';

const JUJA_COORDINATES: [number, number] = [-1.1016, 37.0144];
const ZOOM_LEVEL = 16;

interface Incident {
  _id: string;
  type: string;
  description?: string;
  severity: string;
  location: {
    type: 'Point';
    coordinates: [number, number];
  };
  createdAt: string;
}

interface Notification {
  _id: string;
  type: string;
  title: string;
  message: string;
  isRead: boolean;
  relatedId?: string;
  createdAt: string;
}

interface EmergencyContact {
  _id: string;
  name: string;
  phone: string;
  email?: string;
  relationship: string;
  userId: string;
  createdAt: string;
  updatedAt: string;
}

interface NewIncidentPayload {
  incident: Incident;
}

const Dashboard: React.FC = () => {
  const [emergencyMode, setEmergencyMode] = useState<boolean>(false);
  const [showMenu, setShowMenu] = useState<boolean>(false);
  const [recentIncidents, setRecentIncidents] = useState<Incident[]>([]);
  const [recentAlerts, setRecentAlerts] = useState<Notification[]>([]);
  const [unreadCount, setUnreadCount] = useState<number>(0);
  const [emergencyContacts, setEmergencyContacts] = useState<EmergencyContact[]>([]);
  const [isTriggeringEmergency, setIsTriggeringEmergency] = useState<boolean>(false);

  useEffect(() => {
    const token = localStorage.getItem('token');
    const userId = getCurrentUserId();
    
    if (!token || !userId) {
      console.error('Authentication required');
      return;
    }

    const socket = socketService.connect(token, userId);

    const fetchIncidents = async () => {
      try {
        const res = await api.get('/incidents', {
          headers: {
            Authorization: `Bearer ${token}`
          }
        });
        setRecentIncidents(res.data.incidents || []);
      } catch (err) {
        console.error('Failed to fetch incidents:', err);
      }
    };

    const fetchNotifications = async () => {
      try {
        const res = await api.get('/notifications', {
          headers: {
            Authorization: `Bearer ${token}`
          }
        });
        
        if (res.data.success) {
          const notifications = res.data.data || [];
          setRecentAlerts(notifications.slice(0, 5));
          setUnreadCount(notifications.filter((n: Notification) => !n.isRead).length);
        }
      } catch (err) {
        console.error('Failed to fetch notifications:', err);
      }
    };

    const fetchEmergencyContacts = async () => {
      try {
        const res = await api.get('/contacts', {
          headers: {
            Authorization: `Bearer ${token}`
          }
        });
        
        setEmergencyContacts(res.data || []);
        console.log('Fetched emergency contacts:', res.data);
      } catch (err) {
        console.error('Failed to fetch emergency contacts:', err);
      }
    };

    fetchIncidents();
    fetchNotifications();
    fetchEmergencyContacts();

    const handleNewIncident = (payload: NewIncidentPayload) => {
      if (payload && payload.incident) {
        setRecentIncidents((prev) => [payload.incident, ...prev]);
      }
    };

    const handleNewNotification = (notificationData: any) => {
      const newNotification: Notification = {
        _id: notificationData._id || `socket-${Date.now()}`,
        type: notificationData.type,
        title: notificationData.title,
        message: notificationData.message,
        isRead: notificationData.isRead || false,
        relatedId: notificationData.relatedId,
        createdAt: notificationData.createdAt || new Date().toISOString()
      };
      
      setRecentAlerts(prev => [newNotification, ...prev.slice(0, 4)]);
      setUnreadCount(prev => prev + 1);
    };

    const handleNotificationDeleted = (data: { notificationId: string }) => {
      setRecentAlerts(prev => 
        prev.filter(alert => alert._id !== data.notificationId)
      );
      
      const deletedAlert = recentAlerts.find(alert => alert._id === data.notificationId);
      if (deletedAlert && !deletedAlert.isRead) {
        setUnreadCount(prev => Math.max(0, prev - 1));
      }
    };

    socket.on('new-incident', handleNewIncident);
    socket.on('new-notification', handleNewNotification);
    socket.on('notification-deleted', handleNotificationDeleted);

    return () => {
      socket.off('new-incident', handleNewIncident);
      socket.off('new-notification', handleNewNotification);
      socket.off('notification-deleted', handleNotificationDeleted);
    };
  }, []);

  const triggerEmergencyFallback = async () => {
    if (emergencyContacts.length > 0) {
      // Show immediate feedback
      alert(`🚨 EMERGENCY SOS ACTIVATED! 🚨\n\nAttempting to contact ${emergencyContacts.length} emergency contact${emergencyContacts.length !== 1 ? 's' : ''}...\n\nPlease allow phone/SMS permissions if prompted.`);
      
      let contactsReached = 0;
      
      for (const contact of emergencyContacts) {
        if (contact.phone) {
          try {
            // Clean and format phone number
            const cleanPhone = contact.phone.replace(/\D/g, '');
            let formattedPhone = cleanPhone;
            
            // Format for Kenya numbers
            if (cleanPhone.startsWith('0')) {
              formattedPhone = '+254' + cleanPhone.substring(1);
            } else if (cleanPhone.startsWith('7') && cleanPhone.length === 9) {
              formattedPhone = '+254' + cleanPhone;
            } else if (!cleanPhone.startsWith('+')) {
              formattedPhone = '+254' + cleanPhone;
            }
            
            console.log(`Attempting to contact: ${contact.name} at ${formattedPhone}`);
            
            // Create Google Maps link with current location
            const mapsLink = `https://maps.google.com/?q=${JUJA_COORDINATES[0]},${JUJA_COORDINATES[1]}`;
            const smsMessage = `🚨 EMERGENCY SOS: I need immediate help! My location: ${mapsLink}. Please call me back immediately!`;
            
            // Try to send SMS first
            const smsUrl = `sms:${formattedPhone}?body=${encodeURIComponent(smsMessage)}`;
            window.open(smsUrl, '_blank');
            
            // Wait a moment then try to call
            setTimeout(() => {
              const phoneUrl = `tel:${formattedPhone}`;
              const callWindow = window.open(phoneUrl, '_blank');
              
              // If call window doesn't open, show instructions
              if (!callWindow || callWindow.closed) {
                console.log('Call window blocked by browser');
                alert(`Could not automatically call ${contact.name}. Please manually call ${formattedPhone}`);
              }
            }, 1000);
            
            contactsReached++;
            
          } catch (error) {
            console.error(`Failed to contact ${contact.name}:`, error);
          }
          
          // Add delay between contacts
          await new Promise(resolve => setTimeout(resolve, 2000));
        }
      }
      
      if (contactsReached === 0) {
        alert('🚨 Could not automatically contact any emergency contacts. Please call emergency services manually:\n\nPolice: 999\nEmergency: 112');
        window.open('tel:999', '_blank');
      } else {
        alert(`🚨 Emergency alert process completed!\n\nSuccessfully initiated contact with ${contactsReached} emergency contact${contactsReached !== 1 ? 's' : ''}.\n\nIf calls/SMS did not go through, please try manually.`);
      }
      
    } else {
      alert('🚨 EMERGENCY SOS ACTIVATED! 🚨\n\nNo emergency contacts found. Calling emergency services...');
      window.open('tel:999', '_blank');
      setTimeout(() => window.open('tel:112', '_blank'), 1000);
    }
  };

  const triggerEmergency = async () => {
    const token = localStorage.getItem('token');
    const userId = getCurrentUserId();
    
    if (!token || !userId) {
      console.error('Authentication required');
      return;
    }

    setIsTriggeringEmergency(true);
    setEmergencyMode(true);

    try {
      // Get user's current location
      let latitude = JUJA_COORDINATES[0];
      let longitude = JUJA_COORDINATES[1];
      
      try {
        const position = await new Promise<GeolocationPosition>((resolve, reject) => {
          navigator.geolocation.getCurrentPosition(resolve, reject, {
            enableHighAccuracy: true,
            timeout: 10000,
            maximumAge: 0
          });
        });
        
        latitude = position.coords.latitude;
        longitude = position.coords.longitude;
        console.log('User location obtained:', { latitude, longitude });
      } catch (locationError) {
        console.warn('Could not get user location:', locationError);
      }

      // Use the dedicated emergency endpoint
      const emergencyData = {
        location: {
          lat: latitude,
          lng: longitude
        },
        locationDescription: 'Automatically detected location',
        additionalInfo: 'User triggered emergency SOS button',
        emergencyContacts: emergencyContacts.map(contact => contact._id)
      };

      console.log('Sending emergency data to backend:', emergencyData);

      const res = await api.post('/emergency/sos', emergencyData, {
        headers: {
          Authorization: `Bearer ${token}`
        }
      });

      if (res.data.success) {
        console.log('Emergency SOS triggered successfully via backend');
        
        // Show success message with details
        const incident = res.data.incident;
        const contactsNotified = res.data.contactsNotified || 0;
        
        alert(`🚨 EMERGENCY SOS ACTIVATED! 🚨\n\n✅ Backend notified successfully\n✅ ${contactsNotified} contacts alerted via SMS\n✅ Security services notified\n\nHelp is on the way! Stay on the line if possible.`);
        
      } else {
        throw new Error(res.data.message || 'Failed to trigger emergency');
      }

    } catch (error: any) {
      console.error('Failed to trigger emergency via backend:', error);
      
      // Show user what's happening
      alert('🚨 EMERGENCY SOS ACTIVATED! 🚨\n\nBackend connection failed. Switching to direct contact method...');
      
      // Fallback to direct contact method
      await triggerEmergencyFallback();
    } finally {
      setIsTriggeringEmergency(false);
      setTimeout(() => {
        setEmergencyMode(false);
      }, 15000); // Keep emergency mode active for 15 seconds
    }
  };
  const handleEmergencyPress = () => {
    // Show confirmation dialog
    const confirmed = window.confirm(
      `🚨 EMERGENCY SOS 🚨\n\nAre you sure you want to trigger emergency SOS?\n\nThis will:${
        emergencyContacts.length > 0 
          ? `\n• Contact ${emergencyContacts.length} emergency contact${emergencyContacts.length > 1 ? 's' : ''}`
          : '\n• Contact emergency services directly'
      }\n• Share your current location\n• Send emergency alerts\n\nPress OK to continue or Cancel to abort.`
    );
    
    if (confirmed) {
      triggerEmergency();
    }
  };

  const getSeverityColor = (severity: string): string => {
    switch (severity) {
      case 'high':
        return 'text-red-500 bg-red-50 border-red-200';
      case 'medium':
        return 'text-orange-500 bg-orange-50 border-orange-200';
      case 'low':
        return 'text-yellow-600 bg-yellow-50 border-yellow-200';
      default:
        return 'text-gray-500 bg-gray-50 border-gray-200';
    }
  };

  const getNotificationColor = (type: string) => {
    switch (type) {
      case 'incident_alert': return 'border-l-4 border-l-red-500 bg-red-50';
      case 'checkin_reminder': return 'border-l-4 border-l-blue-500 bg-blue-50';
      case 'premium_offer': return 'border-l-4 border-l-purple-500 bg-purple-50';
      case 'system': return 'border-l-4 border-l-gray-500 bg-gray-50';
      default: return 'border-l-4 border-l-orange-500 bg-orange-50';
    }
  };

  const getNotificationIcon = (type: string) => {
    switch (type) {
      case 'incident_alert':
        return <AlertTriangle className="w-4 h-4 text-red-600" />;
      case 'checkin_reminder':
        return <Clock className="w-4 h-4 text-blue-600" />;
      case 'premium_offer':
        return <Shield className="w-4 h-4 text-purple-600" />;
      case 'system':
        return <Bell className="w-4 h-4 text-gray-600" />;
      default:
        return <Bell className="w-4 h-4 text-orange-600" />;
    }
  };

  const getSeverityIcon = (severity: string): L.Icon => {
    const base = 'https://raw.githubusercontent.com/pointhi/leaflet-color-markers/master/img/';
    let iconFile = 'marker-icon-2x-grey.png';

    switch (severity) {
      case 'high':
        iconFile = 'marker-icon-2x-red.png';
        break;
      case 'medium':
        iconFile = 'marker-icon-2x-orange.png';
        break;
      case 'low':
        iconFile = 'marker-icon-2x-yellow.png';
        break;
    }

    return new L.Icon({
      iconUrl: `${base}${iconFile}`,
      shadowUrl:
        'https://cdnjs.cloudflare.com/ajax/libs/leaflet/1.7.1/images/marker-shadow.png',
      iconSize: [25, 41],
      iconAnchor: [12, 41],
      popupAnchor: [1, -34],
      shadowSize: [41, 41]
    });
  };

  const formatTime = (dateString: string) => {
    const date = new Date(dateString);
    const now = new Date();
    const diffInMinutes = Math.floor((now.getTime() - date.getTime()) / 60000);
    
    if (diffInMinutes < 1) return 'Just now';
    if (diffInMinutes < 60) return `${diffInMinutes}m ago`;
    if (diffInMinutes < 1440) return `${Math.floor(diffInMinutes / 60)}h ago`;
    return date.toLocaleDateString();
  };

  return (
    <div className="min-h-screen bg-gray-50 flex flex-col">
      <div className="bg-white shadow-sm border-b border-gray-200 px-4 py-3">
        <div className="flex items-center justify-between">
          <div className="flex items-center space-x-3">
            <button
              onClick={() => setShowMenu(!showMenu)}
              className="p-2 hover:bg-gray-100 rounded-lg"
            >
              <div className="p-1 rounded-md shadow-md bg-white">
                <Shield className="w-6 h-6 text-[#005CB9]" />
              </div>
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
                {unreadCount > 0 && (
                  <div className="absolute -top-1 -right-1 w-5 h-5 bg-red-500 rounded-full flex items-center justify-center">
                    <span className="text-xs text-white font-medium">
                      {unreadCount > 9 ? '9+' : unreadCount}
                    </span>
                  </div>
                )}
              </button>
            </Link>
            {/* //In your quick actions grid (around line 450), add: */}
            <Link to="/analytics">
              <Button className="w-full h-10 bg-green-500 hover:bg-green-600 flex flex-col items-center justify-center">
                <TrendingUp className="w-6 h-6 mb-1" />
                <span className="text-sm font-medium">Analytics</span>
              </Button>
            </Link>
            <Link to="/profile">
              <button className="p-2 hover:bg-gray-100 rounded-lg">
                <User className="w-6 h-6 text-gray-600" />
              </button>
            </Link>
          </div>
        </div>
      </div>

      <div className="flex-1 relative">
        <div className="h-96 bg-gray-100 relative overflow-hidden">
          <MapContainer
            center={JUJA_COORDINATES}
            zoom={ZOOM_LEVEL}
            style={{ height: '100%', width: '100%' }}
            zoomControl={true}
          >
            <TileLayer
              attribution='&copy; OpenStreetMap contributors'
              url="https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png"
            />

            <Marker position={JUJA_COORDINATES}>
              <Popup>
                <div className="font-semibold">Safe Zone</div>
                <div className="text-sm">Juja Campus</div>
              </Popup>
            </Marker>

            {recentIncidents.map((incident) => {
              const coords = incident.location?.coordinates;
              if (!coords || coords.length < 2) {
                return null;
              }
              const [lng, lat] = coords;
              return (
                <Marker
                  key={incident._id}
                  position={[lat, lng]}
                  icon={getSeverityIcon(incident.severity)}
                >
                  <Popup>
                    <div className="font-semibold">{incident.type}</div>
                    <div className="text-sm">{incident.description}</div>
                    <div className="text-xs text-gray-500">
                      {new Date(incident.createdAt).toLocaleTimeString()}
                    </div>
                  </Popup>
                </Marker>
              );
            })}
          </MapContainer>
        </div>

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

          <div className="mb-6">
            <Button
              onClick={handleEmergencyPress}
              disabled={isTriggeringEmergency || emergencyMode}
              className={`w-full h-20 text-lg font-bold transition-all duration-300 ${
                emergencyMode
                  ? 'bg-red-600 hover:bg-red-700 animate-pulse ring-4 ring-red-300'
                  : 'bg-red-500 hover:bg-red-600'
              } ${isTriggeringEmergency ? 'opacity-50 cursor-not-allowed' : ''}`}
            >
              <Phone className="w-8 h-8 mr-3" />
              {isTriggeringEmergency 
                ? 'ACTIVATING...' 
                : emergencyMode 
                  ? 'EMERGENCY ACTIVATED!' 
                  : 'EMERGENCY SOS'
              }
            </Button>
            <p className="text-center text-sm text-gray-500 mt-2">
              {emergencyContacts.length > 0 
                ? `Will notify ${emergencyContacts.length} emergency contact${emergencyContacts.length > 1 ? 's' : ''}`
                : 'Add emergency contacts in your profile'
              }
            </p>
          </div>

          <div>
            <div className="flex items-center justify-between mb-4">
              <h2 className="text-lg font-semibold text-gray-900">Recent Alerts</h2>
              <Link to="/notifications" className="text-blue-500 text-sm font-medium">
                View All
              </Link>
            </div>
            <div className="space-y-3">
              {recentAlerts.length === 0 ? (
                <div className="text-center py-4">
                  <Bell className="w-8 h-8 text-gray-300 mx-auto mb-2" />
                  <p className="text-gray-500 text-sm">No recent alerts</p>
                </div>
              ) : (
                recentAlerts.map((alert) => (
                  <div
                    key={alert._id}
                    className={`p-3 rounded-lg border ${getNotificationColor(alert.type)} ${
                      !alert.isRead ? 'ring-1 ring-blue-200' : ''
                    }`}
                  >
                    <div className="flex items-start justify-between">
                      <div className="flex-1">
                        <div className="flex items-center mb-1">
                          <div className="mr-2">
                            {getNotificationIcon(alert.type)}
                          </div>
                          <h3 className="font-medium text-sm">{alert.title}</h3>
                          {!alert.isRead && (
                            <div className="w-2 h-2 bg-blue-500 rounded-full ml-2"></div>
                          )}
                        </div>
                        <p className="text-xs opacity-80 mb-1">{alert.message}</p>
                        <div className="flex items-center text-xs opacity-70">
                          <Clock className="w-3 h-3 mr-1" />
                          {formatTime(alert.createdAt)}
                        </div>
                      </div>
                    </div>
                  </div>
                ))
              )}
            </div>
          </div>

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