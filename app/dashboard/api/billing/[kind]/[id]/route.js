// Single billing item API: delete. CEO always; employees only when
// the matching Settings permission toggle is on (see ../route.js).
// Orders have no toggle and stay CEO-only.
import { NextResponse } from 'next/server';
import { getDb, isAdminConfigError } from '../../../../../../lib/dashboard/server-db';
import { getApiSession, sameOrigin } from '../../../../../../lib/dashboard/server-auth';
import { isBillingKind } from '../../../../../../lib/dashboard/billing-schema';
import {
  EXTENDED_COLLECTION, EXTENDED_DOC_ID, mergeExtended,
} from '../../../../../../lib/dashboard/settings-extended-schema';

const PERMISSION_BY_KIND = {
  quotes: 'employeeQuotes',
  invoices: 'employeeInvoices',
  payments: 'employeePayments',
};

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
    return false; // fail closed for employees
  }
}

export async function DELETE(req, ctx) {
  if (!sameOrigin(req)) return NextResponse.json({ error: 'Bad origin.' }, { status: 403 });
  const { kind, id } = await ctx.params;
  if (!isBillingKind(kind)) {
    return NextResponse.json({ error: 'Unknown billing type.' }, { status: 404 });
  }
  if (!(await allowed(kind))) {
    return NextResponse.json({ error: 'CEO only.' }, { status: 403 });
  }
  try {
    await getDb().collection(kind).doc(id).delete();
    return NextResponse.json({ deleted: id });
  } catch (e) {
    if (isAdminConfigError(e)) {
      return NextResponse.json(
        { error: 'Server database access is not configured yet.' },
        { status: 503 },
      );
    }
    return NextResponse.json({ error: 'Could not delete billing. Try again.' }, { status: 500 });
  }
}
