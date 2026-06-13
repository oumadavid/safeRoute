import React, { useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { Shield, Eye, EyeOff, AlertCircle, Loader2 } from 'lucide-react';
import { useAuth } from '@/context/AuthContext';

const Login = () => {
  const navigate = useNavigate();
  const { login } = useAuth();
  const [form, setForm]               = useState({ email: '', password: '' });
  const [showPassword, setShowPassword] = useState(false);
  const [loading, setLoading]           = useState(false);
  const [error, setError]               = useState('');

  const handleChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    setForm({ ...form, [e.target.name]: e.target.value });
    if (error) setError('');
  };

  const handleLogin = async (e: React.FormEvent) => {
    e.preventDefault();
    setLoading(true);
    setError('');
    try {
      await login(form.email, form.password);
      navigate('/dashboard');
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : 'Login failed. Please try again.');
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="min-h-screen flex flex-col bg-gray-50">

      {/* ── Hero ── */}
      <div className="flex-shrink-0 bg-gradient-to-br from-cyan-500 via-sky-500 to-cyan-600 flex flex-col items-center justify-center pt-16 pb-12 px-6 relative overflow-hidden">
        {/* Decorative circles */}
        <div className="absolute -top-10 -right-10 w-44 h-44 rounded-full bg-white/10" />
        <div className="absolute -bottom-6 -left-6 w-32 h-32 rounded-full bg-white/10" />

        {/* Logo */}
        <div className="w-16 h-16 rounded-2xl bg-white/20 backdrop-blur-sm flex items-center justify-center mb-4 shadow-lg">
          <Shield className="w-9 h-9 text-white" />
        </div>

        <h1 className="text-[28px] font-extrabold text-white tracking-tight leading-tight text-center">
          SafeRoute
        </h1>
        <p className="text-[14px] text-white/75 mt-1.5 text-center max-w-xs leading-snug">
          Navigate your world with confidence
        </p>
      </div>

      {/* ── Form card ── */}
      <div className="flex-1 bg-white rounded-t-3xl -mt-5 px-6 pt-8 pb-10 shadow-[0_-4px_24px_rgba(0,0,0,0.06)]">

        <h2 className="text-[22px] font-bold text-gray-900 leading-tight mb-1">
          Welcome back
        </h2>
        <p className="text-[13px] text-gray-400 mb-7">
          Sign in to continue
        </p>

        <form onSubmit={handleLogin} className="space-y-4">

          {/* Email */}
          <div>
            <label className="block text-[11px] font-semibold text-gray-500 uppercase tracking-widest mb-1.5">
              Email
            </label>
            <input
              type="email"
              name="email"
              value={form.email}
              onChange={handleChange}
              placeholder="you@example.com"
              required
              autoComplete="email"
              className="w-full h-12 px-4 bg-gray-50 border border-gray-200 rounded-xl text-[14px] text-gray-900 placeholder:text-gray-300 outline-none focus:ring-2 focus:ring-cyan-400 focus:border-cyan-400 transition-all"
            />
          </div>

          {/* Password */}
          <div>
            <label className="block text-[11px] font-semibold text-gray-500 uppercase tracking-widest mb-1.5">
              Password
            </label>
            <div className="relative">
              <input
                type={showPassword ? 'text' : 'password'}
                name="password"
                value={form.password}
                onChange={handleChange}
                placeholder="••••••••"
                required
                autoComplete="current-password"
                className="w-full h-12 pl-4 pr-12 bg-gray-50 border border-gray-200 rounded-xl text-[14px] text-gray-900 placeholder:text-gray-300 outline-none focus:ring-2 focus:ring-cyan-400 focus:border-cyan-400 transition-all"
              />
              <button
                type="button"
                onClick={() => setShowPassword(v => !v)}
                className="absolute right-3.5 top-1/2 -translate-y-1/2 w-7 h-7 flex items-center justify-center text-gray-400 hover:text-gray-600 transition-colors"
              >
                {showPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
              </button>
            </div>
          </div>

          {/* Error */}
          {error && (
            <div className="flex items-start gap-2.5 bg-red-50 border border-red-100 rounded-xl px-3.5 py-3">
              <AlertCircle className="w-4 h-4 text-red-500 flex-shrink-0 mt-0.5" />
              <p className="text-[13px] text-red-700 font-medium leading-snug">{error}</p>
            </div>
          )}

          {/* Submit */}
          <button
            type="submit"
            disabled={loading}
            className="w-full h-13 rounded-xl bg-gradient-to-r from-cyan-500 to-sky-500 text-white text-[15px] font-bold flex items-center justify-center gap-2 hover:from-cyan-600 hover:to-sky-600 active:scale-[0.98] transition-all disabled:opacity-60 disabled:cursor-not-allowed mt-2"
            style={{ height: 52 }}
          >
            {loading ? (
              <><Loader2 className="w-4.5 h-4.5 animate-spin" style={{ width: 18, height: 18 }} /> Signing in…</>
            ) : 'Log in'}
          </button>
        </form>

        {/* Footer link */}
        <p className="mt-6 text-[13px] text-center text-gray-400">
          Don't have an account?{' '}
          <Link to="/signup" className="text-cyan-600 font-bold hover:text-cyan-700 transition-colors">
            Create one
          </Link>
        </p>
      </div>
    </div>
  );
};

export default Login;
