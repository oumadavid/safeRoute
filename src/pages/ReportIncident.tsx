
import React, { useState } from 'react';
import { Link } from 'react-router-dom';
import { 
  ArrowLeft, 
  Camera, 
  MapPin, 
  AlertTriangle, 
  Clock,
  Users,
  Lightbulb,
  Construction,
  Car,
  Eye
} from 'lucide-react';
import { Button } from '@/components/ui/button';
import BottomNavigation from '@/components/layout/BottomNavigation';

const ReportIncident = () => {
  const [selectedType, setSelectedType] = useState('');
  const [description, setDescription] = useState('');
  const [location, setLocation] = useState('Current Location');
  const [severity, setSeverity] = useState('medium');
  const [isSubmitting, setIsSubmitting] = useState(false);

  const incidentTypes = [
    { id: 'suspicious', label: 'Suspicious Activity', icon: Eye, color: 'text-red-500 bg-red-50 border-red-200' },
    { id: 'lighting', label: 'Poor Lighting', icon: Lightbulb, color: 'text-yellow-600 bg-yellow-50 border-yellow-200' },
    { id: 'construction', label: 'Construction/Hazard', icon: Construction, color: 'text-orange-500 bg-orange-50 border-orange-200' },
    { id: 'parking', label: 'Parking Issues', icon: Car, color: 'text-blue-500 bg-blue-50 border-blue-200' },
    { id: 'crowd', label: 'Large Crowds', icon: Users, color: 'text-purple-500 bg-purple-50 border-purple-200' },
    { id: 'other', label: 'Other Safety Concern', icon: AlertTriangle, color: 'text-gray-500 bg-gray-50 border-gray-200' }
  ];

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedType || !description.trim()) return;
    
    setIsSubmitting(true);
    
    // Simulate API call
    await new Promise(resolve => setTimeout(resolve, 2000));
    
    // Reset form
    setSelectedType('');
    setDescription('');
    setSeverity('medium');
    setIsSubmitting(false);
    
    // Show success message (in real app, would navigate or show toast)
    alert('Incident reported successfully! Thank you for helping keep our campus safe.');
  };

  return (
    <div className="min-h-screen bg-gray-50 flex flex-col">
      {/* Header */}
      <div className="bg-white shadow-sm border-b border-gray-200 px-4 py-3">
        <div className="flex items-center">
          <Link to="/dashboard" className="p-2 -ml-2 hover:bg-gray-100 rounded-lg">
            <ArrowLeft className="w-6 h-6 text-gray-600" />
          </Link>
          <div className="ml-2">
            <h1 className="text-xl font-bold text-gray-900">Report Incident</h1>
            <p className="text-sm text-gray-500">Help keep our campus safe</p>
          </div>
        </div>
      </div>

      {/* Form Content */}
      <div className="flex-1 p-4 pb-24">
        <form onSubmit={handleSubmit} className="space-y-6">
          {/* Incident Type Selection */}
          <div>
            <h2 className="text-lg font-semibold text-gray-900 mb-4">What type of incident?</h2>
            <div className="grid grid-cols-2 gap-3">
              {incidentTypes.map((type) => {
                const Icon = type.icon;
                return (
                  <button
                    key={type.id}
                    type="button"
                    onClick={() => setSelectedType(type.id)}
                    className={`p-4 rounded-lg border-2 text-left transition-all ${
                      selectedType === type.id 
                        ? 'border-blue-500 bg-blue-50' 
                        : `border-gray-200 bg-white hover:bg-gray-50 ${type.color}`
                    }`}
                  >
                    <Icon className={`w-6 h-6 mb-2 ${
                      selectedType === type.id ? 'text-blue-600' : type.color.split(' ')[0]
                    }`} />
                    <p className={`font-medium text-sm ${
                      selectedType === type.id ? 'text-blue-900' : 'text-gray-900'
                    }`}>
                      {type.label}
                    </p>
                  </button>
                );
              })}
            </div>
          </div>

          {/* Location */}
          <div>
            <h2 className="text-lg font-semibold text-gray-900 mb-3">Location</h2>
            <div className="bg-white rounded-lg border border-gray-200 p-4">
              <div className="flex items-center">
                <MapPin className="w-5 h-5 text-blue-500 mr-3" />
                <div className="flex-1">
                  <p className="font-medium text-gray-900">{location}</p>
                  <p className="text-sm text-gray-500">GPS coordinates will be automatically included</p>
                </div>
                <Button 
                  type="button" 
                  variant="outline" 
                  size="sm"
                  onClick={() => setLocation('Custom Location')}
                >
                  Change
                </Button>
              </div>
            </div>
          </div>

          {/* Severity Level */}
          <div>
            <h2 className="text-lg font-semibold text-gray-900 mb-3">Severity Level</h2>
            <div className="grid grid-cols-3 gap-3">
              {[
                { value: 'low', label: 'Low', color: 'text-yellow-600 bg-yellow-50 border-yellow-200' },
                { value: 'medium', label: 'Medium', color: 'text-orange-500 bg-orange-50 border-orange-200' },
                { value: 'high', label: 'High', color: 'text-red-500 bg-red-50 border-red-200' }
              ].map((level) => (
                <button
                  key={level.value}
                  type="button"
                  onClick={() => setSeverity(level.value)}
                  className={`p-3 rounded-lg border-2 text-center transition-all ${
                    severity === level.value 
                      ? 'border-blue-500 bg-blue-50 text-blue-900' 
                      : `border-gray-200 bg-white hover:bg-gray-50 ${level.color}`
                  }`}
                >
                  <p className="font-medium text-sm">{level.label}</p>
                </button>
              ))}
            </div>
          </div>

          {/* Description */}
          <div>
            <h2 className="text-lg font-semibold text-gray-900 mb-3">Description</h2>
            <textarea
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              placeholder="Please provide details about the incident. Be as specific as possible to help others stay safe."
              className="w-full h-32 p-4 border border-gray-200 rounded-lg resize-none focus:ring-2 focus:ring-blue-500 focus:border-blue-500"
              required
            />
            <p className="text-sm text-gray-500 mt-2">
              {description.length}/500 characters
            </p>
          </div>

          {/* Photo Upload */}
          <div>
            <h2 className="text-lg font-semibold text-gray-900 mb-3">Add Photo (Optional)</h2>
            <button
              type="button"
              className="w-full p-6 border-2 border-dashed border-gray-300 rounded-lg hover:border-blue-400 transition-colors"
            >
              <Camera className="w-8 h-8 text-gray-400 mx-auto mb-2" />
              <p className="text-gray-600 font-medium">Take Photo or Upload</p>
              <p className="text-sm text-gray-500">Help others by showing the issue</p>
            </button>
          </div>

          {/* Submit Button */}
          <div className="pt-4">
            <Button
              type="submit"
              disabled={!selectedType || !description.trim() || isSubmitting}
              className="w-full h-12 text-lg font-semibold bg-blue-500 hover:bg-blue-600 disabled:opacity-50"
            >
              {isSubmitting ? (
                <div className="flex items-center">
                  <div className="animate-spin rounded-full h-5 w-5 border-b-2 border-white mr-2"></div>
                  Submitting Report...
                </div>
              ) : (
                'Submit Report'
              )}
            </Button>
            
            <p className="text-center text-sm text-gray-500 mt-3">
              Your report will be reviewed and shared with campus safety
            </p>
          </div>
        </form>
      </div>

      <BottomNavigation />
    </div>
  );
};

export default ReportIncident;
