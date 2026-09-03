// Shared session storage. localStorage is the fast path; first-party cookies
// are a backup so a PWA process kill or storage eviction does not force login.

const COOKIE_TOKEN   = 'sr_t';
const COOKIE_REFRESH = 'sr_r';
const COOKIE_USER    = 'sr_u'; // legacy — still read, no longer written (size)
const COOKIE_MAX_AGE = 90 * 24 * 60 * 60; // 90 days, matches refresh token

export const TOKEN_KEY   = 'token';
export const REFRESH_KEY = 'refreshToken';
export const USER_KEY    = 'user';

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
  document.cookie = `${name}=; path=/; max-age=0; SameSite=Lax${secureAttr()}`;
}

export function persistTokens(accessToken: string, refreshToken?: string | null) {
  localStorage.setItem(TOKEN_KEY, accessToken);
  cookieWrite(COOKIE_TOKEN, accessToken);
  if (refreshToken) {
    localStorage.setItem(REFRESH_KEY, refreshToken);
    cookieWrite(COOKIE_REFRESH, refreshToken);
  }
}

export function persistUser(user: unknown) {
  localStorage.setItem(USER_KEY, JSON.stringify(user));
}

export function saveSession(accessToken: string, user: unknown, refreshToken?: string | null) {
  persistTokens(accessToken, refreshToken);
  persistUser(user);
}

export function clearSession() {
  localStorage.removeItem(TOKEN_KEY);
  localStorage.removeItem(REFRESH_KEY);
  localStorage.removeItem(USER_KEY);
  cookieClear(COOKIE_TOKEN);
  cookieClear(COOKIE_REFRESH);
  cookieClear(COOKIE_USER);
}

export function readStoredToken(): string | null {
  return localStorage.getItem(TOKEN_KEY) ?? cookieRead(COOKIE_TOKEN);
}

export function readStoredRefreshToken(): string | null {
  return localStorage.getItem(REFRESH_KEY) ?? cookieRead(COOKIE_REFRESH);
}

export function readStoredUser<T = unknown>(): T | null {
  try {
    const raw = localStorage.getItem(USER_KEY) ?? cookieRead(COOKIE_USER);
    if (!raw) return null;
    return JSON.parse(raw) as T;
  } catch {
    return null;
  }
}

/** Rehydrate localStorage from cookie backups (e.g. after OS eviction). */
export function hydrateLocalStorageFromCookies() {
  const token = readStoredToken();
  const refresh = readStoredRefreshToken();
  if (token && !localStorage.getItem(TOKEN_KEY)) {
    localStorage.setItem(TOKEN_KEY, token);
  }
  if (refresh && !localStorage.getItem(REFRESH_KEY)) {
    localStorage.setItem(REFRESH_KEY, refresh);
  }
  const user = cookieRead(COOKIE_USER);
  if (user && !localStorage.getItem(USER_KEY)) {
    localStorage.setItem(USER_KEY, user);
  }
}
