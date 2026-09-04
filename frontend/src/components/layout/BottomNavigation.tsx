import { Link, useLocation } from 'react-router-dom';
import { Home, MapPin, User, Shield } from 'lucide-react';

const navItems = [
  { path: '/dashboard', icon: Home, label: 'Home' },
  { path: '/route-planner', icon: MapPin, label: 'Routes' },
  { path: '/safe-checkin', icon: Shield, label: 'Check-in' },
  { path: '/profile', icon: User, label: 'Profile' },
];

const isActivePath = (pathname: string, path: string) => {
  if (path === '/dashboard') return pathname === '/dashboard';
  return pathname === path || pathname.startsWith(`${path}/`);
};

const BottomNavigation = () => {
  const { pathname } = useLocation();

  return (
    <nav
      className="flex-shrink-0 bg-white border-t border-gray-200 px-2 pt-1 pb-[max(0.5rem,env(safe-area-inset-bottom))] z-50 shadow-[0_-4px_12px_rgba(0,0,0,0.04)]"
      aria-label="Main"
    >
      <div className="grid grid-cols-4">
        {navItems.map((item) => {
          const Icon = item.icon;
          const isActive = isActivePath(pathname, item.path);

          return (
            <Link
              key={item.path}
              to={item.path}
              aria-current={isActive ? 'page' : undefined}
              className={`flex flex-col items-center justify-center py-2 px-1 rounded-lg transition-colors ${
                isActive
                  ? 'text-cyan-600 bg-cyan-50'
                  : 'text-gray-500 hover:text-gray-700'
              }`}
            >
              <Icon className="w-5 h-5 mb-1" />
              <span className="text-[10px] font-medium leading-none text-center">{item.label}</span>
            </Link>
          );
        })}
      </div>
    </nav>
  );
};

export default BottomNavigation;
