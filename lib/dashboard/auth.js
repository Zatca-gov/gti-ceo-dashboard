// Server-only auth helpers for the GTI dashboard (Node runtime — API routes
// only, never imported by client components).
//
// Two logins exist:
// - CEO: the env-var login (DASHBOARD_EMAIL / DASHBOARD_PASSWORD).
// - Employee: a login the CEO creates in Team & accounts, stored in the
//   Firestore `employees` collection as a salted scrypt hash.
//
// Session cookie (same name and 7-day life as before, so nobody's routine
// changes): `v3.<base64url(payload)>.<hmac>` for BOTH roles. Payload:
// { role, email, name, iat, exp, jti }. The HMAC key is SESSION_SECRET when
// set, falling back to DASHBOARD_PASSWORD so the site keeps working before
// the new env var is added — set SESSION_SECRET in Vercel to separate the
// signing key from the CEO password. Tokens now carry their own expiry and
// a random id; the old deterministic CEO token and v2 employee tokens are
// no longer accepted, so everyone signs in once more after this deploy.
import { createHmac, randomBytes, scryptSync, timingSafeEqual } from 'crypto';

export const CEO_COOKIE = 'gti_session';
export const SESSION_DAYS = 7;

function ceoEmail() {
  return (process.env.DASHBOARD_EMAIL || '').trim().toLowerCase();
}

function sessionSecret() {
  return process.env.SESSION_SECRET || process.env.DASHBOARD_PASSWORD || '';
}

export function ceoCredentialsConfigured() {
  return !!(ceoEmail() && process.env.DASHBOARD_PASSWORD);
}

// Constant-time string comparison that does not leak length through an
// early return on the secret side (both sides are hashed first).
export function safeEqual(a, b) {
  const ha = createHmac('sha256', 'gti-compare').update(String(a == null ? '' : a)).digest();
  const hb = createHmac('sha256', 'gti-compare').update(String(b == null ? '' : b)).digest();
  return timingSafeEqual(ha, hb);
}

export function checkCeoCredentials(email, password) {
  const wantEmail = ceoEmail();
  const wantPass = process.env.DASHBOARD_PASSWORD || '';
  if (!wantEmail || !wantPass) return false;
  if (typeof email !== 'string' || typeof password !== 'string') return false;
  const emailOk = safeEqual(email.trim().toLowerCase(), wantEmail);
  const passOk = safeEqual(password, wantPass);
  return emailOk && passOk;
}

export function signSessionToken({ role, email, name }) {
  const secret = sessionSecret();
  if (!secret) return null;
  const now = Date.now();
  const payload = {
    role,
    email: String(email || '').trim().toLowerCase(),
    // CEO dashboard behaviour is unchanged: the CEO session carries no
    // display name (the session API answers { role: 'ceo' } only).
    name: role === 'ceo' ? '' : String(name || '').trim(),
    iat: now,
    exp: now + SESSION_DAYS * 24 * 60 * 60 * 1000,
    jti: randomBytes(16).toString('hex'),
  };
  const body = Buffer.from(JSON.stringify(payload)).toString('base64url');
  const sig = createHmac('sha256', secret).update('v3.' + body).digest('hex');
  return `v3.${body}.${sig}`;
}

// Returns { role: 'ceo'|'employee', email, name } | null. Signature and
// expiry only — callers that need revocation (employee deactivated/deleted)
// must also check the account is still active (see server-auth.js).
export function verifySessionCookie(value) {
  if (!value || typeof value !== 'string' || !value.startsWith('v3.')) return null;
  const parts = value.split('.');
  if (parts.length !== 3) return null;
  const [, body, sig] = parts;
  const secret = sessionSecret();
  if (!secret) return null;
  const expected = createHmac('sha256', secret).update('v3.' + body).digest('hex');
  if (!safeEqual(sig, expected)) return null;
  let payload = null;
  try {
    payload = JSON.parse(Buffer.from(body, 'base64url').toString('utf8'));
  } catch {
    return null;
  }
  if (!payload || (payload.role !== 'ceo' && payload.role !== 'employee')) return null;
  if (!payload.email) return null;
  if (payload.role === 'employee' && !payload.name) return null;
  if (typeof payload.exp !== 'number' || payload.exp < Date.now()) return null;
  if (payload.role === 'ceo' && String(payload.email).toLowerCase() !== ceoEmail()) return null;
  return {
    role: payload.role,
    email: String(payload.email).toLowerCase(),
    name: String(payload.name || ''),
  };
}

// Employee logins are managed by the CEO only — the existing rule in
// this dashboard (Team & accounts). The employees API checks
// session.role === 'ceo'; employees can never create accounts.

export function hashPassword(password) {
  const salt = randomBytes(16);
  const hash = scryptSync(password, salt, 64, { N: 16384, r: 8, p: 1 });
  return { salt: salt.toString('hex'), hash: hash.toString('hex') };
}

export function verifyPassword(password, saltHex, hashHex) {
  try {
    const salt = Buffer.from(saltHex, 'hex');
    const expected = Buffer.from(hashHex, 'hex');
    const got = scryptSync(password, salt, 64, { N: 16384, r: 8, p: 1 });
    return got.length === expected.length && timingSafeEqual(got, expected);
  } catch {
    return false;
  }
}

// A fixed dummy hash so login attempts for unknown/deactivated emails take
// the same time as a wrong-password attempt (no account enumeration by
// timing). Not a real credential.
const DUMMY_SALT = '0'.repeat(32);
const DUMMY_HASH = scryptSync('not-a-real-password', Buffer.from(DUMMY_SALT, 'hex'), 64, {
  N: 16384,
  r: 8,
  p: 1,
}).toString('hex');

export function dummyVerifyPassword(password) {
  verifyPassword(String(password || ''), DUMMY_SALT, DUMMY_HASH);
}
