import React, { useEffect, useState } from 'react';
import api from '@/lib/api';
import { Button } from '@/components/ui/button';


const SettingsPage = () => {
  const [form, setForm] = useState({
    firstName: '',
    lastName: '',
    email: '',
    phone: '',
    password: '',
  });
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    (async () => {
      const res = await api.get('/user/profile');
      setForm((prev) => ({
        ...prev,
        firstName: res.data.firstName || '',
        lastName: res.data.lastName || '',
        email: res.data.email || '',
        phone: res.data.phone || '',
      }));
      setLoading(false);
    })();
  }, []);

  const save = async () => {
    const payload = { ...form };
    if (!payload.password) delete payload.password;
    const res = await api.put('/user/profile', payload);
    // Keep localStorage user in sync (optional)
    const stored = JSON.parse(localStorage.getItem('user') || '{}');
    localStorage.setItem('user', JSON.stringify({ ...stored, ...res.data }));
    alert('Profile updated!');
  };

  if (loading) return <div className="p-4">Loading...</div>;

  return (
    <div className="p-4 space-y-4">
      <h1 className="text-xl font-bold">Settings</h1>

      <div className="bg-white p-4 rounded-lg border space-y-3">
        <input
          className="border rounded px-2 py-1 w-full"
          placeholder="First Name"
          value={form.firstName}
          onChange={(e) => setForm({ ...form, firstName: e.target.value })}
        />
        <input
          className="border rounded px-2 py-1 w-full"
          placeholder="Last Name"
          value={form.lastName}
          onChange={(e) => setForm({ ...form, lastName: e.target.value })}
        />
        <input
          className="border rounded px-2 py-1 w-full"
          placeholder="Email"
          value={form.email}
          onChange={(e) => setForm({ ...form, email: e.target.value })}
        />
        <input
          className="border rounded px-2 py-1 w-full"
          placeholder="Phone"
          value={form.phone}
          onChange={(e) => setForm({ ...form, phone: e.target.value })}
        />
        <input
          className="border rounded px-2 py-1 w-full"
          placeholder="New Password (optional)"
          type="password"
          value={form.password}
          onChange={(e) => setForm({ ...form, password: e.target.value })}
        />
      </div>

      <Button className="w-full" onClick={save}>Save</Button>
    </div>
  );
};

export default SettingsPage;
