
import { useEffect, useState, useRef } from 'react';

export const useInView = (options = {}) => {
  const [isInView, setIsInView] = useState(false);
  const ref = useRef<HTMLElement | null>(null);

  useEffect(() => {
    if (!ref.current) return;

    const observer = new IntersectionObserver(([entry]) => {
      setIsInView(entry.isIntersecting);
    }, options);

    observer.observe(ref.current);

    return () => {
      if (ref.current) {
        observer.unobserve(ref.current);
      }
    };
  }, [options]);

  return [ref, isInView];
};

export const useImageLoader = () => {
  const [loaded, setLoaded] = useState(false);
  
  const onLoad = () => {
    setLoaded(true);
  };
  
  return { loaded, onLoad, className: `image-fade-in ${loaded ? 'image-loaded' : ''}` };
};

export const usePrefersReducedMotion = () => {
  const [prefersReducedMotion, setPrefersReducedMotion] = useState(false);
  
  useEffect(() => {
    const mediaQuery = window.matchMedia('(prefers-reduced-motion: reduce)');
    setPrefersReducedMotion(mediaQuery.matches);
    
    const onChange = () => {
      setPrefersReducedMotion(mediaQuery.matches);
    };
    
    mediaQuery.addEventListener('change', onChange);
    
    return () => {
      mediaQuery.removeEventListener('change', onChange);
    };
  }, []);
  
  return prefersReducedMotion;
};

export const ANIMATION_CLASSES = {
  fadeIn: 'animate-fade-in',
  fadeOut: 'animate-fade-out',
  slideUp: 'animate-slide-up',
  slideDown: 'animate-slide-down',
  slideInRight: 'animate-slide-in-right',
  slideOutRight: 'animate-slide-out-right',
  scaleIn: 'animate-scale-in',
  float: 'animate-float',
  pulseSubtle: 'animate-pulse-subtle',
};

export const TRANSITION_CLASSES = {
  fast: 'transition duration-200 ease-soft',
  medium: 'transition duration-300 ease-soft',
  slow: 'transition duration-500 ease-soft',
  bounce: 'transition duration-300 ease-bounce',
};

export const HOVER_CLASSES = {
  liftSubtle: 'hover:-translate-y-1 transition duration-300 ease-soft',
  liftMedium: 'hover:-translate-y-2 transition duration-300 ease-soft',
  grow: 'hover:scale-105 transition duration-300 ease-soft',
  shadowGrow: 'hover:shadow-hover transition duration-300 ease-soft',
  highlight: 'hover:brightness-105 transition duration-300 ease-soft',
};
