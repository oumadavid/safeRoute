import React, { useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { motion } from 'framer-motion';
import Lottie from 'lottie-react';
import { Eye, EyeOff, Shield, Loader2 } from 'lucide-react';
import loginAnimation from '../assets/signup-animation.json';
import bgImage from '../assets/login-bg.jfif';
import { useAuth } from '@/context/AuthContext';
import api from '@/lib/api';

const Login = () => {
  const navigate = useNavigate();
  const { login } = useAuth();
  const [form, setForm] = useState({ email: '', password: '' });
  const [showPassword, setShowPassword] = useState(false);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const [unverified, setUnverified] = useState(false);
  const [resendLoading, setResendLoading] = useState(false);
  const [resendSent, setResendSent] = useState(false);

  const handleChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    setForm({ ...form, [e.target.name]: e.target.value });
    if (error) setError('');
    if (unverified) setUnverified(false);
    if (resendSent) setResendSent(false);
  };

  const handleLogin = async (e: React.FormEvent) => {
    e.preventDefault();
    setLoading(true);
    setError('');
    setUnverified(false);
    setResendSent(false);
    try {
      await login(form.email, form.password);
      navigate('/dashboard');
    } catch (err: unknown) {
      const code = (err as Error & { code?: string }).code;
      if (code === 'EMAIL_NOT_VERIFIED') {
        setUnverified(true);
      }
      setError(err instanceof Error ? err.message : 'Login failed. Please try again.');
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="flex flex-col md:flex-row min-h-screen">

      {/* ── Left: Form panel ─────────────────────────────────────────── */}
      <div className="w-full md:w-1/2 flex items-center justify-center bg-white z-10 px-6 py-12 md:order-1">
        <div className="w-full max-w-sm">

          {/* Brand */}
          <div className="flex items-center gap-2.5 mb-10">
            <div className="w-9 h-9 rounded-xl bg-cyan-500 flex items-center justify-center shadow-sm">
              <Shield className="w-5 h-5 text-white" />
            </div>
            <span className="text-[15px] font-extrabold text-gray-900 tracking-tight">SafeRoute</span>
          </div>

          <h2 className="text-[28px] font-extrabold text-gray-900 leading-tight mb-1">
            Welcome back
          </h2>
          <p className="text-[14px] text-gray-400 mb-8">
            Sign in to continue navigating safely.
          </p>

          <form onSubmit={handleLogin} className="space-y-3">
            <input
              type="email"
              name="email"
              placeholder="Email address"
              value={form.email}
              onChange={handleChange}
              required
              className="w-full px-4 py-3 rounded-2xl border border-gray-200 bg-gray-50 text-[14px] text-gray-900 placeholder-gray-400 focus:outline-none focus:ring-2 focus:ring-cyan-400 focus:bg-white transition"
            />

            <div className="relative">
              <input
                type={showPassword ? 'text' : 'password'}
                name="password"
                placeholder="Password"
                value={form.password}
                onChange={handleChange}
                required
                className="w-full px-4 py-3 pr-11 rounded-2xl border border-gray-200 bg-gray-50 text-[14px] text-gray-900 placeholder-gray-400 focus:outline-none focus:ring-2 focus:ring-cyan-400 focus:bg-white transition"
              />
              <button
                type="button"
                onClick={() => setShowPassword(v => !v)}
                className="absolute right-3 top-1/2 -translate-y-1/2 text-gray-400 hover:text-gray-600"
              >
                {showPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
              </button>
            </div>

            {/* Forgot password */}
            <div className="flex justify-end">
              <Link
                to="/forgot-password"
                className="text-[13px] font-semibold text-cyan-600 hover:text-cyan-700 transition-colors"
              >
                Forgot password?
              </Link>
            </div>

            {error && (
              <div className="text-[13px] text-red-600 bg-red-50 border border-red-200 rounded-xl px-3 py-2 space-y-2">
                <p>{error}</p>
                {unverified && (
                  resendSent ? (
                    <p className="text-green-700 font-semibold">Verification email sent — check your inbox.</p>
                  ) : (
                    <button
                      type="button"
                      onClick={async () => {
                        if (!form.email || resendLoading) return;
                        setResendLoading(true);
                        try {
                          await api.post('/auth/resend-verification', { email: form.email });
                          setResendSent(true);
                        } catch {
                          setError('Could not resend the verification email. Please try again.');
                        } finally {
                          setResendLoading(false);
                        }
                      }}
                      disabled={resendLoading}
                      className="font-semibold text-cyan-700 underline underline-offset-2 disabled:opacity-60"
                    >
                      {resendLoading ? 'Sending…' : 'Resend verification email'}
                    </button>
                  )
                )}
              </div>
            )}

            <button
              type="submit"
              disabled={loading}
              className="w-full h-12 rounded-2xl bg-gradient-to-r from-cyan-500 to-sky-500 hover:from-cyan-600 hover:to-sky-600 text-white font-bold text-[14px] flex items-center justify-center gap-2 disabled:opacity-60 disabled:cursor-not-allowed transition-all active:scale-[0.98] shadow-sm mt-1"
            >
              {loading ? <Loader2 className="w-4 h-4 animate-spin" /> : 'Sign in'}
            </button>
          </form>

          <p className="mt-6 text-[13px] text-center text-gray-400">
            Don't have an account?{' '}
            <Link to="/signup" className="font-semibold text-cyan-600 hover:text-cyan-700 transition-colors">
              Create one
            </Link>
          </p>
        </div>
      </div>

      {/* ── Right: Background image + Lottie ─────────────────────────── */}
      <div
        className="w-full md:flex w-1/2 relative flex-col items-center justify-center p-6 sm:p-10 bg-cover bg-center min-h-[40vh] md:min-h-screen md:order-2"
        style={{ backgroundImage: `url(${bgImage})` }}
      >
        <div className="absolute inset-0 bg-gradient-to-br from-black/70 to-cyan-900/70" />

        <motion.div
          initial={{ opacity: 0, y: 30 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 1 }}
          className="text-white text-center mb-6 z-10 relative"
        >
          <h1 className="text-3xl md:text-4xl font-bold mb-2">Welcome to SafeRoute</h1>
          <p className="text-base md:text-lg max-w-md mx-auto opacity-80">
            Sign in to keep your routes secure and your travel stress-free.
          </p>
        </motion.div>

        <Lottie
          animationData={loginAnimation}
          loop
          className="w-48 md:w-96 h-48 sm:h-64 md:h-96 z-10 relative"
        />
      </div>

    </div>
  );
};

export default Login;
