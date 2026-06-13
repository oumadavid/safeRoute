import React, { useEffect, useState } from 'react';
import { useParams, Link } from 'react-router-dom';
import { Shield, CheckCircle2, XCircle, Loader2 } from 'lucide-react';
import api from '@/lib/api';
import { useAuth } from '@/context/AuthContext';

const VerifyEmailPage: React.FC = () => {
  const { token } = useParams<{ token: string }>();
  const { refreshUser, isAuthenticated } = useAuth();
  const [status, setStatus] = useState<'loading' | 'success' | 'error'>('loading');
  const [message, setMessage] = useState('');

  useEffect(() => {
    if (!token) {
      setStatus('error');
      setMessage('Invalid verification link.');
      return;
    }

    api.get(`/auth/verify-email/${token}`)
      .then(res => {
        setStatus('success');
        setMessage(res.data.message || 'Email verified successfully.');
        if (isAuthenticated) refreshUser().catch(() => {});
      })
      .catch(err => {
        setStatus('error');
        setMessage(err.response?.data?.message || 'Verification failed. The link may have expired.');
      });
  }, [token]);

  return (
    <div className="min-h-screen bg-gray-50 flex flex-col items-center justify-center px-6">
      <div className="w-full max-w-sm bg-white rounded-3xl shadow-sm border border-gray-100 p-8 text-center">

        {/* Brand */}
        <div className="flex items-center justify-center gap-2 mb-8">
          <div className="w-9 h-9 rounded-xl bg-cyan-500 flex items-center justify-center">
            <Shield className="w-5 h-5 text-white" />
          </div>
          <span className="text-[15px] font-bold text-gray-800 tracking-tight">SafeRoute</span>
        </div>

        {status === 'loading' && (
          <>
            <Loader2 className="w-12 h-12 text-cyan-500 animate-spin mx-auto mb-4" />
            <h1 className="text-[20px] font-bold text-gray-900 mb-2">Verifying your email…</h1>
            <p className="text-[14px] text-gray-400">Just a moment.</p>
          </>
        )}

        {status === 'success' && (
          <>
            <div className="w-16 h-16 rounded-2xl bg-green-100 flex items-center justify-center mx-auto mb-4">
              <CheckCircle2 className="w-8 h-8 text-green-500" />
            </div>
            <h1 className="text-[20px] font-bold text-gray-900 mb-2">Email verified!</h1>
            <p className="text-[14px] text-gray-400 mb-6">{message}</p>
            <Link
              to={isAuthenticated ? '/dashboard' : '/login'}
              className="block w-full h-12 rounded-2xl bg-gradient-to-r from-cyan-500 to-sky-500 text-white font-bold text-[14px] flex items-center justify-center"
            >
              {isAuthenticated ? 'Go to Dashboard' : 'Log in'}
            </Link>
          </>
        )}

        {status === 'error' && (
          <>
            <div className="w-16 h-16 rounded-2xl bg-red-100 flex items-center justify-center mx-auto mb-4">
              <XCircle className="w-8 h-8 text-red-500" />
            </div>
            <h1 className="text-[20px] font-bold text-gray-900 mb-2">Link invalid or expired</h1>
            <p className="text-[14px] text-gray-400 mb-6">{message}</p>
            <Link
              to="/login"
              className="block w-full h-12 rounded-2xl bg-gradient-to-r from-cyan-500 to-sky-500 text-white font-bold text-[14px] flex items-center justify-center"
            >
              Go to Login
            </Link>
          </>
        )}
      </div>
    </div>
  );
};

export default VerifyEmailPage;
