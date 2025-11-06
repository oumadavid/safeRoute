import { BrowserRouter as Router, Routes, Route, Navigate } from 'react-router-dom';
import { Toaster } from '@/components/ui/toaster';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { ThemeProvider } from 'next-themes';
import { useEffect, useState } from 'react';
import SplashScreen from './components/SplashScreen';
import PWAInstallPrompt from './components/PWAInstallPrompt';
import OfflineIndicator from './components/OfflineIndicator';

// User pages
import Login from '@/pages/Login';
import Signup from '@/pages/Signup';
import Welcome from '@/pages/Welcome';
import Dashboard from '@/pages/Dashboard';
import Profile from '@/pages/Profile';
import Notifications from '@/pages/Notifications';
import Premium from '@/pages/Premium';
import ReportIncident from '@/pages/ReportIncident';
import SafeCheckin from '@/pages/SafeCheckin';
import RoutePlanner from '@/pages/RoutePlanner';
import NavigationView from '@/pages/NavigationView';
import SafetyPreferences from '@/pages/SafetyPreferences';
import SavedLocations from '@/pages/SavedLocations';
import SettingsPage from '@/pages/SettingsPage';
import HelpPage from '@/pages/HelpPage';
import Analytics from '@/pages/Analytics';
import NotFound from '@/pages/NotFound';
import Portfolio from '@/pages/Portfolio';

// 🛡️ Admin pages (hidden routes)
import AdminLogin from '@/pages/AdminLogin';
import AdminDashboard from '@/pages/AdminDashboard';

const queryClient = new QueryClient();

function App() {
  const [showSplash, setShowSplash] = useState(true);
  const [isLoading, setIsLoading] = useState(true);

  useEffect(() => {
    // Check if we've shown splash before in this session
    const hasSeenSplash = sessionStorage.getItem('hasSeenSplash');

    if (hasSeenSplash) {
      // Skip splash on subsequent navigations in the same session
      setShowSplash(false);
      setIsLoading(false);
    }
  }, []);

  const handleSplashComplete = () => {
    setShowSplash(false);
    setIsLoading(false);
    // Mark that we've seen the splash this session
    sessionStorage.setItem('hasSeenSplash', 'true');
  };

  return (
    <QueryClientProvider client={queryClient}>
      <ThemeProvider attribute="class" defaultTheme="light">
        {/* Show splash screen on first load */}
        {showSplash && <SplashScreen onComplete={handleSplashComplete} />}

        {/* Show app content after splash completes */}
        {!isLoading && (
          <Router>
            {/* PWA Components - visible across all routes */}
            <OfflineIndicator />
            <PWAInstallPrompt />

            <Routes>
              {/* 🔐 User Auth Pages */}
              <Route path="/login" element={<Login />} />
              <Route path="/signup" element={<Signup />} />

              {/* 👋 Onboarding */}
              <Route path="/welcome" element={<Welcome />} />

              {/* 🚀 Main User App */}
              <Route path="/dashboard" element={<Dashboard />} />
              <Route path="/profile" element={<Profile />} />
              <Route path="/notifications" element={<Notifications />} />
              <Route path="/premium" element={<Premium />} />
              <Route path="/report" element={<ReportIncident />} />
              <Route path="/safe-checkin" element={<SafeCheckin />} />
              <Route path="/route-planner" element={<RoutePlanner />} />
              <Route path="/navigation" element={<NavigationView />} />
              <Route path="/safety-preferences" element={<SafetyPreferences />} />
              <Route path="/saved-locations" element={<SavedLocations />} />
              <Route path="/settings" element={<SettingsPage />} />
              <Route path="/help" element={<HelpPage />} />
              <Route path="/analytics" element={<Analytics />} />

              {/* 🎨 Secondary App */}
              <Route path="/portfolio" element={<Portfolio />} />

              {/* 🛡️ HIDDEN ADMIN ROUTES - Use obscure path */}
              <Route path="/sys-admin-x9k2/login" element={<AdminLogin />} />
              <Route path="/sys-admin-x9k2" element={<AdminDashboard />} />

              {/* ✅ Default: redirect to /login */}
              <Route path="/" element={<Navigate to="/login" replace />} />

              {/* ❌ Catch-all */}
              <Route path="*" element={<NotFound />} />
            </Routes>

            <Toaster />
          </Router>
        )}
      </ThemeProvider>
    </QueryClientProvider>
  );
}

export default App;