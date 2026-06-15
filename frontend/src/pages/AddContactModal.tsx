import React, { useState } from 'react';
import { X, BookUser, User, Phone, Mail } from 'lucide-react';
import { Button } from '@/components/ui/button';
import api from '@/lib/api';

interface AddContactModalProps {
  isOpen: boolean;
  onClose: () => void;
  onContactAdded: () => void;
}

interface ContactsManager {
  select(properties: string[], options?: { multiple?: boolean }): Promise<Array<{
    name?: string[];
    tel?: string[];
    email?: string[];
  }>>;
}

declare global {
  interface Navigator {
    contacts?: ContactsManager;
  }
}

interface PickedContact {
  name: string;
  phone: string;
  email: string;
}

const hasContactsApi = typeof navigator !== 'undefined' && 'contacts' in navigator;

const AddContactModal: React.FC<AddContactModalProps> = ({ isOpen, onClose, onContactAdded }) => {
  const [picked, setPicked] = useState<PickedContact | null>(null);
  const [isLoading, setIsLoading] = useState(false);
  const [isPicking, setIsPicking] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const handleClose = () => {
    setPicked(null);
    setError(null);
    onClose();
  };

  const pickFromContacts = async () => {
    if (!navigator.contacts) return;
    setIsPicking(true);
    setError(null);
    try {
      const results = await navigator.contacts.select(['name', 'tel', 'email'], { multiple: false });
      if (results.length > 0) {
        const c = results[0];
        const name = c.name?.[0] ?? '';
        const phone = c.tel?.[0] ?? '';
        if (!name || !phone) {
          setError('Selected contact must have a name and phone number.');
          return;
        }
        setPicked({ name, phone, email: c.email?.[0] ?? '' });
      }
    } catch {
      // User dismissed the picker
    } finally {
      setIsPicking(false);
    }
  };

  const handleSave = async () => {
    if (!picked) return;
    setIsLoading(true);
    setError(null);
    try {
      await api.post('/contacts', {
        name: picked.name,
        phone: picked.phone,
        email: picked.email,
      });
      onContactAdded();
      handleClose();
    } catch (err: unknown) {
      if (typeof err === 'object' && err !== null && 'response' in err) {
        const e = err as { response?: { data?: { message?: string } } };
        setError(e.response?.data?.message || 'Failed to add contact.');
      } else {
        setError('Failed to add contact.');
      }
    } finally {
      setIsLoading(false);
    }
  };

  if (!isOpen) return null;

  return (
    <div className="fixed inset-0 bg-black bg-opacity-50 flex items-center justify-center p-4 z-50">
      <div className="bg-white rounded-lg w-full max-w-md p-6">
        <div className="flex justify-between items-center mb-6">
          <h2 className="text-xl font-bold">Add Emergency Contact</h2>
          <button onClick={handleClose} className="p-1 hover:bg-gray-100 rounded" aria-label="Close modal">
            <X className="w-5 h-5" />
          </button>
        </div>

        {error && <div className="text-red-600 text-sm mb-4">{error}</div>}

        {!hasContactsApi ? (
          <div className="text-center py-6 space-y-2">
            <BookUser className="w-10 h-10 mx-auto text-gray-300" />
            <p className="text-gray-500 text-sm">
              Phone contacts are not supported on this browser.
            </p>
            <p className="text-gray-400 text-xs">
              Use Chrome on Android or Safari on iOS to add contacts.
            </p>
          </div>
        ) : picked ? (
          <div className="space-y-4">
            <div className="rounded-lg border border-gray-200 p-4 space-y-3">
              <div className="flex items-center gap-3">
                <User className="w-4 h-4 text-gray-400 shrink-0" />
                <span className="font-medium">{picked.name}</span>
              </div>
              <div className="flex items-center gap-3">
                <Phone className="w-4 h-4 text-gray-400 shrink-0" />
                <span className="text-gray-700">{picked.phone}</span>
              </div>
              {picked.email && (
                <div className="flex items-center gap-3">
                  <Mail className="w-4 h-4 text-gray-400 shrink-0" />
                  <span className="text-gray-700">{picked.email}</span>
                </div>
              )}
            </div>

            <div className="flex gap-3">
              <Button
                onClick={handleSave}
                disabled={isLoading}
                className="flex-1 bg-cyan-500 hover:bg-cyan-600 text-white"
              >
                {isLoading ? 'Saving…' : 'Add Contact'}
              </Button>
              <Button
                type="button"
                onClick={() => { setPicked(null); setError(null); }}
                variant="outline"
                disabled={isLoading}
                className="flex-1"
              >
                Pick Different
              </Button>
            </div>
          </div>
        ) : (
          <div className="space-y-4">
            <p className="text-sm text-gray-500 text-center">
              Select someone from your phone contacts to add as an emergency contact.
            </p>
            <Button
              type="button"
              onClick={pickFromContacts}
              disabled={isPicking}
              className="w-full flex items-center justify-center gap-2 bg-cyan-500 hover:bg-cyan-600 text-white"
            >
              <BookUser className="w-4 h-4" />
              {isPicking ? 'Opening contacts…' : 'Pick from Phone Contacts'}
            </Button>
            <Button
              type="button"
              onClick={handleClose}
              variant="outline"
              className="w-full"
            >
              Cancel
            </Button>
          </div>
        )}
      </div>
    </div>
  );
};

export default AddContactModal;
