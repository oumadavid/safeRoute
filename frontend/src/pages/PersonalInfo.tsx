import React, { useEffect, useState } from 'react';
import { Pencil, X, Check, AlertTriangle } from 'lucide-react';
import api from '@/lib/api';
import PageHeader from '@/components/layout/PageHeader';

type Info = { firstName: string; lastName: string; email: string; phone: string };
type WithPassword = Info & { password: string; currentPassword: string };

const empty: WithPassword = { firstName: '', lastName: '', email: '', phone: '', password: '', currentPassword: '' };

const readCache = (): Info => {
  try {
    const u = JSON.parse(localStorage.getItem('user') || '{}');
    return { firstName: u.firstName || '', lastName: u.lastName || '', email: u.email || '', phone: u.phone || '' };
  } catch { return { firstName: '', lastName: '', email: '', phone: '' }; }
};

const Field = ({ label, value }: { label: string; value: string }) => (
  <div className="px-4 py-3.5 flex items-center gap-3">
    <p className="w-28 flex-shrink-0 text-[12px] font-semibold text-gray-400 uppercase tracking-wide">{label}</p>
    <p className="flex-1 text-[14px] text-gray-900 font-medium truncate">{value || <span className="text-gray-300 font-normal">Not set</span>}</p>
  </div>
);

const EditField = ({
  label, value, onChange, type = 'text', placeholder,
}: {
  label: string; value: string; onChange: (v: string) => void;
  type?: string; placeholder?: string;
}) => (
  <div>
    <label className="block text-[12px] font-semibold text-gray-500 uppercase tracking-wide mb-1.5">{label}</label>
    <input
      type={type}
      value={value}
      onChange={(e) => onChange(e.target.value)}
      placeholder={placeholder}
      autoComplete="off"
      className="w-full px-4 py-3 rounded-xl border border-gray-200 bg-gray-50 text-[14px] text-gray-900 placeholder:text-gray-400 focus:outline-none focus:ring-2 focus:ring-cyan-400 focus:border-transparent focus:bg-white transition-all"
    />
  </div>
);

const getInitials = (f: string, l: string) => {
  const a = f.trim()[0] || '', b = l.trim()[0] || '';
  return (a + b).toUpperCase() || '?';
};

