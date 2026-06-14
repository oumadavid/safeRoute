import React, { createContext, useContext, useState, useEffect, useCallback } from 'react';
import axios from 'axios';
import { toast } from '@/components/ui/use-toast';
import { isAuthenticated as checkTokenValid, isTokenExpiringSoon } from '@/lib/auth';
import { API_BASE_URL } from '@/config/backend';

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

// ─── Cookie helpers ───────────────────────────────────────────────────────────
// Cookies survive PWA process kills more reliably than localStorage on
// Android/iOS. We use them as a second storage layer for the auth token so
// that even if localStorage is evicted, the session can be recovered.

const COOKIE_TOKEN = 'sr_t';
const COOKIE_USER  = 'sr_u';
const COOKIE_MAX_AGE = 30 * 24 * 60 * 60; // 30 days in seconds
// Only set Secure on HTTPS so local dev still works
const secureAttr = () => (location.protocol === 'https:' ? '; Secure' : '');

function cookieWrite(name: string, value: string) {
  document.cookie =
    `${name}=${encodeURIComponent(value)}; path=/; max-age=${COOKIE_MAX_AGE}; SameSite=Lax${secureAttr()}`;
}

function cookieRead(name: string): string | null {
  const match = document.cookie.match(new RegExp(`(?:^|;\\s*)${name}=([^;]+)`));
  return match ? decodeURIComponent(match[1]) : null;
}

function cookieClear(name: string) {
  document.cookie = `${name}=; path=/; max-age=0`;
}

// ─── Storage helpers ──────────────────────────────────────────────────────────

function saveSession(token: string, user: User) {
  // Primary: localStorage (fast, synchronous access for API calls)
  localStorage.setItem('token', token);
  localStorage.setItem('user', JSON.stringify(user));
  // Backup: cookies (persists across PWA process kills and localStorage eviction)
  cookieWrite(COOKIE_TOKEN, token);
  try {
    // User JSON is typically <1 KB, well within the 4 KB cookie limit
    cookieWrite(COOKIE_USER, JSON.stringify(user));
  } catch {
    // If serialisation fails for any reason, skip — token cookie is enough
  }
}

function clearSession() {
  localStorage.removeItem('token');
  localStorage.removeItem('user');
  cookieClear(COOKIE_TOKEN);
  cookieClear(COOKIE_USER);
}

function readStoredToken(): string | null {
  // Try localStorage first; fall back to cookie backup
  return localStorage.getItem('token') ?? cookieRead(COOKIE_TOKEN);
}

function readStoredUser(): User | null {
  try {
    const raw = localStorage.getItem('user') ?? cookieRead(COOKIE_USER);
    if (!raw) return null;
    return JSON.parse(raw) as User;
  } catch {
    return null;
  }
}

// ─── Context ──────────────────────────────────────────────────────────────────

const AuthContext = createContext<AuthContextType | undefined>(undefined);

