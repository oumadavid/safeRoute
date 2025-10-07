import React, { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import api from '../lib/api';
import socketService from '../lib/socket';
import { getCurrentUserId } from '../lib/auth';
import { 
  ArrowLeft, 
  AlertTriangle, 
  Shield, 
  Clock, 
  MapPin, 
  Eye,
  Construction,
  Car,
  Flame,
  ShieldAlert,
  HeartPulse,
  Users,
  Bell,
  Trash2,
  X
} from 'lucide-react';
import BottomNavigation from '@/components/layout/BottomNavigation';

interface Notification {
  _id: string;
  type: string;
  title: string;
  message: string;
  isRead: boolean;
  relatedId?: string;
  createdAt: string;
}

const Notifications = () => {
  const [notifications, setNotifications] = useState<Notification[]>([]);
  const [loading, setLoading] = useState(true);
  const [unreadCount, setUnreadCount] = useState(0);
  const [swipeId, setSwipeId] = useState<string | null>(null);
  const [touchStartX, setTouchStartX] = useState(0);
  const [isSelectMode, setIsSelectMode] = useState(false);
  const [selectedNotifications, setSelectedNotifications] = useState<string[]>([]);

  useEffect(() => {
    const token = localStorage.getItem('token');
    const userId = getCurrentUserId();
    
    if (!token || !userId) {
      console.error('Authentication required');
      setLoading(false);
      return;
    }

    const socket = socketService.connect(token, userId);
    
    fetchNotifications();

    socket.on('new-notification', (notificationData: any) => {
      const newNotification: Notification = {
        _id: notificationData._id || `socket-${Date.now()}`,
        type: notificationData.type,
        title: notificationData.title,
        message: notificationData.message,
        isRead: notificationData.isRead || false,
        relatedId: notificationData.relatedId,
        createdAt: notificationData.createdAt || new Date().toISOString()
      };
      
      setNotifications(prev => [newNotification, ...prev]);
      setUnreadCount(prev => prev + 1);
    });

    socket.on('notification-deleted', (data: { notificationId: string }) => {
      setNotifications(prev => 
        prev.filter(notif => notif._id !== data.notificationId)
      );
      
      const deletedNotif = notifications.find(n => n._id === data.notificationId);
      if (deletedNotif && !deletedNotif.isRead) {
        setUnreadCount(prev => Math.max(0, prev - 1));
      }
    });

    return () => {
      socket.off('new-notification');
      socket.off('notification-deleted');
    };
  }, []);

  const fetchNotifications = async () => {
    try {
      const token = localStorage.getItem('token');
      const res = await api.get('/notifications', {
        headers: {
          Authorization: `Bearer ${token}`
        }
      });
      
      if (res.data.success) {
        setNotifications(res.data.data);
        const unread = res.data.data.filter((n: Notification) => !n.isRead).length;
        setUnreadCount(unread);
      }
    } catch (err: any) {
      console.error('Failed to fetch notifications:', err);
    } finally {
      setLoading(false);
    }
  };

  const markAsRead = async (notificationId: string) => {
    try {
      const cleanId = notificationId.replace(/^socket-/, '');
      
      if (!notificationId.startsWith('socket-')) {
        await api.put(`/notifications/${cleanId}/read`, {}, {
          headers: {
            Authorization: `Bearer ${localStorage.getItem('token')}`
          }
        });
      }

      setNotifications(prev => 
        prev.map(notif => 
          notif._id === notificationId ? { ...notif, isRead: true } : notif
        )
      );
      setUnreadCount(prev => Math.max(0, prev - 1));
    } catch (err: any) {
      console.error('Failed to mark as read:', err);
    }
  };

  const markAllAsRead = async () => {
    try {
      const res = await api.put('/notifications/read-all', {}, {
        headers: {
          Authorization: `Bearer ${localStorage.getItem('token')}`
        }
      });

      if (res.data.success) {
        setNotifications(prev => 
          prev.map(notif => ({ ...notif, isRead: true }))
        );
        setUnreadCount(0);
      }
    } catch (err: any) {
      console.error('Failed to mark all as read:', err);
    }
  };

  const deleteNotification = async (notificationId: string, e?: React.MouseEvent) => {
    if (e) e.stopPropagation();
    
    try {
      const cleanId = notificationId.replace(/^socket-/, '');
      
      if (!notificationId.startsWith('socket-')) {
        await api.delete(`/notifications/${cleanId}`, {
          headers: {
            Authorization: `Bearer ${localStorage.getItem('token')}`
          }
        });
      }

      const deletedNotif = notifications.find(n => n._id === notificationId);
      setNotifications(prev => prev.filter(notif => notif._id !== notificationId));
      
      if (deletedNotif && !deletedNotif.isRead) {
        setUnreadCount(prev => Math.max(0, prev - 1));
      }
      
    } catch (err: any) {
      console.error('Failed to delete notification:', err);
    }
  };

  const deleteSelectedNotifications = async () => {
    try {
      const deletePromises = selectedNotifications.map(async (id) => {
        const cleanId = id.replace(/^socket-/, '');
        if (!id.startsWith('socket-')) {
          return api.delete(`/notifications/${cleanId}`, {
            headers: { Authorization: `Bearer ${localStorage.getItem('token')}` }
          });
        }
        return Promise.resolve();
      });

      await Promise.all(deletePromises);
      
      const deletedUnreadCount = notifications.filter(
        n => selectedNotifications.includes(n._id) && !n.isRead
      ).length;
      
      setNotifications(prev => prev.filter(notif => !selectedNotifications.includes(notif._id)));
      setUnreadCount(prev => Math.max(0, prev - deletedUnreadCount));
      setSelectedNotifications([]);
      setIsSelectMode(false);
      
    } catch (err) {
      console.error('Failed to delete selected notifications:', err);
    }
  };

  const toggleSelection = (notificationId: string) => {
    setSelectedNotifications(prev =>
      prev.includes(notificationId)
        ? prev.filter(id => id !== notificationId)
        : [...prev, notificationId]
    );
  };

  const handleTouchStart = (id: string, e: React.TouchEvent) => {
    setSwipeId(id);
    setTouchStartX(e.touches[0].clientX);
  };

  const handleTouchMove = (id: string, e: React.TouchEvent) => {
    if (swipeId === id) {
      const touch = e.touches[0];
      const currentX = touch.clientX;
      const swipeDistance = touchStartX - currentX;
      
      if (swipeDistance > 0) {
        const element = e.currentTarget as HTMLElement;
        element.style.transform = `translateX(-${Math.min(swipeDistance, 80)}px)`;
      }
    }
  };

  const handleTouchEnd = (id: string, e: React.TouchEvent) => {
    if (swipeId === id) {
      const touch = e.changedTouches[0];
      const swipeDistance = touchStartX - touch.clientX;
      
      const element = e.currentTarget as HTMLElement;
      
      if (swipeDistance > 60) {
        deleteNotification(id);
      } else {
        element.style.transform = 'translateX(0)';
      }
      setSwipeId(null);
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
    const baseClass = "w-5 h-5";
    
    switch (type) {
      case 'incident_alert': return <AlertTriangle className={`${baseClass} text-red-600`} />;
      case 'checkin_reminder': return <Bell className={`${baseClass} text-blue-600`} />;
      case 'premium_offer': return <Shield className={`${baseClass} text-purple-600`} />;
      case 'system': return <Users className={`${baseClass} text-gray-600`} />;
      default: return <Bell className={`${baseClass} text-orange-600`} />;
    }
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

  if (loading) {
    return (
      <div className="min-h-screen bg-gray-50 flex flex-col">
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
        <div className="flex-1 flex items-center justify-center">
          <div className="text-center">
            <div className="animate-spin rounded-full h-8 w-8 border-b-2 border-blue-500 mx-auto"></div>
            <p className="mt-2 text-gray-500">Loading notifications...</p>
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-gray-50 flex flex-col" onClick={() => isSelectMode && setIsSelectMode(false)}>
      <div className="bg-white shadow-sm border-b border-gray-200 px-4 py-3">
        <div className="flex items-center justify-between">
          {isSelectMode ? (
            <>
              <div className="flex items-center">
                <button
                  onClick={() => {
                    setIsSelectMode(false);
                    setSelectedNotifications([]);
                  }}
                  className="p-2 -ml-2 hover:bg-gray-100 rounded-lg"
                >
                  <X className="w-6 h-6 text-gray-600" />
                </button>
                <div className="ml-2">
                  <h1 className="text-xl font-bold text-gray-900">
                    {selectedNotifications.length} selected
                  </h1>
                </div>
              </div>
              <button
                onClick={deleteSelectedNotifications}
                className="bg-red-500 hover:bg-red-600 text-white px-4 py-2 rounded-lg transition-colors"
              >
                Delete ({selectedNotifications.length})
              </button>
            </>
          ) : (
            <>
              <div className="flex items-center">
                <Link to="/dashboard" className="p-2 -ml-2 hover:bg-gray-100 rounded-lg">
                  <ArrowLeft className="w-6 h-6 text-gray-600" />
                </Link>
                <div className="ml-2">
                  <h1 className="text-xl font-bold text-gray-900">Safety Alerts</h1>
                  <p className="text-sm text-gray-500">
                    {unreadCount > 0 ? `${unreadCount} unread` : 'All caught up'}
                  </p>
                </div>
              </div>
              <div className="flex space-x-2">
                {notifications.length > 0 && (
                  <button
                    onClick={(e) => {
                      e.stopPropagation();
                      setIsSelectMode(true);
                    }}
                    className="text-sm bg-gray-500 hover:bg-gray-600 text-white px-3 py-1 rounded-lg transition-colors"
                  >
                    Select
                  </button>
                )}
                {unreadCount > 0 && (
                  <button
                    onClick={markAllAsRead}
                    className="text-sm bg-blue-500 hover:bg-blue-600 text-white px-3 py-1 rounded-lg transition-colors"
                  >
                    Mark all read
                  </button>
                )}
              </div>
            </>
          )}
        </div>
      </div>

      <div className="flex-1 p-4 pb-24">
        {notifications.length === 0 ? (
          <div className="text-center py-12">
            <Bell className="w-16 h-16 text-gray-300 mx-auto mb-4" />
            <h3 className="text-lg font-medium text-gray-900 mb-2">No notifications</h3>
            <p className="text-gray-500">You're all caught up! New safety alerts will appear here.</p>
          </div>
        ) : (
          <div className="space-y-3">
            {notifications.map((notification) => (
              <div key={notification._id} className="relative overflow-hidden rounded-lg">
                <div
                  id={`notification-${notification._id}`}
                  className={`bg-white border border-gray-200 transition-all duration-300 touch-pan-y ${
                    !notification.isRead ? 'ring-2 ring-blue-100' : ''
                  } ${getNotificationColor(notification.type)}`}
                  style={{ transform: 'translateX(0)' }}
                  onTouchStart={(e) => handleTouchStart(notification._id, e)}
                  onTouchMove={(e) => handleTouchMove(notification._id, e)}
                  onTouchEnd={(e) => handleTouchEnd(notification._id, e)}
                  onClick={() => {
                    if (!isSelectMode && !notification.isRead) {
                      markAsRead(notification._id);
                    } else if (isSelectMode) {
                      toggleSelection(notification._id);
                    }
                  }}
                >
                  <div className="p-4">
                    <div className="flex items-start">
                      {isSelectMode && (
                        <input
                          type="checkbox"
                          checked={selectedNotifications.includes(notification._id)}
                          onChange={() => toggleSelection(notification._id)}
                          className="mr-3 mt-1.5"
                          onClick={(e) => e.stopPropagation()}
                        />
                      )}
                      <div className="mr-3 mt-0.5">
                        {getNotificationIcon(notification.type)}
                      </div>
                      <div className="flex-1">
                        <div className="flex items-start justify-between">
                          <h3 className={`font-semibold mb-1 ${
                            notification.type === 'incident_alert' ? 'text-red-800' :
                            notification.type === 'checkin_reminder' ? 'text-blue-800' :
                            notification.type === 'premium_offer' ? 'text-purple-800' :
                            'text-gray-800'
                          }`}>
                            {notification.title}
                          </h3>
                          <div className="flex items-center space-x-1">
                            {!notification.isRead && !isSelectMode && (
                              <div className="w-2 h-2 bg-blue-500 rounded-full ml-2 mt-1.5 flex-shrink-0"></div>
                            )}
                            {!isSelectMode && (
                              <button
                                onClick={(e) => deleteNotification(notification._id, e)}
                                className="opacity-0 group-hover:opacity-100 p-1 hover:bg-gray-100 rounded transition-all duration-200 lg:opacity-0 lg:group-hover:opacity-100"
                                title="Delete notification"
                              >
                                <Trash2 className="w-4 h-4 text-gray-400 hover:text-red-500" />
                              </button>
                            )}
                          </div>
                        </div>
                        <p className="text-sm text-gray-700 mb-2">{notification.message}</p>
                        <div className="flex items-center justify-between text-xs text-gray-500">
                          <div className="flex items-center">
                            <Clock className="w-3 h-3 mr-1" />
                            {formatTime(notification.createdAt)}
                          </div>
                          <div className="flex items-center space-x-2">
                            <span className={`px-2 py-1 rounded-full text-xs font-medium ${
                              notification.type === 'incident_alert' ? 'bg-red-100 text-red-700' :
                              notification.type === 'checkin_reminder' ? 'bg-blue-100 text-blue-700' :
                              notification.type === 'premium_offer' ? 'bg-purple-100 text-purple-700' :
                              'bg-gray-100 text-gray-700'
                            }`}>
                              {notification.type.replace('_', ' ')}
                            </span>
                          </div>
                        </div>
                      </div>
                    </div>
                  </div>
                </div>
                
                <div className="absolute right-0 top-0 bottom-0 w-20 bg-red-500 flex items-center justify-center opacity-0 pointer-events-none">
                  <Trash2 className="w-6 h-6 text-white" />
                </div>
              </div>
            ))}
          </div>
        )}
      </div>

      <BottomNavigation />
    </div>
  );
};

export default Notifications;