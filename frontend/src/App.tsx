import { lazy, Suspense } from 'react';
import { BrowserRouter as Router, Routes, Route, useLocation } from 'react-router-dom';
import { AnimatePresence } from 'framer-motion';
import { Toaster } from '@/components/ui/toaster';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { ThemeProvider } from 'next-themes';
import { useEffect, useState } from 'react';
import SplashScreen from './components/SplashScreen';
import PWAInstallPrompt from './components/PWAInstallPrompt';
import OfflineIndicator from './components/OfflineIndicator';
import ProtectedRoute, { HomeRedirect, PublicOnlyRoute } from './components/ProtectedRoute';
import ThemeSync from './components/ThemeSync';
import { AuthProvider } from './context/AuthContext';

// ── Each page is lazy-loaded so the browser only downloads what it needs ──────
const Login            = lazy(() => import('@/pages/Login'));
const Signup           = lazy(() => import('@/pages/Signup'));
const Welcome          = lazy(() => import('@/pages/Welcome'));
const Dashboard        = lazy(() => import('@/pages/Dashboard'));
const Profile          = lazy(() => import('@/pages/Profile'));
const Notifications    = lazy(() => import('@/pages/Notifications'));
const NotificationDetail = lazy(() => import('@/pages/NotificationDetail'));
const Premium          = lazy(() => import('@/pages/Premium'));
const ReportIncident   = lazy(() => import('@/pages/ReportIncident'));
const SafeCheckin      = lazy(() => import('@/pages/SafeCheckin'));
const RoutePlanner     = lazy(() => import('@/pages/RoutePlanner'));
const NavigationView   = lazy(() => import('@/pages/NavigationView'));
const SafetyPreferences = lazy(() => import('@/pages/SafetyPreferences'));
const SavedLocations   = lazy(() => import('@/pages/SavedLocations'));
const SettingsPage     = lazy(() => import('@/pages/SettingsPage'));
const PersonalInfo     = lazy(() => import('@/pages/PersonalInfo'));
const NotificationsPage = lazy(() => import('@/pages/NotificationsPage'));
const HelpPage         = lazy(() => import('@/pages/HelpPage'));
const Analytics        = lazy(() => import('@/pages/Analytics'));
const NotFound         = lazy(() => import('@/pages/NotFound'));
const Portfolio        = lazy(() => import('@/pages/Portfolio'));
const AdminLogin       = lazy(() => import('@/pages/AdminLogin'));
const AdminDashboard   = lazy(() => import('@/pages/AdminDashboard'));
const VerifyEmailPage  = lazy(() => import('@/pages/VerifyEmailPage'));
const CheckEmailPage     = lazy(() => import('@/pages/CheckEmailPage'));
const ForgotPasswordPage = lazy(() => import('@/pages/ForgotPasswordPage'));
const ResetPasswordPage  = lazy(() => import('@/pages/ResetPasswordPage'));

// ── QueryClient: cache responses for 2 minutes to avoid redundant refetches ──
const queryClient = new QueryClient({
  defaultOptions: {
    queries: {
      staleTime: 2 * 60 * 1000,
      gcTime: 10 * 60 * 1000,
      retry: 1,
      refetchOnWindowFocus: false,
    },
  },
});

// ── Minimal fallback shown while a page chunk loads ───────────────────────────
const PageLoader = () => (
  <div className="min-h-screen bg-gray-50 flex items-center justify-center">
    <div className="w-8 h-8 rounded-full border-2 border-cyan-500 border-t-transparent animate-spin" />
  </div>
);

