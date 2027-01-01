// Pure CEO-data schema: clients / companies / inspectors / settings,
// plus the CEO-only lists (field reports, gas cylinders, client
// messages / feedback / notices, targets, incentive rules).
// No server imports and no fetch, so the API routes, the browser client
// (ceo-data.js) and scripts/check-ceo-data.mjs all share one definition.
// Every write passes through here: kind + field allowlists, type checks
// and length caps. Anything not listed is dropped, so a crafted request
// cannot smuggle extra fields into a document (mass assignment).

export const CEO_DATA_KINDS = {
  clients: {
    label: 'Clients',
    collection: 'ceoClients',
    primaryField: 'company',
    fields: {
      company: 200,
      contactPerson: 200,
      phone: 40,
      email: 200,
      address: 500,
      city: 120,
      vat: 60,
      note: 1000,
    },
  },
  companies: {
    label: 'Companies',
    collection: 'ceoCompanies',
    primaryField: 'name',
    fields: { name: 200, city: 120, phone: 40, email: 200, vat: 60, note: 1000 },
  },
  inspectors: {
    label: 'Inspectors',
    collection: 'ceoInspectors',
    primaryField: 'name',
    fields: { name: 200, phone: 40, email: 200, city: 120, note: 1000 },
  },
  // CEO-only lists. Every field is a string; the primary field is
  // first and required. Unlike companies/inspectors these may repeat
  // the same primary value (two reports for one client, and so on),
  // so the API never dedupes them by name.
  firReports: {
    label: 'Field inspection reports',
    collection: 'ceoFirReports',
    primaryField: 'title',
    fields: {
      title: 200, recordRef: 120, client: 200, site: 200, date: 20,
      inspector: 120, status: 40, findings: 4000, note: 2000,
    },
  },
  gasCylinders: {
    label: 'Gas cylinders',
    collection: 'ceoGasCylinders',
    primaryField: 'serial',
    fields: {
      serial: 120, gasType: 80, size: 80, client: 200, location: 200,
      lastTestDate: 20, expiryDate: 20, status: 40, note: 1000,
    },
  },
  clientMessages: {
    label: 'Client messages',
    collection: 'ceoClientMessages',
    primaryField: 'client',
    fields: {
      client: 200, phone: 40, channel: 60, template: 80,
      message: 4000, date: 20, status: 40, note: 1000,
    },
  },
  clientFeedback: {
    label: 'Client feedback',
    collection: 'ceoClientFeedback',
    primaryField: 'client',
    fields: {
      client: 200, contact: 200, rating: 10, comment: 2000,
      date: 20, status: 40, note: 1000,
    },
  },
  clientNotices: {
    label: 'Client notices',
    collection: 'ceoClientNotices',
    primaryField: 'title',
    fields: {
      title: 200, audience: 80, phone: 40, message: 4000,
      date: 20, status: 40, note: 1000,
    },
  },
  targets: {
    label: 'Targets',
    collection: 'ceoTargets',
    primaryField: 'name',
    fields: {
      name: 200, metric: 120, period: 80, targetAmount: 60,
      startDate: 20, endDate: 20, note: 1000,
    },
  },
  incentiveRules: {
    label: 'Incentive rules',
    collection: 'ceoIncentiveRules',
    primaryField: 'name',
    fields: {
      name: 200, basis: 120, rate: 60, threshold: 60,
      period: 80, note: 1000,
    },
  },
};

// Kinds any signed-in session may read / add a name to (entry-form
// dropdowns). Every other kind — and settings — is CEO-only, read and
// write. The API routes enforce this; keep the list here so server,
// client comments and tests share one definition.
export const SHARED_CEO_DATA_KINDS = ['companies', 'inspectors'];

export function isSharedCeoDataKind(kind) {
  return SHARED_CEO_DATA_KINDS.includes(kind);
}

// Settings is a singleton document, not a list.
export const SETTINGS_KIND = 'settings';
export const SETTINGS_COLLECTION = 'ceoSettings';
export const SETTINGS_DOC_ID = 'company';

