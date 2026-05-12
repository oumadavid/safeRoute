import axios from 'axios';
import { API_BASE_URL } from '@/config/backend';

const api = axios.create({
  baseURL: API_BASE_URL,
});

// ── Request interceptor: attach token automatically ──────────────────────────
api.interceptors.request.use(
  (config) => {
    const token = localStorage.getItem('token');
    if (token) {
      config.headers.Authorization = `Bearer ${token}`;
    }
    return config;
  },
  (error) => Promise.reject(error)
);

// ── Response interceptor: handle expired/invalid tokens ──────────────────────
api.interceptors.response.use(
  (response) => response,
  (error) => {
    if (error.response?.status === 401) {
      // Token is expired or invalid — clear session and redirect to login
      // We only redirect if we're not already on an auth page to avoid loops
      const isAuthPage =
        window.location.pathname === '/login' ||
        window.location.pathname === '/signup' ||
        window.location.pathname === '/welcome';

      if (!isAuthPage) {
        localStorage.removeItem('token');
        localStorage.removeItem('user');
        // Use replace so the user can't press back into a broken state
        window.location.replace('/login');
      }
    }
    return Promise.reject(error);
  }
);

export default api;
