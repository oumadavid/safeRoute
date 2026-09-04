import axios, { AxiosError, InternalAxiosRequestConfig } from 'axios';
import { API_BASE_URL } from '@/config/backend';
import {
  clearSession,
  persistTokens,
  readStoredRefreshToken,
  readStoredToken,
} from '@/lib/session';
import socketService from '@/lib/socket';

const api = axios.create({
  baseURL: API_BASE_URL,
});

const AUTH_SKIP_401 = [
  '/auth/login',
  '/auth/register',
  '/auth/refresh',
  '/auth/forgot-password',
  '/auth/reset-password',
  '/auth/resend-verification',
];

function isAuthEndpoint(url?: string) {
  if (!url) return false;
  return AUTH_SKIP_401.some((path) => url.includes(path));
}

function isAuthPage() {
  const path = window.location.pathname;
  return (
    path === '/login' ||
    path === '/signup' ||
    path === '/welcome' ||
    path === '/check-email' ||
    path.startsWith('/forgot-password') ||
    path.startsWith('/reset-password') ||
    path.startsWith('/verify-email') ||
    path.startsWith('/live/')
  );
}

export type RefreshResult =
  | { status: 'ok'; token: string }
  | { status: 'missing' }
  | { status: 'unauthorized' }
  | { status: 'unavailable' };

let refreshPromise: Promise<RefreshResult> | null = null;

/**
 * Exchange a refresh token (or a still-valid access token) for a new pair.
 * Concurrent callers share one in-flight request so we don't rotate twice.
 */
export async function refreshSession(): Promise<RefreshResult> {
  if (refreshPromise) return refreshPromise;

  refreshPromise = (async (): Promise<RefreshResult> => {
    const refreshToken = readStoredRefreshToken();
    const accessToken = readStoredToken();

    if (!refreshToken && !accessToken) return { status: 'missing' };

    try {
      const res = await axios.post(
        `${API_BASE_URL}/auth/refresh`,
        refreshToken ? { refreshToken } : {},
        accessToken && !refreshToken
          ? { headers: { Authorization: `Bearer ${accessToken}` } }
          : undefined
      );
      const newAccess: string | undefined = res.data?.token;
      const newRefresh: string | undefined = res.data?.refreshToken;
      if (!newAccess) return { status: 'unauthorized' };
      persistTokens(newAccess, newRefresh);
      socketService.updateAuth(newAccess);
      return { status: 'ok', token: newAccess };
    } catch (err) {
      if (
        axios.isAxiosError(err) &&
        (err.response?.status === 401 ||
          (err.response?.data as { code?: string } | undefined)?.code === 'EMAIL_NOT_VERIFIED')
      ) {
        return { status: 'unauthorized' };
      }
      return { status: 'unavailable' };
    }
  })();

  try {
    return await refreshPromise;
  } finally {
    refreshPromise = null;
  }
}

export async function refreshAccessToken(): Promise<string | null> {
  const result = await refreshSession();
  return result.status === 'ok' ? result.token : null;
}

function forceLogout() {
  clearSession();
  if (!isAuthPage()) {
    window.location.replace('/login');
  }
}

api.interceptors.request.use(
  (config) => {
    const token = readStoredToken();
    if (token) {
      config.headers.Authorization = `Bearer ${token}`;
    }
    return config;
  },
  (error) => Promise.reject(error)
);

api.interceptors.response.use(
  (response) => response,
  async (error: AxiosError) => {
    const original = error.config as (InternalAxiosRequestConfig & { _retry?: boolean }) | undefined;

    if (
      error.response?.status === 403 &&
      (error.response.data as { code?: string } | undefined)?.code === 'EMAIL_NOT_VERIFIED'
    ) {
      clearSession();
      if (!isAuthPage()) {
        window.location.replace('/login');
      }
      return Promise.reject(error);
    }

    if (error.response?.status !== 401 || !original || original._retry || isAuthEndpoint(original.url)) {
      return Promise.reject(error);
    }

    original._retry = true;
    const result = await refreshSession();

    if (result.status === 'ok') {
      original.headers.Authorization = `Bearer ${result.token}`;
      return api(original);
    }

    // Only a confirmed invalid session should log the user out. A sleeping
    // host, timeout, or offline PWA must not wipe a still-recoverable session.
    if (result.status === 'unauthorized' || result.status === 'missing') {
      forceLogout();
    }

    return Promise.reject(error);
  }
);

export default api;
