// Who is signed in, from the server — the session cookie is httpOnly, so
// the browser asks /dashboard/api/session. Cached: one request per page load.
// Client-safe: no secrets, no Node imports.
//
// Isolation rule (enforced on the server by the records/todos API routes
// since the 2026-12-16 lockdown; the helpers below are kept for reference):
// - CEO sees every record.
// - An employee sees ONLY records whose "Created by" is their own login
//   name or their login email. Records with no "Created by" (older
//   records) belong to the CEO only — they are never shown to an employee.
//   A new employee therefore starts from zero.
let sessionPromise = null;

export function getSession() {
  if (typeof window === 'undefined') return Promise.resolve(null);
  if (!sessionPromise) {
    sessionPromise = fetch('/dashboard/api/session', { credentials: 'same-origin' })
      .then((r) => (r.ok ? r.json().catch(() => null) : null))
      .catch(() => null);
  }
  return sessionPromise;
}

export function isEmployee(session) {
  return !!session && session.role === 'employee';
}

export function ownsRecord(rec, session) {
  if (!session || session.role !== 'employee') return true;
  const by = String((rec && rec.createdBy) || '').trim().toLowerCase();
  if (!by) return false;
  const name = String(session.name || '').trim().toLowerCase();
  const email = String(session.email || '').trim().toLowerCase();
  return (name && by === name) || (email && by === email);
}

export function filterRecordsForSession(list, session) {
  if (!session || session.role !== 'employee') return list || [];
  return (list || []).filter((r) => ownsRecord(r, session));
}

// Todos use the same rule via their `owner` (login email) / `ownerName`.
export function ownsTodo(todo, session) {
  if (!session || session.role !== 'employee') return true;
  const email = String(session.email || '').trim().toLowerCase();
  const name = String(session.name || '').trim().toLowerCase();
  const owner = String((todo && todo.owner) || '').trim().toLowerCase();
  const ownerName = String((todo && todo.ownerName) || '').trim().toLowerCase();
  if (!owner && !ownerName) return false;
  return (email && owner === email) || (name && ownerName === name);
}

export function filterTodosForSession(list, session) {
  if (!session || session.role !== 'employee') return list || [];
  return (list || []).filter((t) => ownsTodo(t, session));
}
