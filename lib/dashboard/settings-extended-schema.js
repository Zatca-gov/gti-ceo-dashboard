// Extended GTI Settings (like IES Settings) — pure schema, no server or
// fetch imports, shared by API route, browser client and check script.
// Stored as one Firestore doc: ceoSettings/extended. Every write is
// validated + allowlisted here; unknown fields are dropped.
import { CERTIFICATE_TYPES } from './certificate-types.js';

export const EXTENDED_COLLECTION = 'ceoSettings';
export const EXTENDED_DOC_ID = 'extended';

export const DEFAULT_EXTENDED = {
  services: {}, // typeId -> { name, arabic, price (number|null), hidden }
  bankAccounts: [], // { id, bankName, accountTitle, accountNumber, iban, isDefault }
  quotationWording: {
    basis: 'Prices are based on the scope and information given in your enquiry. Any change in scope, quantity or site conditions will be quoted again. Work starts after we receive your purchase order or this quotation signed and stamped.',
    paymentTerms: '100% advance payment upon acceptance of this quotation. Prices exclude VAT; VAT is added at the applicable rate.',
    generalConditions: 'Certificates/cards are released after the related invoice is paid. This quotation is valid until the date shown above.',
  },
  scopeExclusions: '',
  whatsappTemplates: {
    reminder: 'Hello {name}, this is Gulf Technical Inspection. Your certificate {certNo} expires on {expiryDate}. Please contact us on {phone} to arrange renewal.',
    statement: 'Hello {name}, this is Gulf Technical Inspection. Your outstanding balance is SAR {amount}. Please contact us on {phone} for payment details.',
    welcome: 'Hello {name}, welcome to Gulf Technical Inspection. We inspect, test and certify equipment and operators across Saudi Arabia. Message us here or call {phone}.',
  },
  notifications: { expiry: true, payment: true, job: true, stickerLow: true, summary: true },
  // Employee access toggles. Default off = today's CEO-only behaviour.
  permissions: { employeeQuotes: false, employeeInvoices: false, employeePayments: false, employeeSettings: false },
  numbering: {
    equipmentPrefix: 'IRC', operatorPrefix: 'GR', welderPrefix: 'GR',
    invoicePrefix: 'INV-', quotePrefix: 'GTI-Q-',
    equipmentNext: null, operatorNext: null, welderNext: null,
    invoiceNext: null, quoteNext: null,
  },
  signatures: {}, // key -> { name, role: 'inspector'|'verifier', dataUrl }
  cardSync: { lastSyncAt: '', lastSyncBy: '', lastSyncCount: 0 },
};

const str = (v, cap) => (typeof v === 'string' ? v.trim().slice(0, cap) : '');
const bool = (v, dflt) => (typeof v === 'boolean' ? v : dflt);
const numOrNull = (v) => {
  if (v === null || v === '' || v == null) return null;
  const n = Number(v);
  return Number.isFinite(n) && n >= 0 ? Math.round(n * 100) / 100 : undefined; // undefined = invalid
};
const intOrNull = (v) => {
  if (v === null || v === '' || v == null) return null;
  const n = Number(v);
  return Number.isInteger(n) && n > 0 && n < 100000000 ? n : undefined;
};

const TYPE_IDS = new Set(CERTIFICATE_TYPES.map((t) => t.id));

