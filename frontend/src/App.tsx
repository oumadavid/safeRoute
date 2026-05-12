import { BrowserRouter as Router, Routes, Route, Navigate, useLocation } from 'react-router-dom';
import { AnimatePresence } from 'framer-motion';
import { Toaster } from '@/components/ui/toaster';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { ThemeProvider } from 'next-themes';
import { useEffect, useState } from 'react';
import SplashScreen from './components/SplashScreen';
import PWAInstallPrompt from './components/PWAInstallPrompt';
import OfflineIndicator from './components/OfflineIndicator';
import ProtectedRoute from './components/ProtectedRoute';
import ThemeSync from './components/ThemeSync';
import { AuthProvider } from './context/AuthContext';

// User pages
import Login from '@/pages/Login';
import Signup from '@/pages/Signup';
import Welcome from '@/pages/Welcome';
import Dashboard from '@/pages/Dashboard';
import Profile from '@/pages/Profile';
import Notifications from '@/pages/Notifications';
import NotificationDetail from '@/pages/NotificationDetail';
import Premium from '@/pages/Premium';
import ReportIncident from '@/pages/ReportIncident';
import SafeCheckin from '@/pages/SafeCheckin';
import RoutePlanner from '@/pages/RoutePlanner';
import NavigationView from '@/pages/NavigationView';
import SafetyPreferences from '@/pages/SafetyPreferences';
import SavedLocations from '@/pages/SavedLocations';
import SettingsPage from '@/pages/SettingsPage';
import NotificationsPage from '@/pages/NotificationsPage';
import HelpPage from '@/pages/HelpPage';
import Analytics from '@/pages/Analytics';
import NotFound from '@/pages/NotFound';
import Portfolio from '@/pages/Portfolio';

// 🛡️ Admin pages (hidden routes)
import AdminLogin from '@/pages/AdminLogin';
import AdminDashboard from '@/pages/AdminDashboard';

const queryClient = new QueryClient();

function AnimatedRoutes() {
  const location = useLocation();

  return (
    <AnimatePresence mode="wait">
      <Routes location={location} key={location.pathname}>

        {/* 🔐 Public Auth Pages */}
        <Route path="/login" element={<Login />} />
        <Route path="/signup" element={<Signup />} />
        <Route path="/welcome" element={<Welcome />} />

        {/* 🎨 Portfolio - public */}
        <Route path="/portfolio" element={<Portfolio />} />

        {/* 🛡️ Admin - hidden routes (not wrapped in user ProtectedRoute) */}
        <Route path="/sys-admin-x9k2/login" element={<AdminLogin />} />
        <Route path="/sys-admin-x9k2" element={<AdminDashboard />} />

        {/* 🚀 Protected User Routes - require login */}
        <Route path="/dashboard" element={<ProtectedRoute><Dashboard /></ProtectedRoute>} />
        <Route path="/profile" element={<ProtectedRoute><Profile /></ProtectedRoute>} />
        <Route path="/notifications" element={<ProtectedRoute><Notifications /></ProtectedRoute>} />
        <Route path="/notifications/:id" element={<ProtectedRoute><NotificationDetail /></ProtectedRoute>} />
        <Route path="/premium" element={<ProtectedRoute><Premium /></ProtectedRoute>} />
        <Route path="/report" element={<ProtectedRoute><ReportIncident /></ProtectedRoute>} />
        <Route path="/safe-checkin" element={<ProtectedRoute><SafeCheckin /></ProtectedRoute>} />
        <Route path="/route-planner" element={<ProtectedRoute><RoutePlanner /></ProtectedRoute>} />
        <Route path="/navigation" element={<ProtectedRoute><NavigationView /></ProtectedRoute>} />
        <Route path="/safety-preferences" element={<ProtectedRoute><SafetyPreferences /></ProtectedRoute>} />
        <Route path="/saved-locations" element={<ProtectedRoute><SavedLocations /></ProtectedRoute>} />
        <Route path="/settings" element={<ProtectedRoute><SettingsPage /></ProtectedRoute>} />
        <Route path="/notification-settings" element={<ProtectedRoute><NotificationsPage /></ProtectedRoute>} />
        <Route path="/help" element={<ProtectedRoute><HelpPage /></ProtectedRoute>} />
        <Route path="/analytics" element={<ProtectedRoute><Analytics /></ProtectedRoute>} />

        {/* ✅ Default redirect */}
        <Route path="/" element={<Navigate to="/login" replace />} />

        {/* ❌ Catch-all */}
        <Route path="*" element={<NotFound />} />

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
      <ThemeProvider attribute="class" defaultTheme="light" enableSystem={false}>
        {showSplash && <SplashScreen onComplete={handleSplashComplete} />}

        {!isLoading && (
          <Router>
            {/* ✅ AuthProvider must be INSIDE Router so hooks like
                useNavigate work correctly inside AuthContext */}
            <AuthProvider>
              <ThemeSync />
              <OfflineIndicator />
              <PWAInstallPrompt />
              <AnimatedRoutes />
              <Toaster />
            </AuthProvider>
          </Router>
        )}
      </ThemeProvider>
    </QueryClientProvider>
  );
}

export default App;
