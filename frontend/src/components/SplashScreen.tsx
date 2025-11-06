import React, { useEffect, useState } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import { Shield, MapPin, Bell, Users } from 'lucide-react';

interface SplashScreenProps {
  onComplete: () => void;
}

const SplashScreen: React.FC<SplashScreenProps> = ({ onComplete }) => {
  const [step, setStep] = useState(0);

  useEffect(() => {
    const timers = [
      setTimeout(() => setStep(1), 500),
      setTimeout(() => setStep(2), 1200),
      setTimeout(() => setStep(3), 1900),
      setTimeout(() => setStep(4), 2600),
      setTimeout(() => onComplete(), 3400),
    ];

    return () => timers.forEach(clearTimeout);
  }, [onComplete]);

  const icons = [
    { Icon: Shield, color: 'text-blue-500', label: 'Safety First' },
    { Icon: MapPin, color: 'text-green-500', label: 'Smart Routes' },
    { Icon: Bell, color: 'text-yellow-500', label: 'Real-time Alerts' },
    { Icon: Users, color: 'text-purple-500', label: 'Community' },
  ];

  return (
    <AnimatePresence>
      <motion.div
        initial={{ opacity: 1 }}
        exit={{ opacity: 0 }}
        transition={{ duration: 0.5 }}
        className="fixed inset-0 z-[9999] flex items-center justify-center bg-gradient-to-br from-blue-600 via-blue-500 to-indigo-600 overflow-hidden"
      >
        {/* Animated background particles */}
        <div className="absolute inset-0 overflow-hidden">
          {[...Array(20)].map((_, i) => (
            <motion.div
              key={i}
              className="absolute w-2 h-2 bg-white rounded-full opacity-20"
              initial={{
                x: Math.random() * window.innerWidth,
                y: Math.random() * window.innerHeight,
              }}
              animate={{
                x: Math.random() * window.innerWidth,
                y: Math.random() * window.innerHeight,
                scale: [1, 1.5, 1],
              }}
              transition={{
                duration: Math.random() * 10 + 10,
                repeat: Infinity,
                ease: 'linear',
              }}
            />
          ))}
        </div>

        {/* Main content */}
        <div className="relative z-10 flex flex-col items-center">
          {/* Logo with pulse animation */}
          <motion.div
            initial={{ scale: 0, rotate: -180 }}
            animate={{ scale: 1, rotate: 0 }}
            transition={{
              type: 'spring',
              stiffness: 260,
              damping: 20,
              duration: 0.8,
            }}
            className="relative mb-8"
          >
            <motion.div
              animate={{
                boxShadow: [
                  '0 0 0 0 rgba(255, 255, 255, 0.7)',
                  '0 0 0 30px rgba(255, 255, 255, 0)',
                ],
              }}
              transition={{
                duration: 2,
                repeat: Infinity,
              }}
              className="absolute inset-0 rounded-full"
            />
            <div className="relative bg-white p-6 rounded-full shadow-2xl">
              <Shield className="w-16 h-16 text-blue-600" strokeWidth={2.5} />
            </div>
          </motion.div>

          {/* App name with stagger effect */}
          <motion.div
            initial={{ opacity: 0, y: 20 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ delay: 0.3, duration: 0.6 }}
            className="text-center mb-12"
          >
            <h1 className="text-5xl font-bold text-white mb-2 tracking-tight">
              {['S', 'a', 'f', 'e', 'R', 'o', 'u', 't', 'e'].map((letter, i) => (
                <motion.span
                  key={i}
                  initial={{ opacity: 0, y: 50 }}
                  animate={{ opacity: 1, y: 0 }}
                  transition={{
                    delay: 0.5 + i * 0.05,
                    duration: 0.3,
                  }}
                  className="inline-block"
                >
                  {letter}
                </motion.span>
              ))}
            </h1>
            <motion.p
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              transition={{ delay: 1, duration: 0.6 }}
              className="text-blue-100 text-lg"
            >
              Your Campus Safety Companion
            </motion.p>
          </motion.div>

          {/* Feature icons with cascade animation */}
          <div className="flex gap-6 mb-8">
            {icons.map(({ Icon, color, label }, index) => (
              <motion.div
                key={label}
                initial={{ opacity: 0, scale: 0, y: 20 }}
                animate={{
                  opacity: step > index ? 1 : 0.3,
                  scale: step > index ? 1 : 0.8,
                  y: 0,
                }}
                transition={{
                  delay: 1.2 + index * 0.15,
                  duration: 0.4,
                  type: 'spring',
                  stiffness: 200,
                }}
                className="relative"
              >
                <motion.div
                  animate={
                    step > index
                      ? {
                          scale: [1, 1.2, 1],
                          rotate: [0, 10, -10, 0],
                        }
                      : {}
                  }
                  transition={{
                    duration: 0.5,
                    delay: 1.2 + index * 0.15,
                  }}
                  className="bg-white/20 backdrop-blur-sm p-4 rounded-2xl border border-white/30"
                >
                  <Icon className={`w-8 h-8 ${color}`} />
                </motion.div>
                <motion.div
                  initial={{ opacity: 0 }}
                  animate={{ opacity: step > index ? 1 : 0 }}
                  transition={{ delay: 1.4 + index * 0.15 }}
                  className="absolute -bottom-8 left-1/2 transform -translate-x-1/2 whitespace-nowrap"
                >
                  <span className="text-xs text-white font-medium">{label}</span>
                </motion.div>
              </motion.div>
            ))}
          </div>

          {/* Loading bar */}
          <motion.div
            initial={{ opacity: 0, y: 20 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ delay: 2, duration: 0.5 }}
            className="w-64 mt-12"
          >
            <div className="h-1 bg-white/30 rounded-full overflow-hidden backdrop-blur-sm">
              <motion.div
                initial={{ width: '0%' }}
                animate={{ width: '100%' }}
                transition={{
                  delay: 2,
                  duration: 1.4,
                  ease: 'easeInOut',
                }}
                className="h-full bg-gradient-to-r from-white to-blue-200 rounded-full shadow-lg"
              />
            </div>
            <motion.p
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              transition={{ delay: 2.2 }}
              className="text-center text-white/80 text-sm mt-3"
            >
              Initializing your safe journey...
            </motion.p>
          </motion.div>
        </div>

        {/* Gradient orbs for depth */}
        <motion.div
          animate={{
            scale: [1, 1.2, 1],
            opacity: [0.3, 0.5, 0.3],
          }}
          transition={{
            duration: 4,
            repeat: Infinity,
            ease: 'easeInOut',
          }}
          className="absolute top-1/4 right-1/4 w-96 h-96 bg-blue-400 rounded-full filter blur-3xl opacity-30"
        />
        <motion.div
          animate={{
            scale: [1, 1.3, 1],
            opacity: [0.2, 0.4, 0.2],
          }}
          transition={{
            duration: 5,
            repeat: Infinity,
            ease: 'easeInOut',
            delay: 1,
          }}
          className="absolute bottom-1/4 left-1/4 w-96 h-96 bg-indigo-400 rounded-full filter blur-3xl opacity-20"
        />
      </motion.div>
    </AnimatePresence>
  );
};

export default SplashScreen;