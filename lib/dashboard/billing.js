// CEO billing — quotes, invoices, payments (and orders) in their own
// Firestore collections (project gti-dashboard-86fc5). CEO pages only
// (proxy refuses employees). Empty collections are honest zeros — no
// invented figures. If the live Firestore rules do not yet allow these
// collections, reads/writes fail with permission-denied and the UI shows
// the exact rule to add (see firestore.rules in this repo).
import {
  collection,
  doc,
  getDocs,
  setDoc,
  deleteDoc,
} from 'firebase/firestore';
import { db, firebaseConfigured, ensureAuth } from './firebase';

export const BILLING_KINDS = {
  quotes: { label: 'Quotes', statuses: ['Draft', 'Sent', 'Accepted', 'Rejected'] },
  invoices: { label: 'Invoices', statuses: ['Draft', 'Sent', 'Paid', 'Overdue', 'Cancelled'] },
  payments: { label: 'Payments', statuses: ['Received', 'Pending', 'Failed'] },
  orders: { label: 'Orders', statuses: ['New', 'In progress', 'Completed', 'Cancelled'] },
};

function localKey(kind) { return 'gti-ceo-' + kind + '-v1'; }

function loadLocal(kind) {
  if (typeof window === 'undefined') return [];
  try {
    const list = JSON.parse(window.localStorage.getItem(localKey(kind)) || '[]');
    return Array.isArray(list) ? list : [];
  } catch { return []; }
}

function saveLocal(kind, list) {
  if (typeof window !== 'undefined') window.localStorage.setItem(localKey(kind), JSON.stringify(list));
}

function sortItems(list) {
  return [...list].sort((a, b) => (b.date || b.createdAt || '').localeCompare(a.date || a.createdAt || ''));
}

export async function loadBilling(kind) {
  if (!firebaseConfigured) return sortItems(loadLocal(kind));
  await ensureAuth();
  const snap = await getDocs(collection(db, kind));
  return sortItems(snap.docs.map((d) => ({ id: d.id, ...d.data() })));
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
  const id = item.id || kind.slice(0, -1) + '-' + Date.now().toString(36);
  if (!firebaseConfigured) {
    const list = loadLocal(kind).filter((x) => x.id !== id);
    list.push({ ...clean, id });
    saveLocal(kind, list);
    return { ...clean, id };
  }
  await ensureAuth();
  await setDoc(doc(db, kind, id), clean, { merge: true });
  return { ...clean, id };
}

export async function deleteBilling(kind, id) {
  if (!firebaseConfigured) {
    saveLocal(kind, loadLocal(kind).filter((x) => x.id !== id));
    return;
  }
  await ensureAuth();
  await deleteDoc(doc(db, kind, id));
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
