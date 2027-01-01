// Server-only sticker stock (Firestore `stickers` collection).
// All access goes through authenticated API routes; Firestore rules stay
// deny-all and the browser never talks to Firestore.
import {
  claimDecision, filterCeoStickerRows, normalizeSticker, reconcileStickers,
  splitDuplicates, stickerDocId, stickerKey,
} from './sticker-stock.js';
import { isCeoPortalRecord } from './record-source.js';
import { loadCeoRecordDocs } from './record-queries.js';

const COLLECTION = 'stickers';
const META_DOC = ['stickerMeta', 'counter'];
const BATCH_SIZE = 400; // Firestore batch limit is 500 writes.

export class StickerConflict extends Error {
  constructor(message) {
    super(message);
    this.status = 409;
  }
}

const STICKER_RECORD_FIELDS = [
  'stickerNo', 'certNo', 'name', 'trade', 'createdAt', 'issueDate',
  'source', 'recordType', 'certificateTypeId',
];

// Records using any of these sticker values — targeted `in` queries
// (30 values per query), so collision checks against hidden
// main-dashboard cards never load the whole records collection.
// Very large batches fall back to a lite projection of sticker fields
// only (still no photos/PDFs/full records).
async function recordsUsingStickers(db, values) {
  const clean = [...new Set((values || []).map(normalizeSticker).filter(Boolean))];
  if (!clean.length) return [];
  if (clean.length > 900) {
    const snap = await db.collection('records').select(...STICKER_RECORD_FIELDS).get();
    const keys = new Set(clean.map(stickerKey));
    return snap.docs
      .map((d) => ({ id: d.id, ...d.data() }))
      .filter((r) => keys.has(stickerKey(r.stickerNo)));
  }
  const byId = new Map();
  for (let i = 0; i < clean.length; i += 30) {
    const snap = await db.collection('records')
      .where('stickerNo', 'in', clean.slice(i, i + 30))
      .select(...STICKER_RECORD_FIELDS)
      .get();
    for (const d of snap.docs) byId.set(d.id, { id: d.id, ...d.data() });
  }
  return [...byId.values()];
}

export async function listStickerStock(db) {
  const invSnap = await db.collection(COLLECTION).limit(20000).get();
  const inventory = invSnap.docs.map((d) => ({ id: d.id, ...d.data() }));
  // Fast + separated: load only CEO-portal records (query-level) plus
  // targeted collision rows for inventory stickers used on hidden
  // main-dashboard cards (so they are never offered as available).
  // The full records collection is never loaded.
  const [ceoDocs, collisionRows] = await Promise.all([
    loadCeoRecordDocs(db, STICKER_RECORD_FIELDS),
    recordsUsingStickers(db, inventory.map((d) => d.value)),
  ]);
  const byId = new Map();
  for (const d of ceoDocs) byId.set(d.id, { id: d.id, ...d.data() });
  for (const r of collisionRows) if (!byId.has(r.id)) byId.set(r.id, r);
  const records = [...byId.values()];
  const all = reconcileStickers(inventory, records);
  const ceoIds = records.filter(isCeoPortalRecord).map((r) => r.id);
  return filterCeoStickerRows(all.rows, ceoIds);
}

// Next available sticker only — what the generate forms auto-fill.
// Reconciled against records so a sticker already used on a record is
// never offered, even if it was added to stock afterwards.
export async function nextSticker(db) {
  const { counts, nextUp } = await listStickerStock(db);
  return { nextUp, available: counts.available };
}

async function reserveSeq(db, count) {
  const ref = db.collection(META_DOC[0]).doc(META_DOC[1]);
  return db.runTransaction(async (tx) => {
    const snap = await tx.get(ref);
    const start = snap.exists && typeof snap.data().nextSeq === 'number' ? snap.data().nextSeq : 1;
    tx.set(ref, { nextSeq: start + count }, { merge: true });
    return start;
  });
}

