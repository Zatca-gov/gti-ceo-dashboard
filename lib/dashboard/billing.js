// CEO billing — quotes, invoices, payments and orders (jobs). The browser
// talks only to the GTI server API (/dashboard/api/billing/<kind>),
// which is CEO-only and touches Firestore with the Admin SDK. CEO pages
// only (proxy refuses employees). Empty collections are honest zeros —
// no invented figures.
//
// Money convention: `amount` is the subtotal BEFORE VAT. `vatPercent`
// (quotes/invoices, default 0) is added on top for the grand total, so
// older records without vatPercent keep their exact previous totals.
// Pure helpers below are unit-tested by scripts/check-billing.mjs.
export const BILLING_KINDS = {
  quotes: { label: 'Quotes', statuses: ['Draft', 'Sent', 'Accepted', 'Rejected'] },
  invoices: { label: 'Invoices', statuses: ['Draft', 'Sent', 'Paid', 'Overdue', 'Cancelled'] },
  payments: { label: 'Payments', statuses: ['Received', 'Pending', 'Failed'] },
  orders: { label: 'Orders', statuses: ['New', 'In progress', 'Completed', 'Cancelled'] },
};

// Extra allowlisted fields beyond client/title/amount/status/date/
// dueDate/note. Mirrored in billing-schema.js (server) — keep in sync.
export const BILLING_TEXT_FIELDS = [
  'site', 'city', 'service', 'inspector', 'reference', 'itemsText',
];
export const BILLING_ID_FIELDS = ['quoteId', 'invoiceId', 'paymentId', 'clientId'];

export function round2(n) {
  return Math.round((Number(n) || 0) * 100) / 100;
}

// Subtotal + VAT = grand total. vatPercent is clamped to 0–100.
export function vatTotals(amount, vatPercent) {
  const subtotal = round2(amount);
  const pct = Math.min(100, Math.max(0, Number(vatPercent) || 0));
  const vat = round2((subtotal * pct) / 100);
  return { subtotal, vatPercent: pct, vat, total: round2(subtotal + vat) };
}

// Grand total (incl. VAT) of a quote/invoice/order/payment row.
export function grandTotal(item) {
  if (!item) return 0;
  return vatTotals(item.amount, item.vatPercent).total;
}

// Computed payment state of an invoice from its linked Received
// payments (payment.invoiceId === invoice.id). The stored invoice
// status stays as entered; this is the money truth shown as a badge.
export function invoicePaymentState(invoice, payments) {
  const total = grandTotal(invoice);
  const paid = round2(
    (payments || [])
      .filter((p) => p && p.invoiceId && invoice && p.invoiceId === invoice.id && p.status === 'Received')
      .reduce((a, p) => a + (Number(p.amount) || 0), 0),
  );
  const balance = round2(Math.max(0, total - paid));
  const overpaid = round2(Math.max(0, paid - total));
  let state = 'Unpaid';
  if (invoice && invoice.status === 'Cancelled') state = 'Cancelled';
  else if (total > 0 && paid >= total - 0.005) state = 'Paid';
  else if (paid > 0) state = 'Partial';
  return { total, paid, balance, overpaid, state };
}

// Search + status filter. Query matches client/title/status/reference/
// site/inspector (plus service/city/id), every word must match.
export function filterBilling(items, { query = '', status = 'all' } = {}) {
  const words = String(query || '').trim().toLowerCase().split(/\s+/).filter(Boolean);
  return (items || []).filter((x) => {
    if (status && status !== 'all' && x.status !== status) return false;
    if (!words.length) return true;
    const hay = [x.client, x.title, x.status, x.reference, x.site, x.inspector,
      x.service, x.city, x.id, x.note]
      .map((v) => String(v || '').toLowerCase()).join(' ');
    return words.every((w) => hay.includes(w));
  });
}

// Line items from itemsText, one per line:
//   "Crane load test | 2 | 1500"  -> qty 2 × SAR 1,500
//   "Mobilisation | 500"          -> qty 1, amount SAR 500
//   "Visual inspection"           -> qty 1, no price (amount 0)
// The record `amount` stays authoritative for totals; items are detail.
export function parseItemsText(text) {
  return String(text || '')
    .split(/\r?\n/)
    .map((line) => line.trim())
    .filter(Boolean)
    .map((line) => {
      const parts = line.split('|').map((p) => p.trim());
      const description = parts[0] || '';
      const nums = parts.slice(1).map((p) => Number(String(p).replace(/,/g, '')));
      if (nums.length >= 2 && nums.every(Number.isFinite)) {
        const qty = nums[0];
        const unitPrice = nums[1];
        return { description, qty, unitPrice, amount: round2(qty * unitPrice) };
      }
      if (nums.length === 1 && Number.isFinite(nums[0])) {
        return { description, qty: 1, unitPrice: nums[0], amount: round2(nums[0]) };
      }
      return { description, qty: 1, unitPrice: 0, amount: 0 };
    });
}

