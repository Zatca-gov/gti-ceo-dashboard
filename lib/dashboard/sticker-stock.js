// Sticker stock — pure logic shared by the API routes and the tests.
// Inventory documents live in the Firestore `stickers` collection, one doc
// per sticker value, keyed by a deterministic id derived from the
// normalised value so the same sticker can never exist twice.

export const MAX_STICKER_BATCH = 5000;
export const MAX_STICKER_LENGTH = 60;

export function normalizeSticker(value) {
  return String(value == null ? '' : value).trim().replace(/\s+/g, ' ');
}

// Case-insensitive identity: "stk-001" and "STK-001" are the same sticker.
export function stickerKey(value) {
  return normalizeSticker(value).toLowerCase();
}

// Firestore-safe deterministic document id for a sticker value.
export function stickerDocId(value) {
  const key = stickerKey(value);
  let out = 's_';
  for (const ch of key) {
    if (/[a-z0-9]/.test(ch)) out += ch;
    else out += '_' + ch.codePointAt(0).toString(16) + '_';
  }
  return out;
}

export function validStickerValue(value) {
  const v = normalizeSticker(value);
  return v.length > 0 && v.length <= MAX_STICKER_LENGTH && !v.includes('/');
}

// "A range": prefix + number (leading zeros kept from the first number's
// width) + suffix. Returns { ok, values } or { ok:false, error }.
export function generateRange({ prefix = '', first = '', last = '', suffix = '' } = {}) {
  const pre = String(prefix == null ? '' : prefix).trim();
  const suf = String(suffix == null ? '' : suffix).trim();
  const firstRaw = String(first == null ? '' : first).trim();
  const lastRaw = String(last == null ? '' : last).trim();
  if (!/^\d+$/.test(firstRaw)) return { ok: false, error: 'First number must be digits only, e.g. 001501.' };
  if (!/^\d+$/.test(lastRaw)) return { ok: false, error: 'Last number must be digits only, e.g. 002000.' };
  if (pre.length > 20 || suf.length > 20) return { ok: false, error: 'Prefix and suffix must be 20 characters or less.' };
  const start = parseInt(firstRaw, 10);
  const end = parseInt(lastRaw, 10);
  if (end < start) return { ok: false, error: 'Last number must be the same as or bigger than the first number.' };
  const count = end - start + 1;
  if (count > MAX_STICKER_BATCH) {
    return { ok: false, error: 'A range can add up to ' + MAX_STICKER_BATCH + ' stickers at a time — this one has ' + count + '.' };
  }
  const width = Math.max(firstRaw.length, lastRaw.length);
  const values = [];
  for (let n = start; n <= end; n++) {
    values.push(pre + String(n).padStart(width, '0') + suf);
  }
  return { ok: true, values };
}

// "Paste a list": one sticker per line, commas also accepted.
export function parseStickerList(text) {
  const parts = String(text == null ? '' : text).split(/[\n\r,;]+/);
  const values = [];
  for (const part of parts) {
    const v = normalizeSticker(part);
    if (v) values.push(v);
  }
  if (!values.length) return { ok: false, error: 'Paste at least one sticker number.' };
  if (values.length > MAX_STICKER_BATCH) {
    return { ok: false, error: 'A list can add up to ' + MAX_STICKER_BATCH + ' stickers at a time — this one has ' + values.length + '.' };
  }
  const bad = values.find((v) => !validStickerValue(v));
  if (bad) return { ok: false, error: 'Sticker "' + bad.slice(0, 40) + '" is not valid (max ' + MAX_STICKER_LENGTH + ' characters, no "/").' };
  return { ok: true, values };
}

// Split candidate values into fresh ones and duplicates (already in stock,
// already used on a record, or repeated inside the batch itself).
export function splitDuplicates(values, existingKeys) {
  const seen = new Set(existingKeys || []);
  const fresh = [];
  const duplicates = [];
  for (const value of values || []) {
    const key = stickerKey(value);
    if (seen.has(key)) duplicates.push(value);
    else { seen.add(key); fresh.push(value); }
  }
  return { fresh, duplicates };
}

// Next Up = earliest-added available sticker (seq = add order).
export function nextUpSticker(rows) {
  const available = (rows || []).filter((r) => r && r.status === 'available');
  if (!available.length) return null;
  return [...available].sort((a, b) =>
    (a.seq || 0) - (b.seq || 0) ||
    String(a.addedAt || '').localeCompare(String(b.addedAt || '')) ||
    String(a.value).localeCompare(String(b.value), undefined, { numeric: true }),
  )[0];
}

