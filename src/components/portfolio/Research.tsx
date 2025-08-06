
import React from 'react';
import { Microscope, Waves, Leaf, Globe } from 'lucide-react';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';

const Research = () => {
  const projects = [
    {
      icon: Waves,
      title: "Coral Reef Restoration",
      description: "Developing innovative techniques for coral transplantation and reef ecosystem recovery in the Caribbean.",
      status: "Ongoing",
      year: "2022-2024"
    },
    {
      icon: Microscope,
      title: "Microplastic Impact Study",
      description: "Investigating the effects of microplastics on marine food chains and developing filtration solutions.",
      status: "Published",
      year: "2023"
    },
    {
      icon: Leaf,
      title: "Sustainable Aquaculture",
      description: "Research on environmentally friendly fish farming practices and their economic viability.",
      status: "In Review",
      year: "2023"
    },
    {
      icon: Globe,
      title: "Climate Change Adaptation",
      description: "Studying marine species adaptation to changing ocean temperatures and pH levels.",
      status: "Ongoing",
      year: "2021-2024"
    }
  ];

  const getStatusColor = (status: string) => {
    switch (status) {
      case 'Ongoing': return 'bg-blue-100 text-blue-800';
      case 'Published': return 'bg-green-100 text-green-800';
      case 'In Review': return 'bg-yellow-100 text-yellow-800';
      default: return 'bg-gray-100 text-gray-800';
    }
  };

  return (
    <section id="research" className="py-20 bg-gradient-to-br from-blue-50 to-teal-50">
      <div className="container mx-auto px-4">
        <div className="text-center mb-16">
          <h2 className="text-4xl md:text-5xl font-bold text-blue-900 mb-6">Research Projects</h2>
          <div className="w-24 h-1 bg-teal-600 mx-auto mb-8"></div>
          <p className="text-lg text-gray-700 max-w-2xl mx-auto">
            Exploring the frontiers of marine science through innovative research and collaborative studies
          </p>
        </div>

        <div className="grid md:grid-cols-2 gap-8">
          {projects.map((project, index) => (
            <Card key={index} className="border-0 shadow-lg hover:shadow-xl transition-all duration-300 hover:-translate-y-1">
              <CardHeader className="pb-4">
                <div className="flex items-center justify-between mb-4">
                  <div className="flex items-center space-x-3">
                    <div className="p-3 bg-teal-100 rounded-full">
                      <project.icon className="h-6 w-6 text-teal-600" />
                    </div>
                    <div>
                      <CardTitle className="text-xl text-blue-900">{project.title}</CardTitle>
                      <p className="text-sm text-gray-500">{project.year}</p>
                    </div>
                  </div>
                  <span className={`px-3 py-1 rounded-full text-xs font-medium ${getStatusColor(project.status)}`}>
                    {project.status}
                  </span>
                </div>
              </CardHeader>
              <CardContent>
                <p className="text-gray-700 leading-relaxed">{project.description}</p>
              </CardContent>
            </Card>
          ))}
        </div>
      </div>
    </section>
  );
};

export default Research;
