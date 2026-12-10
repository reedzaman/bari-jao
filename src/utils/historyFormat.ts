const BN_MONTHS = [
  'জানুয়ারি',
  'ফেব্রুয়ারি',
  'মার্চ',
  'এপ্রিল',
  'মে',
  'জুন',
  'জুলাই',
  'আগস্ট',
  'সেপ্টেম্বর',
  'অক্টোবর',
  'নভেম্বর',
  'ডিসেম্বর',
];

function pad(n: number): string {
  return String(n).padStart(2, '0');
}

export function formatDateTime(ms: number): string {
  const d = new Date(ms);
  return `${d.getDate()} ${BN_MONTHS[d.getMonth()]} ${d.getFullYear()}, ${pad(d.getHours())}:${pad(d.getMinutes())}`;
}

export function formatTime(ms: number): string {
  const d = new Date(ms);
  return `${pad(d.getHours())}:${pad(d.getMinutes())}`;
}

export function formatDuration(startMs: number, endMs?: number): string {
  const end = endMs || Date.now();
  const mins = Math.max(0, Math.round((end - startMs) / 60000));
  const h = Math.floor(mins / 60);
  const m = mins % 60;
  if (h <= 0) return `${m} মিনিট`;
  return `${h} ঘণ্টা ${m} মিনিট`;
}

export function formatDistance(km?: number | null): string {
  if (km == null || !Number.isFinite(km)) return '—';
  return `${km.toFixed(1)} কিমি`;
}