// Invoice copy of a quote: same client/amount/VAT/items, status Draft,
// quoteId links back, reference falls back to the quote reference/id.
export function quoteToInvoice(quote, today) {
  const q = quote || {};
  return {
    client: q.client || '',
    clientId: q.clientId || '',
    title: q.title || '',
    amount: Number(q.amount) || 0,
    vatPercent: Number(q.vatPercent) || 0,
    itemsText: q.itemsText || '',
    site: q.site || '',
    city: q.city || '',
    service: q.service || '',
    inspector: q.inspector || '',
    reference: q.reference || q.id || '',
    quoteId: q.id || '',
    invoiceId: '',
    paymentId: '',
    status: 'Draft',
    date: today || new Date().toISOString().slice(0, 10),
    dueDate: q.dueDate || '',
    note: q.note || '',
  };
}

// Clean client payload — mirrors the server allowlist so nothing extra
// is even sent. Pure; used by saveBilling and the tests.
export function cleanBillingItem(kind, item) {
  const src = item || {};
  const statuses = (BILLING_KINDS[kind] || {}).statuses || [];
  const clean = {
    client: String(src.client || '').trim(),
    title: String(src.title || '').trim(),
    amount: Number(src.amount) || 0,
    vatPercent: Math.min(100, Math.max(0, Number(src.vatPercent) || 0)),
    status: statuses.includes(src.status) ? src.status : statuses[0],
    date: src.date || new Date().toISOString().slice(0, 10),
    dueDate: src.dueDate || '',
    note: String(src.note || '').trim(),
    createdAt: src.createdAt || new Date().toISOString(),
    updatedAt: new Date().toISOString(),
  };
  for (const f of BILLING_TEXT_FIELDS) clean[f] = String(src[f] || '').trim();
  for (const f of BILLING_ID_FIELDS) clean[f] = String(src[f] || '').trim();
  if (src.id) clean.id = src.id;
  return clean;
}

function sortItems(list) {
  return [...list].sort((a, b) => (b.date || b.createdAt || '').localeCompare(a.date || a.createdAt || ''));
}

async function api(path, options) {
  const r = await fetch(path, {
    credentials: 'same-origin',
    headers: { 'Content-Type': 'application/json' },
    ...options,
  });
  const j = await r.json().catch(() => null);
  if (!r.ok) {
    const e = new Error((j && j.error) || 'Request failed (' + r.status + ')');
    e.status = r.status;
    throw e;
  }
  return j;
}

export async function loadBilling(kind) {
  const j = await api('/dashboard/api/billing/' + encodeURIComponent(kind));
  return sortItems(j.items || []);
}

export async function saveBilling(kind, item) {
  const clean = cleanBillingItem(kind, item);
  const j = await api('/dashboard/api/billing/' + encodeURIComponent(kind), {
    method: 'POST',
    body: JSON.stringify(clean),
  });
  return j.item;
}

export async function deleteBilling(kind, id) {
  await api(
    '/dashboard/api/billing/' + encodeURIComponent(kind) + '/' + encodeURIComponent(id),
    { method: 'DELETE' },
  );
}

// Billed/received/pending/overdue across invoices + payments. Billed
// and overdue use grand totals (incl. VAT); received counts only
// Received payments. Pending never goes below zero.
export function billingTotals(invoices, payments) {
  const inv = invoices || [];
  const pay = payments || [];
  const billed = round2(inv
    .filter((x) => x.status !== 'Cancelled' && x.status !== 'Draft')
    .reduce((a, x) => a + grandTotal(x), 0));
  const received = round2(pay
    .filter((x) => x.status === 'Received')
    .reduce((a, x) => a + (Number(x.amount) || 0), 0));
  const pending = round2(Math.max(0, billed - received));
  const today = new Date().toISOString().slice(0, 10);
  const overdue = round2(inv
    .filter((x) => x.status === 'Overdue' || (x.status === 'Sent' && x.dueDate && x.dueDate < today))
    .reduce((a, x) => a + grandTotal(x), 0));
  return { billed, received, pending, overdue };
}

export function fmtSAR(n) {
  return 'SAR ' + (Number(n) || 0).toLocaleString('en-US', {
    minimumFractionDigits: 2, maximumFractionDigits: 2,
  });
}
