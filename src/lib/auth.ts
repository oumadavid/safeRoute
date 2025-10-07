// lib/auth.ts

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

export const getCurrentUserId = (): string | null => {
  const token = localStorage.getItem('token');
  if (!token) return null;
  return getUserIdFromToken(token);
};

export const isAuthenticated = (): boolean => {
  const token = localStorage.getItem('token');
  if (!token) return false;
  
  try {
    const cleanToken = token.replace('Bearer ', '');
    const payload = JSON.parse(atob(cleanToken.split('.')[1]));
    const exp = payload.exp * 1000;
    return Date.now() < exp;
  } catch (error) {
    return false;
  }
};