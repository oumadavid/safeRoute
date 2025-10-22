
import React from 'react';
import { Download, Fish, User } from 'lucide-react';
import { Button } from '@/components/ui/button';

const Hero = () => {
  return (
    <section id="home" className="min-h-screen relative flex items-center justify-center">
      {/* Background Image */}
      <div 
        className="absolute inset-0 bg-cover bg-center bg-no-repeat"
        style={{
          backgroundImage: 'url("https://images.unsplash.com/photo-1518877593221-1f28583780b4?ixlib=rb-4.0.3&auto=format&fit=crop&w=2000&q=80")',
        }}
      >
        <div className="absolute inset-0 bg-blue-900/60"></div>
      </div>

      {/* Content */}
      <div className="relative z-10 text-center text-white px-4 max-w-4xl mx-auto">
        {/* Personal Photo Section */}
        <div className="flex justify-center mb-8 animate-fade-in">
          <div className="relative">
            <div className="w-32 h-32 md:w-40 md:h-40 rounded-full border-4 border-teal-300/50 overflow-hidden bg-teal-100/20 backdrop-blur-sm">
              {/* Placeholder for personal photo */}
              <img
                src="https://images.unsplash.com/photo-1500375592092-40eb2168fd21?ixlib=rb-4.0.3&auto=format&fit=crop&w=400&q=80"
                alt="Dr. Marina Oceanis"
                className="w-full h-full object-cover"
              />
              {/* Fallback icon if image fails to load */}
              <div className="absolute inset-0 flex items-center justify-center bg-teal-600/20 opacity-0 hover:opacity-100 transition-opacity">
                <User className="h-16 w-16 text-teal-300" />
              </div>
            </div>
            {/* Floating fish icon */}
            <div className="absolute -bottom-2 -right-2 bg-teal-600 rounded-full p-2">
              <Fish className="h-6 w-6 text-white animate-float" />
            </div>
          </div>
        </div>
        
        <h1 className="text-5xl md:text-7xl font-bold mb-6 animate-fade-in">
          Dr. Marina Oceanis
        </h1>
        
        <h2 className="text-2xl md:text-3xl text-teal-300 mb-8 animate-fade-in" style={{ animationDelay: '0.2s' }}>
          Aquatic Science Officer
        </h2>
        
        <p className="text-lg md:text-xl mb-12 leading-relaxed max-w-2xl mx-auto animate-fade-in" style={{ animationDelay: '0.4s' }}>
          Dedicated to understanding and protecting our ocean ecosystems through 
          innovative research and marine conservation initiatives. Exploring the depths 
          of marine biodiversity and sustainable aquatic practices.
        </p>
        
        <div className="flex flex-col sm:flex-row gap-4 justify-center animate-fade-in" style={{ animationDelay: '0.6s' }}>
          <Button size="lg" className="bg-teal-600 hover:bg-teal-700 text-white">
            <Download className="mr-2 h-5 w-5" />
            Download Resume
          </Button>
          <Button size="lg" variant="outline" className="border-white text-white hover:bg-white hover:text-blue-900">
            View Research
          </Button>
        </div>
      </div>

      {/* Scroll Indicator */}
      <div className="absolute bottom-8 left-1/2 transform -translate-x-1/2 text-white animate-bounce">
        <div className="w-6 h-10 border-2 border-white rounded-full flex justify-center">
          <div className="w-1 h-3 bg-white rounded-full mt-2 animate-pulse"></div>
        </div>
      </div>
    </section>
  );
};

export default Hero;
