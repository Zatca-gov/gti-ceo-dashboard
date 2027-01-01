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
import { hasPermission } from '../../../../../lib/dashboard/permissions';

const PERMISSION_BY_KIND = { orders: 'orders.view', quotes: 'quotes.view', invoices: 'invoices.view', payments: 'payments.view' };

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
  return hasPermission(session, PERMISSION_BY_KIND[kind]);
}

// GET /dashboard/api/billing/<kind> — list one billing collection.
export async function GET(req, ctx) {
  const { kind } = await ctx.params;
  if (!isBillingKind(kind)) {
    return NextResponse.json({ error: 'Unknown billing type.' }, { status: 404 });
  }
  if (!(await allowed(kind))) return NextResponse.json({ error: 'No permission for this section. Ask the CEO.' }, { status: 403 });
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
  if (!(await allowed(kind))) return NextResponse.json({ error: 'No permission for this section. Ask the CEO.' }, { status: 403 });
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
