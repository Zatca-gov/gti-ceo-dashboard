// Server-only CEO billing schema (Node runtime — API routes only).
//
// Quotes / invoices / payments / orders, one Firestore collection each,
// exactly as before. Every write passes through here: kind and status
// allowlists, type and length checks. Anything not listed is dropped, so
// a crafted request cannot smuggle extra fields into a billing document
// (mass assignment). Field list mirrors the billing form exactly.
//
// Extended fields (all optional, backward compatible — older documents
// simply lack them): site, city, service, inspector, reference,
// itemsText (quote/invoice line items as simple text), the link ids
// quoteId / invoiceId / paymentId / clientId, and vatPercent (0–100;
// `amount` is the subtotal before VAT).

export const BILLING_KINDS = {
  quotes: { label: 'Quotes', statuses: ['Draft', 'Sent', 'Accepted', 'Rejected'] },
  invoices: { label: 'Invoices', statuses: ['Draft', 'Sent', 'Paid', 'Overdue', 'Cancelled'] },
  payments: { label: 'Payments', statuses: ['Received', 'Pending', 'Failed'] },
  orders: { label: 'Orders', statuses: ['New', 'In progress', 'Completed', 'Cancelled'] },
};

// Allowlisted extra text fields with their length caps.
export const BILLING_TEXT_CAPS = {
  site: 200,
  city: 100,
  service: 200,
  inspector: 200,
  reference: 100,
  itemsText: 4000,
  paymentMethod: 60,
};
export const BILLING_ID_FIELDS = ['quoteId', 'invoiceId', 'paymentId', 'clientId'];

const DATE_RE = /^\d{4}-\d{2}-\d{2}$/;
const ID_RE = /^[A-Za-z0-9][A-Za-z0-9_-]{0,80}$/;

export function isBillingKind(kind) {
  return Object.prototype.hasOwnProperty.call(BILLING_KINDS, kind);
}

export function sortBillingItems(list) {
  return [...list].sort((a, b) =>
    String(b.date || b.createdAt || '').localeCompare(String(a.date || a.createdAt || '')),
  );
}

// Validate + allowlist a create/update payload. Returns { ok, id, data }
// or { ok: false, error }. `id` is null for a new item (server makes one,
// same format as the old browser code: e.g. invoice-<base36 time>).
export function validateBillingInput(kind, input) {
  if (!isBillingKind(kind)) return { ok: false, error: 'Unknown billing type.' };
  if (!input || typeof input !== 'object' || Array.isArray(input)) {
    return { ok: false, error: 'Invalid billing data.' };
  }
  let id = null;
  if (input.id != null && String(input.id) !== '') {
    id = String(input.id);
    if (!ID_RE.test(id)) return { ok: false, error: 'Invalid billing id.' };
  }
  const amount = Number(input.amount);
  const vatRaw = Number(input.vatPercent);
  const statuses = BILLING_KINDS[kind].statuses;
  const date = DATE_RE.test(String(input.date || ''))
    ? String(input.date)
    : new Date().toISOString().slice(0, 10);
  const dueDate = DATE_RE.test(String(input.dueDate || '')) ? String(input.dueDate) : '';
  const createdAt =
    typeof input.createdAt === 'string' && input.createdAt.length <= 40 && input.createdAt
      ? input.createdAt
      : new Date().toISOString();
  const data = {
    client: String(input.client || '').trim().slice(0, 200),
    title: String(input.title || '').trim().slice(0, 300),
    amount: Number.isFinite(amount) ? amount : 0,
    vatPercent: Number.isFinite(vatRaw) ? Math.min(100, Math.max(0, vatRaw)) : 0,
    status: statuses.includes(input.status) ? input.status : statuses[0],
    date,
    dueDate,
    note: String(input.note || '').trim().slice(0, 1000),
    createdAt,
    updatedAt: new Date().toISOString(),
  };
  for (const [field, cap] of Object.entries(BILLING_TEXT_CAPS)) {
    data[field] = String(input[field] || '').trim().slice(0, cap);
  }
  for (const field of BILLING_ID_FIELDS) {
    const v = String(input[field] || '').trim();
    // A malformed link id is dropped, not fatal — the record itself is
    // still valid, it just saves unlinked.
    data[field] = ID_RE.test(v) ? v : '';
  }
  return { ok: true, id, data };
}

export function newBillingId(kind) {
  return kind.slice(0, -1) + '-' + Date.now().toString(36);
}
