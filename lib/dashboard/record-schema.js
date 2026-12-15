// Server-only record schema (Node runtime — API routes only).
//
// Every record write passes through here: explicit field allowlist, type
// and length checks, and server-owned fields (createdBy for employees,
// createdAt, id). Anything not listed is dropped, so a crafted request
// cannot smuggle extra fields into a certificate record (mass assignment).
// The field list mirrors the operator + welder entry forms exactly, so
// normal dashboard use is unchanged.

const STRING_FIELDS = {
  name: 160,
  iqama: 40,
  employeeNo: 60,
  company: 200,
  trade: 160,
  certNo: 60,
  stickerNo: 60,
  referenceId: 60,
  issueDate: 20,
  expiryDate: 20,
  examiner: 120,
  city: 80,
  modelLevel: 80,
  recordType: 20,
  status: 40,
  createdBy: 120,
  // CEO dashboard entry forms also save a description and a checklist
  // (see cleanChecklist below) — keep them, exactly as before.
  description: 2000,
  // Welder-only fields ('' on operator records).
  awsStandard: 120,
  testingWoNo: 120,
  symbolId: 120,
  weldingProcess: 120,
  welderType: 120,
  wpsNo: 120,
  pNo: 120,
  diaThickness: 200,
  rangeQualified: 200,
  testPosition: 120,
  positionsQualified: 200,
  electrodeClass: 120,
  fNo: 40,
  jointType: 120,
  testMethod: 120,
  placeOfIssue: 120,
};

// Image data URLs (holder photo, examiner signature). Size caps keep a
// record inside Firestore's 1 MB document limit, same as the old client
// code. Full upload re-encoding is a later step (audit F10).
const IMAGE_FIELDS = {
  photo: 700000,
  examinerSignature: 400000,
};

const DATE_RE = /^\d{4}-\d{2}-\d{2}$/;

function cleanString(value, max) {
  if (value == null) return '';
  return String(value).slice(0, max);
}

function cleanImage(value, max) {
  if (!value || typeof value !== 'string') return null;
  if (!value.startsWith('data:image/')) return null;
  if (value.length > max) return null;
  return value;
}

function cleanCertificatePdf(value) {
  if (!value || typeof value !== 'object') return null;
  const name = cleanString(value.name, 200);
  let dataUrl = null;
  if (
    typeof value.dataUrl === 'string' &&
    value.dataUrl.startsWith('data:application/pdf') &&
    value.dataUrl.length <= 700000
  ) {
    dataUrl = value.dataUrl;
  }
  if (!name && !dataUrl) return null;
  return { name, dataUrl };
}

// Entry-form checklist: { item text: Satisfactory | Not satisfactory |
// Not applicable }. Bounded so a crafted request cannot bloat a record.
function cleanChecklist(value) {
  if (!value || typeof value !== 'object' || Array.isArray(value)) return {};
  const allowed = ['Satisfactory', 'Not satisfactory', 'Not applicable'];
  const out = {};
  for (const [key, val] of Object.entries(value).slice(0, 20)) {
    if (allowed.includes(val)) out[String(key).slice(0, 200)] = val;
  }
  return out;
}

// Defaults for older records, identical to the old client migrate() so
// cards/certificates render exactly as before.
export function migrateRecord(rec) {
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
  for (const k of [
    'awsStandard', 'testingWoNo', 'symbolId', 'weldingProcess', 'welderType',
    'wpsNo', 'pNo', 'diaThickness', 'rangeQualified', 'testPosition',
    'positionsQualified', 'electrodeClass', 'fNo', 'jointType', 'testMethod',
    'placeOfIssue',
  ]) {
    if (out[k] == null) out[k] = '';
  }
  if (!out.status) out.status = 'Enabled';
  if (out.createdBy == null) out.createdBy = '';
  else out.createdBy = String(out.createdBy).trim();
  return out;
}

// Validate + allowlist a create/update payload. Returns { ok, data } or
// { ok: false, error }. `partial` is for updates (only sent fields are
// checked); creates require name + certNo, same as the import page rule.
export function validateRecordInput(input, { partial = false } = {}) {
  if (!input || typeof input !== 'object' || Array.isArray(input)) {
    return { ok: false, error: 'Invalid record data.' };
  }
  const data = {};
  for (const [field, max] of Object.entries(STRING_FIELDS)) {
    if (field in input) data[field] = cleanString(input[field], max);
  }
  for (const [field, max] of Object.entries(IMAGE_FIELDS)) {
    if (field in input) {
      // examinerSignature is '' when unset in the forms; photo is null.
      const cleaned = cleanImage(input[field], max);
      data[field] = field === 'photo' ? cleaned : cleaned || '';
    }
  }
  if ('certificatePdf' in input) data.certificatePdf = cleanCertificatePdf(input.certificatePdf);
  if ('checklist' in input) data.checklist = cleanChecklist(input.checklist);

  for (const field of ['issueDate', 'expiryDate']) {
    if (data[field] && !DATE_RE.test(data[field])) {
      return { ok: false, error: 'Dates must be YYYY-MM-DD.' };
    }
  }
  if (data.recordType && data.recordType !== 'welder') data.recordType = '';
  if (data.status && !['Enabled', 'Disabled'].includes(data.status)) data.status = 'Enabled';

  if (!partial) {
    if (!String(data.name || '').trim()) return { ok: false, error: 'Name is required.' };
    if (!String(data.certNo || '').trim()) {
      return { ok: false, error: 'Certificate number is required.' };
    }
  }
  return { ok: true, data };
}

// Ownership rule, enforced server-side (was display-only in the browser):
// CEO sees everything; an employee only records whose createdBy is their
// login name or email; records with no createdBy belong to the CEO only.
export function sessionOwnsRecord(rec, session) {
  if (!session) return false;
  if (session.role !== 'employee') return true;
  const by = String((rec && rec.createdBy) || '').trim().toLowerCase();
  if (!by) return false;
  const name = String(session.name || '').trim().toLowerCase();
  const email = String(session.email || '').trim().toLowerCase();
  return (name && by === name) || (email && by === email);
}

// Small fields for list/stats pages — no photo, signature or PDF body, so
// dashboard home stays fast (same list as the old lite query, plus the
// welder flag fields the lists already use).
export const LITE_FIELDS = [
  'name', 'iqama', 'employeeNo', 'trade', 'modelLevel', 'city', 'company',
  'examiner', 'certNo', 'stickerNo', 'referenceId', 'issueDate', 'expiryDate',
  'createdAt', 'createdBy', 'recordType', 'status',
];

export function liteRecord(rec) {
  const out = { id: rec.id, photo: null, examinerSignature: '' };
  for (const field of LITE_FIELDS) out[field] = rec[field] == null ? '' : rec[field];
  out.certificatePdf =
    rec.certificatePdf && rec.certificatePdf.name
      ? { name: rec.certificatePdf.name, dataUrl: null }
      : null;
  return migrateRecord(out);
}

export function sortRecords(list) {
  return [...list].sort((a, b) => String(b.createdAt || '').localeCompare(String(a.createdAt || '')));
}
