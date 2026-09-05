import React, { useEffect, useState } from 'react';
import { Home, Briefcase, MapPin, Plus, Trash2, Check, AlertTriangle } from 'lucide-react';
import api from '@/lib/api';
import PageHeader from '@/components/layout/PageHeader';

type SavedLocation = { _id?: string; name: string; address?: string; lat?: number; lng?: number };

const quickPinConfig = [
  { key: 'Home', icon: Home, iconBg: 'bg-cyan-100', iconColor: 'text-cyan-600', placeholder: 'e.g. Gachororo Estate, Juja' },
  { key: 'Work', icon: Briefcase, iconBg: 'bg-violet-100', iconColor: 'text-violet-500', placeholder: 'e.g. JKUAT Main Campus' },
];

const SavedLocations = () => {
  const [locations, setLocations] = useState<SavedLocation[]>([]);
  const [showAddForm, setShowAddForm] = useState(false);
  const [newLoc, setNewLoc] = useState<SavedLocation>({ name: '', address: '' });
  const [adding, setAdding] = useState(false);
  const [deletingId, setDeletingId] = useState<string | null>(null);
  const [editingPin, setEditingPin] = useState<string | null>(null);
  const [pinAddress, setPinAddress] = useState('');
  const [toast, setToast] = useState<{ type: 'success' | 'error'; msg: string } | null>(null);

  useEffect(() => {
    (async () => {
      try {
        const res = await api.get('/user/locations');
        setLocations(res.data);
      } catch { /* silent */ }
    })();
  }, []);

  const flashToast = (type: 'success' | 'error', msg: string) => {
    setToast({ type, msg });
    setTimeout(() => setToast(null), 3000);
  };

  const getPin = (key: string) => locations.find((l) => l.name === key);

  const savePin = async (key: string, coords?: { lat: number; lng: number }) => {
    if (!pinAddress.trim() && !coords) return;
    const existing = getPin(key);
    try {
      if (existing?._id) {
        await api.delete(`/user/locations/${existing._id}`);
      }
      const res = await api.post('/user/locations', {
        name: key,
        address: pinAddress.trim() || key,
        ...(coords ? { lat: coords.lat, lng: coords.lng } : {}),
      });
      setLocations((prev) => {
        const filtered = existing ? prev.filter((l) => l._id !== existing._id) : prev;
        return [...filtered, res.data];
      });
      setEditingPin(null);
      setPinAddress('');
      flashToast('success', `${key} location saved.`);
    } catch {
      flashToast('error', 'Could not save location. Try again.');
    }
  };

  const handleAdd = async () => {
    if (!newLoc.name.trim()) return;
    setAdding(true);
    try {
      const res = await api.post('/user/locations', newLoc);
      setLocations((prev) => [...prev, res.data]);
      setNewLoc({ name: '', address: '' });
      setShowAddForm(false);
      flashToast('success', `"${res.data.name}" saved.`);
    } catch {
      flashToast('error', 'Could not add location. Try again.');
    } finally {
      setAdding(false);
    }
  };

  const handleRemove = async (loc: SavedLocation) => {
    if (!loc._id) return;
    setDeletingId(loc._id);
    try {
      await api.delete(`/user/locations/${loc._id}`);
      setLocations((prev) => prev.filter((l) => l._id !== loc._id));
      flashToast('success', `"${loc.name}" removed.`);
    } catch {
      flashToast('error', 'Could not remove location. Try again.');
    } finally {
      setDeletingId(null);
    }
  };

  const customLocations = locations.filter((l) => l.name !== 'Home' && l.name !== 'Work');

  return (
    <div className="app-page">
      <PageHeader title="Saved Locations" subtitle="Home, work and favourite places" backTo="/profile" />

      {/* Toast */}
      {toast && (
        <div className={`mx-4 mt-3 px-4 py-3 rounded-xl text-[13px] font-medium flex items-center gap-2 ${
          toast.type === 'success'
            ? 'bg-green-50 text-green-700 border border-green-200'
            : 'bg-red-50 text-red-700 border border-red-200'
        }`}>
          {toast.type === 'success' ? <Check className="w-4 h-4 flex-shrink-0" /> : <AlertTriangle className="w-4 h-4 flex-shrink-0" />}
          {toast.msg}
        </div>
      )}

      <div className="flex-1 overflow-y-auto px-4 pt-4 pb-6 space-y-5">

        {/* Quick pins */}
        <div>
          <p className="text-[11px] font-semibold text-gray-400 uppercase tracking-widest px-1 mb-2">Quick pins</p>
          <div className="space-y-2">
            {quickPinConfig.map((pin) => {
              const existing = getPin(pin.key);
              const isEditing = editingPin === pin.key;
              return (
                <div key={pin.key} className="bg-white rounded-2xl shadow-subtle overflow-hidden">
                  <div className="flex items-center gap-3.5 px-4 py-3.5">
                    <div className={`w-10 h-10 rounded-xl flex items-center justify-center flex-shrink-0 ${pin.iconBg}`}>
                      <pin.icon className={`w-5 h-5 ${pin.iconColor}`} />
                    </div>
                    <div className="flex-1 min-w-0">
                      <p className="text-[14px] font-semibold text-gray-900 leading-tight">{pin.key}</p>
                      <p className="text-[12px] text-gray-400 mt-0.5 truncate">
                        {existing?.address ? existing.address : 'Not set'}
                      {existing && existing.lat == null && (
                        <span className="text-amber-500"> · no map pin</span>
                      )}
                      </p>
                    </div>
                    <button
                      onClick={() => {
                        if (isEditing) { setEditingPin(null); setPinAddress(''); }
                        else { setEditingPin(pin.key); setPinAddress(existing?.address || ''); }
                      }}
                      className="text-[12px] font-semibold text-cyan-600 bg-cyan-50 hover:bg-cyan-100 px-3 py-1.5 rounded-lg transition-colors flex-shrink-0"
                    >
                      {isEditing ? 'Cancel' : existing ? 'Edit' : 'Set'}
                    </button>
                  </div>

                  {isEditing && (
                    <div className="px-4 pb-4 pt-1 border-t border-gray-100 space-y-2">
                      <input
                        className="w-full px-4 py-3 rounded-xl border border-gray-200 bg-gray-50 text-[14px] placeholder:text-gray-400 focus:outline-none focus:ring-2 focus:ring-cyan-400 focus:bg-white transition-all"
                        placeholder={pin.placeholder}
                        value={pinAddress}
                        onChange={(e) => setPinAddress(e.target.value)}
                        autoFocus
                      />
                      <button
                        onClick={() => savePin(pin.key)}
                        disabled={!pinAddress.trim()}
                        className="w-full py-3 rounded-xl bg-cyan-500 hover:bg-cyan-600 active:bg-cyan-700 text-white text-[13px] font-semibold disabled:bg-gray-100 disabled:text-gray-400 transition-colors"
                      >
                        Save {pin.key}
                      </button>
                      <button
                        type="button"
                        onClick={() => {
                          if (!navigator.geolocation) {
                            flashToast('error', 'GPS is not available on this device.');
                            return;
                          }
                          navigator.geolocation.getCurrentPosition(
                            (pos) => {
                              const lat = pos.coords.latitude;
                              const lng = pos.coords.longitude;
                              setPinAddress((prev) => prev || `${lat.toFixed(5)}, ${lng.toFixed(5)}`);
                              savePin(pin.key, { lat, lng });
                            },
                            () => flashToast('error', 'Could not read GPS. Enable location and try again.'),
                            { enableHighAccuracy: true, timeout: 8000 }
                          );
                        }}
                        className="w-full py-3 rounded-xl border border-cyan-200 text-cyan-700 text-[13px] font-semibold hover:bg-cyan-50 transition-colors"
                      >
                        Use current GPS
                      </button>
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        </div>

        {/* Other places */}
        <div>
          <p className="text-[11px] font-semibold text-gray-400 uppercase tracking-widest px-1 mb-2">Other places</p>
          <div className="bg-white rounded-2xl shadow-subtle overflow-hidden">
            {customLocations.length === 0 && !showAddForm ? (
              <div className="flex flex-col items-center py-8 px-6 text-center">
                <div className="w-12 h-12 rounded-full bg-gray-100 flex items-center justify-center mb-2">
                  <MapPin className="w-6 h-6 text-gray-300" />
                </div>
                <p className="text-[13px] font-semibold text-gray-600">No other places saved</p>
                <p className="text-[12px] text-gray-400 mt-1">Add frequently visited spots for quick access when planning routes.</p>
              </div>
            ) : (
              <div className="divide-y divide-gray-100">
                {customLocations.map((loc) => (
                  <div key={loc._id} className="flex items-center gap-3.5 px-4 py-3.5">
                    <div className="w-9 h-9 rounded-xl bg-gray-100 flex items-center justify-center flex-shrink-0">
                      <MapPin className="w-4 h-4 text-gray-400" />
                    </div>
                    <div className="flex-1 min-w-0">
                      <p className="text-[14px] font-semibold text-gray-900 leading-tight truncate">{loc.name}</p>
                      {loc.address && (
                        <p className="text-[12px] text-gray-400 mt-0.5 truncate">{loc.address}</p>
                      )}
                    </div>
                    <button
                      onClick={() => handleRemove(loc)}
                      disabled={deletingId === loc._id}
                      className="w-8 h-8 rounded-lg bg-red-50 hover:bg-red-100 flex items-center justify-center transition-colors flex-shrink-0"
                    >
                      <Trash2 className="w-3.5 h-3.5 text-red-500" />
                    </button>
                  </div>
                ))}
              </div>
            )}

            {/* Add form */}
            {showAddForm && (
              <div className="px-4 pb-4 pt-3 border-t border-gray-100 space-y-3">
                <p className="text-[13px] font-semibold text-gray-700">New place</p>
                <input
                  className="w-full px-4 py-3 rounded-xl border border-gray-200 bg-gray-50 text-[14px] placeholder:text-gray-400 focus:outline-none focus:ring-2 focus:ring-cyan-400 focus:bg-white transition-all"
                  placeholder="Name (e.g. Gym, Mosque)"
                  value={newLoc.name}
                  onChange={(e) => setNewLoc({ ...newLoc, name: e.target.value })}
                  autoFocus
                />
                <input
                  className="w-full px-4 py-3 rounded-xl border border-gray-200 bg-gray-50 text-[14px] placeholder:text-gray-400 focus:outline-none focus:ring-2 focus:ring-cyan-400 focus:bg-white transition-all"
                  placeholder="Address (optional)"
                  value={newLoc.address}
                  onChange={(e) => setNewLoc({ ...newLoc, address: e.target.value })}
                />
                <div className="flex gap-2">
                  <button
                    onClick={() => { setShowAddForm(false); setNewLoc({ name: '', address: '' }); }}
                    className="flex-1 py-3 rounded-xl border border-gray-200 text-[13px] font-semibold text-gray-500 hover:bg-gray-50 transition-colors"
                  >
                    Cancel
                  </button>
                  <button
                    onClick={handleAdd}
                    disabled={adding || !newLoc.name.trim()}
                    className="flex-1 py-3 rounded-xl bg-cyan-500 text-white text-[13px] font-semibold disabled:bg-gray-200 disabled:text-gray-400 hover:bg-cyan-600 transition-colors"
                  >
                    {adding ? 'Saving…' : 'Save place'}
                  </button>
                </div>
              </div>
            )}

            {!showAddForm && (
              <button
                onClick={() => setShowAddForm(true)}
                className="w-full flex items-center justify-center gap-2 py-3.5 border-t border-gray-100 text-[13px] font-semibold text-cyan-600 hover:bg-gray-50 active:bg-gray-100 transition-colors"
              >
                <Plus className="w-4 h-4" />
                Add a place
              </button>
            )}
          </div>
        </div>

      </div>
    </div>
  );
};

export default SavedLocations;
