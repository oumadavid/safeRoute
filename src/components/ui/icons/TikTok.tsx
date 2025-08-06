
import React from 'react';

const TikTok = ({ size = 24, className = '', ...props }) => {
  return (
    <svg 
      xmlns="http://www.w3.org/2000/svg" 
      width={size} 
      height={size} 
      viewBox="0 0 24 24" 
      fill="none" 
      stroke="currentColor" 
      strokeWidth="2" 
      strokeLinecap="round" 
      strokeLinejoin="round" 
      className={`lucide lucide-tiktok ${className}`}
      {...props}
    >
      <path d="M9 12a4 4 0 1 0 4 4V4a5 5 0 0 0 5 5" />
      <path d="M15 9.7V11h1.5a5 5 0 0 0 4.5-5" opacity="0.5" />
    </svg>
  );
};

export default TikTok;
