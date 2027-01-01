// Sticker stock API. Session required for everything; only the CEO
// manages stock (add / void / remove). Any signed-in team member may
// read the next available sticker for the generate forms.
import { NextResponse } from 'next/server';
import { getDb, isAdminConfigError } from '../../../../lib/dashboard/server-db';
import { getApiSession, sameOrigin } from '../../../../lib/dashboard/server-auth';
import { generateRange, parseStickerList } from '../../../../lib/dashboard/sticker-stock';
import { addStickers, listStickerStock, nextSticker, updateStickers } from '../../../../lib/dashboard/sticker-server';
import { hasPermission } from '../../../../lib/dashboard/permissions';

function notConfigured() {
  return NextResponse.json({ error: 'Server database access is not configured yet.' }, { status: 503 });
}
function fail(e, message) {
  if (isAdminConfigError(e)) return notConfigured();
  return NextResponse.json({ error: message }, { status: 500 });
}
const isCeo = (session) => hasPermission(session, 'certificates.stickers');

// GET /dashboard/api/stickers — full stock (CEO).
// GET /dashboard/api/stickers?next=1 — next up + available count (team).
export async function GET(req) {
  const session = await getApiSession();
  if (!session) return NextResponse.json({ error: 'Not signed in.' }, { status: 401 });
  try {
    if (new URL(req.url).searchParams.get('next') === '1') {
      if (!hasPermission(session, 'certificates.generate') && !isCeo(session)) return NextResponse.json({ error: 'No permission.' }, { status: 403 });
      return NextResponse.json(await nextSticker(getDb()));
    }
    if (!isCeo(session)) return NextResponse.json({ error: 'No permission for sticker stock. Ask the CEO.' }, { status: 403 });
    return NextResponse.json(await listStickerStock(getDb()));
  } catch (e) {
    return fail(e, 'Could not load sticker stock. Try again.');
  }
}

// POST /dashboard/api/stickers — add a range or a pasted list (CEO).
// Body: { mode: 'range', prefix, first, last, suffix }
//       { mode: 'list', text }
export async function POST(req) {
  if (!sameOrigin(req)) return NextResponse.json({ error: 'Bad origin.' }, { status: 403 });
  const session = await getApiSession();
  if (!session) return NextResponse.json({ error: 'Not signed in.' }, { status: 401 });
  if (!isCeo(session)) return NextResponse.json({ error: 'No permission for sticker stock. Ask the CEO.' }, { status: 403 });
  let body = null;
  try { body = await req.json(); } catch {
    return NextResponse.json({ error: 'Invalid sticker data.' }, { status: 400 });
  }
  const parsed = body && body.mode === 'list'
    ? parseStickerList(body.text)
    : generateRange(body || {});
  if (!parsed.ok) return NextResponse.json({ error: parsed.error }, { status: 400 });
  try {
    const result = await addStickers(getDb(), parsed.values, session.name || session.email || 'CEO');
    return NextResponse.json(result, { status: 201 });
  } catch (e) {
    return fail(e, 'Could not add stickers. Try again.');
  }
}

// PATCH /dashboard/api/stickers — void or remove available stickers (CEO).
// Body: { action: 'void' | 'remove', values: [sticker, ...] }
export async function PATCH(req) {
  if (!sameOrigin(req)) return NextResponse.json({ error: 'Bad origin.' }, { status: 403 });
  const session = await getApiSession();
  if (!session) return NextResponse.json({ error: 'Not signed in.' }, { status: 401 });
  if (!isCeo(session)) return NextResponse.json({ error: 'No permission for sticker stock. Ask the CEO.' }, { status: 403 });
  let body = null;
  try { body = await req.json(); } catch {
    return NextResponse.json({ error: 'Invalid sticker data.' }, { status: 400 });
  }
  const action = body && body.action;
  const values = body && Array.isArray(body.values) ? body.values.slice(0, 500) : [];
  if (!['void', 'remove'].includes(action) || !values.length) {
    return NextResponse.json({ error: 'Choose stickers to void or remove.' }, { status: 400 });
  }
  try {
    return NextResponse.json(await updateStickers(getDb(), action, values));
  } catch (e) {
    return fail(e, 'Could not update stickers. Try again.');
  }
}