export function mergeExtended(stored) {
  const s = stored && typeof stored === 'object' && !Array.isArray(stored) ? stored : {};
  const out = JSON.parse(JSON.stringify(DEFAULT_EXTENDED));
  if (s.services && typeof s.services === 'object') {
    for (const [id, v] of Object.entries(s.services)) {
      if (!TYPE_IDS.has(id) || !v || typeof v !== 'object') continue;
      const price = numOrNull(v.price);
      out.services[id] = {
        name: str(v.name, 200), arabic: str(v.arabic, 200),
        price: price === undefined ? null : price, hidden: bool(v.hidden, false),
      };
    }
  }
  if (Array.isArray(s.bankAccounts)) {
    out.bankAccounts = s.bankAccounts.slice(0, 20).filter((a) => a && typeof a === 'object').map((a, i) => ({
      id: str(a.id, 80) || 'bank-' + (i + 1),
      bankName: str(a.bankName, 200), accountTitle: str(a.accountTitle, 200),
      accountNumber: str(a.accountNumber, 80), iban: str(a.iban, 80),
      isDefault: bool(a.isDefault, false),
    }));
    // Exactly one default when accounts exist.
    const firstDefault = out.bankAccounts.findIndex((a) => a.isDefault);
    out.bankAccounts.forEach((a, i) => { a.isDefault = firstDefault === -1 ? i === 0 : i === firstDefault; });
  }
  if (s.quotationWording && typeof s.quotationWording === 'object') {
    for (const k of Object.keys(out.quotationWording)) {
      if (typeof s.quotationWording[k] === 'string') out.quotationWording[k] = s.quotationWording[k].slice(0, 4000);
    }
  }
  if (typeof s.scopeExclusions === 'string') out.scopeExclusions = s.scopeExclusions.slice(0, 4000);
  if (s.whatsappTemplates && typeof s.whatsappTemplates === 'object') {
    for (const k of Object.keys(out.whatsappTemplates)) {
      if (typeof s.whatsappTemplates[k] === 'string') out.whatsappTemplates[k] = s.whatsappTemplates[k].slice(0, 1000);
    }
  }
  if (s.notifications && typeof s.notifications === 'object') {
    for (const k of Object.keys(out.notifications)) out.notifications[k] = bool(s.notifications[k], true);
  }
  if (s.permissions && typeof s.permissions === 'object') {
    for (const k of Object.keys(out.permissions)) out.permissions[k] = bool(s.permissions[k], false);
  }
  if (s.numbering && typeof s.numbering === 'object') {
    for (const k of ['equipmentPrefix', 'operatorPrefix', 'welderPrefix', 'invoicePrefix', 'quotePrefix']) {
      if (typeof s.numbering[k] === 'string') out.numbering[k] = s.numbering[k].trim().slice(0, 20);
    }
    for (const k of ['equipmentNext', 'operatorNext', 'welderNext', 'invoiceNext', 'quoteNext']) {
      const v = intOrNull(s.numbering[k]);
      out.numbering[k] = v === undefined ? null : v;
    }
  }
  if (s.signatures && typeof s.signatures === 'object') {
    for (const [key, v] of Object.entries(s.signatures).slice(0, 50)) {
      if (!v || typeof v !== 'object') continue;
      const dataUrl = typeof v.dataUrl === 'string' && /^data:image\/(png|jpeg);base64,[A-Za-z0-9+/=]+$/.test(v.dataUrl)
        && v.dataUrl.length <= 300000 ? v.dataUrl : '';
      out.signatures[str(key, 120).toLowerCase()] = {
        name: str(v.name, 200),
        role: v.role === 'verifier' ? 'verifier' : 'inspector',
        dataUrl,
      };
    }
  }
  if (s.cardSync && typeof s.cardSync === 'object') {
    out.cardSync = {
      lastSyncAt: str(s.cardSync.lastSyncAt, 40),
      lastSyncBy: str(s.cardSync.lastSyncBy, 200),
      lastSyncCount: Number.isInteger(s.cardSync.lastSyncCount) ? s.cardSync.lastSyncCount : 0,
    };
  }
  return out;
}

// Validate a partial section update against current values. Input may
// contain any subset of top-level sections; each provided section
// replaces that section (services/signatures merge per key so one-row
// saves don't wipe others; pass { replaceServices: true } semantics via
// full object from bulk save — merge still covers it).
export function validateExtendedInput(input, base) {
  if (!input || typeof input !== 'object' || Array.isArray(input)) {
    return { ok: false, error: 'Invalid settings data.' };
  }
  const current = mergeExtended(base);
  const next = { ...current };
  // Reject invalid prices/counters instead of silently dropping them.
  if (input.services && typeof input.services === 'object') {
    for (const [id, v] of Object.entries(input.services)) {
      if (v && typeof v === 'object' && 'price' in v && numOrNull(v.price) === undefined) {
        return { ok: false, error: 'Invalid price for ' + id + '.' };
      }
    }
    next.services = { ...current.services, ...input.services };
  }
  if (input.signatures && typeof input.signatures === 'object') {
    next.signatures = { ...current.signatures };
    for (const [k, v] of Object.entries(input.signatures)) {
      if (v === null) delete next.signatures[k.toLowerCase()];
      else next.signatures[k] = v;
    }
  }
  for (const section of ['bankAccounts', 'quotationWording', 'scopeExclusions',
    'whatsappTemplates', 'notifications', 'permissions', 'numbering', 'cardSync']) {
    if (section in input) next[section] = input[section];
  }
  if (input.numbering && typeof input.numbering === 'object') {
    for (const k of ['equipmentNext', 'operatorNext', 'welderNext', 'invoiceNext', 'quoteNext']) {
      if (k in input.numbering && intOrNull(input.numbering[k]) === undefined) {
        return { ok: false, error: 'Invalid next number for ' + k + '.' };
      }
    }
    next.numbering = { ...current.numbering, ...input.numbering };
  }
  return { ok: true, data: mergeExtended(next) };
}

