import React, { useState, useEffect, useRef } from 'react';
import { Link, useLocation } from 'react-router-dom';
import { 
  Home, 
  MapPin, 
  Bell, 
  User, 
  Shield, 
  TrendingUp
} from 'lucide-react';

const BottomNavigation = () => {
  const location = useLocation();
  const [visible, setVisible] = useState(false);
  const timeoutRef = useRef<number | null>(null);

  const showNav = () => {
    setVisible(true);
    if (timeoutRef.current) {
      clearTimeout(timeoutRef.current);
    }

    timeoutRef.current = window.setTimeout(() => {
      setVisible(false);
    }, 2000);
  };

  useEffect(() => {
    showNav();

    window.addEventListener('touchstart', showNav);
    window.addEventListener('scroll', showNav);

    return () => {
      window.removeEventListener('touchstart', showNav);
      window.removeEventListener('scroll', showNav);
      if (timeoutRef.current) {
        clearTimeout(timeoutRef.current);
      }
    };
  }, []);

  const navItems = [
    { path: '/dashboard', icon: Home, label: 'Home' },
    { path: '/route-planner', icon: MapPin, label: 'Routes' },
    { path: '/safe-checkin', icon: Shield, label: 'Check-in' },
    { path: '/notifications', icon: Bell, label: 'Alerts' },
    { path: '/analytics', icon: TrendingUp, label: 'Analytics' },
    { path: '/profile', icon: User, label: 'Profile' }
  ];

  return (
    <div
      className={`fixed bottom-0 left-0 w-full bg-white bg-opacity-30 border-t border-gray-200 px-4 py-2 safe-area-bottom z-50 transition-opacity duration-300 ${
        visible ? 'opacity-100' : 'opacity-0 pointer-events-none'
      }`}
    >
      <div className="flex justify-around">
        {navItems.map((item) => {
          const Icon = item.icon;
          const isActive = location.pathname === item.path;

          return (
            <Link
              key={item.path}
              to={item.path}
              className={`flex flex-col items-center py-2 px-3 rounded-lg transition-colors ${
                isActive
                  ? 'text-blue-600 bg-blue-50'
                  : 'text-gray-500 hover:text-gray-700'
              }`}
            >
              <Icon className="w-6 h-6 mb-1" />
              <span className="text-xs font-medium">{item.label}</span>
            </Link>
          );
        })}
      </div>
    </div>
  );
};

export default BottomNavigation;
