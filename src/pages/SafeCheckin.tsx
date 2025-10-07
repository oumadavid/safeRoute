import React, { useEffect, useState, useRef } from 'react';
import { Link } from 'react-router-dom';
import {
  ArrowLeft,
  Shield,
  Clock,
  MapPin,
  CheckCircle,
  AlertCircle,
  Plus,
} from 'lucide-react';
import { Button } from '@/components/ui/button';
import BottomNavigation from '@/components/layout/BottomNavigation';
import AddContactModal from '@/pages/AddContactModal';
import axios from '@/lib/api';
import { isCancel } from 'axios';

interface Contact {
  _id: string;
  name: string;
  phone: string;
  email?: string;
  relationship?: string;
  selected?: boolean;
}

interface Checkin {
  _id: string;
  location: string;
  duration: number;
  startTime: string;
  endTime: string;
  status: 'active' | 'completed' | 'expired';
  contactsNotified: Contact[];
  completedAt?: string;
}

const SafeCheckin = () => {
  const [activeCheckin, setActiveCheckin] = useState<Checkin | null>(null);
  const [showNewCheckin, setShowNewCheckin] = useState(false);
  const [contacts, setContacts] = useState<Contact[]>([]);
  const [recentCheckins, setRecentCheckins] = useState<Checkin[]>([]);
  const [duration, setDuration] = useState(30);
  const [location, setLocation] = useState('Current Location (GPS)');
  const [showAddContactModal, setShowAddContactModal] = useState(false);
  const [remainingTime, setRemainingTime] = useState<string>('');

  // AbortControllers for fetch cancellation
  const contactsAbortController = useRef<AbortController | null>(null);
  const checkinsAbortController = useRef<AbortController | null>(null);
  const activeCheckinAbortController = useRef<AbortController | null>(null);

  useEffect(() => {
    fetchContacts();
    fetchRecentCheckins();
    fetchActiveCheckin();

    // Get user's actual location if possible
    if (navigator.geolocation) {
      navigator.geolocation.getCurrentPosition(
        (position) => {
          setLocation(`Lat: ${position.coords.latitude.toFixed(4)}, Lng: ${position.coords.longitude.toFixed(4)}`);
        },
        (error) => {
          console.log('Location access denied or unavailable:', error);
        }
      );
    }

    // Cleanup abort controllers on unmount
    return () => {
      contactsAbortController.current?.abort();
      checkinsAbortController.current?.abort();
      activeCheckinAbortController.current?.abort();
    };
  }, []);

  useEffect(() => {
    if (!activeCheckin) {
      setRemainingTime('');
      return;
    }

    const timer = setInterval(() => {
      const endTime = new Date(activeCheckin.endTime).getTime();
      const now = Date.now();
      const diff = endTime - now;

      if (diff <= 0) {
        setRemainingTime('00:00');
        fetchActiveCheckin(); // refresh status if expired
        clearInterval(timer);
        return;
      }

      const minutes = Math.floor((diff / (1000 * 60)) % 60);
      const seconds = Math.floor((diff / 1000) % 60);

      setRemainingTime(
        `${minutes.toString().padStart(2, '0')}:${seconds
          .toString()
          .padStart(2, '0')}`
      );
    }, 1000);

    return () => clearInterval(timer);
  }, [activeCheckin]);

  const fetchContacts = async () => {
    try {
      contactsAbortController.current = new AbortController();
      const { data } = await axios.get<Contact[]>(
        '/contacts',
        { signal: contactsAbortController.current.signal }
      );
      setContacts(
        data.map(contact => ({
          ...contact,
          selected: false,
        }))
      );
    } catch (err: unknown) {
      if (isCancel(err)) {
        console.log('Contacts fetch cancelled');
      } else {
        console.error('Failed to fetch contacts:', err);
      }
    }
  };

  const fetchRecentCheckins = async () => {
    try {
      checkinsAbortController.current = new AbortController();
      const { data } = await axios.get<Checkin[]>(
        '/checkins',
        { signal: checkinsAbortController.current.signal }
      );
      setRecentCheckins(data);
    } catch (err: unknown) {
      if (isCancel(err)) {
        console.log('Recent checkins fetch cancelled');
      } else {
        console.error('Failed to fetch recent check-ins:', err);
      }
    }
  };

  const fetchActiveCheckin = async () => {
    try {
      activeCheckinAbortController.current = new AbortController();
      const { data } = await axios.get<Checkin | null>(
        '/checkins/active',
        { signal: activeCheckinAbortController.current.signal }
      );
      setActiveCheckin(data);
    } catch (err: unknown) {
      if (isCancel(err)) {
        console.log('Active checkin fetch cancelled');
      } else {
        setActiveCheckin(null);
        console.error('Failed to fetch active check-in:', err);
      }
    }
  };

  const handleStartCheckin = async () => {
    try {
      const selectedContactIds = contacts
        .filter(c => c.selected)
        .map(c => c._id);

      const { data } = await axios.post<Checkin>('/checkins/start', {
        location, // This will be handled by the backend mock
        duration,
        contactsNotified: selectedContactIds,
      });

      setActiveCheckin(data);
      setShowNewCheckin(false);
      fetchRecentCheckins();
    } catch (err) {
      console.error('Failed to start check-in:', err);
    }
  };

  const handleCompleteCheckin = async () => {
    if (!activeCheckin) return;

    try {
      await axios.post(`/checkins/${activeCheckin._id}/complete`);
      setActiveCheckin(null);
      fetchRecentCheckins();
    } catch (err) {
      console.error('Failed to complete check-in:', err);
    }
  };

  const handleExtendCheckin = async () => {
    if (!activeCheckin) return;

    try {
      await axios.post(`/checkins/${activeCheckin._id}/extend`, {
        extraDuration: 15,
      });
      fetchActiveCheckin();
    } catch (err) {
      console.error('Failed to extend check-in:', err);
    }
  };

  const toggleContactSelection = (id: string) => {
    setContacts(prev =>
      prev.map(c =>
        c._id === id ? { ...c, selected: !c.selected } : c
      )
    );
  };

  const handleAddContact = () => {
    setShowAddContactModal(true);
  };

  const handleContactAdded = () => {
    fetchContacts(); // Refresh contacts list after new contact added
  };

  const handleDeleteContact = async (id: string ) => {
    if(!window.confirm('Are you sure you want to delete this contact?')) return;

    try {
      await axios.delete(`/contacts/${id}`);
      fetchContacts();
    } catch (err) {
      console.log('Failed to delete contact:', err);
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
            <h1 className="text-xl font-bold text-gray-900">Safe Check-in</h1>
            <p className="text-sm text-gray-500">Stay connected with trusted contacts</p>
          </div>
        </div>
      </div>

      {/* Content */}
      <div className="flex-1 p-4 pb-24">
        {/* Active Check-in */}
        {activeCheckin ? (
          <div className="mb-6 bg-green-50 border border-green-200 rounded-lg p-4">
            <div className="flex items-start justify-between mb-4">
              <div>
                <div className="flex items-center mb-2">
                  <Shield className="w-5 h-5 text-green-600 mr-2" />
                  <h3 className="font-semibold text-green-900">Active Check-in</h3>
                </div>
                <div className="flex items-center text-sm text-green-700 mb-1">
                  <MapPin className="w-4 h-4 mr-1" />
                  <span>{activeCheckin.location}</span>
                </div>
                <div className="flex items-center text-sm text-green-700">
                  <Clock className="w-4 h-4 mr-1" />
                  <span>Started at {new Date(activeCheckin.startTime).toLocaleTimeString()}</span>
                </div>
              </div>
              <div className="text-right">
                <div className="text-2xl font-bold text-green-600">{remainingTime}</div>
                <div className="text-xs text-green-700">Time remaining</div>
              </div>
            </div>

            <div className="space-y-2">
              <Button
                onClick={handleCompleteCheckin}
                className="w-full bg-green-600 hover:bg-green-700"
              >
                <CheckCircle className="w-4 h-4 mr-2" />
                I'm Safe - Complete Check-in
              </Button>
              <Button
                variant="outline"
                onClick={handleExtendCheckin}
                className="w-full border-green-300 text-green-700 hover:bg-green-50"
              >
                Extend Check-in Time
              </Button>
            </div>
          </div>
        ) : (
          <div className="mb-6">
            <Button
              onClick={() => setShowNewCheckin(true)}
              className="w-full h-16 bg-blue-500 hover:bg-blue-600 text-lg font-semibold"
            >
              <Shield className="w-6 h-6 mr-2" />
              Start Safe Check-in
            </Button>
          </div>
        )}

        {/* New Check-in Setup */}
        {showNewCheckin && (
          <div className="mb-6 bg-white rounded-lg border border-gray-200 p-4">
            <h3 className="font-semibold text-gray-900 mb-4">Setup Check-in</h3>

            <div className="space-y-4">
              <div>
                <label className="block text-sm font-medium text-gray-700 mb-2">Check-in Duration</label>
                <select
                  value={duration}
                  onChange={(e) => setDuration(Number(e.target.value))}
                  className="w-full p-3 border border-gray-200 rounded-lg"
                >
                  <option value={15}>15 minutes</option>
                  <option value={30}>30 minutes</option>
                  <option value={60}>1 hour</option>
                  <option value={120}>2 hours</option>
                </select>
              </div>

              <div>
                <label className="block text-sm font-medium text-gray-700 mb-2">Location</label>
                <div className="flex items-center p-3 bg-gray-50 rounded-lg">
                  <MapPin className="w-5 h-5 text-gray-500 mr-2" />
                  <span className="text-gray-700">{location}</span>
                </div>
              </div>

              <div>
                <label className="block text-sm font-medium text-gray-700 mb-3">Notify Contacts</label>
                <div className="space-y-2 max-h-48 overflow-y-auto">
                  {contacts.map((contact) => (
                    <label
                      key={contact._id}
                      className="flex items-center p-3 bg-gray-50 rounded-lg cursor-pointer"
                    >
                      <input
                        type="checkbox"
                        checked={contact.selected || false}
                        onChange={() => toggleContactSelection(contact._id)}
                        className="rounded text-blue-600 mr-3"
                      />
                      <div className="flex-1">
                        <span className="font-medium text-gray-900">{contact.name}</span>
                        <span className="text-sm text-gray-500 ml-2">{contact.phone}</span>
                      </div>
                    </label>
                  ))}
                </div>
              </div>

              <div className="flex space-x-3 pt-2">
                <Button onClick={handleStartCheckin} className="flex-1 bg-green-500 hover:bg-green-600">
                  Start Check-in
                </Button>
                <Button onClick={() => setShowNewCheckin(false)} variant="outline" className="flex-1">
                  Cancel
                </Button>
              </div>
            </div>
          </div>
        )}

        {/* Emergency Contacts */}
        <div className="mb-6">
          <div className="flex items-center justify-between mb-4">
            <h3 className="text-lg font-semibold text-gray-900">Emergency Contacts</h3>
            <Button variant="outline" size="sm" onClick={handleAddContact}>
              <Plus className="w-4 h-4 mr-1" />
              Add Contact
            </Button>
          </div>

          <div className="space-y-2 max-h-60 overflow-y-auto">
            {contacts.map((contact) => (
              <div key={contact._id} className="bg-white rounded-lg border border-gray-200 p-4">
                <div className="flex items-center justify-between">
                  <div>
                    <h4 className="font-medium text-gray-900">{contact.name}</h4>
                    <p className="text-sm text-gray-500">{contact.phone}</p>
                  </div>
                  <div className="flex items-center space-x-2">
                    <span
                      className={`w-3 h-3 rounded-full ${
                        contact.selected ? 'bg-green-500' : 'bg-gray-300'
                      }`}
                    ></span>
                    <span className="text-sm text-gray-600">
                      {contact.selected ? 'Active' : 'Inactive'}
                    </span>
                  </div>
                  <button
                    onClick={() => handleDeleteContact(contact._id)}
                    className="text-red-500 hover:text-red-700 text-sm"
                  >
                    Delete
                  </button>
                </div>
              </div>
            ))}
          </div>
        </div>

        {/* Recent Check-ins */}
        <div>
          <h3 className="text-lg font-semibold text-gray-900 mb-4">Recent Check-ins</h3>
          <div className="space-y-3 max-h-96 overflow-y-auto">
            {recentCheckins.map((checkin) => (
              <div
                key={checkin._id}
                className="bg-white rounded-lg border border-gray-200 p-4"
              >
                <div className="flex items-center justify-between">
                  <div className="flex items-center">
                    {checkin.status === 'completed' ? (
                      <CheckCircle className="w-5 h-5 text-green-500 mr-3" />
                    ) : (
                      <AlertCircle className="w-5 h-5 text-orange-500 mr-3" />
                    )}
                    <div>
                      <h4 className="font-medium text-gray-900">{checkin.location}</h4>
                      <p className="text-sm text-gray-500">
                        {new Date(checkin.startTime).toLocaleString()}
                      </p>
                    </div>
                  </div>
                  <span
                    className={`px-2 py-1 rounded-full text-xs font-medium ${
                      checkin.status === 'completed'
                        ? 'text-green-700 bg-green-100'
                        : 'text-orange-700 bg-orange-100'
                    }`}
                  >
                    {checkin.status}
                  </span>
                </div>
              </div>
            ))}
          </div>
        </div>
      </div>

      <AddContactModal
        isOpen={showAddContactModal}
        onClose={() => setShowAddContactModal(false)}
        onContactAdded={handleContactAdded}
      />

      <BottomNavigation />
    </div>
  );
};

export default SafeCheckin;