// What claiming a sticker for a new record should do, given the existing
// inventory document (or null). Pure so the transaction and tests agree.
export function claimDecision(existing) {
  if (!existing) return { action: 'create-typed' };
  if (existing.status === 'available') return { action: 'claim' };
  if (existing.status === 'void') {
    return { action: 'reject', error: 'Sticker ' + existing.value + ' is void and cannot be used. Use the next sticker.' };
  }
  return {
    action: 'reject',
    error: 'Sticker ' + existing.value + ' is already used' +
      (existing.certNo ? ' on certificate ' + existing.certNo : '') +
      '. Refresh the form for the next sticker, or type a different one.',
  };
}

// Merge inventory documents with sticker numbers already on records.
// A record sticker with no inventory doc shows once as Used (typed);
// when several records share one number it stays one row flagged
// duplicate, listing every certificate. Inventory rows keep their own
// status; a record using an "available" inventory sticker (added to
// stock after the record was made) shows as Used, never double-counted.
export function reconcileStickers(inventory, records) {
  const rowsByKey = new Map();
  for (const doc of inventory || []) {
    const value = normalizeSticker(doc && doc.value);
    if (!value) continue;
    rowsByKey.set(stickerKey(value), {
      id: doc.id || stickerDocId(value),
      value,
      status: ['available', 'used', 'void'].includes(doc.status) ? doc.status : 'available',
      typed: !!doc.typed,
      seq: typeof doc.seq === 'number' ? doc.seq : 0,
      addedAt: doc.addedAt || '',
      usedAt: doc.usedAt || '',
      voidedAt: doc.voidedAt || '',
      recordId: doc.recordId || '',
      certNo: doc.certNo || '',
      certificates: doc.certNo ? [{ recordId: doc.recordId || '', certNo: doc.certNo }] : [],
      inStock: true,
    });
  }
  for (const rec of records || []) {
    const value = normalizeSticker(rec && rec.stickerNo);
    if (!value) continue;
    const key = stickerKey(value);
    const cert = { recordId: rec.id || '', certNo: rec.certNo || '' };
    const row = rowsByKey.get(key);
    if (!row) {
      rowsByKey.set(key, {
        id: stickerDocId(value),
        value,
        status: 'used',
        typed: true,
        seq: 0,
        addedAt: rec.createdAt || rec.issueDate || '',
        usedAt: rec.createdAt || rec.issueDate || '',
        voidedAt: '',
        recordId: cert.recordId,
        certNo: cert.certNo,
        certificates: [cert],
        inStock: false,
      });
    } else {
      if (!row.certificates.some((c) => c.recordId === cert.recordId && cert.recordId)) {
        row.certificates.push(cert);
      }
      if (row.status === 'available') {
        row.status = 'used';
        row.typed = true;
        row.recordId = row.recordId || cert.recordId;
        row.certNo = row.certNo || cert.certNo;
        row.usedAt = row.usedAt || rec.createdAt || rec.issueDate || '';
      }
    }
  }
  const rows = [...rowsByKey.values()].map((r) => ({ ...r, duplicate: r.certificates.length > 1 }));
  rows.sort((a, b) =>
    (a.seq || 0) - (b.seq || 0) ||
    String(a.addedAt || '').localeCompare(String(b.addedAt || '')) ||
    String(a.value).localeCompare(String(b.value), undefined, { numeric: true }),
  );
  const counts = { available: 0, used: 0, void: 0 };
  rows.forEach((r) => { counts[r.status] = (counts[r.status] || 0) + 1; });
  const next = nextUpSticker(rows);
  return { rows, counts, nextUp: next ? next.value : '' };
}

// CEO-portal display filter for reconciled sticker rows. Reconciliation
// runs against ALL records first (so a sticker used on a hidden
// main-dashboard card is never offered as available), then rows that
// only exist because of main-dashboard cards are hidden, and hidden
// certificate links are stripped from inventory rows. Inventory rows
// (added/claimed in the CEO portal) always stay.
export function filterCeoStickerRows(rows, ceoRecordIds) {
  const ceoIds = new Set(ceoRecordIds || []);
  const out = [];
  for (const row of rows || []) {
    const certs = (row.certificates || []).filter((c) => c.recordId && ceoIds.has(c.recordId));
    if (!row.inStock && !certs.length) continue;
    const next = { ...row, certificates: certs, duplicate: certs.length > 1 };
    if (!certs.length) { next.recordId = ''; next.certNo = ''; }
    else if (!ceoIds.has(next.recordId)) {
      next.recordId = certs[0].recordId;
      next.certNo = certs[0].certNo;
    }
    out.push(next);
  }
  const counts = { available: 0, used: 0, void: 0 };
  out.forEach((r) => { counts[r.status] = (counts[r.status] || 0) + 1; });
  const next = nextUpSticker(out);
  return { rows: out, counts, nextUp: next ? next.value : '' };
}
