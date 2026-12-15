// Server-only todo ownership/sort helpers (shared by the todos API routes).
// Rule, unchanged from the browser version: an employee sees only their
// own todos (owner = login email, or ownerName = login name); todos with
// no owner belong to the CEO only; the CEO sees all.
export function sessionOwnsTodo(todo, session) {
  if (!session) return false;
  if (session.role !== 'employee') return true;
  const email = String(session.email || '').trim().toLowerCase();
  const name = String(session.name || '').trim().toLowerCase();
  const owner = String((todo && todo.owner) || '').trim().toLowerCase();
  const ownerName = String((todo && todo.ownerName) || '').trim().toLowerCase();
  if (!owner && !ownerName) return false;
  return (email && owner === email) || (name && ownerName === name);
}

export function sortTodos(list) {
  return [...list].sort((a, b) => {
    if (!!a.done !== !!b.done) return a.done ? 1 : -1;
    return String(b.createdAt || '').localeCompare(String(a.createdAt || ''));
  });
}
