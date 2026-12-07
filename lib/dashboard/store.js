// Records (cards / certificates) — source of truth is the Firestore
// `records` collection when Firebase is configured, with browser localStorage
// only as a fallback when the NEXT_PUBLIC_FIREBASE_* env vars are not set.
// The public /verify page reads records without any login (rules allow it).
import {
  collection,
  doc,
  getDoc,
  getDocs,
  setDoc,
  deleteDoc,
} from 'firebase/firestore';
import { db, firebaseConfigured, ensureAuth } from './firebase';
import { getSession, filterRecordsForSession, ownsRecord } from './session';

// Isolation: inside the dashboard, an employee sees only their own records
// (see lib/dashboard/session.js). The CEO sees everything. The public
// /verify page does not use these functions for its reads — it reads a
// single record by verification code without any login — so verification
// keeps working for anyone who scans a QR.

const KEY = 'gti-dashboard-records-v1';
const COMPANIES_KEY = 'gti-dashboard-companies-v1';
const INSPECTORS_KEY = 'gti-dashboard-inspectors-v1';
const PDF_CACHE_PREFIX = 'gti-cert-pdf-';

export const SEED = {
  id: 'adil-ahmad-janat-gul',
  name: 'Adil Ahmad Janat Gul',
  iqama: '2566366080',
  employeeNo: 'NA',
  company: 'Energy Planet Trading Company',
  trade: 'Bulldozer Operator',
  certNo: 'IRC2633456',
  stickerNo: 'STK-2633456',
  referenceId: 'IRC2633456',
  issueDate: '2026-12-01',
  expiryDate: '2027-11-30',
  examiner: 'Mehtab Ur Rahman',
  city: 'Dammam',
  createdBy: '',
  modelLevel: '',
  photo: null,
  certificatePdf: null,
  createdAt: '2026-12-01T09:00:00.000Z',
};

function migrate(rec) {
  const out = { ...rec };
  if (!out.stickerNo) {
    const digits = String(out.certNo || '').replace(/\D/g, '');
    out.stickerNo = digits ? 'STK-' + digits : 'STK-000000';
  }
  if (!out.referenceId) out.referenceId = out.certNo || '';
  if (!('certificatePdf' in out)) out.certificatePdf = null;
  if (!out.employeeNo) out.employeeNo = 'NA';
  if (out.modelLevel == null) out.modelLevel = '';
  if (!('photo' in out)) out.photo = null;
  // Welder-only fields (separate welder form) — default to '' so older
  // operator records keep working unchanged.
  if (out.recordType == null) out.recordType = '';
  for (const k of ['awsStandard', 'testingWoNo', 'symbolId', 'weldingProcess', 'welderType', 'wpsNo', 'pNo', 'diaThickness', 'rangeQualified', 'testPosition', 'positionsQualified', 'electrodeClass', 'fNo', 'jointType', 'testMethod', 'placeOfIssue']) {
    if (out[k] == null) out[k] = '';
  }
  if (!out.status) out.status = 'Enabled';
  if (out.createdBy == null) out.createdBy = '';
  else out.createdBy = String(out.createdBy).trim();
  return out;
}

export function isWelder(rec) {
  return !!rec && (rec.recordType === 'welder' || /welder/i.test(rec.trade || ''));
}

function sortRecords(list) {
  return [...list].sort((a, b) => (b.createdAt || '').localeCompare(a.createdAt || ''));
}

// --- localStorage fallback (only when Firebase is not configured) ---
function loadLocalRecords() {
  if (typeof window === 'undefined') return [];
  try {
    const raw = window.localStorage.getItem(KEY);
    if (!raw) {
      window.localStorage.setItem(KEY, JSON.stringify([SEED]));
      return [SEED];
    }
    const list = JSON.parse(raw);
    if (!Array.isArray(list)) return [SEED];
    const migrated = list.map(migrate);
    if (JSON.stringify(migrated) !== JSON.stringify(list)) {
      window.localStorage.setItem(KEY, JSON.stringify(migrated));
    }
    return migrated;
  } catch {
    return [SEED];
  }
}

function saveLocalRecords(list) {
  if (typeof window !== 'undefined') {
    window.localStorage.setItem(KEY, JSON.stringify(list));
  }
}

