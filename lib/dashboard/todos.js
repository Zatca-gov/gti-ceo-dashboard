// Todo list — the browser talks only to the GTI server API
// (/dashboard/api/todos), which checks the session and ownership before
// touching Firestore. An employee sees only their own todos; todos with
// no owner belong to the CEO only (unchanged rule, now server-enforced).

async function api(path, options) {
  const r = await fetch(path, {
    credentials: 'same-origin',
    headers: { 'Content-Type': 'application/json' },
    ...options,
  });
  const j = await r.json().catch(() => null);
  if (!r.ok) {
    const e = new Error((j && j.error) || 'Request failed (' + r.status + ')');
    e.status = r.status;
    throw e;
  }
  return j;
}

export async function loadTodos() {
  const j = await api('/dashboard/api/todos');
  return j.todos || [];
}

export async function addTodo({ title, dueDate }) {
  const clean = String(title || '').trim();
  if (!clean) return null;
  const j = await api('/dashboard/api/todos', {
    method: 'POST',
    body: JSON.stringify({ title: clean, dueDate: dueDate || '' }),
  });
  return j.todo || null;
}

export async function toggleTodo(id, done) {
  try {
    const j = await api('/dashboard/api/todos/' + encodeURIComponent(id), {
      method: 'PATCH',
      body: JSON.stringify({ done: !!done }),
    });
    return j.todos || loadTodos();
  } catch (e) {
    if (e && e.status === 404) return loadTodos();
    throw e;
  }
}

export async function deleteTodo(id) {
  try {
    await api('/dashboard/api/todos/' + encodeURIComponent(id), { method: 'DELETE' });
  } catch (e) {
    if (!e || e.status !== 404) throw e;
  }
}
