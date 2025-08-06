import React, { useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { motion } from 'framer-motion';
import Lottie from 'lottie-react';
import { FaEye, FaEyeSlash } from 'react-icons/fa';
import axios from 'axios';
import signupAnimation from '../assets/signup-animation.json';
import bgImage from '../assets/login-bg.jfif';

const Signup = () => {
  const navigate = useNavigate();
  const [form, setForm] = useState({ name: '', email: '', password: '', confirmPassword: '' });
  const [showPassword, setShowPassword] = useState(false);
  const [showConfirmPassword, setShowConfirmPassword] = useState(false);

  const handleChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    setForm({ ...form, [e.target.name]: e.target.value });
  };

  const handleSignup = async (e: React.FormEvent) => {
    e.preventDefault();
    if (form.password !== form.confirmPassword) {
      alert('Passwords do not match!');
      return;
    }
    try {
      const res = await axios.post('http://localhost:5000/api/signup', {
        name: form.name,
        email: form.email,
        password: form.password,
      });
      if (res.status === 201) {
        alert('Signup successful! Please log in.');
        navigate('/login');
      }
    } catch (err: unknown) {
      if (axios.isAxiosError(err)) {
        alert(err.response?.data?.message || 'Signup failed.');
      } else {
        alert('Signup failed.');
      }
    }
  };

  return (
    <div className="flex flex-col md:flex-row h-screen">
      {/* Left: Signup Form */}
      <div className="w-full md:w-1/2 flex items-center justify-center bg-white shadow-lg z-10 p-6 sm:p-8">
        <div className="max-w-md w-full">
          <h2 className="text-2xl sm:text-3xl font-bold mb-4 text-blue-600 text-center md:text-left">
            Create Your Account
          </h2>
          <p className="text-gray-500 mb-6 text-center md:text-left">
            Join SafeRoute and navigate your world safely.
          </p>
          <form onSubmit={handleSignup} className="space-y-4">
            {/* Name */}
            <input
              type="text"
              name="name"
              placeholder="Full Name"
              value={form.name}
              onChange={handleChange}
              required
              className="w-full px-4 py-2 border border-gray-300 rounded-md focus:ring-2 focus:ring-blue-400"
            />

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

            {/* Password */}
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

            {/* Confirm Password */}
            <div className="relative">
              <input
                type={showConfirmPassword ? 'text' : 'password'}
                name="confirmPassword"
                placeholder="Confirm Password"
                value={form.confirmPassword}
                onChange={handleChange}
                required
                className="w-full px-4 py-2 border border-gray-300 rounded-md focus:ring-2 focus:ring-blue-400"
              />
              <span
                className="absolute inset-y-0 right-3 flex items-center cursor-pointer text-gray-500"
                onClick={() => setShowConfirmPassword(!showConfirmPassword)}
              >
                {showConfirmPassword ? <FaEyeSlash /> : <FaEye />}
              </span>
            </div>

            {/* Submit Button */}
            <button
              type="submit"
              className="w-full bg-blue-500 hover:bg-blue-600 text-white py-2 rounded-md font-semibold transition"
            >
              Sign Up
            </button>
          </form>
          <p className="mt-4 text-sm text-center text-gray-500">
            Already have an account?{' '}
            <Link to="/login" className="text-blue-600 hover:underline">
              Login
            </Link>
          </p>
        </div>
      </div>

      {/* Right: Background Image with Overlay and Lottie */}
      <div
        className="hidden md:flex w-1/2 relative items-center justify-center p-10 bg-cover bg-center"
        style={{ backgroundImage: `url(${bgImage})` }}
      >
        {/* Overlay */}
        <div className="absolute inset-0 bg-gradient-to-br from-blue-700/70 to-indigo-800/70"></div>
        <motion.div
          initial={{ opacity: 0, y: 30 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 1 }}
          className="text-white text-center mb-6 relative z-10"
        >
          <h1 className="text-3xl font-bold mb-2">Your Journey to Safer Routes</h1>
          <p className="text-lg max-w-md mx-auto">
            Sign up and access route safety alerts and secure navigation.
          </p>
        </motion.div>
        <Lottie animationData={signupAnimation} loop={true} className="w-80 h-80 relative z-10" />
      </div>
    </div>
  );
};

export default Signup;
