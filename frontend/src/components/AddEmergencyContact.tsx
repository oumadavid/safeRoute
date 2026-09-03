import React, { useEffect, useState } from 'react';
import { X, BookUser, Loader2 } from 'lucide-react';
import api from '@/lib/api';
import { canUseContactPicker, toE164Kenya } from '@/lib/phone';

export type EmergencyContact = {
  _id: string;
  name: string;
  phone: string;
  email?: string;
  relationship?: string;
};

type Props = {
  isOpen: boolean;
  onClose: () => void;
  onAdded: (contact: EmergencyContact) => void;
};

type FormState = {
  name: string;
  phone: string;
  email: string;
  relationship: string;
};

const emptyForm: FormState = { name: '', phone: '', email: '', relationship: '' };

interface ContactsManager {
  select(
    properties: string[],
    options?: { multiple?: boolean }
  ): Promise<Array<{
    name?: string[] | string;
    tel?: string[] | string;
    email?: string[] | string;
  }>>;
}

declare global {
  interface Navigator {
    contacts?: ContactsManager;
  }
}

const first = (value?: string[] | string) => {
  if (!value) return '';
  return Array.isArray(value) ? (value[0] ?? '') : value;
};

const AddEmergencyContact: React.FC<Props> = ({ isOpen, onClose, onAdded }) => {
  const [form, setForm] = useState<FormState>(emptyForm);
  const [saving, setSaving] = useState(false);
  const [picking, setPicking] = useState(false);
  const [error, setError] = useState('');
  const pickerAvailable = canUseContactPicker();

  useEffect(() => {
    if (isOpen) {
      setForm(emptyForm);
      setError('');
      setSaving(false);
      setPicking(false);
    }
  }, [isOpen]);

  if (!isOpen) return null;

  const pickFromPhone = async () => {
    if (!navigator.contacts) {
      setError('This browser cannot open your phone book. Enter the details below.');
      return;
    }
    setPicking(true);
    setError('');
    try {
      let results: Awaited<ReturnType<ContactsManager['select']>> = [];
      try {
        results = await navigator.contacts.select(['name', 'tel', 'email'], { multiple: false });
      } catch {
        results = await navigator.contacts.select(['name', 'tel'], { multiple: false });
      }
      if (!results.length) return;
      const picked = results[0];
      const name = first(picked.name).trim();
      const phone = first(picked.tel).trim();
      if (!name || !phone) {
        setError('That contact needs a name and a phone number. You can type them below.');
        setForm((prev) => ({
          ...prev,
          name: name || prev.name,
          phone: phone || prev.phone,
          email: first(picked.email) || prev.email,
        }));
        return;
      }
      setForm({
        name,
        phone,
        email: first(picked.email),
        relationship: '',
      });
    } catch {
      // User cancelled the picker — keep the form open
    } finally {
      setPicking(false);
    }
  };

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!form.name.trim() || !form.phone.trim()) {
      setError('Name and phone number are required.');
      return;
    }
    setSaving(true);
    setError('');
    try {
      const res = await api.post<EmergencyContact>('/contacts', {
        name: form.name.trim(),
        phone: toE164Kenya(form.phone),
        email: form.email.trim() || undefined,
        relationship: form.relationship.trim() || undefined,
      });
      onAdded(res.data);
      onClose();
    } catch (err: unknown) {
      const message =
        (err as { response?: { data?: { message?: string } } })?.response?.data?.message ||
        'Could not save this contact. Please try again.';
      setError(message);
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-black/50 p-4">
      <div className="bg-white rounded-3xl w-full max-w-md p-5 shadow-xl">
        <div className="flex items-center justify-between mb-4">
          <h2 className="text-[17px] font-bold text-gray-900">Add emergency contact</h2>
          <button
            type="button"
            onClick={onClose}
            className="w-8 h-8 rounded-xl hover:bg-gray-100 flex items-center justify-center"
            aria-label="Close"
          >
            <X className="w-4 h-4 text-gray-500" />
          </button>
        </div>

        {pickerAvailable && (
          <button
            type="button"
            onClick={pickFromPhone}
            disabled={picking || saving}
            className="w-full h-11 rounded-xl bg-cyan-50 text-cyan-700 text-[13px] font-bold flex items-center justify-center gap-2 hover:bg-cyan-100 disabled:opacity-60 mb-3"
          >
            {picking ? <Loader2 className="w-4 h-4 animate-spin" /> : <BookUser className="w-4 h-4" />}
            {picking ? 'Opening contacts…' : 'Pick from phone'}
          </button>
        )}

        <p className="text-[12px] text-gray-400 mb-3">
          {pickerAvailable
            ? 'Or type their details below. Phone book access works on Chrome for Android.'
            : 'Phone book access is not available here (including iPhone). Type their details below.'}
        </p>

        <form onSubmit={handleSave} className="space-y-2.5">
          <input
            className="w-full px-4 py-3 rounded-xl border border-gray-200 bg-gray-50 text-[14px] placeholder:text-gray-400 focus:outline-none focus:ring-2 focus:ring-cyan-400 focus:bg-white"
            placeholder="Full name"
            value={form.name}
            onChange={(e) => setForm({ ...form, name: e.target.value })}
            autoComplete="name"
          />
          <input
            className="w-full px-4 py-3 rounded-xl border border-gray-200 bg-gray-50 text-[14px] placeholder:text-gray-400 focus:outline-none focus:ring-2 focus:ring-cyan-400 focus:bg-white"
            placeholder="Phone number"
            type="tel"
            value={form.phone}
            onChange={(e) => setForm({ ...form, phone: e.target.value })}
            autoComplete="tel"
          />
          <input
            className="w-full px-4 py-3 rounded-xl border border-gray-200 bg-gray-50 text-[14px] placeholder:text-gray-400 focus:outline-none focus:ring-2 focus:ring-cyan-400 focus:bg-white"
            placeholder="Email (optional — for alerts)"
            type="email"
            value={form.email}
            onChange={(e) => setForm({ ...form, email: e.target.value })}
            autoComplete="email"
          />
          <input
            className="w-full px-4 py-3 rounded-xl border border-gray-200 bg-gray-50 text-[14px] placeholder:text-gray-400 focus:outline-none focus:ring-2 focus:ring-cyan-400 focus:bg-white"
            placeholder="Relationship (e.g. Parent, Friend)"
            value={form.relationship}
            onChange={(e) => setForm({ ...form, relationship: e.target.value })}
          />

          {error && (
            <p className="text-[13px] text-red-600 bg-red-50 border border-red-200 rounded-xl px-3 py-2">
              {error}
            </p>
          )}

          <div className="flex gap-2 pt-1">
            <button
              type="button"
              onClick={onClose}
              className="flex-1 h-11 rounded-xl border border-gray-200 text-[13px] font-semibold text-gray-600 hover:bg-gray-50"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={saving || !form.name.trim() || !form.phone.trim()}
              className="flex-1 h-11 rounded-xl bg-cyan-500 text-white text-[13px] font-bold hover:bg-cyan-600 disabled:bg-gray-200 disabled:text-gray-400 flex items-center justify-center gap-2"
            >
              {saving && <Loader2 className="w-4 h-4 animate-spin" />}
              {saving ? 'Saving…' : 'Save contact'}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
};

export default AddEmergencyContact;
