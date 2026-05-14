import React, { useState, useEffect } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import api from '../lib/api';
import {
  ArrowLeft,
  MapPin,
  Eye,
  Construction,
  Car,
  Users,
  Flame,
  ShieldAlert,
  HeartPulse
} from 'lucide-react';
import { Button } from '@/components/ui/button';
import BottomNavigation from '@/components/layout/BottomNavigation';

type IncidentType = {
  id: string;
  label: string;
  icon: React.ElementType;
  color: string;
};

const incidentTypes: IncidentType[] = [
  {
    id: 'suspicious_activity',
    label: 'Suspicious Activity',
    icon: Eye,
    color: 'text-red-500 bg-red-50 border-red-200'
  },
  {
    id: 'unauthorized_access',
    label: 'Unauthorized Access',
    icon: ShieldAlert,
    color: 'text-yellow-600 bg-yellow-50 border-yellow-200'
  },
  {
    id: 'vandalism',
    label: 'Vandalism',
    icon: Construction,
    color: 'text-orange-500 bg-orange-50 border-orange-200'
  },
  {
    id: 'medical_emergency',
    label: 'Medical Emergency',
    icon: HeartPulse,
    color: 'text-pink-600 bg-pink-50 border-pink-200'
  },
  {
    id: 'fire_hazard',
    label: 'Fire Hazard',
    icon: Flame,
    color: 'text-red-600 bg-red-50 border-red-200'
  },
  {
    id: 'theft',
    label: 'Theft',
    icon: Car,
    color: 'text-purple-600 bg-purple-50 border-purple-200'
  },
  {
    id: 'other',
    label: 'Other',
    icon: Users,
    color: 'text-gray-600 bg-gray-50 border-gray-200'
  }
];


