import { useEffect, useRef } from 'react';
import { useAuth } from '@/context/AuthContext';
import {
  LIVE_SHARE_EVENT,
  fetchActiveShare,
  pingShare,
  type LiveShareSession,
} from '@/lib/liveShare';

const LiveSharePinger = () => {
  const { isAuthenticated } = useAuth();
  const sessionRef = useRef<LiveShareSession | null>(null);
  const coordsRef = useRef<{ lat: number; lng: number; accuracy?: number | null } | null>(null);

  useEffect(() => {
    if (!isAuthenticated) {
      sessionRef.current = null;
      return;
    }

    let cancelled = false;
    let watchId: number | null = null;

    const clearWatch = () => {
      if (watchId !== null) {
        navigator.geolocation.clearWatch(watchId);
        watchId = null;
      }
    };

    const ensureWatch = () => {
      if (!navigator.geolocation || watchId !== null || !sessionRef.current) return;
      watchId = navigator.geolocation.watchPosition(
        (pos) => {
          coordsRef.current = {
            lat: pos.coords.latitude,
            lng: pos.coords.longitude,
            accuracy: pos.coords.accuracy,
          };
        },
        () => undefined,
        { enableHighAccuracy: false, maximumAge: 15_000, timeout: 15000 }
      );
    };

    const load = async () => {
      try {
        const session = await fetchActiveShare();
        if (cancelled) return;
        sessionRef.current = session;
        if (session) {
          ensureWatch();
        } else {
          clearWatch();
          coordsRef.current = null;
        }
      } catch {
        if (cancelled) return;
        sessionRef.current = null;
        clearWatch();
      }
    };

    load();
    window.addEventListener(LIVE_SHARE_EVENT, load);

    const timer = window.setInterval(async () => {
      const session = sessionRef.current;
      const coords = coordsRef.current;
      if (!session || !coords) return;
      try {
        await pingShare(session._id, coords);
      } catch {
        sessionRef.current = null;
        clearWatch();
        load();
      }
    }, 8000);

    return () => {
      cancelled = true;
      window.removeEventListener(LIVE_SHARE_EVENT, load);
      window.clearInterval(timer);
      clearWatch();
    };
  }, [isAuthenticated]);

  return null;
};

export default LiveSharePinger;
