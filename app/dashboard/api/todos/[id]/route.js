// Single-todo API: toggle done / delete, with server-side ownership.
import { NextResponse } from 'next/server';
import { getDb, isAdminConfigError } from '../../../../../lib/dashboard/server-db';
import { getApiSession, sameOrigin } from '../../../../../lib/dashboard/server-auth';
import { hasPermission } from '../../../../../lib/dashboard/permissions';
import { sessionOwnsTodo, sortTodos } from '../../../../../lib/dashboard/todo-schema';


function notConfigured() {
  return NextResponse.json(
    { error: 'Server database access is not configured yet.' },
    { status: 503 },
  );
}

async function loadVisible(id, session) {
  const snap = await getDb().collection('todos').doc(id).get();
  if (!snap.exists) return null;
  const todo = { id: snap.id, ...snap.data() };
  return sessionOwnsTodo(todo, session) ? todo : null;
}

async function visibleList(session) {
  const snap = await getDb().collection('todos').get();
  const all = snap.docs.map((d) => ({ id: d.id, ...d.data() }));
  return sortTodos(all.filter((t) => sessionOwnsTodo(t, session)));
}

export async function PATCH(req, ctx) {
  if (!sameOrigin(req)) return NextResponse.json({ error: 'Bad origin.' }, { status: 403 });
  const session = await getApiSession();
  if (!session) return NextResponse.json({ error: 'Not signed in.' }, { status: 401 });
  if (!hasPermission(session, 'team.view')) return NextResponse.json({ error: 'No permission for Team. Ask the CEO.' }, { status: 403 });
  const { id } = await ctx.params;
  let body = null;
  try {
    body = await req.json();
  } catch {
    return NextResponse.json({ error: 'Send done true or false.' }, { status: 400 });
  }
  try {
    const current = await loadVisible(id, session);
    if (!current) return NextResponse.json({ error: 'Todo not found.' }, { status: 404 });
    await getDb().collection('todos').doc(id).update({ done: !!(body && body.done) });
    return NextResponse.json({ todos: await visibleList(session) });
  } catch (e) {
    if (isAdminConfigError(e)) return notConfigured();
    return NextResponse.json({ error: 'Could not update the todo. Try again.' }, { status: 500 });
  }
}

export async function DELETE(req, ctx) {
  if (!sameOrigin(req)) return NextResponse.json({ error: 'Bad origin.' }, { status: 403 });
  const session = await getApiSession();
  if (!session) return NextResponse.json({ error: 'Not signed in.' }, { status: 401 });
  if (!hasPermission(session, 'team.view')) return NextResponse.json({ error: 'No permission for Team. Ask the CEO.' }, { status: 403 });
  const { id } = await ctx.params;
  try {
    const current = await loadVisible(id, session);
    if (!current) return NextResponse.json({ error: 'Todo not found.' }, { status: 404 });
    await getDb().collection('todos').doc(id).delete();
    return NextResponse.json({ deleted: id });
  } catch (e) {
    if (isAdminConfigError(e)) return notConfigured();
    return NextResponse.json({ error: 'Could not delete the todo. Try again.' }, { status: 500 });
  }
}