// Add sticker values to stock. Values already in stock or already used
// on a record are skipped and reported, never duplicated.
export async function addStickers(db, values, addedBy) {
  const refs = values.map((v) => db.collection(COLLECTION).doc(stickerDocId(v)));
  const [existingDocs, records] = await Promise.all([
    refs.length ? db.getAll(...refs) : Promise.resolve([]),
    recordsUsingStickers(db, values),
  ]);
  const existingKeys = new Set();
  existingDocs.forEach((snap, i) => { if (snap.exists) existingKeys.add(stickerKey(values[i])); });
  records.forEach((r) => {
    const v = normalizeSticker(r.stickerNo);
    if (v) existingKeys.add(stickerKey(v));
  });
  const { fresh, duplicates } = splitDuplicates(values, existingKeys);
  if (!fresh.length) return { added: 0, skipped: duplicates.length, duplicates: duplicates.slice(0, 20) };

  const seqStart = await reserveSeq(db, fresh.length);
  const now = new Date().toISOString();
  let added = 0;
  const raced = [];
  for (let i = 0; i < fresh.length; i += BATCH_SIZE) {
    const chunk = fresh.slice(i, i + BATCH_SIZE);
    const batch = db.batch();
    chunk.forEach((value, j) => {
      batch.create(db.collection(COLLECTION).doc(stickerDocId(value)), {
        value,
        status: 'available',
        typed: false,
        seq: seqStart + i + j,
        addedAt: now,
        addedBy: addedBy || '',
        usedAt: '',
        voidedAt: '',
        recordId: '',
        certNo: '',
      });
    });
    try {
      await batch.commit();
      added += chunk.length;
    } catch {
      // Someone added one of these at the same moment: create the rest
      // one by one, skipping only the ones that now exist.
      for (const [j, value] of chunk.entries()) {
        try {
          await db.collection(COLLECTION).doc(stickerDocId(value)).create({
            value, status: 'available', typed: false, seq: seqStart + i + j,
            addedAt: now, addedBy: addedBy || '', usedAt: '', voidedAt: '',
            recordId: '', certNo: '',
          });
          added += 1;
        } catch { raced.push(value); }
      }
    }
  }
  const skipped = [...duplicates, ...raced];
  return { added, skipped: skipped.length, duplicates: skipped.slice(0, 20) };
}

// Void or remove available stickers. Used/void stickers and stickers
// already on a record are refused per-item and reported.
export async function updateStickers(db, action, values) {
  const records = await recordsUsingStickers(db, values);
  const usedKeys = new Set(
    records.map((r) => stickerKey(r.stickerNo)).filter(Boolean),
  );
  const done = [];
  const refused = [];
  for (const raw of values) {
    const value = normalizeSticker(raw);
    if (!value) continue;
    if (usedKeys.has(stickerKey(value))) {
      refused.push({ value, reason: 'already used on a certificate' });
      continue;
    }
    const ref = db.collection(COLLECTION).doc(stickerDocId(value));
    try {
      const result = await db.runTransaction(async (tx) => {
        const snap = await tx.get(ref);
        if (!snap.exists) return 'not in stock';
        if (snap.data().status !== 'available') return 'not available (' + snap.data().status + ')';
        if (action === 'remove') tx.delete(ref);
        else tx.update(ref, { status: 'void', voidedAt: new Date().toISOString() });
        return '';
      });
      if (result) refused.push({ value, reason: result });
      else done.push(value);
    } catch {
      refused.push({ value, reason: 'could not update, try again' });
    }
  }
  return { done: done.length, refused };
}

// Claim a sticker inside the record-create transaction: available stock
// becomes Used linked to the record; a hand-typed sticker not in stock
// is recorded as Used (typed); void/already-used stickers reject the
// whole transaction so no record is created with a bad sticker.
export async function claimSticker(tx, db, { value, recordId, certNo, snap: givenSnap }) {
  const clean = normalizeSticker(value);
  if (!clean) return;
  // Collision check against every record (including hidden
  // main-dashboard cards) with one targeted query inside the
  // transaction — a typed sticker already used there is rejected.
  const usedSnap = await tx.get(
    db.collection('records').where('stickerNo', '==', clean).select('certNo').limit(5),
  );
  const usedByOther = usedSnap.docs.find((d) => d.id !== recordId);
  if (usedByOther) {
    throw new StickerConflict(
      'Sticker ' + clean + ' is already used on certificate '
      + ((usedByOther.data() || {}).certNo || '') + '. Use a different sticker.',
    );
  }
  const ref = db.collection(COLLECTION).doc(stickerDocId(clean));
  const snap = givenSnap || await tx.get(ref);
  const existing = snap.exists ? { id: snap.id, ...snap.data() } : null;
  const decision = claimDecision(existing);
  if (decision.action === 'reject') throw new StickerConflict(decision.error);
  const now = new Date().toISOString();
  if (decision.action === 'claim') {
    tx.update(ref, { status: 'used', usedAt: now, recordId, certNo: certNo || '' });
  } else {
    tx.create(ref, {
      value: clean, status: 'used', typed: true, seq: 0,
      addedAt: now, addedBy: '', usedAt: now, voidedAt: '',
      recordId, certNo: certNo || '',
    });
  }
}

// When a record's sticker is corrected or the record is deleted, the old
// physical sticker is spoiled: mark its stock doc void (never back to
// available), only if it is linked to this record.
export async function spoilSticker(tx, db, { value, recordId, snap: givenSnap }) {
  const clean = normalizeSticker(value);
  if (!clean) return;
  const ref = db.collection(COLLECTION).doc(stickerDocId(clean));
  const snap = givenSnap || await tx.get(ref);
  if (snap.exists && snap.data().recordId === recordId && snap.data().status === 'used') {
    tx.update(ref, { status: 'void', voidedAt: new Date().toISOString() });
  }
}
