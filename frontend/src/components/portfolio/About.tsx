
import React from 'react';
import { GraduationCap, Award, Users, MapPin } from 'lucide-react';
import { Card, CardContent } from '@/components/ui/card';

const About = () => {
  const achievements = [
    {
      icon: GraduationCap,
      title: "Ph.D. Marine Biology",
      description: "Stanford University, 2018"
    },
    {
      icon: Award,
      title: "Research Excellence Award",
      description: "National Ocean Society, 2022"
    },
    {
      icon: Users,
      title: "50+ Research Projects",
      description: "Leading marine conservation studies"
    },
    {
      icon: MapPin,
      title: "Global Field Work",
      description: "Research across 15+ countries"
    }
  ];

  return (
    <section id="about" className="py-20 bg-white">
      <div className="container mx-auto px-4">
        <div className="text-center mb-16">
          <h2 className="text-4xl md:text-5xl font-bold text-blue-900 mb-6">About Me</h2>
          <div className="w-24 h-1 bg-teal-600 mx-auto mb-8"></div>
        </div>

        <div className="grid lg:grid-cols-2 gap-12 items-center">
          <div>
            <div className="relative mb-8">
              <img
                src="https://images.unsplash.com/photo-1500375592092-40eb2168fd21?ixlib=rb-4.0.3&auto=format&fit=crop&w=800&q=80"
                alt="Marine research"
                className="rounded-lg shadow-lg w-full h-96 object-cover"
              />
              <div className="absolute inset-0 bg-teal-600/20 rounded-lg"></div>
            </div>
          </div>

          <div className="space-y-6">
            <div className="prose prose-lg text-gray-700">
              <p className="text-lg leading-relaxed mb-6">
                With over a decade of experience in marine biology and aquatic sciences, 
                I am passionate about understanding the complex relationships within ocean 
                ecosystems and developing sustainable solutions for marine conservation.
              </p>
              
              <p className="text-lg leading-relaxed mb-6">
                My research focuses on coral reef restoration, marine biodiversity assessment, 
                and the impact of climate change on aquatic environments. I have published 
                extensively in peer-reviewed journals and collaborated with international 
                research teams across the globe.
              </p>

              <p className="text-lg leading-relaxed">
                When I'm not diving into research, you can find me literally diving—exploring 
                underwater ecosystems and documenting marine life through underwater photography.
              </p>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 mt-8">
              {achievements.map((achievement, index) => (
                <Card key={index} className="border-0 shadow-md hover:shadow-lg transition-shadow duration-300">
                  <CardContent className="p-6 text-center">
                    <achievement.icon className="h-8 w-8 text-teal-600 mx-auto mb-3" />
                    <h3 className="font-semibold text-blue-900 mb-2">{achievement.title}</h3>
                    <p className="text-sm text-gray-600">{achievement.description}</p>
                  </CardContent>
                </Card>
              ))}
            </div>
          </div>
        </div>
      </div>
    </section>
  );
};

export default About;
