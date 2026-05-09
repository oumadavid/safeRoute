import React, { useEffect, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import {
  ArrowLeft,
  User,
  Shield,
  Bell,
  MapPin,
  Settings,
  HelpCircle,
  LogOut
} from 'lucide-react';
import BottomNavigation from '@/components/layout/BottomNavigation';
import InstallButton from '@/components/InstallButton';
import api from '@/lib/api';
import { useAuth } from '@/context/AuthContext';

type ProfileUser = {
  _id?: string;
  username?: string;
  firstName?: string;
  lastName?: string;
  email?: string;
  phone?: string;
  isPremium?: boolean;
};

const Profile = () => {
  const navigate = useNavigate();
  const { user, logout } = useAuth();
  const [profileUser, setProfileUser] = useState<ProfileUser | null>(user);
  const [loadingProfile, setLoadingProfile] = useState(true);

  useEffect(() => {
    let isMounted = true;

    const fetchProfile = async () => {
      try {
        const res = await api.get('/user/profile');
        if (!isMounted) return;

        setProfileUser(res.data);
        const stored = JSON.parse(localStorage.getItem('user') || '{}');
        localStorage.setItem('user', JSON.stringify({ ...stored, ...res.data }));
      } catch (error) {
        console.error('Failed to fetch profile:', error);
        if (isMounted && user) {
          setProfileUser(user);
        }
      } finally {
        if (isMounted) {
          setLoadingProfile(false);
        }
      }
    };

    fetchProfile();

    return () => {
      isMounted = false;
    };
  }, [user]);

  const storedUser = profileUser || {};
  const userName =
    storedUser?.firstName && storedUser?.lastName
      ? `${storedUser.firstName} ${storedUser.lastName}`
      : storedUser?.username || 'Guest';
  const userEmail = storedUser?.email || 'No email provided';

  const handleLogout = () => {
    logout();
    navigate('/login');
  };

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
      path: '/notification-settings'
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

      <div className="flex-1 p-4 pb-24">
        <div className="bg-white rounded-lg border border-gray-200 p-6 mb-6">
          <div className="flex items-center mb-4">
            <div className="w-16 h-16 bg-blue-500 rounded-full flex items-center justify-center mr-4">
              <User className="w-8 h-8 text-white" />
            </div>
            <div>
              {loadingProfile ? (
                <>
                  <div className="h-6 w-36 bg-gray-200 rounded animate-pulse mb-2" />
                  <div className="h-4 w-48 bg-gray-100 rounded animate-pulse" />
                </>
              ) : (
                <>
                  <h2 className="text-xl font-semibold text-gray-900">{userName}</h2>
                  <p className="text-gray-500">{userEmail}</p>
                </>
              )}
            </div>
          </div>
        </div>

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

        <div className="space-y-4 mt-6">
          <h3 className="text-lg font-semibold">Install App</h3>
          <p className="text-sm text-gray-600">
            Install SafeRoute for quick access and offline support
          </p>
          <InstallButton variant="primary" size="lg" fullWidth />
        </div>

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
