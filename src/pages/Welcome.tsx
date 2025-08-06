
import React, { useState } from 'react';
import { Link } from 'react-router-dom';
import { Shield, MapPin, Bell, Users, ArrowRight, Check } from 'lucide-react';
import { Button } from '@/components/ui/button';

const Welcome = () => {
  const [currentStep, setCurrentStep] = useState(0);
  const [permissions, setPermissions] = useState({
    location: false,
    notifications: false,
    emergencyContacts: false
  });

  const onboardingSteps = [
    {
      title: "Welcome to SafeRoute",
      subtitle: "Your campus safety companion",
      description: "Navigate your campus safely with real-time alerts, incident reporting, and emergency features designed for students.",
      icon: <Shield className="w-16 h-16 text-blue-500" />,
      color: "bg-gradient-to-br from-blue-500 to-blue-600"
    },
    {
      title: "Real-time Safety Alerts",
      subtitle: "Stay informed, stay safe",
      description: "Get instant notifications about incidents, safety updates, and hazards in your area to make informed decisions.",
      icon: <Bell className="w-16 h-16 text-green-500" />,
      color: "bg-gradient-to-br from-green-500 to-green-600"
    },
    {
      title: "Smart Route Planning",
      subtitle: "Find the safest path",
      description: "Our AI analyzes real-time data to suggest the safest walking routes to your destination.",
      icon: <MapPin className="w-16 h-16 text-purple-500" />,
      color: "bg-gradient-to-br from-purple-500 to-purple-600"
    },
    {
      title: "Emergency Features",
      subtitle: "Help when you need it",
      description: "Quick SOS button, automatic check-ins, and emergency contact notifications for your peace of mind.",
      icon: <Users className="w-16 h-16 text-orange-500" />,
      color: "bg-gradient-to-br from-orange-500 to-orange-600"
    }
  ];

  const permissionStep = {
    title: "Enable Permissions",
    subtitle: "For the best experience",
    description: "We need a few permissions to keep you safe and provide personalized features."
  };

  const handlePermissionToggle = (permission: keyof typeof permissions) => {
    setPermissions(prev => ({
      ...prev,
      [permission]: !prev[permission]
    }));
  };

  const isOnPermissionStep = currentStep === onboardingSteps.length;
  const allPermissionsGranted = Object.values(permissions).every(Boolean);

  return (
    <div className="min-h-screen bg-gradient-to-b from-slate-50 to-blue-50 flex flex-col">
      {/* Progress Bar */}
      <div className="w-full bg-white/50 backdrop-blur-sm p-4">
        <div className="max-w-md mx-auto">
          <div className="flex justify-between items-center mb-2">
            <span className="text-sm font-medium text-gray-600">
              {isOnPermissionStep ? 'Setup' : `${currentStep + 1} of ${onboardingSteps.length}`}
            </span>
            {!isOnPermissionStep && (
              <button 
                onClick={() => setCurrentStep(onboardingSteps.length)}
                className="text-sm text-blue-600 hover:text-blue-700"
              >
                Skip
              </button>
            )}
          </div>
          <div className="w-full bg-gray-200 rounded-full h-2">
            <div 
              className="bg-blue-500 h-2 rounded-full transition-all duration-500"
              style={{ 
                width: `${isOnPermissionStep ? 100 : ((currentStep + 1) / onboardingSteps.length) * 100}%` 
              }}
            />
          </div>
        </div>
      </div>

      <div className="flex-1 flex items-center justify-center p-6">
        <div className="max-w-md w-full">
          {!isOnPermissionStep ? (
            // Onboarding Steps
            <div className="text-center animate-fade-in">
              <div className={`w-24 h-24 rounded-full ${onboardingSteps[currentStep].color} flex items-center justify-center mx-auto mb-8 shadow-lg`}>
                {onboardingSteps[currentStep].icon}
              </div>
              
              <h1 className="text-3xl font-bold text-gray-900 mb-2">
                {onboardingSteps[currentStep].title}
              </h1>
              
              <h2 className="text-lg font-medium text-blue-600 mb-4">
                {onboardingSteps[currentStep].subtitle}
              </h2>
              
              <p className="text-gray-600 text-lg leading-relaxed mb-12">
                {onboardingSteps[currentStep].description}
              </p>
              
              <div className="space-y-4">
                <Button
                  onClick={() => setCurrentStep(prev => prev + 1)}
                  className="w-full h-12 text-lg font-semibold bg-blue-500 hover:bg-blue-600"
                  size="lg"
                >
                  Continue
                  <ArrowRight className="w-5 h-5 ml-2" />
                </Button>
                
                {currentStep > 0 && (
                  <Button
                    onClick={() => setCurrentStep(prev => prev - 1)}
                    variant="outline"
                    className="w-full h-12"
                  >
                    Back
                  </Button>
                )}
              </div>
            </div>
          ) : (
            // Permissions Step
            <div className="text-center animate-fade-in">
              <div className="w-24 h-24 rounded-full bg-gradient-to-br from-blue-500 to-purple-600 flex items-center justify-center mx-auto mb-8 shadow-lg">
                <Shield className="w-16 h-16 text-white" />
              </div>
              
              <h1 className="text-3xl font-bold text-gray-900 mb-2">
                {permissionStep.title}
              </h1>
              
              <h2 className="text-lg font-medium text-blue-600 mb-4">
                {permissionStep.subtitle}
              </h2>
              
              <p className="text-gray-600 text-lg leading-relaxed mb-8">
                {permissionStep.description}
              </p>
              
              <div className="space-y-4 mb-8">
                {[
                  { key: 'location', label: 'Location Access', desc: 'To provide safety routes and alerts' },
                  { key: 'notifications', label: 'Push Notifications', desc: 'For real-time safety alerts' },
                  { key: 'emergencyContacts', label: 'Emergency Contacts', desc: 'To notify trusted contacts when needed' }
                ].map((item) => (
                  <div 
                    key={item.key}
                    className="bg-white rounded-lg p-4 shadow-sm border border-gray-200"
                  >
                    <div className="flex items-center justify-between">
                      <div className="flex-1 text-left">
                        <h3 className="font-medium text-gray-900">{item.label}</h3>
                        <p className="text-sm text-gray-500">{item.desc}</p>
                      </div>
                      <button
                        onClick={() => handlePermissionToggle(item.key as keyof typeof permissions)}
                        className={`w-12 h-6 rounded-full transition-all duration-200 ${
                          permissions[item.key as keyof typeof permissions]
                            ? 'bg-green-500' 
                            : 'bg-gray-300'
                        }`}
                      >
                        <div className={`w-5 h-5 bg-white rounded-full shadow-sm transition-all duration-200 ${
                          permissions[item.key as keyof typeof permissions] 
                            ? 'translate-x-6' 
                            : 'translate-x-0.5'
                        }`}>
                          {permissions[item.key as keyof typeof permissions] && (
                            <Check className="w-3 h-3 text-green-500 m-1" />
                          )}
                        </div>
                      </button>
                    </div>
                  </div>
                ))}
              </div>
              
              <div className="space-y-3">
                <Link to="/dashboard">
                  <Button
                    className={`w-full h-12 text-lg font-semibold transition-all duration-200 ${
                      allPermissionsGranted 
                        ? 'bg-green-500 hover:bg-green-600' 
                        : 'bg-blue-500 hover:bg-blue-600'
                    }`}
                    size="lg"
                  >
                    {allPermissionsGranted ? 'Get Started!' : 'Continue Anyway'}
                    <ArrowRight className="w-5 h-5 ml-2" />
                  </Button>
                </Link>
                
                <Button
                  onClick={() => setCurrentStep(prev => prev - 1)}
                  variant="outline"
                  className="w-full h-12"
                >
                  Back
                </Button>
              </div>
            </div>
          )}
        </div>
      </div>
      
      {/* Bottom Safe Area */}
      <div className="h-8 bg-white/50" />
    </div>
  );
};

export default Welcome;
