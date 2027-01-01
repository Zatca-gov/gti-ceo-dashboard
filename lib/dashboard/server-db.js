// Server-only Firestore access via the Firebase Admin SDK (Node runtime —
// API routes only, never imported by client components).
//
// Security model (2026-12-16 lockdown): the browser never talks to
// Firestore. Every read/write goes through a GTI API route that checks the
// session cookie first, and this module talks to Firestore with a service
// account that bypasses Firestore rules. The live Firestore rules can
// therefore deny ALL direct client access (see firestore.rules), and
// anonymous auth can be disabled in the Firebase console.
//
// Credentials come only from server env vars (set in Vercel, never in code,
// never NEXT_PUBLIC_*):
//   FIREBASE_ADMIN_PROJECT_ID
//   FIREBASE_ADMIN_CLIENT_EMAIL
//   FIREBASE_ADMIN_PRIVATE_KEY   (the full PEM; literal "\n" sequences are
//                                 converted to real newlines, so it can be
//                                 pasted as one line in Vercel)
import { cert, getApps, initializeApp } from 'firebase-admin/app';
import { getFirestore } from 'firebase-admin/firestore';

export const ADMIN_NOT_CONFIGURED = 'FIREBASE_ADMIN_NOT_CONFIGURED';

let cachedDb = null;

// Accept the pure PEM, a JSON-escaped PEM, the `"private_key": "..."` fragment,
// or the whole service-account JSON — extract the PEM block either way.
function normalizePrivateKey(raw) {
  let v = String(raw || '').trim();
  try { const j = JSON.parse(v); if (j && j.private_key) v = j.private_key; } catch {}
  const m = v.match(/-----BEGIN PRIVATE KEY-----[\s\S]*?-----END PRIVATE KEY-----/);
  if (m) v = m[0];
  return v.replace(/\\n/g, '\n');
}


export function adminConfigured() {
  return !!(
    process.env.FIREBASE_ADMIN_PROJECT_ID &&
    process.env.FIREBASE_ADMIN_CLIENT_EMAIL &&
    process.env.FIREBASE_ADMIN_PRIVATE_KEY
  );
}

export function getDb() {
  if (cachedDb) return cachedDb;
  if (!adminConfigured()) {
    const e = new Error('Firebase Admin credentials are not configured on the server.');
    e.code = ADMIN_NOT_CONFIGURED;
    throw e;
  }
  let app;
  try {
    app =
      getApps().find((a) => a.name === 'gti-admin') ||
      initializeApp(
        {
          credential: cert({
            projectId: process.env.FIREBASE_ADMIN_PROJECT_ID,
            clientEmail: process.env.FIREBASE_ADMIN_CLIENT_EMAIL,
            privateKey: normalizePrivateKey(process.env.FIREBASE_ADMIN_PRIVATE_KEY),
          }),
        },
        'gti-admin',
      );
  } catch {
    // Malformed credentials (e.g. private key pasted incompletely) are a
    // configuration problem: surface the same clean 503 as missing vars
    // instead of a generic 500, so the fix steps point at the env vars.
    const e = new Error('Firebase Admin credentials are not configured on the server.');
    e.code = ADMIN_NOT_CONFIGURED;
    throw e;
  }
  cachedDb = getFirestore(app);
  return cachedDb;
}

export function isAdminConfigError(e) {
  if (!e) return false;
  if (e.code === ADMIN_NOT_CONFIGURED) return true;
  // Credential problems that only surface on the first Firestore call
  // (malformed private key, wrong project, service account without
  // access) are configuration errors too — answer 503 so the fix steps
  // point at the env vars instead of a generic 500.
  const code = String(e.code || '');
  if (
    code === 'app/invalid-credential' ||
    code.startsWith('auth/') ||
    code === 'permission-denied' ||
    code === 'PERMISSION_DENIED' ||
    code === 'UNAUTHENTICATED'
  ) {
    return true;
  }
  return /private key|PEM|credential|DECODER|invalid_grant/i.test(String(e.message || ''));
}

// ---------------------------------------------------------------------------
// Employees (login accounts). Document id = lowercase email, same as before,
// so existing accounts keep working unchanged. Passwords stay salted scrypt
// hashes; hashes never leave the server (publicEmployee strips them).
// ---------------------------------------------------------------------------

function employeeDocId(email) {
  return String(email || '').trim().toLowerCase();
}

import { normalizePermissions, normalizeRole } from './permissions';

function employeeFromDoc(id, data) {
  const f = data || {};
  return {
    email: f.email || id || '',
    name: f.name || '',
    salt: f.salt || '',
    hash: f.hash || '',
    active: f.active !== false,
    createdAt: f.createdAt || '',
    empRole: normalizeRole(f.empRole),
    phone: f.phone || '',
    permissions: normalizePermissions(f.empRole, f.permissions),
  };
}

export function publicEmployee(emp) {
  if (!emp) return null;
  return { email: emp.email, name: emp.name, active: emp.active, createdAt: emp.createdAt, empRole: emp.empRole, phone: emp.phone, permissions: emp.permissions };
}

export async function getEmployee(email) {
  const id = employeeDocId(email);
  if (!id) return null;
  const snap = await getDb().collection('employees').doc(id).get();
  if (!snap.exists) return null;
  return employeeFromDoc(snap.id, snap.data());
}

export async function createEmployee({ name, email, salt, hash, empRole, phone, permissions }) {
  const cleanEmail = employeeDocId(email);
  const doc = {
    name: String(name || '').trim(),
    email: cleanEmail,
    salt,
    hash,
    active: true,
    createdAt: new Date().toISOString(),
    empRole: normalizeRole(empRole),
    phone: String(phone || '').trim().slice(0, 40),
    permissions: normalizePermissions(empRole, permissions),
  };
  await getDb().collection('employees').doc(cleanEmail).set(doc);
  return publicEmployee(employeeFromDoc(cleanEmail, doc));
}

export async function listEmployees() {
  const snap = await getDb().collection('employees').limit(100).get();
  return snap.docs.map((d) => publicEmployee(employeeFromDoc(d.id, d.data())));
}

export async function setEmployeeActive(email, active) {
  const id = employeeDocId(email);
  const ref = getDb().collection('employees').doc(id);
  await ref.update({ active: !!active });
  const snap = await ref.get();
  return publicEmployee(employeeFromDoc(snap.id, snap.data()));
}

// CEO updates role / phone / permissions / active. Permissions are
// normalized (manager = full preset, unknown keys dropped).
export async function updateEmployeeAccess(email, patch) {
  const id = employeeDocId(email);
  const ref = getDb().collection('employees').doc(id);
  const snap = await ref.get();
  if (!snap.exists) return null;
  const cur = employeeFromDoc(snap.id, snap.data());
  const empRole = patch.empRole !== undefined ? normalizeRole(patch.empRole) : cur.empRole;
  const update = {
    empRole,
    phone: patch.phone !== undefined ? String(patch.phone || '').trim().slice(0, 40) : cur.phone,
    permissions: normalizePermissions(empRole, patch.permissions !== undefined ? patch.permissions : cur.permissions),
  };
  if (patch.active !== undefined) update.active = !!patch.active;
  await ref.update(update);
  const after = await ref.get();
  return publicEmployee(employeeFromDoc(after.id, after.data()));
}

// Delete the login document only. Records the employee created live in the
// `records` collection and stay exactly as they are.
export async function deleteEmployee(email) {
  const id = employeeDocId(email);
  const ref = getDb().collection('employees').doc(id);
  const snap = await ref.get();
  if (!snap.exists) return false;
  await ref.delete();
  return true;
}
