
import React from 'react';
import { BookOpen, ExternalLink, Calendar } from 'lucide-react';
import { Card, CardContent } from '@/components/ui/card';

const Publications = () => {
  const publications = [
    {
      title: "Coral Bleaching Resilience in Caribbean Reefs: A Comprehensive Analysis",
      journal: "Marine Biology Journal",
      year: "2023",
      authors: "M. Oceanis, J. Smith, R. Johnson",
      abstract: "This study examines the factors contributing to coral resilience during bleaching events...",
      link: "#"
    },
    {
      title: "Microplastic Distribution Patterns in Deep Ocean Currents",
      journal: "Ocean Sciences Review",
      year: "2023",
      authors: "M. Oceanis, K. Anderson, L. White",
      abstract: "Analysis of microplastic concentrations and distribution patterns across major ocean currents...",
      link: "#"
    },
    {
      title: "Sustainable Aquaculture Practices: Economic and Environmental Benefits",
      journal: "Aquaculture International",
      year: "2022",
      authors: "M. Oceanis, P. Davis, S. Brown",
      abstract: "Evaluation of sustainable fish farming methods and their long-term viability...",
      link: "#"
    },
    {
      title: "Climate Change Impacts on Marine Biodiversity Hotspots",
      journal: "Nature Marine Sciences",
      year: "2022",
      authors: "M. Oceanis, T. Wilson, M. Garcia",
      abstract: "Comprehensive assessment of climate change effects on critical marine ecosystems...",
      link: "#"
    }
  ];

  return (
    <section id="publications" className="py-20 bg-white">
      <div className="container mx-auto px-4">
        <div className="text-center mb-16">
          <h2 className="text-4xl md:text-5xl font-bold text-blue-900 mb-6">Publications</h2>
          <div className="w-24 h-1 bg-teal-600 mx-auto mb-8"></div>
          <p className="text-lg text-gray-700 max-w-2xl mx-auto">
            Peer-reviewed research contributing to the advancement of marine science and conservation
          </p>
        </div>

        <div className="space-y-6">
          {publications.map((pub, index) => (
            <Card key={index} className="border-l-4 border-l-teal-600 shadow-md hover:shadow-lg transition-shadow duration-300">
              <CardContent className="p-6">
                <div className="flex flex-col lg:flex-row lg:items-start lg:justify-between">
                  <div className="flex-1">
                    <div className="flex items-start space-x-3 mb-4">
                      <BookOpen className="h-6 w-6 text-teal-600 mt-1 flex-shrink-0" />
                      <div>
                        <h3 className="text-xl font-semibold text-blue-900 mb-2 leading-tight">
                          {pub.title}
                        </h3>
                        <div className="flex flex-wrap items-center gap-4 text-sm text-gray-600 mb-3">
                          <span className="font-medium">{pub.journal}</span>
                          <div className="flex items-center">
                            <Calendar className="h-4 w-4 mr-1" />
                            {pub.year}
                          </div>
                        </div>
                        <p className="text-sm text-gray-500 mb-3">
                          <strong>Authors:</strong> {pub.authors}
                        </p>
                        <p className="text-gray-700 leading-relaxed">
                          {pub.abstract}
                        </p>
                      </div>
                    </div>
                  </div>
                  <div className="lg:ml-6 mt-4 lg:mt-0">
                    <a
                      href={pub.link}
                      className="inline-flex items-center px-4 py-2 bg-teal-600 text-white rounded-lg hover:bg-teal-700 transition-colors duration-300"
                    >
                      <ExternalLink className="h-4 w-4 mr-2" />
                      View Paper
                    </a>
                  </div>
                </div>
              </CardContent>
            </Card>
          ))}
        </div>
      </div>
    </section>
  );
};

export default Publications;
