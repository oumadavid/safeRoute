import React, { useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { Shield, Eye, EyeOff, AlertCircle, Loader2 } from 'lucide-react';
import { useAuth } from '@/context/AuthContext';

const Signup = () => {
  const navigate = useNavigate();
  const { signup } = useAuth();

  const [form, setForm] = useState({
    firstName: '', lastName: '', email: '', password: '', confirmPassword: '',
  });
  const [showPassword,        setShowPassword]        = useState(false);
  const [showConfirmPassword, setShowConfirmPassword] = useState(false);
  const [loading, setLoading] = useState(false);
  const [error,   setError]   = useState('');

  const handleChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    setForm({ ...form, [e.target.name]: e.target.value });
    if (error) setError('');
  };

  const handleSignup = async (e: React.FormEvent) => {
    e.preventDefault();
    if (form.password !== form.confirmPassword) { setError('Passwords do not match.'); return; }
    if (form.password.length < 6) { setError('Password must be at least 6 characters.'); return; }
    setLoading(true);
    setError('');
    try {
      await signup(form.email, form.password, form.firstName, form.lastName);
      navigate('/welcome');
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : 'Signup failed. Please try again.');
    } finally {
      setLoading(false);
    }
  };

  // Password strength
  const strengthScore = (() => {
    const p = form.password;
    if (!p) return 0;
    let s = 0;
    if (p.length >= 8) s++;
    if (/[A-Z]/.test(p)) s++;
    if (/[0-9]/.test(p)) s++;
    if (/[^A-Za-z0-9]/.test(p)) s++;
    return s;
  })();
  const strengthLabel = ['', 'Weak', 'Fair', 'Good', 'Strong'][strengthScore];
  const strengthColor = ['', 'bg-red-400', 'bg-amber-400', 'bg-cyan-400', 'bg-green-500'][strengthScore];
  const strengthText  = ['', 'text-red-500', 'text-amber-600', 'text-cyan-600', 'text-green-600'][strengthScore];

  return (
    <div className="min-h-screen flex flex-col bg-gray-50">

      {/* ── Hero ── */}
      <div className="flex-shrink-0 bg-gradient-to-br from-cyan-500 via-sky-500 to-cyan-600 flex flex-col items-center justify-center pt-12 pb-10 px-6 relative overflow-hidden">
        <div className="absolute -top-10 -right-10 w-44 h-44 rounded-full bg-white/10" />
        <div className="absolute -bottom-6 -left-6 w-32 h-32 rounded-full bg-white/10" />

        <div className="w-14 h-14 rounded-2xl bg-white/20 backdrop-blur-sm flex items-center justify-center mb-3 shadow-lg">
          <Shield className="w-8 h-8 text-white" />
        </div>
        <h1 className="text-[24px] font-extrabold text-white tracking-tight leading-tight text-center">
          SafeRoute
        </h1>
        <p className="text-[13px] text-white/75 mt-1 text-center">
          Your campus safety companion
        </p>
      </div>

      {/* ── Form card ── */}
      <div className="flex-1 bg-white rounded-t-3xl -mt-5 px-6 pt-7 pb-10 shadow-[0_-4px_24px_rgba(0,0,0,0.06)]">

        <h2 className="text-[22px] font-bold text-gray-900 leading-tight mb-1">
          Create account
        </h2>
        <p className="text-[13px] text-gray-400 mb-6">
          Join and navigate safely in minutes
        </p>

        <form onSubmit={handleSignup} className="space-y-4">

          {/* Name row */}
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="block text-[11px] font-semibold text-gray-500 uppercase tracking-widest mb-1.5">
                First name
              </label>
              <input
                type="text"
                name="firstName"
                value={form.firstName}
                onChange={handleChange}
                placeholder="Jane"
                required
                autoComplete="given-name"
                className="w-full h-12 px-4 bg-gray-50 border border-gray-200 rounded-xl text-[14px] text-gray-900 placeholder:text-gray-300 outline-none focus:ring-2 focus:ring-cyan-400 focus:border-cyan-400 transition-all"
              />
            </div>
            <div>
              <label className="block text-[11px] font-semibold text-gray-500 uppercase tracking-widest mb-1.5">
                Last name
              </label>
              <input
                type="text"
                name="lastName"
                value={form.lastName}
                onChange={handleChange}
                placeholder="Doe"
                required
                autoComplete="family-name"
                className="w-full h-12 px-4 bg-gray-50 border border-gray-200 rounded-xl text-[14px] text-gray-900 placeholder:text-gray-300 outline-none focus:ring-2 focus:ring-cyan-400 focus:border-cyan-400 transition-all"
              />
            </div>
          </div>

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
                autoComplete="new-password"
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

            {/* Strength bar */}
            {form.password.length > 0 && (
              <div className="mt-2 flex items-center gap-2">
                <div className="flex-1 flex gap-1">
                  {[1,2,3,4].map(i => (
                    <div
                      key={i}
                      className={`h-1 flex-1 rounded-full transition-all ${i <= strengthScore ? strengthColor : 'bg-gray-100'}`}
                    />
                  ))}
                </div>
                <span className={`text-[11px] font-bold ${strengthText}`}>{strengthLabel}</span>
              </div>
            )}
          </div>

          {/* Confirm password */}
          <div>
            <label className="block text-[11px] font-semibold text-gray-500 uppercase tracking-widest mb-1.5">
              Confirm password
            </label>
            <div className="relative">
              <input
                type={showConfirmPassword ? 'text' : 'password'}
                name="confirmPassword"
                value={form.confirmPassword}
                onChange={handleChange}
                placeholder="••••••••"
                required
                autoComplete="new-password"
                className={`w-full h-12 pl-4 pr-12 bg-gray-50 border rounded-xl text-[14px] text-gray-900 placeholder:text-gray-300 outline-none focus:ring-2 transition-all ${
                  form.confirmPassword && form.confirmPassword !== form.password
                    ? 'border-red-300 focus:ring-red-300'
                    : form.confirmPassword && form.confirmPassword === form.password
                    ? 'border-green-300 focus:ring-green-300'
                    : 'border-gray-200 focus:ring-cyan-400 focus:border-cyan-400'
                }`}
              />
              <button
                type="button"
                onClick={() => setShowConfirmPassword(v => !v)}
                className="absolute right-3.5 top-1/2 -translate-y-1/2 w-7 h-7 flex items-center justify-center text-gray-400 hover:text-gray-600 transition-colors"
              >
                {showConfirmPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
              </button>
            </div>
            {form.confirmPassword && form.confirmPassword !== form.password && (
              <p className="text-[11px] text-red-500 font-medium mt-1">Passwords don't match</p>
            )}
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
            className="w-full rounded-xl bg-gradient-to-r from-cyan-500 to-sky-500 text-white text-[15px] font-bold flex items-center justify-center gap-2 hover:from-cyan-600 hover:to-sky-600 active:scale-[0.98] transition-all disabled:opacity-60 disabled:cursor-not-allowed mt-1"
            style={{ height: 52 }}
          >
            {loading ? (
              <><Loader2 className="w-4.5 h-4.5 animate-spin" style={{ width: 18, height: 18 }} /> Creating account…</>
            ) : 'Create account'}
          </button>
        </form>

        {/* Footer link */}
        <p className="mt-6 text-[13px] text-center text-gray-400">
          Already have an account?{' '}
          <Link to="/login" className="text-cyan-600 font-bold hover:text-cyan-700 transition-colors">
            Log in
          </Link>
        </p>
      </div>
    </div>
  );
};

export default Signup;
