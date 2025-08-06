
import React from 'react';
import { Mail, Phone, MapPin, Linkedin, Twitter, Github } from 'lucide-react';

const Footer = () => {
  const socialLinks = [
    {
      icon: Linkedin,
      href: "https://linkedin.com",
      label: "LinkedIn"
    },
    {
      icon: Twitter,
      href: "https://twitter.com",
      label: "Twitter"
    },
    {
      icon: Github,
      href: "https://github.com",
      label: "GitHub"
    }
  ];

  const contactInfo = [
    {
      icon: Mail,
      text: "marina.oceanis@university.edu",
      href: "mailto:marina.oceanis@university.edu"
    },
    {
      icon: Phone,
      text: "+1 (555) 123-4567",
      href: "tel:+15551234567"
    },
    {
      icon: MapPin,
      text: "Marine Research Institute, University Campus",
      href: "#"
    }
  ];

  return (
    <footer className="bg-blue-900 text-white py-12">
      <div className="container mx-auto px-4">
        <div className="grid md:grid-cols-3 gap-8">
          {/* About Section */}
          <div>
            <h3 className="text-xl font-semibold mb-4 text-teal-300">Dr. Marina Oceanis</h3>
            <p className="text-blue-100 leading-relaxed mb-4">
              Dedicated to understanding and protecting our ocean ecosystems through 
              innovative research and marine conservation initiatives.
            </p>
            <div className="flex space-x-4">
              {socialLinks.map((social, index) => (
                <a
                  key={index}
                  href={social.href}
                  className="text-blue-300 hover:text-teal-300 transition-colors duration-300"
                  aria-label={social.label}
                >
                  <social.icon className="h-5 w-5" />
                </a>
              ))}
            </div>
          </div>

          {/* Contact Information */}
          <div>
            <h3 className="text-xl font-semibold mb-4 text-teal-300">Contact Information</h3>
            <div className="space-y-3">
              {contactInfo.map((contact, index) => (
                <div key={index} className="flex items-center space-x-3">
                  <contact.icon className="h-4 w-4 text-teal-300 flex-shrink-0" />
                  {contact.href !== "#" ? (
                    <a
                      href={contact.href}
                      className="text-blue-100 hover:text-white transition-colors duration-300"
                    >
                      {contact.text}
                    </a>
                  ) : (
                    <span className="text-blue-100">{contact.text}</span>
                  )}
                </div>
              ))}
            </div>
          </div>

          {/* Quick Links */}
          <div>
            <h3 className="text-xl font-semibold mb-4 text-teal-300">Quick Links</h3>
            <div className="space-y-2">
              {['About Me', 'Research', 'Publications', 'Gallery', 'Contact'].map((link, index) => (
                <a
                  key={index}
                  href={`#${link.toLowerCase().replace(' ', '')}`}
                  className="block text-blue-100 hover:text-white transition-colors duration-300"
                >
                  {link}
                </a>
              ))}
            </div>
          </div>
        </div>

        {/* Copyright */}
        <div className="border-t border-blue-800 mt-8 pt-8 text-center">
          <p className="text-blue-200">
            © {new Date().getFullYear()} Dr. Marina Oceanis. All rights reserved.
          </p>
        </div>
      </div>
    </footer>
  );
};

export default Footer;