// Effective service view: catalogue defaults under saved overrides.
export function effectiveService(type, services) {
  const o = (services && services[type.id]) || {};
  return {
    id: type.id,
    // Default display name is the exact IES checklist-page name;
    // a Settings rename override still wins, stored trade unchanged.
    name: o.name || type.iesName || type.name,
    arabic: o.arabic || type.arabic || '',
    price: o.price != null ? o.price : (type.priceSar != null ? type.priceSar : null),
    hidden: !!o.hidden,
    category: type.checklistCategory || type.category,
    kind: type.kind,
  };
}

// Next number that never reuses an existing one: max(configured next,
// highest existing numeric suffix for the prefix + 1).
export function safeNextNumber(prefix, configuredNext, existingNumbers) {
  let highest = 0;
  const p = String(prefix || '');
  for (const raw of existingNumbers || []) {
    const s = String(raw || '').trim();
    if (p && !s.toUpperCase().startsWith(p.toUpperCase())) continue;
    const m = s.match(/(\d+)$/);
    if (m) highest = Math.max(highest, parseInt(m[1], 10));
  }
  const configured = intOrNull(configuredNext) || 0;
  return Math.max(configured, highest + 1, 1);
}

// CSV price list: id,name,arabic,price,hidden — export + import parse.
export function servicesToCsv(services) {
  const esc = (v) => '"' + String(v == null ? '' : v).replace(/"/g, '""') + '"';
  const rows = [['id', 'name', 'arabic', 'price', 'hidden'].join(',')];
  for (const t of CERTIFICATE_TYPES) {
    const e = effectiveService(t, services);
    rows.push([esc(e.id), esc(e.name), esc(e.arabic), e.price == null ? '' : e.price, e.hidden ? 'yes' : ''].join(','));
  }
  return rows.join('\n');
}

export function parseServicesCsv(text) {
  const lines = String(text || '').split(/\r?\n/).filter((l) => l.trim());
  if (!lines.length) return { ok: false, error: 'Empty file.' };
  const parseLine = (line) => {
    const cells = []; let cur = ''; let inQ = false;
    for (let i = 0; i < line.length; i++) {
      const c = line[i];
      if (inQ) {
        if (c === '"' && line[i + 1] === '"') { cur += '"'; i++; }
        else if (c === '"') inQ = false;
        else cur += c;
      } else if (c === '"') inQ = true;
      else if (c === ',') { cells.push(cur); cur = ''; }
      else cur += c;
    }
    cells.push(cur);
    return cells.map((c) => c.trim());
  };
  const header = parseLine(lines[0]).map((h) => h.toLowerCase());
  const idx = { id: header.indexOf('id'), name: header.indexOf('name'),
    arabic: header.indexOf('arabic'), price: header.indexOf('price'), hidden: header.indexOf('hidden') };
  if (idx.id === -1) return { ok: false, error: 'CSV must have an id column (export the price list first).' };
  const services = {}; const errors = [];
  for (const line of lines.slice(1)) {
    const cells = parseLine(line);
    const id = cells[idx.id];
    if (!TYPE_IDS.has(id)) { errors.push('Unknown id: ' + id); continue; }
    const price = idx.price === -1 ? null : numOrNull(cells[idx.price]);
    if (price === undefined) { errors.push('Invalid price for ' + id); continue; }
    services[id] = {
      name: idx.name === -1 ? '' : cells[idx.name] || '',
      arabic: idx.arabic === -1 ? '' : cells[idx.arabic] || '',
      price,
      hidden: idx.hidden !== -1 && /^(yes|true|1|hidden)$/i.test(cells[idx.hidden] || ''),
    };
  }
  return { ok: true, services, errors, count: Object.keys(services).length };
}
