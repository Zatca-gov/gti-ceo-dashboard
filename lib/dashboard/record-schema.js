// Server-only record schema (Node runtime — API routes only).
//
// Every record write passes through here: explicit field allowlist, type
// and length checks, and server-owned fields (createdBy for employees,
// createdAt, id). Anything not listed is dropped, so a crafted request
// cannot smuggle extra fields into a certificate record (mass assignment).
// The field list mirrors the operator + welder entry forms exactly, so
// normal dashboard use is unchanged.

import { typeById } from './certificate-types.js';
import { isCeoPortalRecord, recordSource } from './record-source.js';

export { isCeoPortalRecord };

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
  // CEO certificate-review queue: '' (not reviewed yet, shown as
  // Pending) | Pending | Approved | Rejected, plus the reviewer's note.
  reviewStatus: 20,
  reviewNote: 1000,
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
  // Equipment certificate fields ('' on operator/welder records).
  certificateTypeId: 80,
  certificateCategory: 80,
  equipmentManufacturer: 120,
  equipmentModel: 120,
  equipmentSerial: 120,
  equipmentPlateId: 80,
  equipmentYear: 10,
  equipmentLocation: 160,
  referenceStandard: 200,
  owner: 160,
  ageExceeding15: 10,
  previousInspection: 200,
  paymentStatus: 20,
  validity: 20,
  verifiedBy: 120,
  conclusion: 2000,
  capacity: 80,
  savedModel: 160,
  // Inner-form parity fields (IES particulars / crane / defects).
  equipmentDescription: 500,
  equipmentSize: 120,
  ownerAddress: 300,
  businessName: 160,
  businessAddress: 300,
  defects: 2000,
  inspectionNote: 2000,
  craneType: 120,
  // Pressure-gauge calibration fields (IES dedicated form).
  gaugeType: 40, gaugeRange: 80, gaugeRangeUnit: 20, gaugeAccuracy: 40,
  equipmentId: 120, stickerKind: 40, calibrationCustomer: 200,
  calibrationAddress: 300, calibrationTemperature: 80, calibrationHumidity: 80,
};

// Image data URLs (holder photo, examiner signature). Size caps keep a
// record inside Firestore's 1 MB document limit, same as the old client
// code. Full upload re-encoding is a later step (audit F10).
const IMAGE_FIELDS = {
  photo: 700000,
  examinerSignature: 400000,
  nameplatePhoto: 250000,
};