// Firestore documents are limited to 1 MB, so a large uploaded certificate
// PDF (stored as a data URL) cannot live in the document. Keep only the file
// name in Firestore and the full data URL in this browser's localStorage, so
// the PDF still opens where it was uploaded.
function cachePdf(id, pdf) {
  if (typeof window === 'undefined') return;
  try {
    if (pdf && pdf.dataUrl) window.localStorage.setItem(PDF_CACHE_PREFIX + id, JSON.stringify(pdf));
    else window.localStorage.removeItem(PDF_CACHE_PREFIX + id);
  } catch { /* storage full — PDF name is still saved in Firestore */ }
}

function cachedPdf(id) {
  if (typeof window === 'undefined') return null;
  try {
    const raw = window.localStorage.getItem(PDF_CACHE_PREFIX + id);
    return raw ? JSON.parse(raw) : null;
  } catch { return null; }
}

function toFirestore(rec) {
  const out = { ...rec };
  delete out.id;
  // Operator photos are downscaled in the entry form, but never let an
  // oversized photo data URL break the 1 MB Firestore document limit.
  if (out.photo && typeof out.photo === 'string' && out.photo.length > 700000) out.photo = null;
  const pdf = out.certificatePdf;
  if (pdf && pdf.dataUrl && pdf.dataUrl.length > 700000) {
    // Too big for a Firestore document — name only in Firestore.
    out.certificatePdf = { name: pdf.name, dataUrl: null };
    cachePdf(rec.id, pdf);
  } else if (pdf && pdf.dataUrl) {
    cachePdf(rec.id, pdf);
  }
  return out;
}

function fromFirestore(id, data) {
  const rec = migrate({ ...data, id });
  const cached = cachedPdf(id);
  if (cached) rec.certificatePdf = cached;
  else if (rec.certificatePdf && !rec.certificatePdf.dataUrl) {
    // PDF was uploaded from another browser — name is known, file is not here.
    rec.certificatePdf = { name: rec.certificatePdf.name, dataUrl: null };
  }
  return rec;
}

export async function loadRecords(opts) {
  // Public verification (QR scan) reads every record with no login — pass
  // { publicRead: true } so a dashboard session in the same browser can
  // never hide a card from its own verification page.
  if (opts && opts.publicRead) {
    if (!firebaseConfigured) return loadLocalRecords();
    const snap = await getDocs(collection(db, 'records'));
    if (snap.empty) {
      await ensureAuth();
      await setDoc(doc(db, 'records', SEED.id), toFirestore(SEED));
      return [SEED];
    }
    return sortRecords(snap.docs.map((d) => fromFirestore(d.id, d.data())));
  }
  const session = await getSession();
  if (!firebaseConfigured) return filterRecordsForSession(loadLocalRecords(), session);
  const snap = await getDocs(collection(db, 'records'));
  if (snap.empty) {
    // First run: seed the Adil test record into Firestore. Never for an
    // employee — a new employee starts from zero.
    if (session && session.role === 'employee') return [];
    await ensureAuth();
    await setDoc(doc(db, 'records', SEED.id), toFirestore(SEED));
    return [SEED];
  }
  return filterRecordsForSession(
    sortRecords(snap.docs.map((d) => fromFirestore(d.id, d.data()))),
    session,
  );
}

export function saveRecords(list) {
  // Legacy localStorage writer, kept for compatibility; Firestore is the
  // source of truth — use addRecord / updateRecord / deleteRecord instead.
  saveLocalRecords(list);
}

export async function getRecord(id) {
  const session = await getSession();
  if (!firebaseConfigured) {
    const rec = loadLocalRecords().find((r) => r.id === id) || null;
    return rec && ownsRecord(rec, session) ? rec : null;
  }
  const snap = await getDoc(doc(db, 'records', id));
  if (!snap.exists()) return null;
  const rec = fromFirestore(snap.id, snap.data());
  return ownsRecord(rec, session) ? rec : null;
}

export async function addRecord(data) {
  // An employee's new card is always stamped with their own login name —
  // whatever the form sent is ignored — so it shows under them in the
  // CEO dashboard and never under anyone else.
  const session = await getSession();
  if (session && session.role === 'employee') {
    data = { ...data, createdBy: session.name };
  }
  const id = data.name.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '') + '-' + Date.now().toString(36);
  const rec = migrate({ ...data, id, createdAt: new Date().toISOString() });
  if (!firebaseConfigured) {
    saveLocalRecords([rec, ...loadLocalRecords()]);
    return rec;
  }
  await ensureAuth();
  await setDoc(doc(db, 'records', id), toFirestore(rec));
  return rec;
}

