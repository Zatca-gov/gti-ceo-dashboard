// CEO data API — clients / companies / inspectors / settings, plus the
// CEO-only lists (field reports, gas cylinders, client messages /
// feedback / notices, targets, incentive rules).
// The browser never talks to Firestore; this route checks the session
// first and touches Firestore with the Admin SDK (same pattern as
// /dashboard/api/billing).
//
// Auth decisions:
//   every kind except companies / inspectors, and settings:
//             CEO only, read + write (contact/VAT/bank details and the
//             CEO lists are CEO data). Print views that cannot read
//             settings fall back to DEFAULT_SETTINGS client-side.
//   companies / inspectors
//             Read: any signed-in session — employee entry forms need
//             the dropdown names. Add: any signed-in session, but
//             name-only and create-only (no id), because employees add
//             a new company/inspector inline from the entry forms;
//             the server dedupes by name and never overwrites an
//             existing entry. Edit details / delete: CEO only.
import { NextResponse } from 'next/server';
import { getDb, isAdminConfigError } from '../../../../../lib/dashboard/server-db';
import { getApiSession, sameOrigin } from '../../../../../lib/dashboard/server-auth';
import {
  CEO_DATA_KINDS,
  SETTINGS_COLLECTION,
  SETTINGS_DOC_ID,
  SETTINGS_KIND,
  isCeoDataKind,
  isSharedCeoDataKind,
  mergeSettings,
  newCeoDataId,
  normalizeNameKey,
  publicCeoItem,
  sortCeoItems,
  validateCeoDataInput,
  validateSettingsInput,
} from '../../../../../lib/dashboard/ceo-data-schema';
import { hasPermission } from '../../../../../lib/dashboard/permissions';
const KIND_PERMISSION = { clients:'clients.view', clientMessages:'clients.view', clientFeedback:'clients.view', clientNotices:'clients.view', firReports:'certificates.fieldReports', gasCylinders:'certificates.gasCylinders', targets:'reports.view', incentiveRules:'reports.view', settings:'settings.view' };


function notConfigured() {
  return NextResponse.json(
    { error: 'Server database access is not configured yet.' },
    { status: 503 },
  );
}

function fail(e, message) {
  if (isAdminConfigError(e)) return notConfigured();
  return NextResponse.json({ error: message }, { status: 500 });
}

// Returns an error response, or null when the session may proceed.
// CEO-only for every kind except companies/inspectors (shared name
// lists for entry forms); settings is CEO-only too.
function guard(kind, session, write) {
  if (!session) return NextResponse.json({ error: 'Not signed in.' }, { status: 401 });
  if (session.role === 'ceo') return null;
  if (isSharedCeoDataKind(kind)) {
    // Dropdown names for entry forms; editing details needs team.view
    // (narrowed further in POST: name-only add without it).
    return null;
  }
  const key = KIND_PERMISSION[kind];
  if (key && hasPermission(session, key)) return null;
  return NextResponse.json({ error: 'No permission for this section. Ask the CEO.' }, { status: 403 });
}

async function readSettings() {
  const snap = await getDb().collection(SETTINGS_COLLECTION).doc(SETTINGS_DOC_ID).get();
  return mergeSettings(snap.exists ? snap.data() : null);
}

// GET /dashboard/api/ceo-data/<kind> — list one collection, or the
// settings singleton ({ settings } instead of { items }).
export async function GET(req, ctx) {
  const { kind } = await ctx.params;
  if (kind !== SETTINGS_KIND && !isCeoDataKind(kind)) {
    return NextResponse.json({ error: 'Unknown data type.' }, { status: 404 });
  }
  const session = await getApiSession();
  const denied = guard(kind, session, false);
  if (denied) return denied;
  try {
    if (kind === SETTINGS_KIND) {
      return NextResponse.json({ settings: await readSettings() });
    }
    const snap = await getDb().collection(CEO_DATA_KINDS[kind].collection).limit(1000).get();
    const items = sortCeoItems(
      kind,
      snap.docs.map((d) => publicCeoItem(kind, d.id, d.data())),
    );
    return NextResponse.json({ items });
  } catch (e) {
    return fail(e, 'Could not load data. Try again.');
  }
}

// POST /dashboard/api/ceo-data/<kind> — add or edit one item (upsert by
// id), or save the settings singleton.
export async function POST(req, ctx) {
  if (!sameOrigin(req)) return NextResponse.json({ error: 'Bad origin.' }, { status: 403 });
  const { kind } = await ctx.params;
  if (kind !== SETTINGS_KIND && !isCeoDataKind(kind)) {
    return NextResponse.json({ error: 'Unknown data type.' }, { status: 404 });
  }
  const session = await getApiSession();
  const denied = guard(kind, session, true);
  if (denied) return denied;
  let body = null;
  try {
    body = await req.json();
  } catch {
    return NextResponse.json({ error: 'Invalid data.' }, { status: 400 });
  }
  try {
    if (kind === SETTINGS_KIND) {
      const { ok, data, error } = validateSettingsInput(body, await readSettings());
      if (!ok) return NextResponse.json({ error }, { status: 400 });
      await getDb()
        .collection(SETTINGS_COLLECTION)
        .doc(SETTINGS_DOC_ID)
        .set({ ...data, updatedAt: new Date().toISOString() }, { merge: true });
      return NextResponse.json({ settings: data });
    }

    const ceo = session.role === 'ceo';
    const fullEdit = ceo || !isSharedCeoDataKind(kind) || hasPermission(session, 'team.view');
    const { ok, id: givenId, data, error } = validateCeoDataInput(kind, body, {
      nameOnly: !fullEdit,
    });
    if (!ok) return NextResponse.json({ error }, { status: 400 });

    const meta = CEO_DATA_KINDS[kind];
    const col = getDb().collection(meta.collection);

    // Companies/inspectors are name lists: adding a name that already
    // exists returns the existing entry (dedupe), and renaming onto
    // another entry's name is refused. Every other kind (clients and
    // the CEO lists) may repeat its primary value — two reports, two
    // messages or two feedback rows for one client are normal.
    if (isSharedCeoDataKind(kind)) {
      const snap = await col.limit(1000).get();
      const key = normalizeNameKey(data[meta.primaryField]);
      const clash = snap.docs.find(
        (d) => normalizeNameKey((d.data() || {})[meta.primaryField]) === key,
      );
      if (clash && clash.id !== givenId) {
        if (givenId) {
          return NextResponse.json(
            { error: 'Another entry already uses that name.' },
            { status: 409 },
          );
        }
        return NextResponse.json({
          item: publicCeoItem(kind, clash.id, clash.data()),
          deduped: true,
        });
      }
    }

    const id = givenId || newCeoDataId(kind);
    const doc = { ...data };
    if (!givenId) {
      doc.createdBy = ceo ? '' : session.email || '';
    } else {
      // Keep the original createdAt on edit; the form echoes it back,
      // but never trust it over the stored value when the doc exists.
      const existing = await col.doc(id).get();
      if (existing.exists && existing.data().createdAt) {
        doc.createdAt = existing.data().createdAt;
      }
    }
    await col.doc(id).set(doc, { merge: true });
    const saved = await col.doc(id).get();
    return NextResponse.json(
      { item: publicCeoItem(kind, id, saved.exists ? saved.data() : doc) },
      { status: givenId ? 200 : 201 },
    );
  } catch (e) {
    return fail(e, 'Could not save data. Try again.');
  }
}
