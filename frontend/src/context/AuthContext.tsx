import React, { createContext, useContext, useState, useEffect, useCallback } from 'react';
import axios from 'axios';
import { toast } from '@/components/ui/use-toast';
import { isAuthenticated as checkTokenValid, isTokenExpiringSoon } from '@/lib/auth';
import { API_BASE_URL } from '@/config/backend';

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
  const [isLoading, setIsLoading] = useState(true);
  useEffect(() => {
    const restoreSession = async () => {
      const token = localStorage.getItem('token');

      if (!token) {
        setIsLoading(false);
        return;
      }

      // Token is locally expired → clean up and require re-login
      if (!checkTokenValid()) {
        clearSession();
        setIsLoading(false);
        return;
      }

      // Token is locally valid → restore the cached user immediately so the
      // app opens instantly without waiting for the network.
      const storedUser = readStoredUser();
      if (storedUser) {
        setUser(storedUser);
      }

      // Let the user in right away — background work continues below
      setIsLoading(false);

      // ── Background: silently refresh token if it expires within 24 h ──────
      if (isTokenExpiringSoon()) {
        try {
          const refreshRes = await axios.post(
            `${API_BASE_URL}/auth/refresh`,
            {},
            { headers: { Authorization: `Bearer ${token}` } }
          );
          const newToken: string = refreshRes.data.token;
          localStorage.setItem('token', newToken);
        } catch {
          // Silent — token is still valid for now; will retry next session open
        }
      }

      // ── Background: verify token with backend + freshen user data ──────────
      // Use a 10-second timeout so a sleeping Render server doesn't block us.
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
        localStorage.setItem('user', JSON.stringify(freshUser));
      } catch (err) {
        if (axios.isAxiosError(err) && err.response?.status === 401) {
          // Server explicitly rejected the token — it's genuinely invalid
          clearSession();
          setUser(null);
        }
        // Any other failure (network down, 5xx, Render cold-start timeout):
        // keep the user logged in with their cached data. The token is still
        // locally valid and the server will be reachable on the next action.
      }
    };

    restoreSession();
  }, []);

  // ── Refresh user data ──────────────────────────────────────────────────────
  const refreshUser = useCallback(async () => {
    const token = localStorage.getItem('token');
    if (!token) return;
    try {
      const res = await axios.get(`${API_BASE_URL}/auth/me`, {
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
      const res = await axios.post(`${API_BASE_URL}/auth/login`, { email, password });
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
        await axios.post(`${API_BASE_URL}/auth/register`, {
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
