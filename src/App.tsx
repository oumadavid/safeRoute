import { BrowserRouter as Router, Routes, Route, Navigate } from 'react-router-dom';
import { Toaster } from '@/components/ui/toaster';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { ThemeProvider } from 'next-themes';

// SafeRoute app pages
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
import NotFound from '@/pages/NotFound';

// Portfolio as secondary route
import Portfolio from '@/pages/Portfolio';

const queryClient = new QueryClient();

function App() {
  return (
    <QueryClientProvider client={queryClient}>
      <ThemeProvider attribute="class" defaultTheme="light">
        <Router>
          <Routes>
            {/* 🔐 Auth Pages */}
            <Route path="/login" element={<Login />} />
            <Route path="/signup" element={<Signup />} />

            {/* 👋 Onboarding */}
            <Route path="/welcome" element={<Welcome />} />

            {/* 🚀 Main App */}
            <Route path="/dashboard" element={<Dashboard />} />
            <Route path="/profile" element={<Profile />} />
            <Route path="/notifications" element={<Notifications />} />
            <Route path="/premium" element={<Premium />} />
            <Route path="/report" element={<ReportIncident />} />
            <Route path="/safe-checkin" element={<SafeCheckin />} />
            <Route path="/route-planner" element={<RoutePlanner />} />

            {/* 🎨 Secondary App */}
            <Route path="/portfolio" element={<Portfolio />} />

            {/* ✅ Default: redirect to /login */}
            <Route path="/" element={<Navigate to="/login" replace />} />

            {/* ❌ Catch-all */}
            <Route path="*" element={<NotFound />} />
          </Routes>
          <Toaster />
        </Router>
      </ThemeProvider>
    </QueryClientProvider>
  );
}

export default App;
