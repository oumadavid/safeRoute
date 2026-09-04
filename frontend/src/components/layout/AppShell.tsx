import { useEffect } from 'react';
import { Outlet, useLocation } from 'react-router-dom';
import LiveSharePinger from '@/components/LiveSharePinger';
import BottomNavigation from './BottomNavigation';
import api from '@/lib/api';

const TAB_PATHS = ['/dashboard', '/route-planner', '/safe-checkin', '/profile'];

const LocationHeartbeat = () => {
  useEffect(() => {
    if (!navigator.geolocation) return undefined;
    let lastSent = 0;
    let watchId: number | null = null;
    let cancelled = false;

    const startWatch = () => {
      watchId = navigator.geolocation.watchPosition(
        (pos) => {
          const now = Date.now();
          if (now - lastSent < 45_000) return;
          lastSent = now;
          api.post('/user/location', {
            lat: pos.coords.latitude,
            lng: pos.coords.longitude,
          }).catch(() => undefined);
        },
        () => undefined,
        { enableHighAccuracy: false, maximumAge: 30_000, timeout: 20_000 },
      );
    };

    api.get('/user/settings')
      .then((res) => {
        if (cancelled || res.data?.shareLocation === false) return;
        startWatch();
      })
      .catch(() => {
        if (!cancelled) startWatch();
      });

    return () => {
      cancelled = true;
      if (watchId !== null) navigator.geolocation.clearWatch(watchId);
    };
  }, []);
  return null;
};

const AppShell = () => {
  const { pathname } = useLocation();
  const showTabs = TAB_PATHS.includes(pathname);

  return (
    <div className="h-[100dvh] flex flex-col bg-gray-50 overflow-hidden">
      <LiveSharePinger />
      <LocationHeartbeat />
      <div className="flex-1 min-h-0 flex flex-col">
        <Outlet />
      </div>
      {showTabs && <BottomNavigation />}
    </div>
  );
};

export default AppShell;
