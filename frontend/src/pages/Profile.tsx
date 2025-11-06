import React from 'react';
import { Link, useNavigate } from 'react-router-dom';
import {
  ArrowLeft,
  User,
  Shield,
  Bell,
  MapPin,
  Crown,
  Settings,
  HelpCircle,
  LogOut
} from 'lucide-react';
import { Button } from '@/components/ui/button';
import BottomNavigation from '@/components/layout/BottomNavigation';
import InstallButton from '@/components/InstallButton'

const Profile = () => {
  const navigate = useNavigate();

  // ✅ Get user from localStorage
  const storedUser = JSON.parse(localStorage.getItem('user') || '{}');
  const userName =
    storedUser?.firstName && storedUser?.lastName
      ? `${storedUser.firstName} ${storedUser.lastName}`
      : storedUser?.username || 'Guest';
  const userEmail = storedUser?.email || 'No email provided';

  // ✅ Handle Logout
  const handleLogout = () => {
    localStorage.removeItem('token');
    localStorage.removeItem('user');
    navigate('/login');
  };

  // ✅ Menu navigation
  const menuItems = [
    {
      icon: Shield,
      label: 'Safety Preferences',
      subtitle: 'Customize your safety settings',
      path: '/safety-preferences'
    },
    {
      icon: Bell,
      label: 'Notifications',
      subtitle: 'Manage alert preferences',
      path: '/notifications'
    },
    {
      icon: MapPin,
      label: 'Saved Locations',
      subtitle: 'Home, work, favorite places',
      path: '/saved-locations'
    },
    {
      icon: Settings,
      label: 'Settings',
      subtitle: 'App preferences and privacy',
      path: '/settings'
    },
    {
      icon: HelpCircle,
      label: 'Help & Support',
      subtitle: 'Get help and contact support',
      path: '/help'
    }
  ];

  return (
    <div className="min-h-screen bg-gray-50 flex flex-col">
      {/* Header */}
      <div className="bg-white shadow-sm border-b border-gray-200 px-4 py-3">
        <div className="flex items-center">
          <Link to="/dashboard" className="p-2 -ml-2 hover:bg-gray-100 rounded-lg">
            <ArrowLeft className="w-6 h-6 text-gray-600" />
          </Link>
          <div className="ml-2">
            <h1 className="text-xl font-bold text-gray-900">Profile</h1>
          </div>
        </div>
      </div>

      {/* Content */}
      <div className="flex-1 p-4 pb-24">
        {/* User Info */}
        <div className="bg-white rounded-lg border border-gray-200 p-6 mb-6">
          <div className="flex items-center mb-4">
            <div className="w-16 h-16 bg-blue-500 rounded-full flex items-center justify-center mr-4">
              <User className="w-8 h-8 text-white" />
            </div>
            <div>
              <h2 className="text-xl font-semibold text-gray-900">{userName}</h2>
              <p className="text-gray-500">{userEmail}</p>
            </div>
          </div>
          {/* <Link to="/premium">
            <Button className="w-full bg-gradient-to-r from-purple-500 to-blue-500">
              <Crown className="w-4 h-4 mr-2" />
              Upgrade to Premium
            </Button>
          </Link> */}
        </div>

        {/* Menu Items */}
        <div className="space-y-2">
          {menuItems.map((item) => (
            <button
              key={item.label}
              onClick={() => navigate(item.path)}
              className="w-full bg-white rounded-lg border border-gray-200 p-4 text-left hover:bg-gray-50 transition-colors"
            >
              <div className="flex items-center">
                <item.icon className="w-6 h-6 text-gray-500 mr-4" />
                <div className="flex-1">
                  <h3 className="font-medium text-gray-900">{item.label}</h3>
                  <p className="text-sm text-gray-500">{item.subtitle}</p>
                </div>
              </div>
            </button>
          ))}
        </div>

        <div className="space-y-4">
          <h3 className="text-lg font-semibold">Install App</h3>
          <p className="text-sm text-gray-600">
            Install SafeRoute for quick access and offline support
          </p>
          <InstallButton variant="primary" size="lg" fullWidth />
        </div>

        {/* Logout */}
        <div className="mt-8">
          <button
            onClick={handleLogout}
            className="w-full bg-white rounded-lg border border-red-200 p-4 text-left hover:bg-red-50 transition-colors"
          >
            <div className="flex items-center">
              <LogOut className="w-6 h-6 text-red-500 mr-4" />
              <span className="font-medium text-red-600">Sign Out</span>
            </div>
          </button>
        </div>
      </div>

      <BottomNavigation />
    </div>
  );
};

export default Profile;
