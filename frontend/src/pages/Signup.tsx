import React, { useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { motion } from 'framer-motion';
import Lottie from 'lottie-react';
import { Eye, EyeOff, Shield, Loader2, Check, X } from 'lucide-react';
import signupAnimation from '../assets/signup-animation.json';
import bgImage from '../assets/login-bg.jfif';
import { useAuth } from '@/context/AuthContext';

const passwordRules = [
  { key: 'length',    label: 'At least 12 characters',          test: (p: string) => p.length >= 12 },
  { key: 'upper',     label: 'One uppercase letter (A–Z)',       test: (p: string) => /[A-Z]/.test(p) },
  { key: 'lower',     label: 'One lowercase letter (a–z)',       test: (p: string) => /[a-z]/.test(p) },
  { key: 'number',    label: 'One number (0–9)',                 test: (p: string) => /[0-9]/.test(p) },
  { key: 'special',   label: 'One special character (!@#$%…)',   test: (p: string) => /[^A-Za-z0-9]/.test(p) },
];

const Signup = () => {
  const navigate = useNavigate();
  const { signup } = useAuth();

  const [form, setForm] = useState({
    firstName: '',
    lastName: '',
    email: '',
    password: '',
    confirmPassword: '',
  });
  const [showPassword, setShowPassword] = useState(false);
  const [showConfirmPassword, setShowConfirmPassword] = useState(false);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const [showRules, setShowRules] = useState(false);
  const [submitAttempted, setSubmitAttempted] = useState(false);

  const handleChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    setForm({ ...form, [e.target.name]: e.target.value });
    if (error) setError('');
  };

  const allRulesMet = passwordRules.every(r => r.test(form.password));

  const handleSignup = async (e: React.FormEvent) => {
    e.preventDefault();
    setSubmitAttempted(true);

    if (!allRulesMet) {
      setError('Please make sure your password meets all the requirements below.');
      return;
    }

    if (form.password !== form.confirmPassword) {
      setError('Passwords do not match.');
      return;
    }

    setLoading(true);
    setError('');

    try {
      await signup(form.email, form.password, form.firstName, form.lastName);
      navigate(`/check-email?email=${encodeURIComponent(form.email)}`);
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : 'Signup failed. Please try again.');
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
          <div className="flex items-center gap-2.5 mb-8">
            <div className="w-9 h-9 rounded-xl bg-cyan-500 flex items-center justify-center shadow-sm">
              <Shield className="w-5 h-5 text-white" />
            </div>
            <span className="text-[15px] font-extrabold text-gray-900 tracking-tight">SafeRoute</span>
          </div>

          <h2 className="text-[28px] font-extrabold text-gray-900 leading-tight mb-1">
            Create your account
          </h2>
          <p className="text-[14px] text-gray-400 mb-7">
            Join SafeRoute and navigate your world safely.
          </p>

          <form onSubmit={handleSignup} className="space-y-3">
            <div className="flex gap-3">
              <input
                type="text"
                name="firstName"
                placeholder="First name"
                value={form.firstName}
                onChange={handleChange}
                required
                className="w-full px-4 py-3 rounded-2xl border border-gray-200 bg-gray-50 text-[14px] text-gray-900 placeholder-gray-400 focus:outline-none focus:ring-2 focus:ring-cyan-400 focus:bg-white transition"
              />
              <input
                type="text"
                name="lastName"
                placeholder="Last name"
                value={form.lastName}
                onChange={handleChange}
                required
                className="w-full px-4 py-3 rounded-2xl border border-gray-200 bg-gray-50 text-[14px] text-gray-900 placeholder-gray-400 focus:outline-none focus:ring-2 focus:ring-cyan-400 focus:bg-white transition"
              />
            </div>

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
                onFocus={() => setShowRules(true)}
                required
                className={`w-full px-4 py-3 pr-11 rounded-2xl border bg-gray-50 text-[14px] text-gray-900 placeholder-gray-400 focus:outline-none focus:ring-2 focus:ring-cyan-400 focus:bg-white transition ${
                  submitAttempted && !allRulesMet ? 'border-red-400' : 'border-gray-200'
                }`}
              />
              <button
                type="button"
                onClick={() => setShowPassword(v => !v)}
                className="absolute right-3 top-1/2 -translate-y-1/2 text-gray-400 hover:text-gray-600"
              >
                {showPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
              </button>
            </div>

            {/* Password requirements checklist */}
            {showRules && (
              <div className="rounded-2xl border border-gray-200 bg-gray-50 px-4 py-3 space-y-1.5">
                <p className="text-[11px] font-semibold text-gray-500 uppercase tracking-wide mb-1">Password requirements</p>
                {passwordRules.map(rule => {
                  const met = rule.test(form.password);
                  return (
                    <div key={rule.key} className="flex items-center gap-2">
                      {met ? (
                        <Check className="w-3.5 h-3.5 text-emerald-500 flex-shrink-0" />
                      ) : (
                        <X className={`w-3.5 h-3.5 flex-shrink-0 ${submitAttempted ? 'text-red-500' : 'text-gray-300'}`} />
                      )}
                      <span className={`text-[12px] ${met ? 'text-emerald-600' : submitAttempted ? 'text-red-500' : 'text-gray-400'}`}>
                        {rule.label}
                      </span>
                    </div>
                  );
                })}
              </div>
            )}

            <div className="relative">
              <input
                type={showConfirmPassword ? 'text' : 'password'}
                name="confirmPassword"
                placeholder="Confirm password"
                value={form.confirmPassword}
                onChange={handleChange}
                required
                className={`w-full px-4 py-3 pr-11 rounded-2xl border bg-gray-50 text-[14px] text-gray-900 placeholder-gray-400 focus:outline-none focus:ring-2 focus:ring-cyan-400 focus:bg-white transition ${
                  submitAttempted && form.confirmPassword && form.password !== form.confirmPassword
                    ? 'border-red-400'
                    : 'border-gray-200'
                }`}
              />
              <button
                type="button"
                onClick={() => setShowConfirmPassword(v => !v)}
                className="absolute right-3 top-1/2 -translate-y-1/2 text-gray-400 hover:text-gray-600"
              >
                {showConfirmPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
              </button>
            </div>
            {submitAttempted && form.confirmPassword && form.password !== form.confirmPassword && (
              <p className="text-[12px] text-red-500 -mt-1 pl-1">Passwords do not match.</p>
            )}

            {error && (
              <p className="text-[13px] text-red-600 bg-red-50 border border-red-200 rounded-xl px-3 py-2">
                {error}
              </p>
            )}

            <button
              type="submit"
              disabled={loading}
              className="w-full h-12 rounded-2xl bg-gradient-to-r from-cyan-500 to-sky-500 hover:from-cyan-600 hover:to-sky-600 text-white font-bold text-[14px] flex items-center justify-center gap-2 disabled:opacity-60 disabled:cursor-not-allowed transition-all active:scale-[0.98] shadow-sm mt-1"
            >
              {loading ? <Loader2 className="w-4 h-4 animate-spin" /> : 'Create account'}
            </button>
          </form>

          <p className="mt-6 text-[13px] text-center text-gray-400">
            Already have an account?{' '}
            <Link to="/login" className="font-semibold text-cyan-600 hover:text-cyan-700 transition-colors">
              Sign in
            </Link>
          </p>
        </div>
      </div>

      {/* ── Right: Background image + Lottie ─────────────────────────── */}
      <div
        className="w-full md:flex w-1/2 relative items-center justify-center p-6 sm:p-10 bg-cover bg-center min-h-[40vh] md:min-h-screen md:order-2"
        style={{ backgroundImage: `url(${bgImage})` }}
      >
        <div className="absolute inset-0 bg-gradient-to-br from-black/70 to-cyan-900/70" />

        <motion.div
          initial={{ opacity: 0, y: 30 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 1 }}
          className="text-white text-center mb-4 sm:mb-6 z-10 relative"
        >
          <h1 className="text-2xl sm:text-3xl md:text-4xl font-bold mb-2">
            Your Journey to Safer Routes
          </h1>
          <p className="text-sm sm:text-base md:text-lg max-w-md mx-auto px-4 opacity-80">
            Sign up and access route safety alerts and secure navigation.
          </p>
        </motion.div>

        <Lottie
          animationData={signupAnimation}
          loop
          className="w-48 md:w-96 h-48 md:h-96 sm:w-64 sm:h-64 z-10 relative"
        />
      </div>

    </div>
  );
};

export default Signup;