const ReportIncident = () => {
  const navigate = useNavigate();
  const [selectedType, setSelectedType] = useState<string>('');
  const [description, setDescription] = useState<string>('');
  const [severity, setSeverity] = useState<string>('medium');
  const [isSubmitting, setIsSubmitting] = useState<boolean>(false);
  const [location, setLocation] = useState<{ lat: number; lng: number } | null>(null);
  const [images, setImages] = useState<FileList | null>(null);

  // On mount, fetch user location
  useEffect(() => {
    if (navigator.geolocation) {
      navigator.geolocation.getCurrentPosition(
        (pos) => {
          setLocation({
            lat: pos.coords.latitude,
            lng: pos.coords.longitude
          });
        },
        (err) => {
          console.warn('Geolocation error:', err);
          // fallback or show message
        }
      );
    }
  }, []);

  const handleSubmit = async (e: React.FormEvent) => {
  e.preventDefault();
  if (!selectedType || !description.trim() || !location) return;

  setIsSubmitting(true);

  try {
    // Use FormData to send multipart/form-data with files
    const formData = new FormData();
    formData.append('type', selectedType);
    formData.append('description', description);
    formData.append('severity', severity);
    formData.append('location', JSON.stringify(location)); // backend expects stringified JSON

    if (images) {
      Array.from(images).forEach((file) => {
        formData.append('images', file);
      });
    }

    // Log FormData contents for debugging
    console.log('FormData contents:');
    for (let [key, value] of formData.entries()) {
      console.log(key, value);
    }

    const token = localStorage.getItem('token');
    if (!token) {
      alert('Please log in first');
      setIsSubmitting(false);
      return;
    }

    const res = await api.post('/incidents', formData, {
      headers: {
        Authorization: `Bearer ${token}`
      }
    });

    // Reset form
    setSelectedType('');
    setDescription('');
    setSeverity('medium');
    setImages(null);

    alert('Incident reported successfully. It is now pending admin verification.');

    const userRaw = localStorage.getItem('user');
    const user = userRaw ? JSON.parse(userRaw) : null;
    if (user?.role === 'admin') {
      navigate('/sys-admin-x9k2');
    } else {
      navigate('/dashboard', { state: { incidentSubmitted: true } });
    }
    
  } catch (err) {
    console.error('Full error object:', err);
    
    // Add detailed error logging
    if (err.response) {
      // The server responded with an error status
      console.error('Response error:', err.response.status);
      console.error('Response data:', err.response.data);
      console.error('Response headers:', err.response.headers);
      
      if (err.response.data && (err.response.data.message || err.response.data.error)) {
        alert(`Failed to report incident: ${err.response.data.message || err.response.data.error}`);
      } else {
        alert('Failed to report incident: Server validation error');
      }
    } else if (err.request) {
      // The request was made but no response was received
      console.error('No response received:', err.request);
      alert('Failed to report incident: No response from server');
    } else {
      // Something else happened
      console.error('Error:', err.message);
      alert('Failed to report incident: Network error');
    }
  } finally {
    setIsSubmitting(false);
  }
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
          {/* Incident Type */}
          <div>
            <h2 className="text-lg font-semibold text-gray-900 mb-4">What type of incident?</h2>
            <div className="grid grid-cols-2 gap-3">
              {incidentTypes.map((t) => {
                const IconComp = t.icon;
                return (
                  <button
                    key={t.id}
                    type="button"
                    onClick={() => setSelectedType(t.id)}
                    className={`p-4 rounded-lg border-2 text-left transition-all ${
                      selectedType === t.id
                        ? 'border-blue-500 bg-blue-50'
                        : `border-gray-200 bg-white hover:bg-gray-50 ${t.color}`
                    }`}
                  >
                    <IconComp
                      className={`w-6 h-6 mb-2 ${
                        selectedType === t.id
                          ? 'text-blue-600'
                          : t.color.split(' ')[0]
                      }`}
                    />
                    <p className={`font-medium text-sm ${
                      selectedType === t.id
                        ? 'text-blue-900'
                        : 'text-gray-900'
                    }`}>
                      {t.label}
                    </p>
                  </button>
                );
              })}
            </div>
          </div>

          {/* Location */}
          <div>
            <h2 className="text-lg font-semibold text-gray-900 mb-3">Location</h2>
            <div className="bg-white rounded-lg border border-gray-200 p-4 flex items-center">
              <MapPin className="w-5 h-5 text-blue-500 mr-3" />
              <div className="flex-1">
                {location
                  ? <p className="font-medium text-gray-900">
                      {location.lat.toFixed(6)}, {location.lng.toFixed(6)}
                    </p>
                  : <p className="text-gray-500">Fetching your location…</p>}
                <p className="text-sm text-gray-500">GPS coordinates will be automatically included</p>
              </div>
            </div>
          </div>

          {/* Severity */}
          <div>
            <h2 className="text-lg font-semibold text-gray-900 mb-3">Severity Level</h2>
            <div className="grid grid-cols-3 gap-3">
              {[
                { value: 'low', label: 'Low', color: 'text-yellow-600 bg-yellow-50 border-yellow-200' },
                { value: 'medium', label: 'Medium', color: 'text-orange-500 bg-orange-50 border-orange-200' },
                { value: 'high', label: 'High', color: 'text-red-500 bg-red-50 border-red-200' }
              ].map((lvl) => (
                <button
                  key={lvl.value}
                  type="button"
                  onClick={() => setSeverity(lvl.value)}
                  className={`p-3 rounded-lg border-2 text-center transition-all ${
                    severity === lvl.value
                      ? 'border-blue-500 bg-blue-50 text-blue-900'
                      : `border-gray-200 bg-white hover:bg-gray-50 ${lvl.color}`
                  }`}
                >
                  <p className="font-medium text-sm">{lvl.label}</p>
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
              placeholder="Please provide details about the incident..."
              className="w-full h-32 p-4 border border-gray-200 rounded-lg resize-none focus:ring-2 focus:ring-blue-500 focus:border-blue-500"
              required
              maxLength={500}
            />
            <p className="text-sm text-gray-500 mt-2">
              {description.length}/500 characters
            </p>
          </div>

          {/* Image Upload */}
          <div>
            <label htmlFor="images" className="block text-lg font-semibold text-gray-900 mb-2">Upload Images (optional)</label>
            <input
              type="file"
              id="images"
              accept="image/*"
              multiple
              onChange={(e) => setImages(e.target.files)}
              className="block w-full text-sm text-gray-500
                file:mr-4 file:py-2 file:px-4
                file:rounded-full file:border-0
                file:text-sm file:font-semibold
                file:bg-blue-50 file:text-blue-700
                hover:file:bg-blue-100
              "
            />
            {images && images.length > 0 && (
              <p className="mt-2 text-sm text-gray-700">{images.length} file(s) selected</p>
            )}
          </div>

          {/* Submit */}
          <div className="pt-4">
            <Button
              type="submit"
              disabled={!selectedType || !description.trim() || isSubmitting || !location}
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
          </div>
        </form>
      </div>

      <BottomNavigation />
    </div>
  );
};

export default ReportIncident;
