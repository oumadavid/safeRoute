import React, { useCallback, useEffect, useState } from 'react';
import api from '@/lib/api';
import { whatsappCopy as copy } from '@/config/whatsappCopy';

type Reply = { contactName?: string; response?: string; respondedAt?: string; at?: string };
type SosRow = {
  _id: string;
  status: string;
  triggeredAt: string;
  resolvedBy: string | null;
  student: { name: string; phone: string | null };
  locationDescription: string | null;
  contactReachedByName: string | null;
  latestReply: Reply | null;
};
type WelfareRow = {
  _id: string;
  status: string;
  requesterName: string | null;
  escalatedAt: string;
  answer: string | null;
  student: { name: string; phone: string | null };
  contactReachedByName: string | null;
  latestReply: Reply | null;
};
type MissedRow = {
  _id: string;
  status: string;
  endReason: string | null;
  expiredAt: string;
  place: string;
  student: { name: string; phone: string | null };
  handledByName: string | null;
  latestReply: Reply | null;
};

const when = (iso: string) => new Date(iso).toLocaleString([], { month: 'short', day: 'numeric', hour: '2-digit', minute: '2-digit' });
const replyLine = (reply: Reply | null) => (reply
  ? copy.adminLatestReply(reply.contactName || '', copy.reply[reply.response || ''] ?? reply.response ?? '')
  : copy.adminNoReply);

/**
 * Minimal Sprint 4 admin tab: open and recent SOS, missed check-ins and (Sprint 5) welfare checks with
 * no reply in time from the last 7 days, each with the latest contact reply. An admin can close an open SOS. Data from GET /api/admin/emergencies
 * (admin-only). Placeholder wording; Ken owns this screen.
 */
const AdminAlertsPanel = () => {
  const [sos, setSos] = useState<SosRow[]>([]);
  const [missed, setMissed] = useState<MissedRow[]>([]);
  const [welfare, setWelfare] = useState<WelfareRow[]>([]);
  const [error, setError] = useState('');
  const [closingId, setClosingId] = useState<string | null>(null);

  const load = useCallback(async () => {
    try {
      const res = await api.get('/admin/emergencies');
      setSos(res.data.sos || []);
      setMissed(res.data.missedCheckins || []);
      setWelfare(res.data.welfareChecks || []);
      setError('');
    } catch {
      setError('PLACEHOLDER: Could not load SOS and alerts.');
    }
  }, []);

  useEffect(() => { load(); }, [load]);

  const close = async (id: string) => {
    setClosingId(id);
    try {
      await api.post(`/admin/emergencies/${id}/close`);
      await load();
    } catch {
      setError('PLACEHOLDER: Could not close the SOS.');
    } finally {
      setClosingId(null);
    }
  };

  return (
    <div className="space-y-6">
      {error && <p className="text-sm text-red-600">{error}</p>}

      <section>
        <h3 className="text-lg font-semibold mb-2">{copy.adminSosHeading}</h3>
        {sos.length === 0 ? <p className="text-sm text-gray-500">{copy.adminNone}</p> : (
          <div className="bg-white rounded-lg shadow divide-y">
            {sos.map((row) => (
              <div key={row._id} className="p-4 flex flex-col md:flex-row md:items-center gap-2 md:justify-between">
                <div className="text-sm space-y-0.5">
                  <p className="font-semibold">{row.student.name}{row.student.phone ? ` · ${row.student.phone}` : ''}</p>
                  <p className="text-gray-500">{when(row.triggeredAt)}{row.locationDescription ? ` · ${row.locationDescription}` : ''}</p>
                  <p className={row.status === 'active' ? 'text-red-600 font-semibold' : 'text-gray-500'}>
                    {row.status === 'active' ? copy.adminOpen : copy.adminResolvedBy(row.resolvedBy || row.status)}
                  </p>
                  {row.contactReachedByName && <p className="text-orange-700">{copy.adminContactReached(row.contactReachedByName)}</p>}
                  <p className="text-gray-700">{replyLine(row.latestReply)}</p>
                </div>
                {row.status === 'active' && (
                  <button
                    type="button"
                    onClick={() => close(row._id)}
                    disabled={closingId === row._id}
                    className="px-3 py-2 rounded-lg border border-red-300 text-red-700 text-sm font-semibold disabled:opacity-60"
                  >
                    {copy.adminClose}
                  </button>
                )}
              </div>
            ))}
          </div>
        )}
      </section>

      <section>
        <h3 className="text-lg font-semibold mb-2">{copy.adminMissedHeading}</h3>
        {missed.length === 0 ? <p className="text-sm text-gray-500">{copy.adminNone}</p> : (
          <div className="bg-white rounded-lg shadow divide-y">
            {missed.map((row) => (
              <div key={row._id} className="p-4 text-sm space-y-0.5">
                <p className="font-semibold">{row.student.name}{row.student.phone ? ` · ${row.student.phone}` : ''}</p>
                <p className="text-gray-500">{when(row.expiredAt)} · {row.place}</p>
                <p className="text-gray-600">{row.status === 'completed' ? (copy.checkinEndReason[row.endReason || ''] ?? row.status) : row.status}</p>
                {row.handledByName && <p className="text-orange-700">{copy.adminHandled(row.handledByName)}</p>}
                <p className="text-gray-700">{replyLine(row.latestReply)}</p>
              </div>
            ))}
          </div>
        )}
      </section>

      <section>
        <h3 className="text-lg font-semibold mb-2">{copy.adminWelfareHeading}</h3>
        {welfare.length === 0 ? <p className="text-sm text-gray-500">{copy.adminNone}</p> : (
          <div className="bg-white rounded-lg shadow divide-y">
            {welfare.map((row) => (
              <div key={row._id} className="p-4 text-sm space-y-0.5">
                <p className="font-semibold">{row.student.name}{row.student.phone ? ` · ${row.student.phone}` : ''}</p>
                <p className="text-gray-500">{copy.adminWelfareLine(row.requesterName || '', when(row.escalatedAt))}</p>
                <p className={row.status === 'escalated' ? 'text-red-600 font-semibold' : 'text-gray-600'}>
                  {copy.welfareOutcome[row.status] ?? row.status}
                  {row.answer ? ` · ${copy.welfareAnswerLabel[row.answer] ?? row.answer}` : ''}
                </p>
                {row.contactReachedByName && <p className="text-orange-700">{copy.welfareReached(row.contactReachedByName)}</p>}
                <p className="text-gray-700">{replyLine(row.latestReply)}</p>
              </div>
            ))}
          </div>
        )}
      </section>
    </div>
  );
};

export default AdminAlertsPanel;
