import React, { useState } from 'react';
import { Link, useParams, useNavigate } from 'react-router-dom';
import { Shield, Eye, EyeOff, CheckCircle2, Loader2 } from 'lucide-react';
import api from '@/lib/api';

const ResetPasswordPage: React.FC = () => {
  const { token }     = useParams<{ token: string }>();
  const navigate      = useNavigate();
  const [password, setPassword]         = useState('');
  const [showPass, setShowPass]         = useState(false);
  const [loading, setLoading]           = useState(false);
  const [done, setDone]                 = useState(false);
  const [error, setError]               = useState('');

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!token) return;
    setLoading(true);
    setError('');
    try {
      await api.post(`/auth/reset-password/${token}`, { password });
      setDone(true);
      setTimeout(() => navigate('/login'), 3000);
    } catch (err: unknown) {
      const msg = (err as { response?: { data?: { message?: string } } })?.response?.data?.message;
      setError(msg || 'Something went wrong. Please try again.');
    } finally {
      setLoading(false);
    }
  };

  // Strength hints
  const checks = [
    { label: '12+ characters', ok: password.length >= 12 },
    { label: 'Uppercase letter', ok: /[A-Z]/.test(password) },
    { label: 'Number', ok: /[0-9]/.test(password) },
    { label: 'Special character', ok: /[^A-Za-z0-9]/.test(password) },
  ];

  return (
    <div className="min-h-screen bg-gray-50 flex flex-col items-center justify-center px-6">
      <div className="w-full max-w-sm">

        {/* Brand */}
        <div className="flex items-center justify-center gap-2 mb-8">
          <div className="w-9 h-9 rounded-xl bg-cyan-500 flex items-center justify-center">
            <Shield className="w-5 h-5 text-white" />
          </div>
          <span className="text-[15px] font-bold text-gray-800 tracking-tight">SafeRoute</span>
        </div>

        <div className="bg-white rounded-3xl shadow-sm border border-gray-100 p-6">
          {!done ? (
            <>
              <h1 className="text-[22px] font-extrabold text-gray-900 mb-1">Set a new password</h1>
              <p className="text-[14px] text-gray-400 mb-5">Choose something strong that you haven't used before.</p>

              <form onSubmit={handleSubmit} className="space-y-3">
                <div className="relative">
                  <input
                    type={showPass ? 'text' : 'password'}
                    placeholder="New password"
                    value={password}
                    onChange={e => setPassword(e.target.value)}
                    required
                    className="w-full px-4 py-3 pr-11 rounded-2xl border border-gray-200 bg-gray-50 text-[14px] text-gray-900 placeholder-gray-400 focus:outline-none focus:ring-2 focus:ring-cyan-400 focus:bg-white transition"
                  />
                  <button
                    type="button"
                    onClick={() => setShowPass(v => !v)}
                    className="absolute right-3 top-1/2 -translate-y-1/2 text-gray-400 hover:text-gray-600"
                  >
                    {showPass ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                  </button>
                </div>

                {/* Strength indicators */}
                {password.length > 0 && (
                  <div className="grid grid-cols-2 gap-1.5">
                    {checks.map(c => (
                      <div key={c.label} className={`flex items-center gap-1.5 text-[11px] font-semibold ${c.ok ? 'text-green-600' : 'text-gray-400'}`}>
                        <div className={`w-3 h-3 rounded-full flex-shrink-0 ${c.ok ? 'bg-green-500' : 'bg-gray-200'}`} />
                        {c.label}
                      </div>
                    ))}
                  </div>
                )}

                {error && (
                  <p className="text-[13px] text-red-600 bg-red-50 border border-red-200 rounded-xl px-3 py-2">{error}</p>
                )}

                <button
                  type="submit"
                  disabled={loading}
                  className="w-full h-12 rounded-2xl bg-gradient-to-r from-cyan-500 to-sky-500 hover:from-cyan-600 hover:to-sky-600 text-white font-bold text-[14px] flex items-center justify-center gap-2 disabled:opacity-60 disabled:cursor-not-allowed transition-all active:scale-[0.98]"
                >
                  {loading ? <Loader2 className="w-4 h-4 animate-spin" /> : 'Reset password'}
                </button>
              </form>
            </>
          ) : (
            <>
              <div className="w-12 h-12 rounded-2xl bg-green-100 flex items-center justify-center mb-4">
                <CheckCircle2 className="w-6 h-6 text-green-500" />
              </div>
              <h1 className="text-[22px] font-extrabold text-gray-900 mb-1">Password updated!</h1>
              <p className="text-[14px] text-gray-400">Redirecting you to login…</p>
            </>
          )}
        </div>

        <Link
          to="/login"
          className="flex items-center justify-center mt-5 text-[13px] font-semibold text-gray-400 hover:text-gray-600 transition-colors"
        >
          Back to login
        </Link>
      </div>
    </div>
  );
};

export default ResetPasswordPage;