export async function updateRecord(id, data) {
  // An employee can only edit their own records, and can never move a
  // record to someone else by changing "Created by".
  const session = await getSession();
  if (session && session.role === 'employee') {
    const { createdBy, ...rest } = data || {};
    data = rest;
  }
  if (!firebaseConfigured) {
    const list = loadLocalRecords();
    const idx = list.findIndex((r) => r.id === id);
    if (idx === -1) return null;
    if (!ownsRecord(list[idx], session)) return null;
    const rec = migrate({ ...list[idx], ...data, id });
    list[idx] = rec;
    saveLocalRecords(list);
    return rec;
  }
  const current = await getRecord(id);
  if (!current) return null;
  const rec = migrate({ ...current, ...data, id });
  if ('certificatePdf' in data) cachePdf(id, data.certificatePdf);
  await ensureAuth();
  await setDoc(doc(db, 'records', id), toFirestore(rec), { merge: true });
  return rec;
}

export async function deleteRecord(id) {
  // Ownership is checked through getRecord: an employee cannot delete a
  // record they cannot see.
  const current = await getRecord(id);
  if (!current) return;
  if (!firebaseConfigured) {
    saveLocalRecords(loadLocalRecords().filter((r) => r.id !== id));
    return;
  }
  await ensureAuth();
  await deleteDoc(doc(db, 'records', id));
  cachePdf(id, null);
}

// --- Companies / Inspectors (named lists, plus names found on records) ---
function loadList(key) {
  if (typeof window === 'undefined') return [];
  try {
    const raw = window.localStorage.getItem(key);
    const list = raw ? JSON.parse(raw) : [];
    return Array.isArray(list) ? list : [];
  } catch { return []; }
}
function saveList(key, list) {
  if (typeof window !== 'undefined') window.localStorage.setItem(key, JSON.stringify(list));
}
async function distinctFromRecords(field) {
  const records = await loadRecords();
  return [...new Set(records.map((r) => (r[field] || '').trim()).filter(Boolean))];
}
export async function loadCompanies() {
  return [...new Set([...loadList(COMPANIES_KEY), ...(await distinctFromRecords('company'))])].sort();
}
export async function addCompany(name) {
  const clean = String(name || '').trim();
  if (!clean) return loadCompanies();
  const list = loadList(COMPANIES_KEY);
  if (!list.includes(clean)) { list.push(clean); saveList(COMPANIES_KEY, list); }
  return loadCompanies();
}
export async function loadInspectors() {
  return [...new Set([...loadList(INSPECTORS_KEY), ...(await distinctFromRecords('examiner'))])].sort();
}
export async function addInspector(name) {
  const clean = String(name || '').trim();
  if (!clean) return loadInspectors();
  const list = loadList(INSPECTORS_KEY);
  if (!list.includes(clean)) { list.push(clean); saveList(INSPECTORS_KEY, list); }
  return loadInspectors();
}

export function verificationCode(rec) {
  return 'GTI-' + rec.certNo;
}

export function verificationUrl(rec) {
  // QR codes and verification links point to the plain verification page
  // only: https://gulftechnicalinspection.com/verification
  // No code or type is included, so scanning a QR just opens the page
  // and the person enters the certificate/sticker number themselves.
  void rec;
  return 'https://gulftechnicalinspection.com/verification';
}

export function fmtDate(iso) {
  if (!iso) return '—';
  const d = new Date(iso + (iso.length === 10 ? 'T00:00:00' : ''));
  if (Number.isNaN(d.getTime())) return iso;
  return d.toLocaleDateString('en-GB', { day: '2-digit', month: '2-digit', year: 'numeric' });
}

export function isExpired(rec) {
  return rec.expiryDate ? new Date(rec.expiryDate) < new Date() : false;
}

export function hasCertificate(rec) {
  // A certificate counts as uploaded when the record carries a certificate
  // file (name, or a data URL saved on this browser).
  return !!rec && !!rec.certificatePdf && !!(rec.certificatePdf.name || rec.certificatePdf.dataUrl);
}
