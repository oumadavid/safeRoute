import React from 'react';
import { Navigate, useLocation } from 'react-router-dom';
import { useAuth } from '@/context/AuthContext';

interface ProtectedRouteProps {
  children: React.ReactNode;
}

const AuthSplash = () => (
  <div className="min-h-screen flex flex-col items-center justify-center bg-gradient-to-b from-slate-50 to-blue-50">
    <div className="flex flex-col items-center gap-4">
      <div className="w-12 h-12 border-4 border-blue-200 border-t-blue-500 rounded-full animate-spin" />
      <p className="text-gray-500 text-sm font-medium">Loading SafeRoute…</p>
    </div>
  </div>
);

/**
 * Wraps any route that requires authentication.
 * - While the auth session is being restored (isLoading), shows a full-screen
 *   splash so the user never sees a flash redirect to /login.
 * - Once loading is done, if the user is not authenticated, redirects to /login
 *   and saves the attempted path so we can redirect back after login.
 * - If authenticated, renders the children normally.
 */
const ProtectedRoute: React.FC<ProtectedRouteProps> = ({ children }) => {
  const { user, isAuthenticated, isLoading } = useAuth();
  const location = useLocation();

  if (isLoading) return <AuthSplash />;

  if (!isAuthenticated) {
    return <Navigate to="/login" state={{ from: location }} replace />;
  }

  if (user?.emailVerified === false) {
    const email = user.email ? `?email=${encodeURIComponent(user.email)}` : '';
    return <Navigate to={`/check-email${email}`} replace />;
  }

  return <>{children}</>;
};

/** Site root / PWA start: send returning users to the app, not the login form. */
export const HomeRedirect: React.FC = () => {
  const { isAuthenticated, isLoading } = useAuth();

  if (isLoading) return <AuthSplash />;

  return <Navigate to={isAuthenticated ? '/dashboard' : '/login'} replace />;
};

/** Login / signup: bounce already-authenticated users into the app. */
export const PublicOnlyRoute: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const { isAuthenticated, isLoading } = useAuth();
  const location = useLocation();

  if (isLoading) return <AuthSplash />;

  if (isAuthenticated) {
    const from = (location.state as { from?: { pathname: string } })?.from?.pathname;
    return <Navigate to={from && from !== '/login' && from !== '/signup' ? from : '/dashboard'} replace />;
  }

  return <>{children}</>;
};

export default ProtectedRoute;