const PersonalInfo = () => {
  const [info, setInfo] = useState<Info>(readCache);
  const [form, setForm] = useState<WithPassword>(empty);
  const [editing, setEditing] = useState(false);
  const [saving, setSaving] = useState(false);
  const [toast, setToast] = useState<{ type: 'success' | 'error'; msg: string } | null>(null);

  useEffect(() => {
    (async () => {
      try {
        const res = await api.get('/user/profile');
        const fresh: Info = {
          firstName: res.data.firstName || '',
          lastName: res.data.lastName || '',
          email: res.data.email || '',
          phone: res.data.phone || '',
        };
        setInfo(fresh);
        const stored = JSON.parse(localStorage.getItem('user') || '{}');
        localStorage.setItem('user', JSON.stringify({ ...stored, ...fresh }));
      } catch { /* keep cache */ }
    })();
  }, []);

  const startEdit = () => {
    setForm({ ...info, password: '' });
    setEditing(true);
  };

  const cancelEdit = () => {
    setEditing(false);
    setForm(empty);
  };

  const flashToast = (type: 'success' | 'error', msg: string) => {
    setToast({ type, msg });
    setTimeout(() => setToast(null), 3500);
  };

  const save = async () => {
    if (saving) return;
    setSaving(true);
    try {
      const payload: Partial<WithPassword> = { ...form };
      if (!payload.password?.trim()) {
        delete payload.password;
        delete payload.currentPassword;
      }
      const res = await api.put('/user/profile', payload);
      const updated: Info = {
        firstName: res.data.firstName || '',
        lastName: res.data.lastName || '',
        email: res.data.email || '',
        phone: res.data.phone || '',
      };
      setInfo(updated);
      const stored = JSON.parse(localStorage.getItem('user') || '{}');
      localStorage.setItem('user', JSON.stringify({ ...stored, ...updated, emailVerified: res.data.emailVerified }));
      setEditing(false);
      setForm(empty);
      flashToast(
        'success',
        res.data.needsReverify
          ? 'Profile updated. Check your new inbox to verify the email change.'
          : 'Profile updated successfully.'
      );
    } catch (err: unknown) {
      const msg = (err as { response?: { data?: { message?: string } } })?.response?.data?.message;
      flashToast('error', msg || 'Could not save changes. Please try again.');
    } finally {
      setSaving(false);
    }
  };

  const fullName = [info.firstName, info.lastName].filter(Boolean).join(' ') || 'Your name';

  return (
    <div className="app-page">
      <PageHeader
        title="Personal Information"
        subtitle="Your account details"
        backTo="/settings"
        right={
          !editing ? (
            <button
              onClick={startEdit}
              className="flex items-center gap-1.5 text-[13px] font-semibold text-cyan-600 bg-cyan-50 hover:bg-cyan-100 active:bg-cyan-200 px-3 py-1.5 rounded-lg transition-colors"
            >
              <Pencil className="w-3.5 h-3.5" />
              Edit
            </button>
          ) : (
            <button
              onClick={cancelEdit}
              className="flex items-center gap-1.5 text-[13px] font-semibold text-gray-500 bg-gray-100 hover:bg-gray-200 px-3 py-1.5 rounded-lg transition-colors"
            >
              <X className="w-3.5 h-3.5" />
              Cancel
            </button>
          )
        }
      />

      {/* Toast */}
      {toast && (
        <div className={`mx-4 mt-3 px-4 py-3 rounded-xl text-[13px] font-medium flex items-center gap-2 ${
          toast.type === 'success'
            ? 'bg-green-50 text-green-700 border border-green-200'
            : 'bg-red-50 text-red-700 border border-red-200'
        }`}>
          {toast.type === 'success'
            ? <Check className="w-4 h-4 flex-shrink-0" />
            : <AlertTriangle className="w-4 h-4 flex-shrink-0" />}
          {toast.msg}
        </div>
      )}

      <div className="flex-1 overflow-y-auto px-4 pt-4 pb-6 space-y-5">

        {/* Avatar strip */}
        <div className="bg-white rounded-2xl shadow-subtle px-4 py-4 flex items-center gap-4">
          <div className="w-14 h-14 rounded-2xl bg-gradient-to-br from-cyan-400 to-sky-600 flex items-center justify-center flex-shrink-0">
            <span className="text-white text-xl font-bold tracking-wide select-none">
              {getInitials(info.firstName, info.lastName)}
            </span>
          </div>
          <div>
            <p className="text-[16px] font-bold text-gray-900 leading-tight">{fullName}</p>
            <p className="text-[12px] text-gray-400 mt-0.5">{info.email || 'No email set'}</p>
          </div>
        </div>

        {!editing ? (
          /* ── Read-only view ── */
          <div>
            <p className="text-[11px] font-semibold text-gray-400 uppercase tracking-widest px-1 mb-2">Details</p>
            <div className="bg-white rounded-2xl shadow-subtle overflow-hidden divide-y divide-gray-100">
              <Field label="First name" value={info.firstName} />
              <Field label="Last name" value={info.lastName} />
              <Field label="Email" value={info.email} />
              <Field label="Phone" value={info.phone} />
            </div>
            <p className="text-[11px] text-gray-400 mt-2 px-1">
              Tap <span className="font-semibold text-cyan-600">Edit</span> in the top right to update your information.
            </p>
          </div>
        ) : (
          /* ── Edit form ── */
          <div>
            <p className="text-[11px] font-semibold text-gray-400 uppercase tracking-widest px-1 mb-2">Edit details</p>
            <div className="bg-white rounded-2xl shadow-subtle px-4 py-4 space-y-3">
              <div className="grid grid-cols-2 gap-3">
                <EditField
                  label="First name"
                  value={form.firstName}
                  onChange={(v) => setForm({ ...form, firstName: v })}
                  placeholder="David"
                />
                <EditField
                  label="Last name"
                  value={form.lastName}
                  onChange={(v) => setForm({ ...form, lastName: v })}
                  placeholder="Ouma"
                />
              </div>
              <EditField
                label="Email address"
                value={form.email}
                onChange={(v) => setForm({ ...form, email: v })}
                type="email"
                placeholder="you@example.com"
              />
              <EditField
                label="Phone number"
                value={form.phone}
                onChange={(v) => setForm({ ...form, phone: v })}
                placeholder="+254 7XX XXX XXX"
              />
            </div>

            <p className="text-[11px] font-semibold text-gray-400 uppercase tracking-widest px-1 mt-4 mb-2">Change password</p>
            <div className="bg-white rounded-2xl shadow-subtle px-4 py-4 space-y-3">
              <EditField
                label="Current password"
                value={form.currentPassword}
                onChange={(v) => setForm({ ...form, currentPassword: v })}
                type="password"
                placeholder="Required to change password"
              />
              <EditField
                label="New password"
                value={form.password}
                onChange={(v) => setForm({ ...form, password: v })}
                type="password"
                placeholder="Leave blank to keep current"
              />
              <p className="text-[11px] text-gray-400 mt-1.5 ml-1">
                New passwords need 12+ characters with upper, lower, number, and a symbol.
              </p>
            </div>
          </div>
        )}

      </div>

      {/* Save bar — only visible in edit mode */}
      {editing && (
        <div className="fixed left-0 right-0 bottom-[60px] z-40 bg-white/90 backdrop-blur-sm border-t border-gray-100 px-4 py-3">
          <button
            onClick={save}
            disabled={saving}
            className="w-full h-12 rounded-2xl bg-cyan-500 hover:bg-cyan-600 active:bg-cyan-700 text-white text-[15px] font-bold disabled:bg-gray-100 disabled:text-gray-400 shadow-elevated transition-all"
          >
            {saving ? 'Saving…' : 'Save changes'}
          </button>
        </div>
      )}
    </div>
  );
};

export default PersonalInfo;
