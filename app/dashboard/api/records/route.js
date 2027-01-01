// Records API — the only path between the dashboard and Firestore.
// Session required; employees only ever receive their own records
// (filtered here on the server, not in the browser). UI unchanged.
import { NextResponse } from 'next/server';
import { getDb, isAdminConfigError } from '../../../../lib/dashboard/server-db';
import { getApiSession, sameOrigin } from '../../../../lib/dashboard/server-auth';
import {
  LITE_FIELDS,
  liteRecord,
  migrateRecord,
  sessionOwnsRecord,
  sortRecords,
  validateRecordInput,
} from '../../../../lib/dashboard/record-schema';
import { claimSticker, StickerConflict } from '../../../../lib/dashboard/sticker-server';


function notConfigured() {
  return NextResponse.json(
    { error: 'Server database access is not configured yet.' },
    { status: 503 },
  );
}

// GET /dashboard/api/records?lite=1 — list visible to the signed-in user.
export async function GET(req) {
  const session = await getApiSession();
  if (!session) return NextResponse.json({ error: 'Not signed in.' }, { status: 401 });
  const lite = new URL(req.url).searchParams.get('lite') === '1';
  try {
    // Lite lists project only small fields in Firestore, so base64
    // photos, signatures and certificate PDF bodies never leave the
    // database for counts/list pages. certificatePdf.name keeps the
    // uploaded-certificate count correct without the PDF data.
    const col = getDb().collection('records');
    const snap = lite ? await col.select(...LITE_FIELDS, 'certificatePdf.name').get() : await col.get();
    const all = snap.docs.map((d) => migrateRecord({ ...d.data(), id: d.id }));
    const visible = sortRecords(all.filter((r) => sessionOwnsRecord(r, session)));
    return NextResponse.json({ records: lite ? visible.map(liteRecord) : visible });
  } catch (e) {
    if (isAdminConfigError(e)) return notConfigured();
    return NextResponse.json({ error: 'Could not load records. Try again.' }, { status: 500 });
  }
}

// POST /dashboard/api/records — create a record. An employee's record is
// always stamped with their own login name, whatever the form sent.
export async function POST(req) {
  if (!sameOrigin(req)) return NextResponse.json({ error: 'Bad origin.' }, { status: 403 });
  const session = await getApiSession();
  if (!session) return NextResponse.json({ error: 'Not signed in.' }, { status: 401 });
  let body = null;
  try {
    body = await req.json();
  } catch {
    return NextResponse.json({ error: 'Invalid record data.' }, { status: 400 });
  }
  const { ok, data, error } = validateRecordInput(body);
  if (!ok) return NextResponse.json({ error }, { status: 400 });
  if (session.role === 'employee') data.createdBy = session.name;
  const id =
    data.name.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '') +
    '-' +
    Date.now().toString(36);
  const rec = migrateRecord({ ...data, id, createdAt: new Date().toISOString() });
  const stored = { ...rec };
  delete stored.id;
  try {
    // Record + sticker claim in one transaction: the sticker becomes
    // Used linked to this record, a typed sticker is recorded as Used,
    // and a void/already-used sticker rejects the whole save.
    const db = getDb();
    await db.runTransaction(async (tx) => {
      await claimSticker(tx, db, { value: rec.stickerNo, recordId: id, certNo: rec.certNo });
      tx.set(db.collection('records').doc(id), stored);
    });
    return NextResponse.json({ record: rec }, { status: 201 });
  } catch (e) {
    if (e instanceof StickerConflict) {
      return NextResponse.json({ error: e.message }, { status: 409 });
    }
    if (isAdminConfigError(e)) return notConfigured();
    return NextResponse.json({ error: 'Could not save the record. Try again.' }, { status: 500 });
  }
}
