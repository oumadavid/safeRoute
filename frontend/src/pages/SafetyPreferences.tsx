import React, { useEffect, useState } from 'react';
import api from '@/lib/api';
import { Button } from '@/components/ui/button';
import { Switch } from '@/components/ui/switch'; // if you have shadcn switch; else use a checkbox

type Contact = { name: string; phone: string; relationship?: string };

const SafetyPreferences = () => {
  const [safeMode, setSafeMode] = useState(false);
  const [contacts, setContacts] = useState<Contact[]>([]);
  const [loading, setLoading] = useState(true);
  const [newContact, setNewContact] = useState<Contact>({ name: '', phone: '' });

  useEffect(() => {
    (async () => {
      try {
        const res = await api.get('/user/preferences');
        setSafeMode(!!res.data.safeMode);
        setContacts(res.data.emergencyContacts || []);
      } finally {
        setLoading(false);
      }
    })();
  }, []);

  const addContact = () => {
    if (!newContact.name || !newContact.phone) return;
    setContacts([...contacts, newContact]);
    setNewContact({ name: '', phone: '' });
  };

  const removeContact = (idx: number) => {
    setContacts(contacts.filter((_, i) => i !== idx));
  };

  const save = async () => {
    await api.put('/user/preferences', {
      safeMode,
      emergencyContacts: contacts,
    });
    alert('Preferences saved!');
  };

  if (loading) return <div className="p-4">Loading...</div>;

  return (
    <div className="p-4 space-y-4">
      <h1 className="text-xl font-bold">Safety Preferences</h1>

      <div className="bg-white p-4 rounded-lg border">
        <div className="flex items-center justify-between">
          <div>
            <h2 className="font-medium">Safe Mode</h2>
            <p className="text-sm text-gray-500">Enable enhanced safety features</p>
          </div>
          {/* If you don’t have Switch, replace with a checkbox */}
          <Switch checked={safeMode} onCheckedChange={setSafeMode} />
        </div>
      </div>

      <div className="bg-white p-4 rounded-lg border">
        <h2 className="font-medium mb-2">Emergency Contacts</h2>
        <div className="space-y-2">
          {contacts.map((c, i) => (
            <div key={i} className="flex items-center gap-2">
              <div className="flex-1">{c.name} — {c.phone}</div>
              <button className="text-red-600" onClick={() => removeContact(i)}>Remove</button>
            </div>
          ))}
        </div>

        <div className="mt-4 flex gap-2">
          <input
            className="border rounded px-2 py-1 flex-1"
            placeholder="Name"
            value={newContact.name}
            onChange={(e) => setNewContact({ ...newContact, name: e.target.value })}
          />
          <input
            className="border rounded px-2 py-1 flex-1"
            placeholder="Phone"
            value={newContact.phone}
            onChange={(e) => setNewContact({ ...newContact, phone: e.target.value })}
          />
          <Button onClick={addContact}>Add</Button>
        </div>
      </div>

      <Button className="w-full" onClick={save}>Save Changes</Button>
    </div>
  );
};

export default SafetyPreferences;
