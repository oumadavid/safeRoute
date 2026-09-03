import React, { useState } from 'react';
import { Link } from 'react-router-dom';
import { ChevronLeft, ChevronDown, ChevronUp, Mail, MessageCircle, Check, AlertTriangle, HelpCircle } from 'lucide-react';
import api from '@/lib/api';
import BottomNavigation from '@/components/layout/BottomNavigation';

const faqs = [
  {
    q: 'How do I add an emergency contact?',
    a: 'Go to Profile → Safety Preferences and tap "Add emergency contact". On Android Chrome you can pick from your phone book; on iPhone (and everywhere else) type the name and number. The same list is used for SOS and Safe Check-in.',
  },
  {
    q: 'Why is my GPS location not updating?',
    a: 'Make sure SafeRoute has location permission set to "Always" or "While using the app" in your device settings. On Android: Settings → Apps → SafeRoute → Permissions. On iOS: Settings → SafeRoute → Location.',
  },
  {
    q: 'How does Safe Mode work?',
    a: 'When Safe Mode is on, SafeRoute heightens alert sensitivity, reminds you to check in at regular intervals, and automatically notifies your emergency contacts if a check-in is missed.',
  },
  {
    q: 'Can I use SafeRoute without internet?',
    a: 'Basic navigation works offline if you have the app installed as a PWA. Safety alerts, incident reports, and emergency contact notifications require an active internet connection.',
  },
  {
    q: 'How do I change my password?',
    a: 'Go to Profile → Settings, scroll to the "Account" section, and enter your new password in the "New password" field. Tap "Save changes" to apply.',
  },
  {
    q: 'How are safety incidents reported?',
    a: 'Any user can report an incident from the main dashboard. Reports are reviewed and visible on the map to help others plan safer routes. You can choose to submit anonymously in Settings → Privacy.',
  },
];

