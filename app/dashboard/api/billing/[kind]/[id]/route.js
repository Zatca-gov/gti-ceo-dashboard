// Single billing item API: delete. CEO always; employees only when
// the matching Settings permission toggle is on (see ../route.js).
// Orders have no toggle and stay CEO-only.
import { NextResponse } from 'next/server';
import { getDb, isAdminConfigError } from '../../../../../../lib/dashboard/server-db';
import { getApiSession, sameOrigin } from '../../../../../../lib/dashboard/server-auth';
import { isBillingKind } from '../../../../../../lib/dashboard/billing-schema';
import { hasPermission } from '../../../../../../lib/dashboard/permissions';

const PERMISSION_BY_KIND = { orders: 'orders.view', quotes: 'quotes.view', invoices: 'invoices.view', payments: 'payments.view' };

async function allowed(kind) {
  const session = await getApiSession();
  if (!session) return false;
  return hasPermission(session, PERMISSION_BY_KIND[kind]);
}

export async function DELETE(req, ctx) {
  if (!sameOrigin(req)) return NextResponse.json({ error: 'Bad origin.' }, { status: 403 });
  const { kind, id } = await ctx.params;
  if (!isBillingKind(kind)) {
    return NextResponse.json({ error: 'Unknown billing type.' }, { status: 404 });
  }
  if (!(await allowed(kind))) {
    return NextResponse.json({ error: 'No permission for this section. Ask the CEO.' }, { status: 403 });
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