export const AuthProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const [user, setUser]       = useState<User | null>(null);
  const [isLoading, setIsLoading] = useState(true);

  useEffect(() => {
    const restoreSession = async () => {
      // ── Step 1: find a token from either storage layer ──────────────────────
      const token = readStoredToken();

      if (!token) {
        setIsLoading(false);
        return;
      }

      // Rebuild localStorage from cookie backup when needed (e.g. after
      // localStorage was evicted by the OS or browser)
      if (!localStorage.getItem('token')) {
        localStorage.setItem('token', token);
      }

      // ── Step 2: check if the token is locally expired ───────────────────────
      if (!checkTokenValid()) {
        clearSession();
        setIsLoading(false);
        return;
      }

      // ── Step 3: restore cached user — open the app instantly ────────────────
      const storedUser = readStoredUser();
      if (storedUser) {
        setUser(storedUser);
        // Rebuild localStorage from cookie backup if necessary
        if (!localStorage.getItem('user')) {
          localStorage.setItem('user', JSON.stringify(storedUser));
        }
      }

      // Release the loading gate NOW — the user is in. Everything below is
      // background work and must NOT cause a logout on network failure.
      setIsLoading(false);

      // ── Background: silently renew the token if it expires within 24 h ──────
      if (isTokenExpiringSoon()) {
        try {
          const r = await axios.post(
            `${API_BASE_URL}/auth/refresh`,
            {},
            { headers: { Authorization: `Bearer ${token}` } }
          );
          const newToken: string = r.data.token;
          localStorage.setItem('token', newToken);
          cookieWrite(COOKIE_TOKEN, newToken); // keep cookie in sync
        } catch {
          // Silent — token still has time left; will retry next open
        }
      }

      // ── Background: freshen user data from the server ────────────────────────
      // 10-second timeout prevents a sleeping Render instance from holding us
      // open indefinitely. Only a genuine 401 warrants a logout; all other
      // failures (network error, 5xx, timeout) keep the cached session intact.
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
        // Update both storage layers so the next restore gets fresh data
        localStorage.setItem('user', JSON.stringify(freshUser));
        cookieWrite(COOKIE_USER, JSON.stringify(freshUser));
      } catch (err) {
        if (axios.isAxiosError(err) && err.response?.status === 401) {
          // Server explicitly says the token is invalid — log the user out
          clearSession();
          setUser(null);
        }
        // Network error / 5xx / AbortError / Render cold-start → keep session
      }
    };

    restoreSession();
  }, []);

  // ── Refresh user data (callable from other components) ─────────────────────
  const refreshUser = useCallback(async () => {
    const token = readStoredToken();
    if (!token) return;
    try {
      const res = await axios.get(`${API_BASE_URL}/auth/me`, {
        headers: { Authorization: `Bearer ${token}` },
      });
      const freshUser: User = res.data;
      setUser(freshUser);
      localStorage.setItem('user', JSON.stringify(freshUser));
      cookieWrite(COOKIE_USER, JSON.stringify(freshUser));
    } catch {
      // Silent — caller can handle stale data
    }
  }, []);

  // ── Login ──────────────────────────────────────────────────────────────────
  const login = useCallback(async (email: string, password: string) => {
    setIsLoading(true);
    try {
      const res = await axios.post(`${API_BASE_URL}/auth/login`, { email, password });
      const { token, ...userData } = res.data;

      const loggedInUser: User = {
        _id: userData._id,
        email: userData.email,
        username: userData.username,
        firstName: userData.firstName,
        lastName: userData.lastName,
        phone: userData.phone,
        role: userData.role,
        isPremium: userData.isPremium,
        isActive: userData.isActive,
        emailVerified: userData.emailVerified,
        emergencyContacts: userData.emergencyContacts,
      };

      saveSession(token, loggedInUser);
      setUser(loggedInUser);
      toast({ title: 'Welcome back!', description: `Good to see you, ${loggedInUser.firstName}.` });
    } catch (err: unknown) {
      if (axios.isAxiosError(err)) {
        throw new Error(err.response?.data?.message || 'Login failed. Please try again.');
      }
      throw new Error('Login failed. Please try again.');
    } finally {
      setIsLoading(false);
    }
  }, []);

  // ── Signup ─────────────────────────────────────────────────────────────────
  const signup = useCallback(
    async (email: string, password: string, firstName: string, lastName: string) => {
      setIsLoading(true);
      try {
        const username = (firstName + lastName).replace(/[^a-zA-Z0-9]/g, '').slice(0, 30);
        const res = await axios.post(`${API_BASE_URL}/auth/register`, { username, firstName, lastName, email, password });
        const { token, message: _msg, ...userData } = res.data;

        // Auto-login: store the session so the user lands on the dashboard
        // after onboarding without having to log in again.
        const newUser: User = {
          _id: userData._id,
          email: userData.email,
          username: userData.username,
          firstName: userData.firstName,
          lastName: userData.lastName,
          phone: userData.phone,
          role: userData.role,
          isPremium: userData.isPremium,
          isActive: userData.isActive,
          emailVerified: userData.emailVerified,
          emergencyContacts: userData.emergencyContacts,
        };

        saveSession(token, newUser);
        setUser(newUser);
        toast({ title: 'Welcome to SafeRoute!', description: 'Check your email to verify your account.' });
      } catch (err: unknown) {
        if (axios.isAxiosError(err)) {
          throw new Error(err.response?.data?.message || 'Signup failed. Please try again.');
        }
        throw new Error('Signup failed. Please try again.');
      } finally {
        setIsLoading(false);
      }
    },
    []
  );

  // ── Logout ─────────────────────────────────────────────────────────────────
  const logout = useCallback(() => {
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

// ─── Hook ─────────────────────────────────────────────────────────────────────

export const useAuth = () => {
  const context = useContext(AuthContext);
  if (context === undefined) throw new Error('useAuth must be used within an AuthProvider');
  return context;
};