const HelpPage = () => {
  const [openFaq, setOpenFaq] = useState<number | null>(null);
  const [form, setForm] = useState({ subject: '', message: '' });
  const [submitting, setSubmitting] = useState(false);
  const [toast, setToast] = useState<{ type: 'success' | 'error'; msg: string } | null>(null);

  const flashToast = (type: 'success' | 'error', msg: string) => {
    setToast({ type, msg });
    setTimeout(() => setToast(null), 4000);
  };

  const submit = async () => {
    if (!form.subject.trim() || !form.message.trim()) {
      flashToast('error', 'Please fill in both the subject and your message.');
      return;
    }
    setSubmitting(true);
    try {
      await api.post('/support', form);
      flashToast('success', "We've received your message. We'll get back to you within 24 hours.");
      setForm({ subject: '', message: '' });
    } catch {
      flashToast('error', 'Could not send your message. Please try again or email us directly.');
    } finally {
      setSubmitting(false);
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
          <h1 className="text-[17px] font-semibold text-gray-900 tracking-tight leading-tight">Help & Support</h1>
          <p className="text-[12px] text-gray-400">FAQs and contact support</p>
        </div>
      </div>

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

      <div className="flex-1 overflow-y-auto px-4 pt-4 pb-28 space-y-5">

        {/* FAQ */}
        <div>
          <p className="text-[11px] font-semibold text-gray-400 uppercase tracking-widest px-1 mb-2">
            Frequently asked questions
          </p>
          <div className="bg-white rounded-2xl shadow-subtle overflow-hidden divide-y divide-gray-100">
            {faqs.map((faq, i) => (
              <div key={i}>
                <button
                  onClick={() => setOpenFaq(openFaq === i ? null : i)}
                  className="w-full flex items-start gap-3 px-4 py-4 text-left hover:bg-gray-50 active:bg-gray-100 transition-colors"
                >
                  <div className="w-7 h-7 rounded-lg bg-cyan-100 flex items-center justify-center flex-shrink-0 mt-0.5">
                    <HelpCircle className="w-3.5 h-3.5 text-cyan-600" />
                  </div>
                  <span className="flex-1 text-[14px] font-semibold text-gray-900 leading-snug pr-2">{faq.q}</span>
                  {openFaq === i
                    ? <ChevronUp className="w-4 h-4 text-gray-400 flex-shrink-0 mt-0.5" />
                    : <ChevronDown className="w-4 h-4 text-gray-400 flex-shrink-0 mt-0.5" />}
                </button>
                {openFaq === i && (
                  <div className="px-4 pb-4 ml-10">
                    <p className="text-[13px] text-gray-500 leading-relaxed">{faq.a}</p>
                  </div>
                )}
              </div>
            ))}
          </div>
        </div>

        {/* Contact support */}
        <div>
          <p className="text-[11px] font-semibold text-gray-400 uppercase tracking-widest px-1 mb-2">
            Contact support
          </p>
          <div className="bg-white rounded-2xl shadow-subtle px-4 py-4 space-y-3">
            <div className="flex items-center gap-2 mb-1">
              <div className="w-8 h-8 rounded-lg bg-violet-100 flex items-center justify-center">
                <MessageCircle className="w-4 h-4 text-violet-500" />
              </div>
              <div>
                <p className="text-[14px] font-semibold text-gray-900 leading-tight">Send us a message</p>
                <p className="text-[11px] text-gray-400">We typically respond within 24 hours</p>
              </div>
            </div>

            <div>
              <label className="block text-[12px] font-semibold text-gray-500 uppercase tracking-wide mb-1.5">Subject</label>
              <input
                className="w-full px-4 py-3 rounded-xl border border-gray-200 bg-gray-50 text-[14px] placeholder:text-gray-400 focus:outline-none focus:ring-2 focus:ring-cyan-400 focus:bg-white transition-all"
                placeholder="What's this about?"
                value={form.subject}
                onChange={(e) => setForm({ ...form, subject: e.target.value })}
              />
            </div>
            <div>
              <label className="block text-[12px] font-semibold text-gray-500 uppercase tracking-wide mb-1.5">Message</label>
              <textarea
                className="w-full px-4 py-3 rounded-xl border border-gray-200 bg-gray-50 text-[14px] placeholder:text-gray-400 focus:outline-none focus:ring-2 focus:ring-cyan-400 focus:bg-white transition-all resize-none"
                placeholder="Describe your issue in as much detail as you can…"
                rows={5}
                value={form.message}
                onChange={(e) => setForm({ ...form, message: e.target.value })}
              />
            </div>
            <button
              onClick={submit}
              disabled={submitting}
              className="w-full h-12 rounded-2xl bg-cyan-500 hover:bg-cyan-600 active:bg-cyan-700 text-white text-[15px] font-bold disabled:bg-gray-100 disabled:text-gray-400 transition-all"
            >
              {submitting ? 'Sending…' : 'Send message'}
            </button>
          </div>
        </div>

        {/* Direct contact */}
        <div>
          <p className="text-[11px] font-semibold text-gray-400 uppercase tracking-widest px-1 mb-2">Other ways to reach us</p>
          <div className="bg-white rounded-2xl shadow-subtle overflow-hidden divide-y divide-gray-100">
            <a
              href="mailto:support@saferoute.app"
              className="flex items-center gap-3.5 px-4 py-3.5 hover:bg-gray-50 transition-colors"
            >
              <div className="w-9 h-9 rounded-xl bg-blue-100 flex items-center justify-center flex-shrink-0">
                <Mail className="w-[18px] h-[18px] text-blue-500" />
              </div>
              <div>
                <p className="text-[14px] font-semibold text-gray-900">Email us</p>
                <p className="text-[12px] text-gray-400">support@saferoute.app</p>
              </div>
            </a>
          </div>
        </div>

        <p className="text-center text-[11px] text-gray-300 pb-2 select-none">SafeRoute · v1.0.0</p>

      </div>

      <BottomNavigation />
    </div>
  );
};

export default HelpPage;
