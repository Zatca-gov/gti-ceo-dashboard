// Single CEO-data item API: delete. CEO only for every kind
// (including the CEO-only lists — field reports, gas cylinders,
// client messages / feedback / notices, targets, incentive rules):
// employees may add a company/inspector name (see ../route.js) but
// never edit or delete. Settings is a singleton and cannot be deleted.
import { NextResponse } from 'next/server';
import { getDb, isAdminConfigError } from '../../../../../../lib/dashboard/server-db';
import { getApiSession, sameOrigin } from '../../../../../../lib/dashboard/server-auth';
import {
  CEO_DATA_KINDS,
  isCeoDataKind,
  isValidCeoDataId,
} from '../../../../../../lib/dashboard/ceo-data-schema';
import { hasPermission } from '../../../../../../lib/dashboard/permissions';
const KIND_PERMISSION = { clients:'clients.view', clientMessages:'clients.view', clientFeedback:'clients.view', clientNotices:'clients.view', firReports:'certificates.fieldReports', gasCylinders:'certificates.gasCylinders', targets:'reports.view', incentiveRules:'reports.view', companies:'team.view', inspectors:'team.view' };


export async function DELETE(req, ctx) {
  if (!sameOrigin(req)) return NextResponse.json({ error: 'Bad origin.' }, { status: 403 });
  const { kind, id } = await ctx.params;
  if (!isCeoDataKind(kind)) {
    return NextResponse.json({ error: 'Unknown data type.' }, { status: 404 });
  }
  if (!isValidCeoDataId(id)) {
    return NextResponse.json({ error: 'Invalid id.' }, { status: 400 });
  }
  const session = await getApiSession();
  if (!session) return NextResponse.json({ error: 'Not signed in.' }, { status: 401 });
  if (!hasPermission(session, KIND_PERMISSION[kind])) {
    return NextResponse.json({ error: 'No permission for this section. Ask the CEO.' }, { status: 403 });
  }
  try {
    await getDb().collection(CEO_DATA_KINDS[kind].collection).doc(id).delete();
    return NextResponse.json({ deleted: id });
  } catch (e) {
    if (isAdminConfigError(e)) {
      return NextResponse.json(
        { error: 'Server database access is not configured yet.' },
        { status: 503 },
      );
    }
    return NextResponse.json({ error: 'Could not delete data. Try again.' }, { status: 500 });
  }
}
