import { Outlet, useLocation } from 'react-router-dom';
import LiveSharePinger from '@/components/LiveSharePinger';
import BottomNavigation from './BottomNavigation';

const TAB_PATHS = ['/dashboard', '/route-planner', '/safe-checkin', '/profile'];

const AppShell = () => {
  const { pathname } = useLocation();
  const showTabs = TAB_PATHS.includes(pathname);

  return (
    <div className="h-[100dvh] flex flex-col bg-gray-50 overflow-hidden">
      <LiveSharePinger />
      <div className="flex-1 min-h-0 flex flex-col">
        <Outlet />
      </div>
      {showTabs && <BottomNavigation />}
    </div>
  );
};

export default AppShell;
