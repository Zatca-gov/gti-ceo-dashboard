// Single-record API: read / update / delete with server-side ownership.
// An employee asking for someone else's record gets the same 404 as a
// record that does not exist.
import { NextResponse } from 'next/server';
import { getDb, isAdminConfigError } from '../../../../../lib/dashboard/server-db';
import { getApiSession, sameOrigin } from '../../../../../lib/dashboard/server-auth';
import { CEO_PORTAL_SOURCE, isCeoPortalRecord } from '../../../../../lib/dashboard/record-source';
import {
  migrateRecord,
  sessionOwnsRecord,
  validateRecordInput,
} from '../../../../../lib/dashboard/record-schema';
import { claimSticker, spoilSticker, StickerConflict } from '../../../../../lib/dashboard/sticker-server';
import { stickerDocId, stickerKey } from '../../../../../lib/dashboard/sticker-stock';
import { hasPermission } from '../../../../../lib/dashboard/permissions';


function notConfigured() {
  return NextResponse.json(
    { error: 'Server database access is not configured yet.' },
    { status: 503 },
  );
}

async function loadVisible(id, session) {
  const snap = await getDb().collection('records').doc(id).get();
  if (!snap.exists) return null;
  const rec = migrateRecord({ ...snap.data(), id: snap.id });
  // Main-dashboard cards are not visible/editable in the CEO portal,
  // even by direct link (same 404 as a missing record).
  if (!isCeoPortalRecord(rec)) return null;
  return (hasPermission(session, 'certificates.viewAll') || sessionOwnsRecord(rec, session)) ? rec : null;
}

export async function GET(req, ctx) {
  const session = await getApiSession();
  if (!session) return NextResponse.json({ error: 'Not signed in.' }, { status: 401 });
  const { id } = await ctx.params;
  try {
    const rec = await loadVisible(id, session);
    if (!rec) return NextResponse.json({ error: 'Record not found.' }, { status: 404 });
    return NextResponse.json({ record: rec });
  } catch (e) {
    if (isAdminConfigError(e)) return notConfigured();
    return NextResponse.json({ error: 'Could not load the record. Try again.' }, { status: 500 });
  }
}

export async function PATCH(req, ctx) {
  if (!sameOrigin(req)) return NextResponse.json({ error: 'Bad origin.' }, { status: 403 });
  const session = await getApiSession();
  if (!session) return NextResponse.json({ error: 'Not signed in.' }, { status: 401 });
  const { id } = await ctx.params;
  let body = null;
  try {
    body = await req.json();
  } catch {
    return NextResponse.json({ error: 'Invalid record data.' }, { status: 400 });
  }
  const { ok, data, error } = validateRecordInput(body, { partial: true });
  if (!ok) return NextResponse.json({ error }, { status: 400 });
  // An employee can never move a record to someone else, and the
  // certificate-review decision is the CEO's alone.
  if (session.role === 'employee') {
    if (!hasPermission(session, 'certificates.viewAll')) delete data.createdBy;
    if (!hasPermission(session, 'certificates.review')) { delete data.reviewStatus; delete data.reviewNote; }
  }
  try {
    const current = await loadVisible(id, session);
    if (!current) return NextResponse.json({ error: 'Record not found.' }, { status: 404 });
    // Source can never be changed by an edit; pre-tag equipment
    // records get their ceo-portal tag written on first edit.
    delete data.source;
    const rec = migrateRecord({ ...current, ...data, id, source: CEO_PORTAL_SOURCE });
    if ('stickerNo' in data) rec.stickerNo = data.stickerNo || '';
    const stored = { ...rec };
  delete stored.id;
    const db = getDb();
    await db.runTransaction(async (tx) => {
      // Sticker corrected on edit: claim the new one, spoil the old.
      if (stickerKey(rec.stickerNo) !== stickerKey(current.stickerNo)) {
        // Firestore transactions: every read before any write.
        const [newSnap, oldSnap] = await Promise.all([
          tx.get(db.collection('stickers').doc(stickerDocId(rec.stickerNo))),
          tx.get(db.collection('stickers').doc(stickerDocId(current.stickerNo))),
        ]);
        await claimSticker(tx, db, { value: rec.stickerNo, recordId: id, certNo: rec.certNo, snap: newSnap });
        await spoilSticker(tx, db, { value: current.stickerNo, recordId: id, snap: oldSnap });
      }
      tx.set(db.collection('records').doc(id), stored, { merge: true });
    });
    return NextResponse.json({ record: rec });
  } catch (e) {
    if (e instanceof StickerConflict) {
      return NextResponse.json({ error: e.message }, { status: 409 });
    }
    if (isAdminConfigError(e)) return notConfigured();
    return NextResponse.json({ error: 'Could not save the record. Try again.' }, { status: 500 });
  }
}

export async function DELETE(req, ctx) {
  if (!sameOrigin(req)) return NextResponse.json({ error: 'Bad origin.' }, { status: 403 });
  const session = await getApiSession();
  if (!session) return NextResponse.json({ error: 'Not signed in.' }, { status: 401 });
  const { id } = await ctx.params;
  try {
    const current = await loadVisible(id, session);
    if (!current) return NextResponse.json({ error: 'Record not found.' }, { status: 404 });
    const db = getDb();
    await db.runTransaction(async (tx) => {
      // The physical sticker is consumed even if the record is deleted.
      await spoilSticker(tx, db, { value: current.stickerNo, recordId: id });
      tx.delete(db.collection('records').doc(id));
    });
    return NextResponse.json({ deleted: id });
  } catch (e) {
    if (isAdminConfigError(e)) return notConfigured();
    return NextResponse.json({ error: 'Could not delete the record. Try again.' }, { status: 500 });
  }
}