export const SETTINGS_FIELDS = {
  companyName: 200,
  phone: 40,
  email: 200,
  website: 200,
  offices: 300,
  address: 500,
  vat: 60,
  bankName: 200,
  bankAccountTitle: 200,
  bankAccountNumber: 80,
  bankIban: 80,
};

// Prefill ONLY what is already known for GTI. VAT and bank details are
// deliberately blank until the CEO enters the real values in Settings —
// never invent them here.
export const DEFAULT_SETTINGS = {
  companyName: 'Gulf Technical Inspection',
  phone: '+966 50 962 4697',
  email: 'info@gulftechnicalinspection.com',
  website: 'gulftechnicalinspection.com',
  offices: 'Dammam | Riyadh | Jeddah | Jubail',
  address: 'Kingdom of Saudi Arabia',
  vat: '',
  bankName: '',
  bankAccountTitle: '',
  bankAccountNumber: '',
  bankIban: '',
};

// Legacy browser-only name lists (pre-shared-API). The companies /
// inspectors pages import these into the shared collections once, then
// clear the key — only after the import succeeds.
export const LEGACY_NAME_KEYS = {
  companies: 'gti-dashboard-companies-v1',
  inspectors: 'gti-dashboard-inspectors-v1',
};

const ID_RE = /^[A-Za-z0-9][A-Za-z0-9_-]{0,80}$/;
const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

export function isCeoDataKind(kind) {
  return Object.prototype.hasOwnProperty.call(CEO_DATA_KINDS, kind);
}

export function isValidCeoDataId(id) {
  return typeof id === 'string' && ID_RE.test(id);
}

const ID_PREFIXES = {
  clients: 'client',
  companies: 'company',
  inspectors: 'inspector',
  firReports: 'fir-report',
  gasCylinders: 'gas-cylinder',
  clientMessages: 'client-message',
  clientFeedback: 'client-feedback',
  clientNotices: 'client-notice',
  targets: 'target',
  incentiveRules: 'incentive-rule',
};

export function newCeoDataId(kind) {
  const prefix = ID_PREFIXES[kind] || String(kind || 'item').replace(/s$/, '');
  const rand = Math.random().toString(36).slice(2, 8);
  return prefix + '-' + Date.now().toString(36) + '-' + rand;
}

// Identity key for a company / inspector name: case- and spacing-
// insensitive, so "Acme  Ltd" and "acme ltd" are the same entry.
export function normalizeNameKey(name) {
  return String(name || '').trim().replace(/\s+/g, ' ').toLowerCase();
}

// Trim, drop blanks, dedupe by normalizeNameKey (first spelling wins),
// sorted for dropdowns.
export function dedupeNames(names) {
  const seen = new Map();
  for (const raw of names || []) {
    const name = String(raw || '').trim().replace(/\s+/g, ' ');
    const key = normalizeNameKey(name);
    if (key && !seen.has(key)) seen.set(key, name);
  }
  return [...seen.values()].sort((a, b) => a.localeCompare(b));
}

// Union of several name lists (shared + record-derived + legacy local),
// deduped the same way. Earlier lists win the spelling.
export function mergeNameLists(...lists) {
  return dedupeNames(lists.flatMap((l) => (Array.isArray(l) ? l : [])));
}

export function sortCeoItems(kind, list) {
  const primary = isCeoDataKind(kind) ? CEO_DATA_KINDS[kind].primaryField : 'name';
  return [...(list || [])].sort((a, b) =>
    String(a[primary] || '').localeCompare(String(b[primary] || '')),
  );
}

// Allowlisted view of a stored document: only schema fields + id +
// timestamps ever leave the server (internal fields stay internal).
export function publicCeoItem(kind, id, data) {
  const meta = CEO_DATA_KINDS[kind];
  const out = { id };
  for (const field of Object.keys(meta.fields)) {
    out[field] = typeof (data && data[field]) === 'string' ? data[field] : '';
  }
  out.createdAt = typeof (data && data.createdAt) === 'string' ? data.createdAt : '';
  out.updatedAt = typeof (data && data.updatedAt) === 'string' ? data.updatedAt : '';
  return out;
}

