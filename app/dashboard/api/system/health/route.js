// System health API — CEO only. Read-only checks: env configured
// (booleans only, never values), Firestore reachable, collection
// counts, settings documents present. No data is changed.
import { NextResponse } from 'next/server';
import { getDb, isAdminConfigError } from '../../../../../lib/dashboard/server-db';
import { getApiSession } from '../../../../../lib/dashboard/server-auth';
import { CEO_PORTAL_SOURCE } from '../../../../../lib/dashboard/record-source';

const COLLECTIONS = [
  'records', 'quotes', 'invoices', 'payments', 'orders',
  'ceoClients', 'ceoCompanies', 'ceoInspectors', 'stickers', 'employees',
];

const ENV_VARS = [
  'FIREBASE_ADMIN_PROJECT_ID',
  'FIREBASE_ADMIN_CLIENT_EMAIL',
  'FIREBASE_ADMIN_PRIVATE_KEY',
  'SESSION_SECRET',
  'DASHBOARD_EMAIL',
  'DASHBOARD_PASSWORD',
];

async function countCollection(db, name) {
  const col = db.collection(name);
  if (typeof col.count === 'function') {
    const snap = await col.count().get();
    return snap.data().count;
  }
  const snap = await col.select().limit(10000).get();
  return snap.size;
}

export async function GET() {
  const session = await getApiSession();
  if (!session) return NextResponse.json({ error: 'Not signed in.' }, { status: 401 });
  if (session.role !== 'ceo') return NextResponse.json({ error: 'CEO only.' }, { status: 403 });

  const checks = [];
  const counts = {};
  const env = {};
  for (const name of ENV_VARS) env[name] = !!process.env[name];
  const envOk = ENV_VARS.every((name) => env[name]);
  checks.push({
    name: 'Environment configured',
    ok: envOk,
    detail: envOk
      ? 'All required variables are set'
      : 'Missing: ' + ENV_VARS.filter((name) => !env[name]).join(', '),
  });

  let db = null;
  try {
    db = getDb();
  } catch (e) {
    checks.push({
      name: 'Firestore connection',
      ok: false,
      detail: isAdminConfigError(e)
        ? 'Server database access is not configured yet'
        : 'Could not initialise database access',
    });
  }

  if (db) {
    const results = await Promise.all(COLLECTIONS.map(async (name) => {
      try {
        return { name, count: await countCollection(db, name) };
      } catch {
        return { name, count: null };
      }
    }));
    let reachable = false;
    for (const r of results) {
      counts[r.name] = r.count;
      if (r.count != null) reachable = true;
    }
    // CEO-portal vs total, via count queries only (no records loaded):
    // this portal shows only CEO-generated records; the total includes
    // hidden main-dashboard cards.
    try {
      const col = db.collection('records');
      const countOf = async (q) => (await q.count().get()).data().count;
      const [tagged, equipment, taggedEquipment] = await Promise.all([
        countOf(col.where('source', '==', CEO_PORTAL_SOURCE)),
        countOf(col.where('recordType', '==', 'equipment')),
        countOf(col.where('source', '==', CEO_PORTAL_SOURCE)
          .where('recordType', '==', 'equipment')),
      ]);
      counts.ceoPortalRecords = tagged + equipment - taggedEquipment;
      counts.totalRecordsIncludingMainDashboard = counts.records;
    } catch { /* counts stay as collection counts */ }
    checks.push({
      name: 'Firestore reachable',
      ok: reachable,
      detail: reachable
        ? `${counts.ceoPortalRecords ?? counts.records ?? 0} CEO portal records`
          + (counts.totalRecordsIncludingMainDashboard != null
            ? ` (${counts.totalRecordsIncludingMainDashboard} total incl. main dashboard, hidden here)`
            : '')
        : 'No collection could be read',
    });
    for (const r of results) {
      checks.push({
        name: 'Collection: ' + r.name,
        ok: r.count != null,
        detail: r.count != null ? r.count + ' documents' : 'Could not count',
      });
    }
    // Settings documents (company + extended). Missing extended doc is
    // fine — defaults apply until Settings is first saved.
    try {
      const [company, extended] = await Promise.all([
        db.collection('ceoSettings').doc('company').get(),
        db.collection('ceoSettings').doc('extended').get(),
      ]);
      counts.ceoSettings = (company.exists ? 1 : 0) + (extended.exists ? 1 : 0);
      checks.push({
        name: 'Settings documents',
        ok: true,
        detail: 'company: ' + (company.exists ? 'saved' : 'defaults')
          + ', extended: ' + (extended.exists ? 'saved' : 'defaults (not saved yet)'),
      });
    } catch {
      checks.push({ name: 'Settings documents', ok: false, detail: 'Could not read ceoSettings' });
    }
  }

  const ok = checks.every((c) => c.ok);
  return NextResponse.json({
    ok,
    checks,
    counts,
    env,
    checkedAt: new Date().toISOString(),
  });
}