function AnimatedRoutes() {
  const location = useLocation();

  return (
    <AnimatePresence mode="wait">
      <Routes location={location} key={location.pathname}>

        {/* Public */}
        <Route path="/login"    element={<PublicOnlyRoute><Login /></PublicOnlyRoute>} />
        <Route path="/signup"   element={<PublicOnlyRoute><Signup /></PublicOnlyRoute>} />
        <Route path="/welcome"  element={<Welcome />} />
        <Route path="/portfolio" element={<Portfolio />} />
        <Route path="/verify-email/:token"  element={<VerifyEmailPage />} />
        <Route path="/check-email"          element={<CheckEmailPage />} />
        <Route path="/forgot-password"      element={<ForgotPasswordPage />} />
        <Route path="/reset-password/:token" element={<ResetPasswordPage />} />

        {/* Admin (hidden) */}
        <Route path="/sys-admin-x9k2/login" element={<AdminLogin />} />
        <Route path="/sys-admin-x9k2"       element={<AdminDashboard />} />

        {/* Protected user routes */}
        <Route path="/dashboard"    element={<ProtectedRoute><Dashboard /></ProtectedRoute>} />
        <Route path="/profile"      element={<ProtectedRoute><Profile /></ProtectedRoute>} />
        <Route path="/notifications"       element={<ProtectedRoute><Notifications /></ProtectedRoute>} />
        <Route path="/notifications/:id"   element={<ProtectedRoute><NotificationDetail /></ProtectedRoute>} />
        <Route path="/premium"      element={<ProtectedRoute><Premium /></ProtectedRoute>} />
        <Route path="/report"       element={<ProtectedRoute><ReportIncident /></ProtectedRoute>} />
        <Route path="/safe-checkin" element={<ProtectedRoute><SafeCheckin /></ProtectedRoute>} />
        <Route path="/route-planner" element={<ProtectedRoute><RoutePlanner /></ProtectedRoute>} />
        <Route path="/navigation"   element={<ProtectedRoute><NavigationView /></ProtectedRoute>} />
        <Route path="/safety-preferences"   element={<ProtectedRoute><SafetyPreferences /></ProtectedRoute>} />
        <Route path="/saved-locations"      element={<ProtectedRoute><SavedLocations /></ProtectedRoute>} />
        <Route path="/settings"     element={<ProtectedRoute><SettingsPage /></ProtectedRoute>} />
        <Route path="/personal-info" element={<ProtectedRoute><PersonalInfo /></ProtectedRoute>} />
        <Route path="/notification-settings" element={<ProtectedRoute><NotificationsPage /></ProtectedRoute>} />
        <Route path="/help"         element={<ProtectedRoute><HelpPage /></ProtectedRoute>} />
        <Route path="/analytics"    element={<ProtectedRoute><Analytics /></ProtectedRoute>} />

        <Route path="/"  element={<HomeRedirect />} />
        <Route path="*"  element={<NotFound />} />

      </Routes>
    </AnimatePresence>
  );
}

function App() {
  const [showSplash, setShowSplash] = useState(true);
  const [isLoading, setIsLoading] = useState(true);

  useEffect(() => {
    const hasSeenSplash = sessionStorage.getItem('hasSeenSplash');
    if (hasSeenSplash) {
      setShowSplash(false);
      setIsLoading(false);
    } else {
      setShowSplash(true);
      setIsLoading(true);
    }
  }, []);

  const handleSplashComplete = () => {
    setShowSplash(false);
    setIsLoading(false);
    sessionStorage.setItem('hasSeenSplash', 'true');
  };

  return (
    <QueryClientProvider client={queryClient}>
      <ThemeProvider attribute="class" defaultTheme="system" enableSystem={true}>
        {showSplash && <SplashScreen onComplete={handleSplashComplete} />}

        {!isLoading && (
          <Router>
            <AuthProvider>
              <ThemeSync />
              <OfflineIndicator />
              <PWAInstallPrompt />
              {/* Suspense wraps all lazy routes — PageLoader shown while chunk downloads */}
              <Suspense fallback={<PageLoader />}>
                <AnimatedRoutes />
              </Suspense>
              <Toaster />
            </AuthProvider>
          </Router>
        )}
      </ThemeProvider>
    </QueryClientProvider>
  );
}

export default App;
