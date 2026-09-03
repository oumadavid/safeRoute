import React, { useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { Shield, Mail, Loader2, CheckCircle2 } from 'lucide-react';
import api from '@/lib/api';

const CheckEmailPage: React.FC = () => {
  const [searchParams] = useSearchParams();
  const email = searchParams.get('email') || '';
  const [resendLoading, setResendLoading] = useState(false);
  const [resendSent, setResendSent] = useState(false);
  const [resendError, setResendError] = useState('');

  const handleResend = async () => {
    if (!email || resendLoading) return;
    setResendLoading(true);
    setResendError('');
    try {
      await api.post('/auth/resend-verification', { email });
      setResendSent(true);
    } catch {
      setResendError('Could not resend the email. Please try again in a moment.');
    } finally {
      setResendLoading(false);
    }
  };

  return (
    <div className="min-h-screen bg-gray-50 flex flex-col items-center justify-center px-6">
      <div className="w-full max-w-sm bg-white rounded-3xl shadow-sm border border-gray-100 p-8 text-center">
        <div className="flex items-center justify-center gap-2 mb-8">
          <div className="w-9 h-9 rounded-xl bg-cyan-500 flex items-center justify-center">
            <Shield className="w-5 h-5 text-white" />
          </div>
          <span className="text-[15px] font-bold text-gray-800 tracking-tight">SafeRoute</span>
        </div>

        <div className="w-16 h-16 rounded-2xl bg-cyan-100 flex items-center justify-center mx-auto mb-4">
          <Mail className="w-8 h-8 text-cyan-600" />
        </div>

        <h1 className="text-[20px] font-bold text-gray-900 mb-2">Check your email</h1>
        <p className="text-[14px] text-gray-400 mb-2">
          We sent a verification link{email ? ' to' : '.'}
        </p>
        {email && (
          <p className="text-[14px] font-semibold text-gray-800 mb-4 break-all">{email}</p>
        )}
        <p className="text-[13px] text-gray-400 mb-6">
          Verify your address before signing in. The link expires in 24 hours.
        </p>

        {resendSent ? (
          <div className="flex items-center justify-center gap-2 text-[13px] text-green-600 bg-green-50 border border-green-200 rounded-xl px-3 py-2 mb-4">
            <CheckCircle2 className="w-4 h-4 flex-shrink-0" />
            New link sent — check your inbox.
          </div>
        ) : (
          <button
            type="button"
            onClick={handleResend}
            disabled={!email || resendLoading}
            className="w-full h-12 rounded-2xl border border-gray-200 text-[14px] font-semibold text-gray-700 hover:bg-gray-50 flex items-center justify-center gap-2 disabled:opacity-60 disabled:cursor-not-allowed mb-4"
          >
            {resendLoading && <Loader2 className="w-4 h-4 animate-spin" />}
            Resend verification email
          </button>
        )}

        {resendError && (
          <p className="text-[13px] text-red-600 bg-red-50 border border-red-200 rounded-xl px-3 py-2 mb-4">
            {resendError}
          </p>
        )}

        <Link
          to="/login"
          className="block w-full h-12 rounded-2xl bg-gradient-to-r from-cyan-500 to-sky-500 text-white font-bold text-[14px] flex items-center justify-center"
        >
          Back to login
        </Link>
      </div>
    </div>
  );
};

export default CheckEmailPage;
