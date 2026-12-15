// CEO billing — quotes, invoices, payments (and orders). The browser
// talks only to the GTI server API (/dashboard/api/billing/<kind>),
// which is CEO-only and touches Firestore with the Admin SDK. CEO pages
// only (proxy refuses employees). Empty collections are honest zeros —
// no invented figures.
export const BILLING_KINDS = {
  quotes: { label: 'Quotes', statuses: ['Draft', 'Sent', 'Accepted', 'Rejected'] },
  invoices: { label: 'Invoices', statuses: ['Draft', 'Sent', 'Paid', 'Overdue', 'Cancelled'] },
  payments: { label: 'Payments', statuses: ['Received', 'Pending', 'Failed'] },
  orders: { label: 'Orders', statuses: ['New', 'In progress', 'Completed', 'Cancelled'] },
};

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
  const clean = {
    client: String(item.client || '').trim(),
    title: String(item.title || '').trim(),
    amount: Number(item.amount) || 0,
    status: item.status || BILLING_KINDS[kind].statuses[0],
    date: item.date || new Date().toISOString().slice(0, 10),
    dueDate: item.dueDate || '',
    note: String(item.note || '').trim(),
    createdAt: item.createdAt || new Date().toISOString(),
    updatedAt: new Date().toISOString(),
  };
  if (item.id) clean.id = item.id;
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

export function billingTotals(invoices, payments) {
  const sum = (list, pred) => list.filter(pred).reduce((a, x) => a + (Number(x.amount) || 0), 0);
  const billed = sum(invoices, (x) => x.status !== 'Cancelled' && x.status !== 'Draft');
  const received = sum(payments, (x) => x.status === 'Received');
  const pending = Math.max(0, billed - received);
  const today = new Date().toISOString().slice(0, 10);
  const overdue = sum(invoices, (x) =>
    x.status === 'Overdue' || ((x.status === 'Sent') && x.dueDate && x.dueDate < today));
  return { billed, received, pending, overdue };
}

export function fmtSAR(n) {
  return 'SAR ' + (Number(n) || 0).toLocaleString('en-US', { maximumFractionDigits: 2 });
}
