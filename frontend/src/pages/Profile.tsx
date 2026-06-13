import React, { useEffect, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import {
  ChevronRight,
  Shield,
  Bell,
  MapPin,
  Settings,
  HelpCircle,
  LogOut,
  Star,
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

const getInitials = (name: string) => {
  const parts = name.trim().split(' ').filter(Boolean);
  if (parts.length === 0) return '?';
  if (parts.length === 1) return parts[0][0].toUpperCase();
  return (parts[0][0] + parts[parts.length - 1][0]).toUpperCase();
};

const menuSections = [
  {
    title: 'Safety',
    items: [
      {
        icon: Shield,
        label: 'Safety Preferences',
        subtitle: 'Customize your safety settings',
        path: '/safety-preferences',
        iconBg: 'bg-orange-100',
        iconColor: 'text-orange-500',
      },
      {
        icon: Bell,
        label: 'Notifications',
        subtitle: 'Manage your alert preferences',
        path: '/notification-settings',
        iconBg: 'bg-amber-100',
        iconColor: 'text-amber-500',
      },
    ],
  },
  {
    title: 'Places',
    items: [
      {
        icon: MapPin,
        label: 'Saved Locations',
        subtitle: 'Home, work and favourite places',
        path: '/saved-locations',
        iconBg: 'bg-cyan-100',
        iconColor: 'text-cyan-600',
      },
    ],
  },
  {
    title: 'App',
    items: [
      {
        icon: Settings,
        label: 'Settings',
        subtitle: 'Preferences and privacy',
        path: '/settings',
        iconBg: 'bg-slate-100',
        iconColor: 'text-slate-500',
      },
      {
        icon: HelpCircle,
        label: 'Help & Support',
        subtitle: 'Get help or contact us',
        path: '/help',
        iconBg: 'bg-violet-100',
        iconColor: 'text-violet-500',
      },
    ],
  },
];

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
      } catch {
        if (isMounted && user) setProfileUser(user);
      } finally {
        if (isMounted) setLoadingProfile(false);
      }
    };
    fetchProfile();
    return () => { isMounted = false; };
  }, [user]);

  const storedUser = profileUser || {};
  const userName =
    storedUser?.firstName && storedUser?.lastName
      ? `${storedUser.firstName} ${storedUser.lastName}`
      : storedUser?.username || 'Guest';
  const userEmail = storedUser?.email || '';
  const isPremium = storedUser?.isPremium || false;
  const initials = getInitials(userName);

  const handleLogout = () => {
    logout();
    navigate('/login');
  };

  return (
    <div className="min-h-screen bg-gray-50 flex flex-col">

      {/* ── Header strip ── */}
      <div className="relative bg-white border-b border-gray-100 px-4 py-3 flex items-center">
        <Link
          to="/dashboard"
          className="p-2 -ml-2 rounded-xl hover:bg-gray-100 active:bg-gray-200 transition-colors"
        >
          <svg className="w-5 h-5 text-gray-600" fill="none" stroke="currentColor" strokeWidth={2.2} viewBox="0 0 24 24">
            <path strokeLinecap="round" strokeLinejoin="round" d="M15 19l-7-7 7-7" />
          </svg>
        </Link>
        <span className="ml-2 text-[17px] font-semibold text-gray-900 tracking-tight">Profile</span>
      </div>

      <div className="flex-1 overflow-y-auto pb-28">

        {/* ── Avatar hero ── */}
        <div className="px-4 pt-6 pb-2">
          <div className="bg-white rounded-2xl shadow-subtle overflow-hidden">
            {/* top colour band */}
            <div className="h-20 bg-gradient-to-br from-cyan-500 to-sky-400" />

            <div className="px-5 pb-5">
              {/* avatar overlapping the band */}
              <div className="-mt-10 mb-3 flex items-end justify-between">
                <div className="relative">
                  <div className="w-[72px] h-[72px] rounded-2xl bg-gradient-to-br from-cyan-400 to-sky-600 flex items-center justify-center ring-4 ring-white shadow-md">
                    {loadingProfile ? (
                      <div className="w-full h-full rounded-2xl bg-cyan-300 animate-pulse" />
                    ) : (
                      <span className="text-white text-2xl font-bold tracking-wide select-none">{initials}</span>
                    )}
                  </div>
                  {isPremium && (
                    <div className="absolute -bottom-1 -right-1 w-6 h-6 rounded-full bg-amber-400 border-2 border-white flex items-center justify-center">
                      <Star className="w-3 h-3 text-white fill-white" />
                    </div>
                  )}
                </div>

                <button
                  onClick={() => navigate('/settings')}
                  className="text-xs font-medium text-cyan-600 bg-cyan-50 hover:bg-cyan-100 active:bg-cyan-200 px-3 py-1.5 rounded-lg transition-colors"
                >
                  Edit profile
                </button>
              </div>

              {loadingProfile ? (
                <div className="space-y-2">
                  <div className="h-5 w-40 bg-gray-200 rounded-md animate-pulse" />
                  <div className="h-4 w-56 bg-gray-100 rounded-md animate-pulse" />
                </div>
              ) : (
                <>
                  <div className="flex items-center gap-2 flex-wrap">
                    <h2 className="text-[18px] font-bold text-gray-900 tracking-tight leading-tight">{userName}</h2>
                    {isPremium && (
                      <span className="text-[11px] font-semibold text-amber-600 bg-amber-50 border border-amber-200 px-2 py-0.5 rounded-full">
                        Premium
                      </span>
                    )}
                  </div>
                  {userEmail && (
                    <p className="mt-0.5 text-[13px] text-gray-500 leading-snug">{userEmail}</p>
                  )}
                </>
              )}
            </div>
          </div>
        </div>

        {/* ── Menu sections ── */}
        <div className="px-4 mt-4 space-y-4">
          {menuSections.map((section) => (
            <div key={section.title}>
              <p className="text-[11px] font-semibold text-gray-400 uppercase tracking-widest px-1 mb-2">
                {section.title}
              </p>
              <div className="bg-white rounded-2xl shadow-subtle overflow-hidden divide-y divide-gray-100">
                {section.items.map((item, idx) => (
                  <button
                    key={item.label}
                    onClick={() => navigate(item.path)}
                    className={`w-full flex items-center gap-3.5 px-4 py-3.5 text-left hover:bg-gray-50 active:bg-gray-100 transition-colors ${idx === 0 ? '' : ''}`}
                  >
                    <div className={`w-9 h-9 rounded-xl flex items-center justify-center flex-shrink-0 ${item.iconBg}`}>
                      <item.icon className={`w-[18px] h-[18px] ${item.iconColor}`} />
                    </div>
                    <div className="flex-1 min-w-0">
                      <p className="text-[14px] font-semibold text-gray-900 leading-tight">{item.label}</p>
                      <p className="text-[12px] text-gray-400 mt-0.5 leading-snug">{item.subtitle}</p>
                    </div>
                    <ChevronRight className="w-4 h-4 text-gray-300 flex-shrink-0" />
                  </button>
                ))}
              </div>
            </div>
          ))}
        </div>

        {/* ── Install PWA ── */}
        <div className="px-4 mt-4">
          <p className="text-[11px] font-semibold text-gray-400 uppercase tracking-widest px-1 mb-2">
            Install
          </p>
          <div className="bg-gradient-to-br from-cyan-500 to-sky-500 rounded-2xl p-5 shadow-elevated">
            <p className="text-white font-bold text-[15px] mb-1">Get the app</p>
            <p className="text-cyan-100 text-[12px] mb-4 leading-snug">
              Install SafeRoute for fast access and offline support
            </p>
            <InstallButton variant="primary" size="lg" fullWidth />
          </div>
        </div>

        {/* ── Sign out ── */}
        <div className="px-4 mt-4">
          <button
            onClick={handleLogout}
            className="w-full flex items-center gap-3.5 bg-white rounded-2xl shadow-subtle px-4 py-4 hover:bg-red-50 active:bg-red-100 transition-colors group"
          >
            <div className="w-9 h-9 rounded-xl bg-red-100 flex items-center justify-center flex-shrink-0">
              <LogOut className="w-[18px] h-[18px] text-red-500" />
            </div>
            <span className="text-[14px] font-semibold text-red-500 group-hover:text-red-600">Sign out</span>
          </button>
        </div>

        {/* ── Version tag ── */}
        <p className="text-center text-[11px] text-gray-300 mt-6 pb-2 select-none">
          SafeRoute · v1.0.0
        </p>

      </div>

      <BottomNavigation />
    </div>
  );
};

export default Profile;
