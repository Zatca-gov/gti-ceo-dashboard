// Single billing item API: delete. CEO only (see ../route.js).
import { NextResponse } from 'next/server';
import { getDb, isAdminConfigError } from '../../../../../../lib/dashboard/server-db';
import { getApiSession, sameOrigin } from '../../../../../../lib/dashboard/server-auth';
import { isBillingKind } from '../../../../../../lib/dashboard/billing-schema';


export async function DELETE(req, ctx) {
  if (!sameOrigin(req)) return NextResponse.json({ error: 'Bad origin.' }, { status: 403 });
  const { kind, id } = await ctx.params;
  if (!isBillingKind(kind)) {
    return NextResponse.json({ error: 'Unknown billing type.' }, { status: 404 });
  }
  const session = await getApiSession();
  if (!session || session.role !== 'ceo') {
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
