import { useEffect } from 'react';
import { useTheme } from 'next-themes';
import api from '@/lib/api';
import { useAuth } from '@/context/AuthContext';

type SavedTheme = 'system' | 'light' | 'dark';

const isSavedTheme = (value: unknown): value is SavedTheme =>
  value === 'system' || value === 'light' || value === 'dark';

const ThemeSync = () => {
  const { setTheme } = useTheme();
  const { isAuthenticated } = useAuth();

  useEffect(() => {
    const localTheme = localStorage.getItem('theme');
    if (isSavedTheme(localTheme)) {
      setTheme(localTheme);
    } else {
      setTheme('system');
      localStorage.setItem('theme', 'system');
    }
  }, [setTheme]);

  useEffect(() => {
    if (!isAuthenticated) return;

    let isMounted = true;

    const syncTheme = async () => {
      try {
        const res = await api.get('/user/settings');
        const savedTheme = res.data?.theme;

        if (isMounted && isSavedTheme(savedTheme)) {
          setTheme(savedTheme);
          localStorage.setItem('theme', savedTheme);
        }
      } catch (error) {
        console.error('Failed to sync theme setting:', error);
      }
    };

    syncTheme();

    return () => {
      isMounted = false;
    };
  }, [isAuthenticated, setTheme]);

  return null;
};

export default ThemeSync;
