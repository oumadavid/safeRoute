import React, { useEffect, useState } from 'react';
import api from '@/lib/api';
import { Button } from '@/components/ui/button';

const NotificationsPage = () => {
  const [email, setEmail] = useState(true);
  const [sms, setSms] = useState(false);
  const [push, setPush] = useState(true);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    (async () => {
      const res = await api.get('/user/notifications');
      setEmail(!!res.data.email);
      setSms(!!res.data.sms);
      setPush(!!res.data.push);
      setLoading(false);
    })();
  }, []);

  const save = async () => {
    await api.put('/user/notifications', { email, sms, push });
    alert('Notification settings saved!');
  };

  if (loading) return <div className="p-4">Loading...</div>;

  return (
    <div className="p-4 space-y-4">
      <h1 className="text-xl font-bold">Notifications</h1>

      <div className="bg-white p-4 rounded-lg border space-y-2">
        <label className="flex items-center gap-2">
          <input type="checkbox" checked={email} onChange={(e) => setEmail(e.target.checked)} />
          Email notifications
        </label>
        <label className="flex items-center gap-2">
          <input type="checkbox" checked={sms} onChange={(e) => setSms(e.target.checked)} />
          SMS notifications
        </label>
        <label className="flex items-center gap-2">
          <input type="checkbox" checked={push} onChange={(e) => setPush(e.target.checked)} />
          Push notifications
        </label>
      </div>

      <Button className="w-full" onClick={save}>Save</Button>
    </div>
  );
};

export default NotificationsPage;
