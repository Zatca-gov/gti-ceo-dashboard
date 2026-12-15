// CEO billing API — quotes / invoices / payments / orders.
// CEO only, exactly as the billing pages already are (the proxy refuses
// employees on /dashboard/ceo; this route refuses them too, even if the
// API is called directly). The browser never talks to Firestore.
import { NextResponse } from 'next/server';
import { getDb, isAdminConfigError } from '../../../../../lib/dashboard/server-db';
import { getApiSession, sameOrigin } from '../../../../../lib/dashboard/server-auth';
import {
  isBillingKind,
  newBillingId,
  sortBillingItems,
  validateBillingInput,
} from '../../../../../lib/dashboard/billing-schema';


function notConfigured() {
  return NextResponse.json(
    { error: 'Server database access is not configured yet.' },
    { status: 503 },
  );
}

async function ceoOnly() {
  const session = await getApiSession();
  return !!session && session.role === 'ceo';
}

// GET /dashboard/api/billing/<kind> — list one billing collection.
export async function GET(req, ctx) {
  const { kind } = await ctx.params;
  if (!isBillingKind(kind)) {
    return NextResponse.json({ error: 'Unknown billing type.' }, { status: 404 });
  }
  if (!(await ceoOnly())) return NextResponse.json({ error: 'CEO only.' }, { status: 403 });
  try {
    const snap = await getDb().collection(kind).get();
    const items = sortBillingItems(snap.docs.map((d) => ({ id: d.id, ...d.data() })));
    return NextResponse.json({ items });
  } catch (e) {
    if (isAdminConfigError(e)) return notConfigured();
    return NextResponse.json({ error: 'Could not load billing. Try again.' }, { status: 500 });
  }
}

// POST /dashboard/api/billing/<kind> — add or edit one item (upsert by id,
// same as the old browser saveBilling).
export async function POST(req, ctx) {
  if (!sameOrigin(req)) return NextResponse.json({ error: 'Bad origin.' }, { status: 403 });
  const { kind } = await ctx.params;
  if (!isBillingKind(kind)) {
    return NextResponse.json({ error: 'Unknown billing type.' }, { status: 404 });
  }
  if (!(await ceoOnly())) return NextResponse.json({ error: 'CEO only.' }, { status: 403 });
  let body = null;
  try {
    body = await req.json();
  } catch {
    return NextResponse.json({ error: 'Invalid billing data.' }, { status: 400 });
  }
  const { ok, id: givenId, data, error } = validateBillingInput(kind, body);
  if (!ok) return NextResponse.json({ error }, { status: 400 });
  const id = givenId || newBillingId(kind);
  try {
    await getDb().collection(kind).doc(id).set(data, { merge: true });
    return NextResponse.json({ item: { ...data, id } }, { status: givenId ? 200 : 201 });
  } catch (e) {
    if (isAdminConfigError(e)) return notConfigured();
    return NextResponse.json({ error: 'Could not save billing. Try again.' }, { status: 500 });
  }
}
