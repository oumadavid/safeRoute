import React, { createContext, useContext, useState, useEffect, useCallback } from 'react';
import axios from 'axios';
import { toast } from '@/components/ui/use-toast';
import { isAuthenticated as checkTokenValid, isTokenExpiringSoon } from '@/lib/auth';
import { API_BASE_URL } from '@/config/backend';
import { refreshSession } from '@/lib/api';
import {
  saveSession,
  clearSession,
  readStoredToken,
  readStoredRefreshToken,
  readStoredUser,
  persistUser,
  hydrateLocalStorageFromCookies,
} from '@/lib/session';

// ─── Types ────────────────────────────────────────────────────────────────────

type User = {
  _id: string;
  id?: string;
  email: string;
  username: string;
  firstName: string;
  lastName: string;
  phone?: string;
  role: string;
  isPremium: boolean;
  isActive?: boolean;
  emailVerified?: boolean;
  emergencyContacts?: unknown[];
};

type AuthContextType = {
  user: User | null;
  isAuthenticated: boolean;
  isLoading: boolean;
  login: (email: string, password: string) => Promise<void>;
  signup: (email: string, password: string, firstName: string, lastName: string) => Promise<void>;
  logout: () => void;
  refreshUser: () => Promise<void>;
};

function toUser(userData: Record<string, unknown>): User {
  return {
    _id: userData._id as string,
    email: userData.email as string,
    username: userData.username as string,
    firstName: userData.firstName as string,
    lastName: userData.lastName as string,
    phone: userData.phone as string | undefined,
    role: userData.role as string,
    isPremium: userData.isPremium as boolean,
    isActive: userData.isActive as boolean | undefined,
    emailVerified: userData.emailVerified as boolean | undefined,
    emergencyContacts: userData.emergencyContacts as unknown[] | undefined,
  };
}

// ─── Context ──────────────────────────────────────────────────────────────────

const AuthContext = createContext<AuthContextType | undefined>(undefined);

export const AuthProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const [user, setUser]       = useState<User | null>(null);
  const [isLoading, setIsLoading] = useState(true);

  useEffect(() => {
    const restoreSession = async () => {
      hydrateLocalStorageFromCookies();

      let token = readStoredToken();
      const refreshToken = readStoredRefreshToken();

      if (!token && !refreshToken) {
        setIsLoading(false);
        return;
      }

      // Access token missing/expired → silently mint a new one from the refresh token
      if (!checkTokenValid()) {
        const result = await refreshSession();
        if (result.status === 'ok') {
          token = result.token;
        } else if (result.status === 'unavailable') {
          const storedUser = readStoredUser<User>();
          if (storedUser) {
            setUser(storedUser);
            persistUser(storedUser);
            setIsLoading(false);
            return;
          }
          setIsLoading(false);
          return;
        } else {
          clearSession();
          setIsLoading(false);
          return;
        }
      } else if (!refreshToken) {
        // Existing sessions from before refresh tokens existed: mint a pair now
        const result = await refreshSession();
        if (result.status === 'ok') {
          token = result.token;
        }
      } else if (isTokenExpiringSoon()) {
        const result = await refreshSession();
        if (result.status === 'ok') {
          token = result.token;
        }
      }

      const storedUser = readStoredUser<User>();
      if (storedUser) {
        setUser(storedUser);
        persistUser(storedUser);
        setIsLoading(false);
      }

      // Freshen profile. If we had no cached user, this gate stays closed until
      // /me returns so ProtectedRoute does not bounce a valid session to login.
      try {
        const controller = new AbortController();
        const timer = setTimeout(() => controller.abort(), 10_000);
        const res = await axios.get(`${API_BASE_URL}/auth/me`, {
          headers: { Authorization: `Bearer ${token}` },
          signal: controller.signal,
        });
        clearTimeout(timer);

        const freshUser: User = res.data;
        setUser(freshUser);
        persistUser(freshUser);
      } catch (err) {
        if (axios.isAxiosError(err) && err.response?.status === 401) {
          const result = await refreshSession();
          if (result.status === 'ok') {
            try {
              const res = await axios.get(`${API_BASE_URL}/auth/me`, {
                headers: { Authorization: `Bearer ${result.token}` },
              });
              setUser(res.data);
              persistUser(res.data);
            } catch {
              if (!storedUser) {
                clearSession();
                setUser(null);
              }
            }
          } else if (result.status === 'unauthorized' && !storedUser) {
            clearSession();
            setUser(null);
          }
        }
        // Network / 5xx / timeout → keep whatever cached session we have
      } finally {
        setIsLoading(false);
      }
    };

    restoreSession();
  }, []);

  const refreshUser = useCallback(async () => {
    const token = readStoredToken();
    if (!token) return;
    try {
      const res = await axios.get(`${API_BASE_URL}/auth/me`, {
        headers: { Authorization: `Bearer ${token}` },
      });
      const freshUser: User = res.data;
      setUser(freshUser);
      persistUser(freshUser);
    } catch {
      // Silent — caller can handle stale data
    }
  }, []);

  const login = useCallback(async (email: string, password: string) => {
    try {
      const res = await axios.post(`${API_BASE_URL}/auth/login`, { email, password });
      const { token, refreshToken, ...userData } = res.data;
      const loggedInUser = toUser(userData);

      saveSession(token, loggedInUser, refreshToken);
      setUser(loggedInUser);
      toast({ title: 'Welcome back!', description: `Good to see you, ${loggedInUser.firstName}.` });
    } catch (err: unknown) {
      if (axios.isAxiosError(err)) {
        throw new Error(err.response?.data?.message || 'Login failed. Please try again.');
      }
      throw new Error('Login failed. Please try again.');
    }
  }, []);

  const signup = useCallback(
    async (email: string, password: string, firstName: string, lastName: string) => {
      try {
        const username = (firstName + lastName).replace(/[^a-zA-Z0-9]/g, '').slice(0, 30);
        const res = await axios.post(`${API_BASE_URL}/auth/register`, { username, firstName, lastName, email, password });
        const { token, refreshToken, message: _msg, ...userData } = res.data;
        const newUser = toUser(userData);

        saveSession(token, newUser, refreshToken);
        setUser(newUser);
        toast({ title: 'Welcome to SafeRoute!', description: 'Check your email to verify your account.' });
      } catch (err: unknown) {
        if (axios.isAxiosError(err)) {
          throw new Error(err.response?.data?.message || 'Signup failed. Please try again.');
        }
        throw new Error('Signup failed. Please try again.');
      }
    },
    []
  );

  const logout = useCallback(() => {
    const refreshToken = readStoredRefreshToken();
    if (refreshToken) {
      axios.post(`${API_BASE_URL}/auth/logout`, { refreshToken }).catch(() => undefined);
    }
    clearSession();
    setUser(null);
    toast({ title: 'Logged out', description: 'Stay safe out there!' });
  }, []);

  return (
    <AuthContext.Provider value={{ user, isAuthenticated: !!user, isLoading, login, signup, logout, refreshUser }}>
      {children}
    </AuthContext.Provider>
  );
};

export const useAuth = () => {
  const context = useContext(AuthContext);
  if (context === undefined) throw new Error('useAuth must be used within an AuthProvider');
  return context;
};