// Equipment list/row fields, each bounded: specifications tiles,
// documentation defaults, checklist remarks, variant item rows
// (sling/extinguisher/register), calibration measurement rows and
// inspection photos. Total image data is capped in validateRecordInput
// so a record stays inside Firestore's 1 MB document limit.
const MAP_FIELDS = {
  documentation: [20, 80, 200],
  // Longest checklist is Drilling Rig (117 points): remarks cap must
  // cover every point, never silently drop the tail.
  checklistRemarks: [140, 200, 300],
  particulars: [24, 80, 300],
};
const ROW_FIELDS = {
  specifications: [16, ['label', 'value']],
  variantRows: [60, ['description', 'serial', 'idNumber', 'length', 'manufacturer', 'condition', 'type', 'capacity', 'location', 'year', 'hydrostaticDue', 'result']],
  measurementRows: [60, ['point', 'reference', 'measured', 'error', 'result']],
  loadTestRows: [20, ['radius', 'boomLength', 'testLoad', 'swl', 'result']],
};
function cleanMap(value, [maxEntries, maxKey, maxVal]) {
  if (!value || typeof value !== 'object' || Array.isArray(value)) return {};
  const out = {};
  for (const [k, v] of Object.entries(value).slice(0, maxEntries)) {
    out[String(k).slice(0, maxKey)] = cleanString(v, maxVal);
  }
  return out;
}
function cleanRows(value, [maxRows, keys]) {
  if (!Array.isArray(value)) return [];
  return value.slice(0, maxRows).map((row) => {
    const out = {};
    if (row && typeof row === 'object') {
      for (const k of keys) out[k] = cleanString(row[k], 200);
    }
    return out;
  });
}
function cleanPhotos(value) {
  if (!Array.isArray(value)) return [];
  return value
    .filter((v) => typeof v === 'string' && v.startsWith('data:image/') && v.length <= 70000)
    .slice(0, 12);
}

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
  const allowed = ['Satisfactory', 'Unsatisfactory', 'Not satisfactory', 'N/A', 'Not applicable'];
  const out = {};
  for (const [key, val] of Object.entries(value).slice(0, 140)) {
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
  for (const k of [
    'source', 'certificateTypeId', 'certificateCategory', 'equipmentManufacturer',
    'equipmentModel', 'equipmentSerial', 'equipmentPlateId', 'equipmentYear',
    'equipmentLocation', 'referenceStandard', 'owner', 'ageExceeding15',
    'previousInspection', 'paymentStatus', 'validity', 'verifiedBy',
    'conclusion', 'capacity', 'savedModel', 'equipmentDescription',
    'equipmentSize', 'ownerAddress', 'businessName', 'businessAddress',
    'defects', 'inspectionNote', 'craneType', 'gaugeType', 'gaugeRange',
    'gaugeRangeUnit', 'gaugeAccuracy', 'equipmentId', 'stickerKind',
    'calibrationCustomer', 'calibrationAddress', 'calibrationTemperature',
    'calibrationHumidity',
  ]) {
    if (out[k] == null) out[k] = '';
  }
  if (out.priceSar == null) out.priceSar = null;
  if (!out.specifications) out.specifications = [];
  if (!out.documentation) out.documentation = {};
  if (!out.checklistRemarks) out.checklistRemarks = {};
  if (!out.variantRows) out.variantRows = [];
  if (!out.measurementRows) out.measurementRows = [];
  if (!out.loadTestRows) out.loadTestRows = [];
  if (!out.particulars) out.particulars = {};
  if (!('nameplatePhoto' in out)) out.nameplatePhoto = null;
  if (!out.inspectionPhotos) out.inspectionPhotos = [];
  if (!out.status) out.status = 'Enabled';
  if (out.reviewStatus == null) out.reviewStatus = '';
  if (out.reviewNote == null) out.reviewNote = '';
  if (out.createdBy == null) out.createdBy = '';
  else out.createdBy = String(out.createdBy).trim();
  // Source separation: equipment records predate the source tag but
  // only exist in the CEO portal, so they classify as ceo-portal.
  out.source = recordSource(out);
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
  for (const [field, spec] of Object.entries(MAP_FIELDS)) {
    if (field in input) data[field] = cleanMap(input[field], spec);
  }
  for (const [field, spec] of Object.entries(ROW_FIELDS)) {
    if (field in input) data[field] = cleanRows(input[field], spec);
  }
  if ('inspectionPhotos' in input) data.inspectionPhotos = cleanPhotos(input.inspectionPhotos);
  if ('priceSar' in input) {
    const n = input.priceSar === '' || input.priceSar == null ? null : Number(input.priceSar);
    if (n !== null && (!Number.isFinite(n) || n < 0 || n > 1000000)) {
      return { ok: false, error: 'Price must be a valid amount in SAR.' };
    }
    data.priceSar = n;
  }
  // Combined image budget: photos + signature + PDF stay well inside
  // Firestore's 1 MB document limit.
  const imageBytes =
    (data.photo ? data.photo.length : 0) +
    (data.examinerSignature ? data.examinerSignature.length : 0) +
    (data.nameplatePhoto ? data.nameplatePhoto.length : 0) +
    (data.inspectionPhotos || []).reduce((n, v) => n + v.length, 0) +
    (data.certificatePdf && data.certificatePdf.dataUrl ? data.certificatePdf.dataUrl.length : 0);
  if (imageBytes > 880000) {
    return { ok: false, error: 'Photos are too large together. Remove a photo and try again.' };
  }

  for (const field of ['issueDate', 'expiryDate']) {
    if (data[field] && !DATE_RE.test(data[field])) {
      return { ok: false, error: 'Dates must be YYYY-MM-DD.' };
    }
  }
  if (data.recordType && !['welder', 'equipment'].includes(data.recordType)) data.recordType = '';
  if (data.paymentStatus && !['Pending', 'Paid'].includes(data.paymentStatus)) data.paymentStatus = 'Pending';
  // Equipment records: the type must exist in the catalogue, and trade /
  // category are derived from it server-side so a crafted request cannot
  // spoof a type name.
  if (data.recordType === 'equipment' || data.certificateTypeId) {
    const type = typeById(data.certificateTypeId);
    if (!type || type.kind !== 'equipment') {
      return { ok: false, error: 'Unknown equipment certificate type.' };
    }
    data.recordType = 'equipment';
    data.trade = type.name;
    data.certificateCategory = type.category;
  }
  if (data.status && !['Enabled', 'Disabled'].includes(data.status)) data.status = 'Enabled';
  if (data.reviewStatus && !['Pending', 'Approved', 'Rejected'].includes(data.reviewStatus)) {
    data.reviewStatus = 'Pending';
  }

  if (!partial) {
    if (data.recordType === 'equipment') {
      if (!String(data.company || '').trim()) return { ok: false, error: 'Client is required.' };
      if (!String(data.name || '').trim()) data.name = data.trade;
    } else if (!String(data.name || '').trim()) return { ok: false, error: 'Name is required.' };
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
  'createdAt', 'createdBy', 'recordType', 'status', 'reviewStatus', 'reviewNote',
  // Small equipment fields lists/search/saved-models need (no photos,
  // specs, checklist or rows — lite stays fast).
  'certificateTypeId', 'certificateCategory', 'equipmentManufacturer',
  'equipmentModel', 'equipmentSerial', 'equipmentPlateId', 'paymentStatus',
  'priceSar',
];

export function liteRecord(rec) {
  const out = { id: rec.id, photo: null, examinerSignature: '', nameplatePhoto: null, inspectionPhotos: [], specifications: [], variantRows: [], measurementRows: [], loadTestRows: [], particulars: {} };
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
