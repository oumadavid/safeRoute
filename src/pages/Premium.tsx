
import React from 'react';
import { Link } from 'react-router-dom';
import { ArrowLeft, Crown, Check, Shield, MapPin, Users, Zap } from 'lucide-react';
import { Button } from '@/components/ui/button';

const Premium = () => {
  const features = [
    { icon: Shield, title: 'Enhanced Safety Data', description: 'Access to comprehensive crime statistics and real-time safety scores' },
    { icon: MapPin, title: 'Advanced Route Planning', description: 'AI-powered route optimization with historical safety data' },
    { icon: Users, title: 'Group Safety Features', description: 'Coordinate with friends and create group safety networks' },
    { icon: Zap, title: 'Priority Support', description: 'Faster emergency response and dedicated customer support' }
  ];

  const plans = [
    {
      name: 'Monthly',
      price: '$4.99',
      period: '/month',
      popular: false
    },
    {
      name: 'Annual',
      price: '$39.99',
      period: '/year',
      popular: true,
      savings: 'Save 33%'
    }
  ];

  return (
    <div className="min-h-screen bg-gray-50 flex flex-col">
      {/* Header */}
      <div className="bg-white shadow-sm border-b border-gray-200 px-4 py-3">
        <div className="flex items-center">
          <Link to="/profile" className="p-2 -ml-2 hover:bg-gray-100 rounded-lg">
            <ArrowLeft className="w-6 h-6 text-gray-600" />
          </Link>
          <div className="ml-2">
            <h1 className="text-xl font-bold text-gray-900">SafeRoute Premium</h1>
            <p className="text-sm text-gray-500">Enhanced safety features</p>
          </div>
        </div>
      </div>

      {/* Content */}
      <div className="flex-1 p-4">
        {/* Hero Section */}
        <div className="text-center mb-8">
          <div className="w-20 h-20 bg-gradient-to-br from-purple-500 to-blue-500 rounded-full flex items-center justify-center mx-auto mb-4">
            <Crown className="w-10 h-10 text-white" />
          </div>
          <h2 className="text-2xl font-bold text-gray-900 mb-2">Upgrade Your Safety</h2>
          <p className="text-gray-600 max-w-sm mx-auto">
            Get access to advanced safety features and comprehensive protection for your campus experience.
          </p>
        </div>

        {/* Features */}
        <div className="mb-8">
          <h3 className="text-lg font-semibold text-gray-900 mb-4">Premium Features</h3>
          <div className="space-y-4">
            {features.map((feature, index) => (
              <div key={index} className="bg-white rounded-lg border border-gray-200 p-4">
                <div className="flex items-start">
                  <div className="w-10 h-10 bg-blue-100 rounded-lg flex items-center justify-center mr-4 flex-shrink-0">
                    <feature.icon className="w-5 h-5 text-blue-600" />
                  </div>
                  <div>
                    <h4 className="font-medium text-gray-900 mb-1">{feature.title}</h4>
                    <p className="text-sm text-gray-600">{feature.description}</p>
                  </div>
                </div>
              </div>
            ))}
          </div>
        </div>

        {/* Pricing Plans */}
        <div className="mb-8">
          <h3 className="text-lg font-semibold text-gray-900 mb-4">Choose Your Plan</h3>
          <div className="space-y-3">
            {plans.map((plan, index) => (
              <div 
                key={index}
                className={`bg-white rounded-lg border-2 p-4 relative ${
                  plan.popular ? 'border-blue-500' : 'border-gray-200'
                }`}
              >
                {plan.popular && (
                  <div className="absolute -top-3 left-1/2 transform -translate-x-1/2">
                    <span className="bg-blue-500 text-white px-3 py-1 rounded-full text-xs font-medium">
                      Most Popular
                    </span>
                  </div>
                )}
                
                <div className="flex items-center justify-between mb-3">
                  <div>
                    <h4 className="font-semibold text-gray-900">{plan.name}</h4>
                    {plan.savings && (
                      <span className="text-green-600 text-sm font-medium">{plan.savings}</span>
                    )}
                  </div>
                  <div className="text-right">
                    <span className="text-2xl font-bold text-gray-900">{plan.price}</span>
                    <span className="text-gray-500">{plan.period}</span>
                  </div>
                </div>
                
                <Button 
                  className={`w-full ${
                    plan.popular 
                      ? 'bg-blue-500 hover:bg-blue-600' 
                      : 'bg-gray-800 hover:bg-gray-900'
                  }`}
                >
                  Start {plan.name} Plan
                </Button>
              </div>
            ))}
          </div>
        </div>

        {/* Included in All Plans */}
        <div className="bg-green-50 border border-green-200 rounded-lg p-4 mb-6">
          <h4 className="font-medium text-green-900 mb-3">Included in all Premium plans:</h4>
          <div className="space-y-2">
            {[
              'Unlimited route planning',
              'Real-time safety alerts',
              'Advanced incident reporting',
              'Priority customer support',
              'Ad-free experience'
            ].map((benefit, index) => (
              <div key={index} className="flex items-center">
                <Check className="w-4 h-4 text-green-600 mr-3 flex-shrink-0" />
                <span className="text-green-800 text-sm">{benefit}</span>
              </div>
            ))}
          </div>
        </div>

        {/* Free Trial Notice */}
        <div className="text-center">
          <p className="text-sm text-gray-500">
            Start with a 7-day free trial. Cancel anytime.
          </p>
          <Link to="/profile" className="text-blue-600 hover:text-blue-700 text-sm font-medium">
            Continue with free version
          </Link>
        </div>
      </div>
    </div>
  );
};

export default Premium;
