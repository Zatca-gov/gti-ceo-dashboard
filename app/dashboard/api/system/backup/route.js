// Backup API — CEO only. Downloads a JSON snapshot of the dashboard
// data (records, clients, companies, inspectors, quotes, invoices,
// payments, orders, stickers, settings). Large image/PDF bodies
// (holder photos, signatures, inspection photos, certificate PDFs)
// are stripped and replaced with a marker — this is a data backup,
// not a media archive. Employee accounts (password hashes/salts) and
// env secrets are never included. Settings are included in full for
// the CEO, including bank account details, except signature image
// bodies (name/role kept). Read-only: nothing is changed.
import { NextResponse } from 'next/server';
import { getDb, isAdminConfigError } from '../../../../../lib/dashboard/server-db';
import { getApiSession } from '../../../../../lib/dashboard/server-auth';
import { loadCeoRecordDocs } from '../../../../../lib/dashboard/record-queries';

const COLLECTIONS = {
  records: 'records',
  clients: 'ceoClients',
  companies: 'ceoCompanies',
  inspectors: 'ceoInspectors',
  quotes: 'quotes',
  invoices: 'invoices',
  payments: 'payments',
  orders: 'orders',
  stickers: 'stickers',
};
const MAX_DOCS_PER_COLLECTION = 10000;
const MAX_STRING = 20000;
const SECRET_KEY = /password|passwd|hash|salt|secret|token|private_?key/i;

// Recursive sanitiser: drops secret-looking keys, strips data: URLs
// and any very long string (image/PDF base64 bodies).
function sanitize(value) {
  if (typeof value === 'string') {
    if (value.startsWith('data:') || value.length > MAX_STRING) {
      return '[stripped: ' + value.length + ' chars]';
    }
    return value;
  }
  if (Array.isArray(value)) return value.map(sanitize);
  if (value && typeof value === 'object') {
    // Firestore Timestamp / GeoPoint etc. — keep their JSON form.
    if (typeof value.toDate === 'function') {
      try { return value.toDate().toISOString(); } catch { return null; }
    }
    const out = {};
    for (const [k, v] of Object.entries(value)) {
      if (SECRET_KEY.test(k)) continue;
      out[k] = sanitize(v);
    }
    return out;
  }
  return value == null ? null : value;
}

export async function GET() {
  const session = await getApiSession();
  if (!session) return NextResponse.json({ error: 'Not signed in.' }, { status: 401 });
  if (session.role !== 'ceo') return NextResponse.json({ error: 'CEO only.' }, { status: 403 });

  try {
    const db = getDb();
    const data = {};
    const counts = {};
    const truncated = {};
    await Promise.all(Object.entries(COLLECTIONS).map(async ([key, collection]) => {
      // CEO-portal scope at query level: backup reads only records
      // generated in this portal; main-dashboard cards are never loaded.
      const allDocs = key === 'records'
        ? await loadCeoRecordDocs(db)
        : (await db.collection(collection).limit(MAX_DOCS_PER_COLLECTION + 1).get()).docs;
      truncated[key] = allDocs.length > MAX_DOCS_PER_COLLECTION;
      const docs = allDocs.slice(0, MAX_DOCS_PER_COLLECTION);
      data[key] = docs.map((d) => sanitize({ id: d.id, ...d.data() }));
      counts[key] = data[key].length;
    }));
    const [company, extended] = await Promise.all([
      db.collection('ceoSettings').doc('company').get(),
      db.collection('ceoSettings').doc('extended').get(),
    ]);
    data.settings = {
      company: company.exists ? sanitize(company.data()) : null,
      extended: extended.exists ? sanitize(extended.data()) : null,
    };

    const exportedAt = new Date().toISOString();
    const payload = {
      meta: {
        app: 'GTI CEO dashboard',
        exportedAt,
        exportedBy: session.email || 'ceo',
        counts,
        truncated,
        scope: 'CEO portal only — records generated in the CEO portal; main-dashboard cards are not included.',
        notes: [
          'Image/PDF bodies (photos, signatures, certificate PDFs) are stripped and replaced with "[stripped: N chars]" markers.',
          'Employee accounts and password hashes are not included.',
          'Settings include bank account details (CEO-only download); signature images are stripped, name/role kept.',
          'Each collection is capped at ' + MAX_DOCS_PER_COLLECTION + ' documents; see meta.truncated.',
        ],
      },
      data,
    };
    const filename = 'gti-backup-' + exportedAt.slice(0, 10) + '.json';
    return new NextResponse(JSON.stringify(payload, null, 2), {
      status: 200,
      headers: {
        'Content-Type': 'application/json; charset=utf-8',
        'Content-Disposition': 'attachment; filename="' + filename + '"',
        'Cache-Control': 'no-store',
      },
    });
  } catch (e) {
    if (isAdminConfigError(e)) {
      return NextResponse.json(
        { error: 'Server database access is not configured yet.' },
        { status: 503 },
      );
    }
    return NextResponse.json({ error: 'Could not build backup. Try again.' }, { status: 500 });
  }
}
