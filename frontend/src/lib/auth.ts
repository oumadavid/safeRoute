const TOKEN_KEY = 'token';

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

// ── Get current user ID from localStorage token 
export const getCurrentUserId = (): string | null => {
  const token = localStorage.getItem(TOKEN_KEY);
  if (!token) return null;
  return getUserIdFromToken(token);
};

// ── Check if the stored token is still valid (not expired) 
export const isAuthenticated = (): boolean => {
  const token = localStorage.getItem(TOKEN_KEY);
  if (!token) return false;
  
  try {
    const cleanToken = token.replace('Bearer ', '');
    const payload = JSON.parse(atob(cleanToken.split('.')[1]));
    const expMs = payload.exp * 1000;
    return Date.now() < expMs;
  } catch (error) {
    return false;
  }
};

// ── Check if token expires within the next 24 hours 
// Used by AuthContext to silently prompt re-login before the user gets
// a hard 401 in the middle of using the app.
export const isTokenExpiringSoon = (): boolean => {
  const token = localStorage.getItem(TOKEN_KEY);
  if (!token) return false;

  try {
    const cleanToken = token.replace('Bearer ', '');
    const payload = JSON.parse(atob(cleanToken.split('.')[1]));
    const expMs = payload.exp * 1000;
    const oneDayMs = 24 * 60 * 60 * 1000;
    return Date.now() > expMs - oneDayMs;
  } catch {
    return false;
  }
};

// ── Get token expiry as a readable date string (for debugging) 
export const getTokenExpiry = (): string | null => {
  const token = localStorage.getItem(TOKEN_KEY);
  if (!token) return null;

  try {
    const cleanToken = token.replace('Bearer ', '');
    const payload = JSON.parse(atob(cleanToken.split('.')[1]));
    return new Date(payload.exp * 1000).toLocaleString();
  } catch {
    return null;
  }
};