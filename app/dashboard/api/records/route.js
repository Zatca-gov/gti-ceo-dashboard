// Records API — the only path between the dashboard and Firestore.
// Session required; employees only ever receive their own records
// (filtered here on the server, not in the browser). UI unchanged.
import { NextResponse } from 'next/server';
import { getDb, isAdminConfigError } from '../../../../lib/dashboard/server-db';
import { getApiSession, sameOrigin } from '../../../../lib/dashboard/server-auth';
import { CEO_PORTAL_SOURCE } from '../../../../lib/dashboard/record-source';
import { loadCeoRecordDocs } from '../../../../lib/dashboard/record-queries';
import {
  LITE_FIELDS,
  liteRecord,
  migrateRecord,
  sessionOwnsRecord,
  sortRecords,
  validateRecordInput,
} from '../../../../lib/dashboard/record-schema';
import { claimSticker, StickerConflict } from '../../../../lib/dashboard/sticker-server';
import { hasPermission } from '../../../../lib/dashboard/permissions';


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
  const params = new URL(req.url).searchParams;
  const lite = params.get('lite') === '1';
  // Numbering check: certificate numbers from ALL records (including
  // hidden main-dashboard cards), numbers only, no personal data — so
  // generate forms never reuse an existing number.
  if (params.get('numbering') === '1') {
    try {
      const snap = await getDb().collection('records').select('certNo').get();
      return NextResponse.json({
        certNos: snap.docs.map((d) => (d.data() || {}).certNo || '').filter(Boolean),
      });
    } catch (e) {
      if (isAdminConfigError(e)) return notConfigured();
      return NextResponse.json({ error: 'Could not load records. Try again.' }, { status: 500 });
    }
  }
  try {
    // Lite lists project only small fields in Firestore, so base64
    // photos, signatures and certificate PDF bodies never leave the
    // database for counts/list pages. certificatePdf.name keeps the
    // uploaded-certificate count correct without the PDF data.
    // Query-level separation (fast): Firestore returns only
    // CEO-portal records (source tag + pre-tag equipment). Main-
    // dashboard cards are never loaded by this portal at all; they
    // still verify/print on the main site, nothing is deleted.
    // Lite lists also project only small fields, so photos/PDF bodies
    // never leave the database for counts/list pages.
    const docs = await loadCeoRecordDocs(
      getDb(), lite ? [...LITE_FIELDS, 'certificatePdf.name'] : null,
    );
    const all = docs.map((d) => migrateRecord({ ...d.data(), id: d.id }));
    const visible = sortRecords(hasPermission(session, 'certificates.viewAll') ? all : all.filter((r) => sessionOwnsRecord(r, session)));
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
  if (!hasPermission(session, 'certificates.generate')) return NextResponse.json({ error: 'No permission to generate certificates. Ask the CEO.' }, { status: 403 });
  let body = null;
  try {
    body = await req.json();
  } catch {
    return NextResponse.json({ error: 'Invalid record data.' }, { status: 400 });
  }
  const { ok, data, error } = validateRecordInput(body);
  if (!ok) return NextResponse.json({ error }, { status: 400 });
  if (session.role === 'employee') {
    data.createdBy = session.name;
    if (!hasPermission(session, 'certificates.review')) { delete data.reviewStatus; delete data.reviewNote; }
  }
  // Server-stamped source: every record created in the CEO portal
  // (equipment, operator, welder, bulk, import) is tagged, whatever
  // the form sent. validateRecordInput drops any client-sent source.
  data.source = CEO_PORTAL_SOURCE;
  const id =
    data.name.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '') +
    '-' +
    Date.now().toString(36);
  const rec = migrateRecord({ ...data, id, createdAt: new Date().toISOString() });
  // Sticker is optional (IES parity): never invent one on create.
  rec.stickerNo = data.stickerNo || '';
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
