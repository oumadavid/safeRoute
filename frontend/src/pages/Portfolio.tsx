
import React from 'react';
import Header from '@/components/portfolio/Header';
import Hero from '@/components/portfolio/Hero';
import About from '@/components/portfolio/About';
import Research from '@/components/portfolio/Research';
import Publications from '@/components/portfolio/Publications';
import Gallery from '@/components/portfolio/Gallery';
import Contact from '@/components/portfolio/Contact';
import Footer from '@/components/portfolio/Footer';

const Portfolio = () => {
  return (
    <div className="min-h-screen bg-gradient-to-br from-blue-50 via-teal-50 to-blue-100">
      <Header />
      <Hero />
      <About />
      <Research />
      <Publications />
      <Gallery />
      <Contact />
      <Footer />
    </div>
  );
};

export default Portfolio;
