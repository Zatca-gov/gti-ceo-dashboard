// Public certificate verification lookup — server-side.
//
// Same inputs and same result as before (certificate number, bare or
// GTI- prefixed, and/or sticker number; both entered must match the SAME
// record), but the browser no longer queries Firestore directly and no
// longer downloads every record: this route returns ONLY the fields the
// result certificate displays (components/VerificationCertificate.tsx).
// Sticker number is a lookup key only and is never in the response;
// certificate PDF, createdBy, city and status are not sent either.
// Per-IP rate limit slows register-walking.
import { NextResponse } from 'next/server';
import { getDb, isAdminConfigError } from '../../../lib/dashboard/server-db';
import { migrateRecord } from '../../../lib/dashboard/record-schema';
import { clientIp, rateLimit } from '../../../lib/dashboard/rate-limit';


// Exactly what VerificationCertificate renders — nothing more. (This
// dashboard's result card does display Iqama and employee number, so
// they stay; the sticker number is not displayed, so it goes.)
const DISPLAY_FIELDS = [
  'name', 'iqama', 'employeeNo', 'company', 'trade', 'certNo',
  'referenceId', 'issueDate', 'expiryDate', 'examiner',
  'recordType', 'photo',
  // Welder result fields shown on the card.
  'awsStandard', 'weldingProcess', 'testPosition', 'positionsQualified',
  'wpsNo', 'electrodeClass',
  // Equipment result fields (no price/payment/specs/sticker).
  'certificateCategory', 'equipmentManufacturer', 'equipmentModel',
  'equipmentSerial', 'equipmentPlateId', 'equipmentYear', 'equipmentLocation',
  'referenceStandard', 'validity', 'verifiedBy',
];

function normalize(input) {
  // Accept GTI-IRC2000000 or IRC2000000, case-insensitive (as before).
  return String(input || '').trim().toUpperCase().replace(/^GTI-/, '');
}

export async function POST(req) {
  if (!rateLimit('verify:' + clientIp(req), 30, 10 * 60 * 1000)) {
    return NextResponse.json(
      { error: 'Too many lookups. Please wait a few minutes and try again.' },
      { status: 429 },
    );
  }
  let body = null;
  try {
    body = await req.json();
  } catch {
    return NextResponse.json({ error: 'Send a certificate number.' }, { status: 400 });
  }
  const certKey = normalize(body && body.code).slice(0, 60);
  const stickerKey = String((body && body.sticker) || '').trim().toUpperCase().slice(0, 60);
  if (!certKey && !stickerKey) {
    return NextResponse.json({ record: null });
  }
  try {
    const col = getDb().collection('records');
    const queries = [];
    if (certKey) {
      queries.push(col.where('certNo', '==', certKey).limit(5).get());
      queries.push(col.where('certNo', '==', 'GTI-' + certKey).limit(5).get());
    }
    if (stickerKey) {
      queries.push(col.where('stickerNo', '==', stickerKey).limit(5).get());
    }
    const snaps = await Promise.all(queries);
    const byId = new Map();
    for (const snap of snaps) {
      for (const doc of snap.docs) {
        if (!byId.has(doc.id)) byId.set(doc.id, migrateRecord({ ...doc.data(), id: doc.id }));
      }
    }
    // Either field alone finds a record; if both are entered they must
    // match the SAME record (same rule as the old browser lookup).
    const matchesCert = (r) =>
      certKey ? normalize(r.certNo) === certKey : true;
    const matchesSticker = (r) =>
      stickerKey ? String(r.stickerNo || '').trim().toUpperCase() === stickerKey : true;
    const found = [...byId.values()].find((r) => matchesCert(r) && matchesSticker(r)) || null;
    if (!found) return NextResponse.json({ record: null });
    const record = { id: found.id };
    for (const field of DISPLAY_FIELDS) {
      record[field] = found[field] == null ? (field === 'photo' ? null : '') : found[field];
    }
    return NextResponse.json({ record });
  } catch (e) {
    if (isAdminConfigError(e)) {
      return NextResponse.json({ error: 'Verification is not connected yet.' }, { status: 503 });
    }
    return NextResponse.json({ error: 'Lookup failed. Try again.' }, { status: 500 });
  }
}
