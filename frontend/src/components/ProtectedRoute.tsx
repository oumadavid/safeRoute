import React from 'react';
import { Navigate, useLocation } from 'react-router-dom';
import { useAuth } from '@/context/AuthContext';

interface ProtectedRouteProps {
  children: React.ReactNode;
}

/**
 * Wraps any route that requires authentication.
 * - While the auth session is being restored (isLoading), shows a full-screen
 *   splash so the user never sees a flash redirect to /login.
 * - Once loading is done, if the user is not authenticated, redirects to /login
 *   and saves the attempted path so we can redirect back after login.
 * - If authenticated, renders the children normally.
 */
const ProtectedRoute: React.FC<ProtectedRouteProps> = ({ children }) => {
  const { isAuthenticated, isLoading } = useAuth();
  const location = useLocation();

  // Still restoring session from localStorage / verifying with backend
  if (isLoading) {
    return (
      <div className="min-h-screen flex flex-col items-center justify-center bg-gradient-to-b from-slate-50 to-blue-50">
        <div className="flex flex-col items-center gap-4">
          {/* Spinner */}
          <div className="w-12 h-12 border-4 border-blue-200 border-t-blue-500 rounded-full animate-spin" />
          <p className="text-gray-500 text-sm font-medium">Loading SafeRoute…</p>
        </div>
      </div>
    );
  }

  // Not authenticated → go to login, remembering where the user wanted to go
  if (!isAuthenticated) {
    return <Navigate to="/login" state={{ from: location }} replace />;
  }

  return <>{children}</>;
};

export default ProtectedRoute;