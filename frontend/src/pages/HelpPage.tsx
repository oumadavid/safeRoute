import React, { useState } from 'react';
import api from '@/lib/api';
import { Button } from '@/components/ui/button';

const HelpPage = () => {
  const [form, setForm] = useState({ subject: '', message: '' });
  const [submitting, setSubmitting] = useState(false);

  const submit = async () => {
    if (!form.subject || !form.message) return alert('Please provide subject and message.');
    setSubmitting(true);
    try {
      await api.post('/support', form);
      alert('Support ticket submitted. We will get back to you soon.');
      setForm({ subject: '', message: '' });
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="p-4 space-y-4">
      <h1 className="text-xl font-bold">Help & Support</h1>

      <div className="bg-white p-4 rounded-lg border space-y-3">
        <input
          className="border rounded px-2 py-1 w-full"
          placeholder="Subject"
          value={form.subject}
          onChange={(e) => setForm({ ...form, subject: e.target.value })}
        />
        <textarea
          className="border rounded px-2 py-1 w-full min-h-[120px]"
          placeholder="Describe your issue..."
          value={form.message}
          onChange={(e) => setForm({ ...form, message: e.target.value })}
        />
      </div>

      <Button className="w-full" onClick={submit} disabled={submitting}>
        {submitting ? 'Submitting...' : 'Submit'}
      </Button>

      <div className="bg-white p-4 rounded-lg border">
        <h2 className="font-medium mb-2">FAQs</h2>
        <ul className="list-disc ml-6 text-sm text-gray-700 space-y-1">
          <li>How do I reset my password?</li>
          <li>How do I add emergency contacts?</li>
          <li>How do notifications work?</li>
        </ul>
      </div>
    </div>
  );
};

export default HelpPage;
