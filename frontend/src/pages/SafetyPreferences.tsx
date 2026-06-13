import React, { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { ChevronLeft, Shield, Phone, Plus, Trash2, UserCircle2, Check, AlertTriangle } from 'lucide-react';
import api from '@/lib/api';
import { Switch } from '@/components/ui/switch';
import BottomNavigation from '@/components/layout/BottomNavigation';

type Contact = {
  _id: string;
  name: string;
  phone: string;
  relationship?: string;
};

type NewContact = { name: string; phone: string; relationship: string };

const initials = (name: string) =>
  name.trim().split(' ').filter(Boolean).slice(0, 2).map((p) => p[0].toUpperCase()).join('');

const relationshipColors: Record<string, string> = {
  parent: 'bg-orange-100 text-orange-600',
  sibling: 'bg-violet-100 text-violet-600',
  friend: 'bg-cyan-100 text-cyan-600',
  partner: 'bg-pink-100 text-pink-600',
  spouse: 'bg-pink-100 text-pink-600',
  guardian: 'bg-green-100 text-green-600',
};
const relationshipBadge = (rel?: string) => {
  if (!rel) return 'bg-gray-100 text-gray-500';
  return relationshipColors[rel.toLowerCase()] ?? 'bg-gray-100 text-gray-500';
};

const SafetyPreferences = () => {
  const [safeMode, setSafeMode] = useState(false);
  const [contacts, setContacts] = useState<Contact[]>([]);
  const [showAddForm, setShowAddForm] = useState(false);
  const [newContact, setNewContact] = useState<NewContact>({ name: '', phone: '', relationship: '' });
  const [adding, setAdding] = useState(false);
  const [toast, setToast] = useState<{ type: 'success' | 'error'; msg: string } | null>(null);
  const [deletingId, setDeletingId] = useState<string | null>(null);

  useEffect(() => {
    (async () => {
      try {
        const [prefRes, contactRes] = await Promise.all([
          api.get('/user/preferences'),
          api.get<Contact[]>('/contacts'),
        ]);
        setSafeMode(!!prefRes.data.safeMode);
        setContacts(contactRes.data);
      } catch { /* silent */ }
    })();
  }, []);

  const flashToast = (type: 'success' | 'error', msg: string) => {
    setToast({ type, msg });
    setTimeout(() => setToast(null), 3000);
  };

  const handleSafeModeToggle = async (val: boolean) => {
    setSafeMode(val);
    try {
      await api.put('/user/preferences', { safeMode: val });
    } catch {
      setSafeMode(!val);
      flashToast('error', 'Could not update Safe Mode. Try again.');
    }
  };

  const handleAdd = async () => {
    if (!newContact.name.trim() || !newContact.phone.trim()) return;
    setAdding(true);
    try {
      const res = await api.post<Contact>('/contacts', {
        name: newContact.name.trim(),
        phone: newContact.phone.trim(),
        relationship: newContact.relationship.trim() || undefined,
      });
      setContacts((prev) => [...prev, res.data]);
      setNewContact({ name: '', phone: '', relationship: '' });
      setShowAddForm(false);
      flashToast('success', `${res.data.name} added as an emergency contact.`);
    } catch {
      flashToast('error', 'Could not add contact. Please try again.');
    } finally {
      setAdding(false);
    }
  };

  const handleRemove = async (id: string, name: string) => {
    setDeletingId(id);
    try {
      await api.delete(`/contacts/${id}`);
      setContacts((prev) => prev.filter((c) => c._id !== id));
      flashToast('success', `${name} removed.`);
    } catch {
      flashToast('error', 'Could not remove contact. Try again.');
    } finally {
      setDeletingId(null);
    }
  };

  return (
    <div className="min-h-screen bg-gray-50 flex flex-col">

      {/* Header */}
      <div className="bg-white border-b border-gray-100 px-4 py-3 flex items-center gap-2">
        <Link to="/profile" className="p-2 -ml-2 rounded-xl hover:bg-gray-100 active:bg-gray-200 transition-colors">
          <ChevronLeft className="w-5 h-5 text-gray-600" />
        </Link>
        <div>
          <h1 className="text-[17px] font-semibold text-gray-900 tracking-tight leading-tight">Safety Preferences</h1>
          <p className="text-[12px] text-gray-400">Emergency contacts & safe mode</p>
        </div>
      </div>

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

      <div className="flex-1 overflow-y-auto px-4 pt-4 pb-28 space-y-5">

        {/* Safe Mode */}
        <div>
          <p className="text-[11px] font-semibold text-gray-400 uppercase tracking-widest px-1 mb-2">Safe mode</p>
          <div className="bg-white rounded-2xl shadow-subtle px-4 py-4">
            <div className="flex items-start gap-3">
              <div className="w-10 h-10 rounded-xl bg-orange-100 flex items-center justify-center flex-shrink-0">
                <Shield className="w-5 h-5 text-orange-500" />
              </div>
              <div className="flex-1">
                <p className="text-[14px] font-semibold text-gray-900 leading-tight">Enhanced Safe Mode</p>
                <p className="text-[12px] text-gray-400 mt-0.5 leading-snug">
                  Increases alert sensitivity, enables auto check-ins, and notifies your emergency contacts if you miss a check-in.
                </p>
              </div>
              <Switch checked={safeMode} onCheckedChange={handleSafeModeToggle} className="flex-shrink-0 mt-0.5" />
            </div>
            {safeMode && (
              <div className="mt-3 pt-3 border-t border-orange-100 flex items-center gap-2 text-[12px] text-orange-600 font-medium">
                <div className="w-2 h-2 rounded-full bg-orange-400 animate-pulse" />
                Safe Mode is active
              </div>
            )}
          </div>
        </div>

        {/* Emergency Contacts */}
        <div>
          <div className="flex items-center justify-between px-1 mb-2">
            <p className="text-[11px] font-semibold text-gray-400 uppercase tracking-widest">Emergency contacts</p>
            <span className="text-[11px] text-gray-400">{contacts.length}/5</span>
          </div>

          <div className="bg-white rounded-2xl shadow-subtle overflow-hidden">
            {contacts.length === 0 && !showAddForm ? (
              <div className="flex flex-col items-center py-10 px-6 text-center">
                <div className="w-14 h-14 rounded-full bg-gray-100 flex items-center justify-center mb-3">
                  <UserCircle2 className="w-7 h-7 text-gray-300" />
                </div>
                <p className="text-[14px] font-semibold text-gray-700">No emergency contacts yet</p>
                <p className="text-[12px] text-gray-400 mt-1 leading-snug max-w-[220px]">
                  Add people SafeRoute can notify if you trigger an SOS or miss a check-in.
                </p>
              </div>
            ) : (
              <div className="divide-y divide-gray-100">
                {contacts.map((c) => (
                  <div key={c._id} className="flex items-center gap-3 px-4 py-3.5">
                    <div className="w-10 h-10 rounded-full bg-cyan-500 flex items-center justify-center flex-shrink-0">
                      <span className="text-white text-[13px] font-bold select-none">{initials(c.name)}</span>
                    </div>
                    <div className="flex-1 min-w-0">
                      <p className="text-[14px] font-semibold text-gray-900 leading-tight truncate">{c.name}</p>
                      <div className="flex items-center gap-2 mt-0.5">
                        <p className="text-[12px] text-gray-400 flex items-center gap-1">
                          <Phone className="w-3 h-3" />{c.phone}
                        </p>
                        {c.relationship && (
                          <span className={`text-[10px] font-semibold px-1.5 py-0.5 rounded-full capitalize ${relationshipBadge(c.relationship)}`}>
                            {c.relationship}
                          </span>
                        )}
                      </div>
                    </div>
                    <button
                      onClick={() => handleRemove(c._id, c.name)}
                      disabled={deletingId === c._id}
                      className="w-8 h-8 rounded-lg bg-red-50 hover:bg-red-100 active:bg-red-200 flex items-center justify-center transition-colors flex-shrink-0"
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
                <p className="text-[13px] font-semibold text-gray-700">New contact</p>
                <input
                  className="w-full px-4 py-3 rounded-xl border border-gray-200 bg-gray-50 text-[14px] placeholder:text-gray-400 focus:outline-none focus:ring-2 focus:ring-cyan-400 focus:bg-white transition-all"
                  placeholder="Full name"
                  value={newContact.name}
                  onChange={(e) => setNewContact({ ...newContact, name: e.target.value })}
                />
                <input
                  className="w-full px-4 py-3 rounded-xl border border-gray-200 bg-gray-50 text-[14px] placeholder:text-gray-400 focus:outline-none focus:ring-2 focus:ring-cyan-400 focus:bg-white transition-all"
                  placeholder="Phone number"
                  type="tel"
                  value={newContact.phone}
                  onChange={(e) => setNewContact({ ...newContact, phone: e.target.value })}
                />
                <input
                  className="w-full px-4 py-3 rounded-xl border border-gray-200 bg-gray-50 text-[14px] placeholder:text-gray-400 focus:outline-none focus:ring-2 focus:ring-cyan-400 focus:bg-white transition-all"
                  placeholder="Relationship (e.g. Parent, Friend)"
                  value={newContact.relationship}
                  onChange={(e) => setNewContact({ ...newContact, relationship: e.target.value })}
                />
                <div className="flex gap-2">
                  <button
                    onClick={() => { setShowAddForm(false); setNewContact({ name: '', phone: '', relationship: '' }); }}
                    className="flex-1 py-3 rounded-xl border border-gray-200 text-[13px] font-semibold text-gray-500 hover:bg-gray-50 transition-colors"
                  >
                    Cancel
                  </button>
                  <button
                    onClick={handleAdd}
                    disabled={adding || !newContact.name.trim() || !newContact.phone.trim()}
                    className="flex-1 py-3 rounded-xl bg-cyan-500 text-white text-[13px] font-semibold disabled:bg-gray-200 disabled:text-gray-400 hover:bg-cyan-600 active:bg-cyan-700 transition-colors"
                  >
                    {adding ? 'Adding…' : 'Add contact'}
                  </button>
                </div>
              </div>
            )}

            {/* Add button */}
            {!showAddForm && contacts.length < 5 && (
              <button
                onClick={() => setShowAddForm(true)}
                className="w-full flex items-center justify-center gap-2 py-3.5 border-t border-gray-100 text-[13px] font-semibold text-cyan-600 hover:bg-gray-50 active:bg-gray-100 transition-colors"
              >
                <Plus className="w-4 h-4" />
                Add emergency contact
              </button>
            )}
          </div>

          <p className="text-[11px] text-gray-400 mt-2 px-1 leading-snug">
            These contacts can also be managed from the Safe Check-in page.
          </p>
        </div>

      </div>

      <BottomNavigation />
    </div>
  );
};

export default SafetyPreferences;
