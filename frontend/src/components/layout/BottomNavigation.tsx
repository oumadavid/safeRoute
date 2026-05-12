import { Link, useLocation } from 'react-router-dom';
import { 
  Home, 
  MapPin, 
  User, 
  Shield, 
  TrendingUp
} from 'lucide-react';

const BottomNavigation = () => {
  const location = useLocation();

  const navItems = [
    { path: '/dashboard', icon: Home, label: 'Home' },
    { path: '/route-planner', icon: MapPin, label: 'Routes' },
    { path: '/safe-checkin', icon: Shield, label: 'Check-in' },
    { path: '/analytics', icon: TrendingUp, label: 'Analytics' },
    { path: '/profile', icon: User, label: 'Profile' }
  ];

  return (
    <div
      className="fixed bottom-0 left-0 w-full bg-white border-t border-gray-200 px-4 py-2 safe-area-bottom z-50 shadow-lg"
    >
      <div className="grid grid-cols-5">
        {navItems.map((item) => {
          const Icon = item.icon;
          const isActive = location.pathname === item.path;

          return (
            <Link
              key={item.path}
              to={item.path}
              className={`flex flex-col items-center justify-center py-2 px-1 rounded-lg transition-colors ${
                isActive
                  ? 'text-blue-600 bg-blue-50'
                  : 'text-gray-500 hover:text-gray-700'
              }`}
            >
              <Icon className="w-5 h-5 mb-1" />
              <span className="text-[10px] font-medium leading-none text-center">{item.label}</span>
            </Link>
          );
        })}
      </div>
    </div>
  );
};

export default BottomNavigation;
