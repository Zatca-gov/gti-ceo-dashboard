// Minimal Firestore REST client, used ONLY by server API routes (Node
// runtime). The browser SDK cannot touch the `employees` collection: the
// live Firestore rules deny it until the CEO adds the rule from
// lib/dashboard/employee-setup.js in the Firebase console. These routes
// use an anonymous ID token, so they work as soon as that rule exists —
// no service account is needed for this step.
//
// Security note, stated plainly: with that rule, any signed-in (anonymous)
// caller can read/write `employees` through the public API key, because
// Firestore rules cannot tell the server's anonymous token from anyone
// else's. Passwords are stored only as salted scrypt hashes, and the app
// itself only creates logins behind the CEO cookie — but a determined
// person with the public key could write a fake employee document
// directly. The proper hardening is a Firebase service account + Admin
// SDK on the server (a later step for Sameer); until then, use strong
// passwords and treat the CEO dashboard as the only place logins are made.

export const RULES_NEEDED = 'EMPLOYEES_RULES_NEEDED';

const API_KEY = process.env.NEXT_PUBLIC_FIREBASE_API_KEY;
const PROJECT_ID = process.env.NEXT_PUBLIC_FIREBASE_PROJECT_ID;
const BASE = `https://firestore.googleapis.com/v1/projects/${PROJECT_ID}/databases/(default)/documents`;

function rulesError() {
  const e = new Error('Firestore rules do not allow employee accounts yet.');
  e.code = RULES_NEEDED;
  return e;
}

async function anonToken() {
  if (!API_KEY || !PROJECT_ID) throw new Error('FIREBASE_NOT_CONFIGURED');
  const r = await fetch(
    `https://identitytoolkit.googleapis.com/v1/accounts:signUp?key=${API_KEY}`,
    {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ returnSecureToken: true }),
    },
  );
  if (!r.ok) throw new Error('FIREBASE_AUTH_FAILED');
  const j = await r.json();
  return j.idToken;
}

const s = (v) => ({ stringValue: String(v == null ? '' : v) });
const b = (v) => ({ booleanValue: !!v });

function docId(email) {
  return encodeURIComponent(String(email || '').trim().toLowerCase());
}

function fromDoc(j) {
  const f = (j && j.fields) || {};
  return {
    email: (f.email && f.email.stringValue) || '',
    name: (f.name && f.name.stringValue) || '',
    salt: (f.salt && f.salt.stringValue) || '',
    hash: (f.hash && f.hash.stringValue) || '',
    active: !(f.active && f.active.booleanValue === false),
    createdAt: (f.createdAt && f.createdAt.stringValue) || '',
  };
}

// Public shape: never return password hashes to the browser.
export function publicEmployee(emp) {
  if (!emp) return null;
  return { email: emp.email, name: emp.name, active: emp.active, createdAt: emp.createdAt };
}

export async function getEmployee(email) {
  const token = await anonToken();
  const r = await fetch(`${BASE}/employees/${docId(email)}`, {
    headers: { Authorization: `Bearer ${token}` },
  });
  if (r.status === 404) return null;
  if (r.status === 403) throw rulesError();
  if (!r.ok) throw new Error('FIRESTORE_READ_FAILED');
  return fromDoc(await r.json());
}

export async function createEmployee({ name, email, salt, hash }) {
  const cleanEmail = String(email || '').trim().toLowerCase();
  const token = await anonToken();
  const r = await fetch(`${BASE}/employees/${docId(cleanEmail)}`, {
    method: 'PATCH',
    headers: { Authorization: `Bearer ${token}`, 'Content-Type': 'application/json' },
    body: JSON.stringify({
      fields: {
        name: s(name),
        email: s(cleanEmail),
        salt: s(salt),
        hash: s(hash),
        active: b(true),
        createdAt: s(new Date().toISOString()),
      },
    }),
  });
  if (r.status === 403) throw rulesError();
  if (!r.ok) throw new Error('FIRESTORE_WRITE_FAILED');
  return publicEmployee(fromDoc(await r.json()));
}

export async function listEmployees() {
  const token = await anonToken();
  const r = await fetch(`${BASE}/employees?pageSize=100`, {
    headers: { Authorization: `Bearer ${token}` },
  });
  if (r.status === 403) throw rulesError();
  if (!r.ok) throw new Error('FIRESTORE_READ_FAILED');
  const j = await r.json();
  return (j.documents || []).map((d) => publicEmployee(fromDoc(d)));
}

export async function setEmployeeActive(email, active) {
  const token = await anonToken();
  const r = await fetch(
    `${BASE}/employees/${docId(email)}?updateMask.fieldPaths=active`,
    {
      method: 'PATCH',
      headers: { Authorization: `Bearer ${token}`, 'Content-Type': 'application/json' },
      body: JSON.stringify({ fields: { active: b(active) } }),
    },
  );
  if (r.status === 403) throw rulesError();
  if (!r.ok) throw new Error('FIRESTORE_WRITE_FAILED');
  return publicEmployee(fromDoc(await r.json()));
}
