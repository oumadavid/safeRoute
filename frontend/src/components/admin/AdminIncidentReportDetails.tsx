import React, { useEffect, useState } from 'react';
import api from '@/lib/api';
import { whatsappCopy as copy } from '@/config/whatsappCopy';

export type ReportMedia = {
  kind: 'image' | 'audio';
  status: string;
  url: string | null;
  contentType?: string;
  durationSec?: number;
  transcriptStatus?: string;
  deletedReason?: string;
};

export type ReportFields = {
  _id: string;
  source?: 'app' | 'whatsapp';
  isVerified?: boolean;
  locationSource?: string;
  transcript?: string;
  transcriptStatus?: string;
  media?: ReportMedia[];
};

/** Fetch an admin-only file with the admin's token and show it from memory (an <img src> cannot send it). */
const PrivateMedia = ({ item }: { item: ReportMedia }) => {
  const [src, setSrc] = useState<string | null>(null);
  const [failed, setFailed] = useState(false);

  useEffect(() => {
    if (!item.url) return undefined;
    let objectUrl: string | null = null;
    let alive = true;
    api.get(`/${item.url.replace(/^api\//, '')}`, { responseType: 'blob' })
      .then((res) => {
        if (!alive) return;
        objectUrl = URL.createObjectURL(res.data);
        setSrc(objectUrl);
      })
      .catch(() => { if (alive) setFailed(true); });
    return () => {
      alive = false;
      if (objectUrl) URL.revokeObjectURL(objectUrl);
    };
  }, [item.url]);

  if (!item.url) {
    return <p className="text-xs text-gray-500">{item.kind === 'audio' ? copy.reportAudioDeleted : copy.reportFileUnavailable}</p>;
  }
  if (failed) return <p className="text-xs text-red-600">{copy.reportFileUnavailable}</p>;
  if (!src) return <p className="text-xs text-gray-500">{copy.reportLoading}</p>;
  return item.kind === 'image'
    ? <img src={src} alt={copy.reportPhotoAlt} className="w-24 h-24 object-cover rounded border" />
    : <audio controls src={src} className="w-full max-w-xs" />;
};

/**
 * Sprint 6: what an admin needs to review a report sent on WhatsApp: where it came from, whether it is
 * verified (photos are public only once it is), whether it has a location, the photos and voice notes,
 * and the machine-generated transcript. Verify/Unverify works for every report. Placeholder wording;
 * Ken owns this screen.
 */
const AdminIncidentReportDetails = ({ incident, onChanged }: { incident: ReportFields; onChanged: () => void }) => {
  const [saving, setSaving] = useState(false);
  const fromWhatsApp = incident.source === 'whatsapp';
  const media = incident.media || [];

  const setVerified = async (value: boolean) => {
    setSaving(true);
    try {
      await api.put(`/admin/incidents/${incident._id}`, { isVerified: value });
      onChanged();
    } catch {
      window.alert(copy.reportVerifyFailed);
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="mt-2 space-y-2">
      <div className="flex flex-wrap gap-1.5 text-[11px] font-semibold">
        {fromWhatsApp && <span className="px-2 py-0.5 rounded bg-green-100 text-green-800">{copy.reportFromWhatsApp}</span>}
        <span className={`px-2 py-0.5 rounded ${incident.isVerified ? 'bg-blue-100 text-blue-800' : 'bg-gray-200 text-gray-700'}`}>
          {incident.isVerified ? copy.reportVerified : copy.reportUnverified}
        </span>
        {fromWhatsApp && incident.locationSource === 'none' && <span className="px-2 py-0.5 rounded bg-amber-100 text-amber-800">{copy.reportNoLocation}</span>}
      </div>

      {fromWhatsApp && incident.transcript && (
        <div className="text-xs bg-white/70 rounded p-2 border">
          <p className="font-semibold text-gray-600 mb-0.5">{copy.reportTranscriptLabel}</p>
          <p className="whitespace-pre-wrap text-gray-800">{incident.transcript}</p>
        </div>
      )}
      {fromWhatsApp && !incident.transcript && incident.transcriptStatus && (
        <p className="text-xs text-gray-600">{copy.reportTranscriptStatus[incident.transcriptStatus] ?? incident.transcriptStatus}</p>
      )}

      {media.length > 0 && (
        <div className="flex flex-wrap gap-2 items-start">
          {media.map((item, i) => <PrivateMedia key={`${item.url || item.kind}-${i}`} item={item} />)}
        </div>
      )}
      {fromWhatsApp && media.some((m) => m.kind === 'image') && !incident.isVerified && (
        <p className="text-[11px] text-gray-500">{copy.reportPhotosPrivate}</p>
      )}

      <button
        type="button"
        onClick={() => setVerified(!incident.isVerified)}
        disabled={saving}
        className="px-3 py-1 rounded-lg text-xs font-semibold border border-blue-300 text-blue-700 disabled:opacity-60"
      >
        {incident.isVerified ? copy.reportUnverify : copy.reportVerify}
      </button>
    </div>
  );
};

export default AdminIncidentReportDetails;
