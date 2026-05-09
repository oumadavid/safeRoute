import React, { useEffect, useState } from 'react';
import api from '@/lib/api';
import { Button } from '@/components/ui/button';
import { Switch } from '@/components/ui/switch';

type Contact = {
  _id: string;
  name: string;
  phone: string;
  email?: string;
  relationship?: string;
};

type NewContact = {
  name: string;
  phone: string;
  email?: string;
  relationship?: string;
};

const SafetyPreferences = () => {
  const [safeMode, setSafeMode] = useState(false);
  const [contacts, setContacts] = useState<Contact[]>([]);
  const [newContact, setNewContact] = useState<NewContact>({
    name: '',
    phone: '',
    relationship: '',
  });
  const [savingSafeMode, setSavingSafeMode] = useState(false);

  useEffect(() => {
    fetchSafetyPreferences();
    fetchContacts();
  }, []);

  const fetchSafetyPreferences = async () => {
    try {
      const res = await api.get('/user/preferences');
      setSafeMode(!!res.data.safeMode);
    } catch (error) {
      console.error('Failed to load safety preferences:', error);
    }
  };

  const fetchContacts = async () => {
    try {
      const res = await api.get<Contact[]>('/contacts');
      setContacts(res.data);
    } catch (error) {
      console.error('Failed to load emergency contacts:', error);
    }
  };

  const addContact = async () => {
    if (!newContact.name.trim() || !newContact.phone.trim()) return;

    try {
      const res = await api.post<Contact>('/contacts', {
        name: newContact.name.trim(),
        phone: newContact.phone.trim(),
        relationship: newContact.relationship?.trim(),
      });
      setContacts((prev) => [...prev, res.data]);
      setNewContact({ name: '', phone: '', relationship: '' });
    } catch (error) {
      console.error('Failed to add emergency contact:', error);
      alert('Unable to add emergency contact. Please try again.');
    }
  };

  const removeContact = async (id: string) => {
    try {
      await api.delete(`/contacts/${id}`);
      setContacts((prev) => prev.filter((contact) => contact._id !== id));
    } catch (error) {
      console.error('Failed to remove emergency contact:', error);
      alert('Unable to remove emergency contact. Please try again.');
    }
  };

  const saveSafeMode = async () => {
    setSavingSafeMode(true);
    try {
      await api.put('/user/preferences', { safeMode });
      alert('Safety preferences saved!');
    } catch (error) {
      console.error('Failed to save safety preferences:', error);
      alert('Unable to save safety preferences. Please try again.');
    } finally {
      setSavingSafeMode(false);
    }
  };

  return (
    <div className="p-4 space-y-4">
      <h1 className="text-xl font-bold">Safety Preferences</h1>

      <div className="bg-white p-4 rounded-lg border">
        <div className="flex items-center justify-between">
          <div>
            <h2 className="font-medium">Safe Mode</h2>
            <p className="text-sm text-gray-500">Enable enhanced safety features</p>
          </div>
          <Switch checked={safeMode} onCheckedChange={setSafeMode} />
        </div>
      </div>

      <div className="bg-white p-4 rounded-lg border">
        <h2 className="font-medium mb-1">Emergency Contacts</h2>
        <p className="text-sm text-gray-500 mb-3">
          These are the same contacts used on the Safe Check-in page.
        </p>

        <div className="space-y-2">
          {contacts.length === 0 ? (
            <p className="text-sm text-gray-500">No emergency contacts added yet.</p>
          ) : (
            contacts.map((contact) => (
              <div key={contact._id} className="flex items-center gap-2">
                <div className="flex-1">
                  <div className="font-medium">{contact.name}</div>
                  <div className="text-sm text-gray-500">{contact.phone}</div>
                  {contact.relationship && (
                    <div className="text-xs text-gray-500">{contact.relationship}</div>
                  )}
                </div>
                <button className="text-red-600" onClick={() => removeContact(contact._id)}>
                  Remove
                </button>
              </div>
            ))
          )}
        </div>

        <div className="mt-4 grid grid-cols-1 gap-2 sm:grid-cols-3">
          <input
            className="border rounded px-2 py-1"
            placeholder="Name"
            value={newContact.name}
            onChange={(e) => setNewContact({ ...newContact, name: e.target.value })}
          />
          <input
            className="border rounded px-2 py-1"
            placeholder="Phone"
            value={newContact.phone}
            onChange={(e) => setNewContact({ ...newContact, phone: e.target.value })}
          />
          <input
            className="border rounded px-2 py-1"
            placeholder="Relationship"
            value={newContact.relationship || ''}
            onChange={(e) => setNewContact({ ...newContact, relationship: e.target.value })}
          />
        </div>
        <div className="mt-2">
          <Button onClick={addContact}>Add Contact</Button>
        </div>
      </div>

      <Button className="w-full" onClick={saveSafeMode} disabled={savingSafeMode}>
        {savingSafeMode ? 'Saving...' : 'Save Safe Mode'}
      </Button>
    </div>
  );
};

export default SafetyPreferences;
