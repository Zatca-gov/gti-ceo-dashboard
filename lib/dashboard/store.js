// Records (cards / certificates) — the browser talks only to the GTI
// server API (/dashboard/api/records), which checks the session and
// filters by ownership before touching Firestore with the Admin SDK.
// The browser never talks to Firestore directly and holds no Firebase
// credentials. Public verification uses /api/verify instead.
//
// Isolation rule (unchanged, now enforced on the server): the CEO sees
// every record; an employee sees only their own.

const KEY = 'gti-dashboard-records-v1';
const COMPANIES_KEY = 'gti-dashboard-companies-v1';
const INSPECTORS_KEY = 'gti-dashboard-inspectors-v1';
const PDF_CACHE_PREFIX = 'gti-cert-pdf-';

// Example record with fake values only, in the exact same format as the
// real thing (no real person's Iqama or certificate number in shipped
// code). Nothing auto-seeds this into the database any more; it is kept
// only as a shape reference.
export const SEED = {
  id: 'ahmed-ali-example',
  name: 'Ahmed Ali',
  iqama: '2000000000',
  employeeNo: 'NA',
  company: 'Example Company',
  trade: 'Bulldozer Operator',
  certNo: 'IRC2000000',
  stickerNo: 'STK-2000000',
  referenceId: 'IRC2000000',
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
  if (out.recordType == null) out.recordType = '';
  for (const k of ['awsStandard', 'testingWoNo', 'symbolId', 'weldingProcess', 'welderType', 'wpsNo', 'pNo', 'diaThickness', 'rangeQualified', 'testPosition', 'positionsQualified', 'electrodeClass', 'fNo', 'jointType', 'testMethod', 'placeOfIssue']) {
    if (out[k] == null) out[k] = '';
  }
  for (const k of ['certificateTypeId','certificateCategory','equipmentManufacturer','equipmentModel','equipmentSerial','equipmentPlateId','equipmentYear','equipmentLocation','referenceStandard','owner','ageExceeding15','previousInspection','paymentStatus','validity','verifiedBy','conclusion','capacity','savedModel']) {
    if (out[k] == null) out[k] = '';
  }
  if (out.priceSar == null) out.priceSar = null;
  if (!out.specifications) out.specifications = [];
  if (!out.documentation) out.documentation = {};
  if (!out.checklistRemarks) out.checklistRemarks = {};
  if (!out.variantRows) out.variantRows = [];
  if (!out.measurementRows) out.measurementRows = [];
  if (!('nameplatePhoto' in out)) out.nameplatePhoto = null;
  if (!out.inspectionPhotos) out.inspectionPhotos = [];
  if (!out.status) out.status = 'Enabled';
  if (out.createdBy == null) out.createdBy = '';
  else out.createdBy = String(out.createdBy).trim();
  return out;
}

export function isEquipment(rec) {
  return !!rec && rec.recordType === 'equipment';
}

