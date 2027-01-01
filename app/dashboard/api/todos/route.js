// Todos API — session required; an employee only sees their own todos
// (owner = login email), the CEO sees all. Same rule as before, now
// enforced on the server.
import { NextResponse } from 'next/server';
import { getDb, isAdminConfigError } from '../../../../lib/dashboard/server-db';
import { getApiSession, sameOrigin } from '../../../../lib/dashboard/server-auth';
import { hasPermission } from '../../../../lib/dashboard/permissions';
import { sessionOwnsTodo, sortTodos } from '../../../../lib/dashboard/todo-schema';


function notConfigured() {
  return NextResponse.json(
    { error: 'Server database access is not configured yet.' },
    { status: 503 },
  );
}

export async function GET() {
  const session = await getApiSession();
  if (!session) return NextResponse.json({ error: 'Not signed in.' }, { status: 401 });
  if (!hasPermission(session, 'team.view')) return NextResponse.json({ error: 'No permission for Team. Ask the CEO.' }, { status: 403 });
  try {
    const snap = await getDb().collection('todos').get();
    const all = snap.docs.map((d) => ({ id: d.id, ...d.data() }));
    return NextResponse.json({
      todos: sortTodos(all.filter((t) => sessionOwnsTodo(t, session))),
    });
  } catch (e) {
    if (isAdminConfigError(e)) return notConfigured();
    return NextResponse.json({ error: 'Could not load todos. Try again.' }, { status: 500 });
  }
}

export async function POST(req) {
  if (!sameOrigin(req)) return NextResponse.json({ error: 'Bad origin.' }, { status: 403 });
  const session = await getApiSession();
  if (!session) return NextResponse.json({ error: 'Not signed in.' }, { status: 401 });
  if (!hasPermission(session, 'team.view')) return NextResponse.json({ error: 'No permission for Team. Ask the CEO.' }, { status: 403 });
  let body = null;
  try {
    body = await req.json();
  } catch {
    return NextResponse.json({ error: 'Send a todo title.' }, { status: 400 });
  }
  const title = String((body && body.title) || '').trim().slice(0, 300);
  if (!title) return NextResponse.json({ error: 'Send a todo title.' }, { status: 400 });
  const dueDate = /^\d{4}-\d{2}-\d{2}$/.test(String((body && body.dueDate) || ''))
    ? String(body.dueDate)
    : '';
  const todo = {
    title,
    dueDate,
    done: false,
    createdAt: new Date().toISOString(),
    owner: session.role === 'employee' ? session.email : '',
    ownerName: session.role === 'employee' ? session.name : '',
  };
  const id = 'todo-' + Date.now().toString(36);
  try {
    await getDb().collection('todos').doc(id).set(todo);
    return NextResponse.json({ todo: { ...todo, id } }, { status: 201 });
  } catch (e) {
    if (isAdminConfigError(e)) return notConfigured();
    return NextResponse.json({ error: 'Could not save the todo. Try again.' }, { status: 500 });
  }
}
