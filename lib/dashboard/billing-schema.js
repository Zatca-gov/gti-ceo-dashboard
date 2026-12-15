// Server-only CEO billing schema (Node runtime — API routes only).
//
// Quotes / invoices / payments / orders, one Firestore collection each,
// exactly as before. Every write passes through here: kind and status
// allowlists, type and length checks. Anything not listed is dropped, so
// a crafted request cannot smuggle extra fields into a billing document
// (mass assignment). Field list mirrors the billing form exactly.

export const BILLING_KINDS = {
  quotes: { label: 'Quotes', statuses: ['Draft', 'Sent', 'Accepted', 'Rejected'] },
  invoices: { label: 'Invoices', statuses: ['Draft', 'Sent', 'Paid', 'Overdue', 'Cancelled'] },
  payments: { label: 'Payments', statuses: ['Received', 'Pending', 'Failed'] },
  orders: { label: 'Orders', statuses: ['New', 'In progress', 'Completed', 'Cancelled'] },
};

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
    status: statuses.includes(input.status) ? input.status : statuses[0],
    date,
    dueDate,
    note: String(input.note || '').trim().slice(0, 1000),
    createdAt,
    updatedAt: new Date().toISOString(),
  };
  return { ok: true, id, data };
}

export function newBillingId(kind) {
  return kind.slice(0, -1) + '-' + Date.now().toString(36);
}
