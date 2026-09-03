/** Kenya-first phone normalisation for SMS and tel: links. */
export function toE164Kenya(raw: string): string {
  const trimmed = raw.trim();
  const digits = trimmed.replace(/\D/g, '');
  if (!digits) return trimmed;

  if (digits.startsWith('254') && digits.length >= 12) return `+${digits}`;
  if (digits.startsWith('0') && digits.length >= 10) return `+254${digits.slice(1)}`;
  if ((digits.startsWith('7') || digits.startsWith('1')) && digits.length === 9) {
    return `+254${digits}`;
  }
  if (trimmed.startsWith('+')) return `+${digits}`;
  return `+${digits}`;
}

export function canUseContactPicker(): boolean {
  return (
    typeof navigator !== 'undefined' &&
    'contacts' in navigator &&
    typeof (navigator as Navigator & { contacts?: { select?: unknown } }).contacts?.select === 'function'
  );
}
