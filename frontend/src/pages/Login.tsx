import React, { useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { motion } from 'framer-motion';
import Lottie from 'lottie-react';
import { FaEye, FaEyeSlash } from 'react-icons/fa';
import loginAnimation from '../assets/signup-animation.json';
import bgImage from '../assets/login-bg.jfif';
import { useAuth } from '@/context/AuthContext';

const Login = () => {
  const navigate = useNavigate();
  const { login } = useAuth();
  const [form, setForm] = useState({ email: '', password: '' });
  const [showPassword, setShowPassword] = useState(false);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');

  const handleChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    setForm({ ...form, [e.target.name]: e.target.value });
    if (error) setError(''); // clear error on new input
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
    <div className="flex flex-col md:flex-row min-h-screen">
      {/* Left: Login Form */}
      <div className="w-full md:w-1/2 flex items-center justify-center bg-white shadow-lg z-10 p-6 sm:p-8 md:order-1">
        <div className="max-w-md w-full p-6 sm:p-8 bg-white bg-opacity-90 rounded-lg shadow-lg">
          <h2 className="text-2xl sm:text-3xl font-bold mb-4 text-blue-600 text-center md:text-left">
            Welcome Back!
          </h2>
          <p className="text-gray-500 mb-6 text-center md:text-left">
            Log in to continue navigating safely.
          </p>

          <form onSubmit={handleLogin} className="space-y-4">
            {/* Email */}
            <input
              type="email"
              name="email"
              placeholder="Email"
              value={form.email}
              onChange={handleChange}
              required
              className="w-full px-4 py-2 border border-gray-300 rounded-md focus:ring-2 focus:ring-blue-400"
            />

            {/* Password with toggle */}
            <div className="relative">
              <input
                type={showPassword ? 'text' : 'password'}
                name="password"
                placeholder="Password"
                value={form.password}
                onChange={handleChange}
                required
                className="w-full px-4 py-2 border border-gray-300 rounded-md focus:ring-2 focus:ring-blue-400"
              />
              <span
                className="absolute inset-y-0 right-3 flex items-center cursor-pointer text-gray-500"
                onClick={() => setShowPassword(!showPassword)}
              >
                {showPassword ? <FaEyeSlash /> : <FaEye />}
              </span>
            </div>

            {/* Error message */}
            {error && (
              <div className="bg-red-50 border border-red-200 text-red-700 text-sm px-4 py-3 rounded-md">
                {error}
              </div>
            )}

            {/* Login Button */}
            <button
              type="submit"
              disabled={loading}
              className="w-full bg-blue-500 hover:bg-blue-600 text-white py-2 rounded-md font-semibold transition disabled:opacity-60 disabled:cursor-not-allowed"
            >
              {loading ? 'Logging in...' : 'Login'}
            </button>
          </form>

          <p className="mt-4 text-sm text-center text-gray-500">
            Don't have an account?{' '}
            <Link to="/signup" className="text-blue-600 hover:underline">
              Sign up
            </Link>
          </p>
        </div>
      </div>

      {/* Right: Background Image with Lottie */}
      <div
        className="w-full md:flex w-1/2 relative flex-col items-center justify-center p-6 sm:p-10 bg-cover bg-center min-h-[40vh] md:min-h-screen md:order-2"
        style={{ backgroundImage: `url(${bgImage})` }}
      >
        <div className="absolute inset-0 bg-gradient-to-br from-black/70 to-indigo-800/70"></div>

        <motion.div
          initial={{ opacity: 0, y: 30 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 1 }}
          className="text-white text-center mb-6 z-10"
        >
          <h1 className="text-3xl md:text-4xl font-bold mb-2">Welcome to SafeRoute</h1>
          <p className="text-base md:text-lg max-w-md mx-auto">
            Sign in to keep your routes secure and your travel stress-free.
          </p>
        </motion.div>
        <Lottie
          animationData={loginAnimation}
          loop={true}
          className="w-48 md:w-96 h-48 sm:h-64 md:h-96 z-10"
        />
      </div>
    </div>
  );
};

export default Login;