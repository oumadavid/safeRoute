import React, { createContext, useContext, useState, useEffect, useCallback } from 'react';
import axios from 'axios';
import { toast } from '@/components/ui/use-toast';
import { isAuthenticated as checkTokenValid } from '@/lib/auth';

// ─── Types ────────────────────────────────────────────────────────────────────

type User = {
  _id: string;
  id?: string;            // alias kept for backward compat
  email: string;
  username: string;
  firstName: string;
  lastName: string;
  phone?: string;
  role: string;
  isPremium: boolean;
  isActive?: boolean;
  emergencyContacts?: unknown[];
};

type AuthContextType = {
  user: User | null;
  isAuthenticated: boolean;
  isLoading: boolean;
  login: (email: string, password: string) => Promise<void>;
  signup: (
    email: string,
    password: string,
    firstName: string,
    lastName: string
  ) => Promise<void>;
  logout: () => void;
  refreshUser: () => Promise<void>;
};

// ─── Helpers ──────────────────────────────────────────────────────────────────

const API_BASE = 'https://saferoute-aj1r.onrender.com/api';

function saveSession(token: string, user: User) {
  localStorage.setItem('token', token);
  localStorage.setItem('user', JSON.stringify(user));
}

function clearSession() {
  localStorage.removeItem('token');
  localStorage.removeItem('user');
}

function readStoredUser(): User | null {
  try {
    const raw = localStorage.getItem('user');
    if (!raw) return null;
    return JSON.parse(raw) as User;
  } catch {
    return null;
  }
}

// ─── Context ──────────────────────────────────────────────────────────────────

const AuthContext = createContext<AuthContextType | undefined>(undefined);

export const AuthProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const [user, setUser] = useState<User | null>(null);
  const [isLoading, setIsLoading] = useState(true); // start true so we wait for restore

  // ── Session restore on mount ───────────────────────────────────────────────
  // Strategy:
  //   1. Check localStorage for a token + user snapshot.
  //   2. If the token is still valid (not expired), hydrate state immediately
  //      so the UI renders without a flash-to-login.
  //   3. Silently call /auth/me in the background to get the freshest user data
  //      and update localStorage. If that fails with 401, clear and redirect.
  useEffect(() => {
    const restoreSession = async () => {
      const token = localStorage.getItem('token');

      // No token → definitely not logged in
      if (!token) {
        setIsLoading(false);
        return;
      }

      // Token is expired → clean up and bail
      if (!checkTokenValid()) {
        clearSession();
        setIsLoading(false);
        return;
      }

      // Token looks valid → restore from localStorage immediately to avoid flash
      const storedUser = readStoredUser();
      if (storedUser) {
        setUser(storedUser);
      }

      // Then verify with backend and refresh user data
      try {
        const res = await axios.get(`${API_BASE}/auth/me`, {
          headers: { Authorization: `Bearer ${token}` },
        });
        const freshUser: User = res.data;
        setUser(freshUser);
        localStorage.setItem('user', JSON.stringify(freshUser));
      } catch (err) {
        // Backend rejected the token — clear everything
        console.warn('Session restore: backend rejected token', err);
        clearSession();
        setUser(null);
      } finally {
        setIsLoading(false);
      }
    };

    restoreSession();
  }, []);

  // ── Refresh user data ──────────────────────────────────────────────────────
  const refreshUser = useCallback(async () => {
    const token = localStorage.getItem('token');
    if (!token) return;
    try {
      const res = await axios.get(`${API_BASE}/auth/me`, {
        headers: { Authorization: `Bearer ${token}` },
      });
      const freshUser: User = res.data;
      setUser(freshUser);
      localStorage.setItem('user', JSON.stringify(freshUser));
    } catch (err) {
      console.error('refreshUser failed:', err);
    }
  }, []);

  // ── Login ──────────────────────────────────────────────────────────────────
  const login = useCallback(async (email: string, password: string) => {
    setIsLoading(true);
    try {
      const res = await axios.post(`${API_BASE}/auth/login`, { email, password });
      const { token, ...userData } = res.data;

      const user: User = {
        _id: userData._id,
        email: userData.email,
        username: userData.username,
        firstName: userData.firstName,
        lastName: userData.lastName,
        phone: userData.phone,
        role: userData.role,
        isPremium: userData.isPremium,
        isActive: userData.isActive,
        emergencyContacts: userData.emergencyContacts,
      };

      saveSession(token, user);
      setUser(user);

      toast({ title: 'Welcome back!', description: `Good to see you, ${user.firstName}.` });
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
        await axios.post(`${API_BASE}/auth/register`, {
          username,
          firstName,
          lastName,
          email,
          password,
        });
        toast({
          title: 'Account created!',
          description: 'Please log in to continue.',
        });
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
    <AuthContext.Provider
      value={{
        user,
        isAuthenticated: !!user,
        isLoading,
        login,
        signup,
        logout,
        refreshUser,
      }}
    >
      {children}
    </AuthContext.Provider>
  );
};

// ─── Hook ─────────────────────────────────────────────────────────────────────

export const useAuth = () => {
  const context = useContext(AuthContext);
  if (context === undefined) {
    throw new Error('useAuth must be used within an AuthProvider');
  }
  return context;
};