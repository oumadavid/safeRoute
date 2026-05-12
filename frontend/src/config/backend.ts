const trimTrailingSlash = (value: string) => value.replace(/\/+$/, '');

const rawBackendOrigin = import.meta.env.VITE_BACKEND_URL || 'http://localhost:5000';

export const BACKEND_ORIGIN = trimTrailingSlash(rawBackendOrigin);
export const API_BASE_URL = `${BACKEND_ORIGIN}/api`;
