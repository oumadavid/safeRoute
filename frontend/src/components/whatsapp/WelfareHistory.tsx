import React, { useEffect, useState } from 'react';
import api from '@/lib/api';
import { whatsappCopy as copy } from '@/config/whatsappCopy';

type HistoryItem = {
  _id: string;
  requesterName?: string;
  createdAt: string;
  status: string;
  answer?: string;
  contactReachedByName?: string;
};

/**
 * Minimal Sprint 5 list on the Check-in page: who checked on the student, when, and the outcome
 * (last 30 days, GET /api/welfare/history). Shown whatever the "let my contacts check on me" setting
 * is. Placeholder wording; Ken owns this screen.
 */
const WelfareHistory = () => {
  const [items, setItems] = useState<HistoryItem[] | null>(null);

  useEffect(() => {
    let alive = true;
    api.get('/welfare/history')
      .then((res) => { if (alive) setItems(res.data?.data || []); })
      .catch(() => { if (alive) setItems([]); });
    return () => { alive = false; };
  }, []);

  if (items === null) return null;

  const when = (iso: string) => new Date(iso).toLocaleString([], { month: 'short', day: 'numeric', hour: '2-digit', minute: '2-digit' });

  return (
    <div>
      <p className="text-[11px] font-semibold text-gray-400 uppercase tracking-widest mb-2.5">{copy.welfareHistoryTitle}</p>
      {items.length === 0 ? (
        <p className="text-[12px] text-gray-400">{copy.welfareHistoryEmpty}</p>
      ) : (
        <div className="bg-white rounded-2xl border border-gray-100 divide-y divide-gray-50">
          {items.map((item) => (
            <div key={item._id} className="px-4 py-3 space-y-0.5">
              <p className="text-[13px] font-semibold text-gray-800">{copy.welfareHistoryLine(item.requesterName || '', when(item.createdAt))}</p>
              <p className="text-[12px] text-gray-500">
                {copy.welfareOutcome[item.status] ?? item.status}
                {item.answer ? ` · ${copy.welfareAnswerLabel[item.answer] ?? item.answer}` : ''}
              </p>
              {item.contactReachedByName && <p className="text-[12px] text-orange-700">{copy.welfareReached(item.contactReachedByName)}</p>}
            </div>
          ))}
        </div>
      )}
    </div>
  );
};

export default WelfareHistory;
