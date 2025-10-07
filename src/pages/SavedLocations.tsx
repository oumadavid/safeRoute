import React, { useEffect, useState } from 'react';
import api from '@/lib/api';
import { Button } from '@/components/ui/button';

type Location = { _id?: string; name: string; address?: string; lat?: number; lng?: number };

const SavedLocations = () => {
  const [locations, setLocations] = useState<Location[]>([]);
  const [loading, setLoading] = useState(true);
  const [newLoc, setNewLoc] = useState<Location>({ name: '', address: '' });

  const fetchLocations = async () => {
    const res = await api.get('/user/locations');
    setLocations(res.data);
    setLoading(false);
  };

  useEffect(() => {
    fetchLocations();
  }, []);

  const add = async () => {
    if (!newLoc.name) return;
    const res = await api.post('/user/locations', newLoc);
    setLocations([...locations, res.data]);
    setNewLoc({ name: '', address: '' });
  };

  const remove = async (id?: string) => {
    if (!id) return;
    await api.delete(`/user/locations/${id}`);
    setLocations(locations.filter((l) => l._id !== id));
  };

  if (loading) return <div className="p-4">Loading...</div>;

  return (
    <div className="p-4 space-y-4">
      <h1 className="text-xl font-bold">Saved Locations</h1>

      <div className="bg-white p-4 rounded-lg border space-y-2">
        {locations.map((loc) => (
          <div key={loc._id} className="flex items-center justify-between">
            <div>
              <div className="font-medium">{loc.name}</div>
              {loc.address && <div className="text-sm text-gray-500">{loc.address}</div>}
            </div>
            <button className="text-red-600" onClick={() => remove(loc._id)}>Remove</button>
          </div>
        ))}
      </div>

      <div className="bg-white p-4 rounded-lg border">
        <h2 className="font-medium mb-2">Add Location</h2>
        <div className="flex flex-col gap-2">
          <input
            className="border rounded px-2 py-1"
            placeholder="Name (e.g., Home)"
            value={newLoc.name}
            onChange={(e) => setNewLoc({ ...newLoc, name: e.target.value })}
          />
          <input
            className="border rounded px-2 py-1"
            placeholder="Address (optional)"
            value={newLoc.address}
            onChange={(e) => setNewLoc({ ...newLoc, address: e.target.value })}
          />
          <Button onClick={add}>Add</Button>
        </div>
      </div>
    </div>
  );
};

export default SavedLocations;
