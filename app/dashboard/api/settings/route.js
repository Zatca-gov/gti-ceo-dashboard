// Extended Settings API (like IES Settings). CEO reads/writes all;
// signed-in employees read the operational subset only (no bank
// accounts). Firestore deny-all; Admin SDK after session check.
import { NextResponse } from 'next/server';
import { getDb, isAdminConfigError } from '../../../../lib/dashboard/server-db';
import { getApiSession, sameOrigin } from '../../../../lib/dashboard/server-auth';
import {
  EXTENDED_COLLECTION, EXTENDED_DOC_ID, mergeExtended, safeNextNumber,
  validateExtendedInput,
} from '../../../../lib/dashboard/settings-extended-schema';
import { CEO_PORTAL_SOURCE } from '../../../../lib/dashboard/record-source';
import { hasPermission } from '../../../../lib/dashboard/permissions';

function fail(e, message) {
  if (isAdminConfigError(e)) {
    return NextResponse.json({ error: 'Server database access is not configured yet.' }, { status: 503 });
  }
  return NextResponse.json({ error: message }, { status: 500 });
}

async function readExtended() {
  const snap = await getDb().collection(EXTENDED_COLLECTION).doc(EXTENDED_DOC_ID).get();
  return mergeExtended(snap.exists ? snap.data() : null);
}

// Highest existing numbers, so numbering settings can show a safe next
// value that never reuses a certificate/invoice/quote number.
async function numberingFacts(settings) {
  const db = getDb();
  // Numbering needs every cert number (incl. hidden main-dashboard
  // cards) — lite projection of that one field only, never full records.
  const [records, quotes, invoices, ceoCount] = await Promise.all([
    db.collection('records').select('certNo').limit(5000).get(),
    db.collection('quotes').select('reference').limit(2000).get().catch(() => ({ docs: [] })),
    db.collection('invoices').select('reference').limit(2000).get().catch(() => ({ docs: [] })),
    (async () => {
      const col = db.collection('records');
      const countOf = async (q) => (await q.count().get()).data().count;
      const [tagged, equipment, both] = await Promise.all([
        countOf(col.where('source', '==', CEO_PORTAL_SOURCE)),
        countOf(col.where('recordType', '==', 'equipment')),
        countOf(col.where('source', '==', CEO_PORTAL_SOURCE)
          .where('recordType', '==', 'equipment')),
      ]);
      return tagged + equipment - both;
    })().catch(() => null),
  ]);
  const certNos = records.docs.map((d) => (d.data() || {}).certNo);
  const n = settings.numbering;
  return {
    equipmentNextSafe: safeNextNumber(n.equipmentPrefix, n.equipmentNext, certNos),
    operatorNextSafe: safeNextNumber(n.operatorPrefix, n.operatorNext, certNos),
    welderNextSafe: safeNextNumber(n.welderPrefix, n.welderNext, certNos),
    invoiceNextSafe: safeNextNumber(n.invoicePrefix, n.invoiceNext,
      invoices.docs.map((d) => (d.data() || {}).reference)),
    quoteNextSafe: safeNextNumber(n.quotePrefix, n.quoteNext,
      quotes.docs.map((d) => (d.data() || {}).reference)),
    // CEO-portal scope: recordCount is what this portal shows;
    // totalRecordCount includes hidden main-dashboard cards (used
    // only so numbering never reuses their numbers).
    recordCount: ceoCount,
    totalRecordCount: records.size,
  };
}

export async function GET() {
  const session = await getApiSession();
  if (!session) return NextResponse.json({ error: 'Not signed in.' }, { status: 401 });
  try {
    const settings = await readExtended();
    const facts = await numberingFacts(settings).catch(() => null);
    if (!hasPermission(session, 'settings.view')) {
      // Operational subset: no bank accounts without Settings permission.
      return NextResponse.json({
        settings: { ...settings, bankAccounts: [] },
        numberingFacts: facts,
      });
    }
    return NextResponse.json({ settings, numberingFacts: facts });
  } catch (e) {
    return fail(e, 'Could not load settings. Try again.');
  }
}

export async function POST(req) {
  if (!sameOrigin(req)) return NextResponse.json({ error: 'Bad origin.' }, { status: 403 });
  const session = await getApiSession();
  if (!session) return NextResponse.json({ error: 'Not signed in.' }, { status: 401 });
  if (!hasPermission(session, 'settings.view')) return NextResponse.json({ error: 'No permission for Settings. Ask the CEO.' }, { status: 403 });
  let body = null;
  try { body = await req.json(); } catch {
    return NextResponse.json({ error: 'Invalid data.' }, { status: 400 });
  }
  try {
    const current = await readExtended();
    const { ok, data, error } = validateExtendedInput(body, current);
    if (!ok) return NextResponse.json({ error }, { status: 400 });
    // Numbering safeguard: a configured next below the safe value is
    // raised to the safe value, never allowed to reuse a number.
    const facts = await numberingFacts(data).catch(() => null);
    if (facts) {
      const pairs = [['equipmentNext', facts.equipmentNextSafe],
        ['operatorNext', facts.operatorNextSafe], ['welderNext', facts.welderNextSafe],
        ['invoiceNext', facts.invoiceNextSafe], ['quoteNext', facts.quoteNextSafe]];
      for (const [key, safe] of pairs) {
        if (data.numbering[key] != null && data.numbering[key] < safe) data.numbering[key] = safe;
      }
    }
    await getDb().collection(EXTENDED_COLLECTION).doc(EXTENDED_DOC_ID)
      .set({ ...data, updatedAt: new Date().toISOString() }, { merge: true });
    return NextResponse.json({ settings: data, numberingFacts: facts });
  } catch (e) {
    return fail(e, 'Could not save settings. Try again.');
  }
}
