// CEO billing API — quotes / invoices / payments / orders.
// CEO always allowed. Employees are allowed read/write only when the
// matching Settings permission toggle is on (employeeQuotes /
// employeeInvoices / employeePayments in ceoSettings/extended);
// orders have no toggle and stay CEO-only. Default toggles are off,
// so default behaviour is exactly the old CEO-only API. The browser
// never talks to Firestore.
import { NextResponse } from 'next/server';
import { getDb, isAdminConfigError } from '../../../../../lib/dashboard/server-db';
import { getApiSession, sameOrigin } from '../../../../../lib/dashboard/server-auth';
import {
  isBillingKind,
  newBillingId,
  sortBillingItems,
  validateBillingInput,
} from '../../../../../lib/dashboard/billing-schema';
import {
  EXTENDED_COLLECTION, EXTENDED_DOC_ID, mergeExtended,
} from '../../../../../lib/dashboard/settings-extended-schema';

const PERMISSION_BY_KIND = {
  quotes: 'employeeQuotes',
  invoices: 'employeeInvoices',
  payments: 'employeePayments',
  // orders: no employee toggle — CEO only.
};

function notConfigured() {
  return NextResponse.json(
    { error: 'Server database access is not configured yet.' },
    { status: 503 },
  );
}

// True when the session may read/write this billing kind. Employee
// permission is read fresh from extended settings on every request,
// so turning a toggle off in Settings revokes access immediately.
// If settings cannot be read, employees are refused (fail closed);
// the CEO path never depends on the settings read.
async function allowed(kind) {
  const session = await getApiSession();
  if (!session) return false;
  if (session.role === 'ceo') return true;
  const toggle = PERMISSION_BY_KIND[kind];
  if (!toggle) return false;
  try {
    const snap = await getDb().collection(EXTENDED_COLLECTION).doc(EXTENDED_DOC_ID).get();
    const settings = mergeExtended(snap.exists ? snap.data() : null);
    return settings.permissions[toggle] === true;
  } catch {
    return false;
  }
}

// GET /dashboard/api/billing/<kind> — list one billing collection.
export async function GET(req, ctx) {
  const { kind } = await ctx.params;
  if (!isBillingKind(kind)) {
    return NextResponse.json({ error: 'Unknown billing type.' }, { status: 404 });
  }
  if (!(await allowed(kind))) return NextResponse.json({ error: 'CEO only.' }, { status: 403 });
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
  if (!(await allowed(kind))) return NextResponse.json({ error: 'CEO only.' }, { status: 403 });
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
