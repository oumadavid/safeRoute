import { TOKEN_KEY, readStoredToken } from '@/lib/session';

// ── Decode token payload
export const getUserIdFromToken = (token: string): string | null => {
  try {
    const cleanToken = token.replace('Bearer ', '');
    const payload = JSON.parse(atob(cleanToken.split('.')[1]));
    return payload.id;
  } catch (error) {
    console.error('Error decoding token:', error);
    return null;
  }
};

function decodeExpMs(token: string): number | null {
  try {
    const cleanToken = token.replace('Bearer ', '');
    const payload = JSON.parse(atob(cleanToken.split('.')[1]));
    if (typeof payload.exp !== 'number') return null;
    return payload.exp * 1000;
  } catch {
    return null;
  }
}

// ── Get current user ID from stored token
export const getCurrentUserId = (): string | null => {
  const token = readStoredToken();
  if (!token) return null;
  return getUserIdFromToken(token);
};

// ── Check if the stored access token is still valid (not expired)
export const isAuthenticated = (): boolean => {
  const token = readStoredToken();
  if (!token) return false;
  const expMs = decodeExpMs(token);
  if (expMs === null) return false;
  return Date.now() < expMs;
};

// ── Check if access token expires within the next 24 hours
export const isTokenExpiringSoon = (): boolean => {
  const token = readStoredToken();
  if (!token) return false;
  const expMs = decodeExpMs(token);
  if (expMs === null) return false;
  const oneDayMs = 24 * 60 * 60 * 1000;
  return Date.now() > expMs - oneDayMs;
};

// ── Get token expiry as a readable date string (for debugging)
export const getTokenExpiry = (): string | null => {
  const token = readStoredToken();
  if (!token) return null;
  const expMs = decodeExpMs(token);
  if (expMs === null) return null;
  return new Date(expMs).toLocaleString();
};

export { TOKEN_KEY };
