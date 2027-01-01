// Pure helpers for the CEO CRUD pages (components/dashboard/CeoCrud.js
// and the welder / certificate-review / portal-check pages). No fetch,
// no window: plain data in, plain data out, so
// scripts/check-missing-pages.mjs can test them in Node.
import { csvCell } from './search.js';

export { csvCell };

// Search + exact-match filters over a CEO-data list. Every word typed
// must appear somewhere in the item's fields (AND across words,
// case-insensitive substring), same rule as the dashboard search.
// fields: [{ key }] (or plain key strings). filterValues: { key: value }
// — '' / 'all' / missing means no filter on that key.
export function filterCeoItems(items, fields, query, filterValues) {
  const keys = (fields || []).map((f) => (typeof f === 'string' ? f : f.key));
  const words = String(query || '').trim().toLowerCase().split(/\s+/).filter(Boolean);
  const active = Object.entries(filterValues || {}).filter(
    ([, v]) => v != null && v !== '' && v !== 'all',
  );
  return (items || []).filter((item) => {
    for (const [key, value] of active) {
      if (String((item && item[key]) || '') !== String(value)) return false;
    }
    if (!words.length) return true;
    const hay = [...keys.map((k) => (item && item[k]) || ''), (item && item.id) || '']
      .join(' ')
      .toLowerCase();
    return words.every((w) => hay.includes(w));
  });
}

// CSV text for rows of plain values under a header row. Cells are
// escaped with the shared csvCell (quotes doubled, comma/quote/newline
// cells wrapped). A BOM is NOT added here — the download helper adds
// it so Excel opens UTF-8 correctly.
export function rowsToCsv(headers, rows) {
  const lines = [(headers || []).map(csvCell).join(',')];
  for (const row of rows || []) lines.push((row || []).map(csvCell).join(','));
  return lines.join('\n');
}

// CSV of CEO-data items: one column per field (label as header), plus
// the id and last-updated stamp so an export can be traced back.
export function ceoItemsToCsv(items, fields) {
  const defs = fields || [];
  return rowsToCsv(
    ['ID', ...defs.map((f) => f.label || f.key), 'Updated'],
    (items || []).map((item) => [
      item.id || '',
      ...defs.map((f) => (item && item[f.key]) || ''),
      (item && item.updatedAt) || '',
    ]),
  );
}

// wa.me link for a manual WhatsApp send: digits only from the phone
// (a leading 00 international prefix is dropped), message URL-encoded.
// Returns null when there is no usable number, so pages hide the link
// instead of opening a broken chat. Nothing is ever sent automatically
// — the CEO clicks the link and sends it themselves.
export function whatsappHref(phone, message) {
  let digits = String(phone || '').replace(/\D/g, '');
  if (digits.startsWith('00')) digits = digits.slice(2);
  if (digits.length < 7) return null;
  const text = String(message || '').trim();
  return 'https://wa.me/' + digits + (text ? '?text=' + encodeURIComponent(text) : '');
}

// Whole days from today (local) until an ISO date (YYYY-MM-DD).
// Negative = already past. Null for a missing/invalid date.
export function daysUntil(dateStr, now = new Date()) {
  const s = String(dateStr || '').trim();
  if (!/^\d{4}-\d{2}-\d{2}/.test(s)) return null;
  const target = new Date(s.slice(0, 10) + 'T00:00:00');
  if (Number.isNaN(target.getTime())) return null;
  const today = new Date(now.getFullYear(), now.getMonth(), now.getDate());
  return Math.round((target - today) / 86400000);
}

// Expiry bucket for a date: 'expired' | 'expiring' (within `soonDays`,
// default 30) | 'valid' | 'none' (no usable date).
export function expiryBucket(dateStr, now = new Date(), soonDays = 30) {
  const days = daysUntil(dateStr, now);
  if (days == null) return 'none';
  if (days < 0) return 'expired';
  if (days <= soonDays) return 'expiring';
  return 'valid';
}

// Average of the 1–5 ratings on feedback rows. Rows without a usable
// rating are ignored. Returns { average (null when none), rated }.
export function averageRating(items) {
  const ratings = (items || [])
    .map((x) => Number(x && x.rating))
    .filter((n) => Number.isFinite(n) && n >= 1 && n <= 5);
  if (!ratings.length) return { average: null, rated: 0 };
  const sum = ratings.reduce((a, n) => a + n, 0);
  return { average: Math.round((sum / ratings.length) * 10) / 10, rated: ratings.length };
}

// Certificate-review status of a record: anything unset/unknown is
// still waiting, so it reads as Pending.
export function reviewStatusOf(rec) {
  const s = String((rec && rec.reviewStatus) || '').trim();
  return ['Pending', 'Approved', 'Rejected'].includes(s) ? s : 'Pending';
}