// Defaults under stored settings. A stored empty string wins (the CEO
// cleared the field on purpose); only a missing/non-string field falls
// back to the default.
export function mergeSettings(stored) {
  const out = { ...DEFAULT_SETTINGS };
  if (stored && typeof stored === 'object' && !Array.isArray(stored)) {
    for (const field of Object.keys(SETTINGS_FIELDS)) {
      if (typeof stored[field] === 'string') out[field] = stored[field];
    }
  }
  return out;
}

function cleanFields(fieldCaps, input, label) {
  const data = {};
  for (const [field, cap] of Object.entries(fieldCaps)) {
    const raw = input[field];
    if (raw == null) {
      data[field] = '';
    } else if (typeof raw !== 'string') {
      return { ok: false, error: 'Invalid ' + label + ' data.' };
    } else if (raw.trim().length > cap) {
      return { ok: false, error: field + ' is too long (max ' + cap + ' characters).' };
    } else {
      data[field] = raw.trim();
    }
  }
  if (data.email && !EMAIL_RE.test(data.email)) {
    return { ok: false, error: 'Enter a valid email address.' };
  }
  return { ok: true, data };
}

// Validate + allowlist a create/update payload for any CEO-data kind.
// Returns { ok, id, data } or { ok: false, error }.
// `id` is null for a new item (the server makes one). With
// { nameOnly: true } (employee adding a name from an entry form) only
// the primary name field is read and an id is refused — employees can
// add a name, never edit an existing entry.
export function validateCeoDataInput(kind, input, options) {
  if (!isCeoDataKind(kind)) return { ok: false, error: 'Unknown data type.' };
  if (!input || typeof input !== 'object' || Array.isArray(input)) {
    return { ok: false, error: 'Invalid data.' };
  }
  const meta = CEO_DATA_KINDS[kind];
  const nameOnly = !!(options && options.nameOnly);
  let id = null;
  if (input.id != null && String(input.id) !== '') {
    if (nameOnly) return { ok: false, error: 'Only the CEO can edit existing entries.' };
    id = String(input.id);
    if (!isValidCeoDataId(id)) return { ok: false, error: 'Invalid id.' };
  }
  const caps = nameOnly
    ? { [meta.primaryField]: meta.fields[meta.primaryField] }
    : meta.fields;
  const cleaned = cleanFields(caps, input, meta.label.toLowerCase());
  if (!cleaned.ok) return cleaned;
  const data = cleaned.data;
  if (!data[meta.primaryField]) {
    const fieldLabel = meta.primaryField.replace(/([A-Z])/g, ' $1').toLowerCase();
    return {
      ok: false,
      error:
        meta.primaryField === 'company'
          ? 'Enter the company name.'
          : 'Enter a ' + fieldLabel + '.',
    };
  }
  const createdAt =
    typeof input.createdAt === 'string' && input.createdAt.length <= 40 && input.createdAt
      ? input.createdAt
      : new Date().toISOString();
  data.createdAt = createdAt;
  data.updatedAt = new Date().toISOString();
  return { ok: true, id, data };
}

// Validate a settings payload against the current values (`base`, usually
// mergeSettings(stored)): fields present in the input replace the base
// (empty string clears), missing fields keep the base, unknown fields
// are dropped. Company name must stay non-empty.
export function validateSettingsInput(input, base) {
  if (!input || typeof input !== 'object' || Array.isArray(input)) {
    return { ok: false, error: 'Invalid settings data.' };
  }
  const current = mergeSettings(base);
  const provided = {};
  for (const field of Object.keys(SETTINGS_FIELDS)) {
    if (field in input) provided[field] = input[field];
  }
  const cleaned = cleanFields(SETTINGS_FIELDS, { ...current, ...provided }, 'settings');
  if (!cleaned.ok) return cleaned;
  if (!cleaned.data.companyName) {
    return { ok: false, error: 'Enter the company name.' };
  }
  return { ok: true, data: cleaned.data };
}