export function isWelder(rec) {
  if (!rec || rec.recordType === 'equipment') return false;
  return rec.recordType === 'welder' || /^welder\b/i.test((rec.trade || '').trim());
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

// Firestore documents are limited to 1 MB, so a large uploaded certificate
// PDF (stored as a data URL) cannot live in the document. Keep only the
// file name on the server and the full data URL in this browser's
// localStorage, so the PDF still opens where it was uploaded (unchanged).
function cachePdf(id, pdf) {
  if (typeof window === 'undefined' || !id) return;
  try {
    if (pdf && pdf.dataUrl) window.localStorage.setItem(PDF_CACHE_PREFIX + id, JSON.stringify(pdf));
    else window.localStorage.removeItem(PDF_CACHE_PREFIX + id);
  } catch { /* storage full — PDF name is still saved on the server */ }
}

function cachedPdf(id) {
  if (typeof window === 'undefined') return null;
  try {
    const raw = window.localStorage.getItem(PDF_CACHE_PREFIX + id);
    return raw ? JSON.parse(raw) : null;
  } catch { return null; }
}

function withCachedPdf(rec) {
  const out = migrate(rec);
  const cached = cachedPdf(out.id);
  if (cached) out.certificatePdf = cached;
  else if (out.certificatePdf && !out.certificatePdf.dataUrl) {
    // PDF was uploaded from another browser — name is known, file is not here.
    out.certificatePdf = { name: out.certificatePdf.name, dataUrl: null };
  }
  return out;
}

// Prepare a create/update payload: an oversized PDF data URL stays in
// this browser only (name goes to the server), exactly as before.
function preparePayload(data) {
  const out = { ...data };
  delete out.id;
  delete out.createdAt;
  const pdf = out.certificatePdf;
  if (pdf && pdf.dataUrl && pdf.dataUrl.length > 700000) {
    out.certificatePdf = { name: pdf.name, dataUrl: null };
  }
  return out;
}

// Short in-memory cache (per page session): navigating Cards -> record ->
// back to Dashboard reuses the list already downloaded instead of
// refetching everything on every click. 30s TTL keeps counts fresh;
// any create/update/delete clears it immediately.
const recordsCache = { lite: null, full: null };
const RECORDS_TTL_MS = 30000;
function clearRecordsCache() { recordsCache.lite = null; recordsCache.full = null; }

export async function loadRecords(options) {
  const lite = !!(options && options.lite);
  const slot = lite ? 'lite' : 'full';
  const hit = recordsCache[slot];
  if (hit && Date.now() - hit.at < RECORDS_TTL_MS) return hit.records;
  const j = await api(lite ? '/dashboard/api/records?lite=1' : '/dashboard/api/records');
  const records = (j.records || []).map(withCachedPdf);
  recordsCache[slot] = { at: Date.now(), records };
  return records;
}

export function saveRecords(list) {
  // Legacy localStorage writer, kept for compatibility; the server API is
  // the source of truth — use addRecord / updateRecord / deleteRecord.
  if (typeof window !== 'undefined') {
    window.localStorage.setItem(KEY, JSON.stringify(list));
  }
}

export async function getRecord(id) {
  try {
    const j = await api('/dashboard/api/records/' + encodeURIComponent(id));
    return j.record ? withCachedPdf(j.record) : null;
  } catch (e) {
    if (e && e.status === 404) return null;
    throw e;
  }
}

export async function addRecord(data) {
  const j = await api('/dashboard/api/records', {
    method: 'POST',
    body: JSON.stringify(preparePayload(data)),
  });
  clearRecordsCache();
  const rec = withCachedPdf(j.record);
  if (data && data.certificatePdf) cachePdf(rec.id, data.certificatePdf);
  return rec;
}

export async function updateRecord(id, data) {
  try {
    const j = await api('/dashboard/api/records/' + encodeURIComponent(id), {
      method: 'PATCH',
      body: JSON.stringify(preparePayload(data)),
    });
    clearRecordsCache();
    if (data && 'certificatePdf' in data) cachePdf(id, data.certificatePdf);
    return withCachedPdf(j.record);
  } catch (e) {
    if (e && e.status === 404) return null;
    throw e;
  }
}

export async function deleteRecord(id) {
  try {
    await api('/dashboard/api/records/' + encodeURIComponent(id), { method: 'DELETE' });
  } catch (e) {
    if (!e || e.status !== 404) throw e;
  }
  clearRecordsCache();
  cachePdf(id, null);
}

// --- Sticker stock (server API; CEO manages, team reads next up) ---
export async function loadNextSticker() {
  return api('/dashboard/api/stickers?next=1');
}
export async function loadStickerStock() {
  return api('/dashboard/api/stickers');
}
export async function addStickerRange(range) {
  return api('/dashboard/api/stickers', {
    method: 'POST',
    body: JSON.stringify({ mode: 'range', ...range }),
  });
}
export async function addStickerList(text) {
  return api('/dashboard/api/stickers', {
    method: 'POST',
    body: JSON.stringify({ mode: 'list', text }),
  });
}
export async function updateStickerStock(action, values) {
  return api('/dashboard/api/stickers', {
    method: 'PATCH',
    body: JSON.stringify({ action, values }),
  });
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
  const records = await loadRecords({ lite: true });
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
