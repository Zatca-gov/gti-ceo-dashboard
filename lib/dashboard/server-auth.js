// Server-only session checks for API routes (Node runtime).
//
// verifySessionCookie (auth.js) proves the token is genuine and unexpired.
// This layer adds revocation: an employee whose login was deactivated or
// deleted loses API access at once (short 60s cache so normal dashboard
// use stays fast), instead of keeping a valid cookie for up to 7 days.
import { cookies } from 'next/headers';
import { CEO_COOKIE, verifySessionCookie } from './auth';
import { getEmployee, isAdminConfigError } from './server-db';

const activeCache = new Map(); // email -> { active, empRole, phone, permissions, at }
const ACTIVE_CACHE_MS = 60 * 1000;

async function employeeProfile(email) {
  const hit = activeCache.get(email);
  if (hit && Date.now() - hit.at < ACTIVE_CACHE_MS) return hit;
  let profile = { active: false, empRole: 'employee', phone: '', permissions: null };
  try {
    const emp = await getEmployee(email);
    if (emp) profile = { active: !!emp.active, empRole: emp.empRole, phone: emp.phone, permissions: emp.permissions };
  } catch (e) {
    if (!isAdminConfigError(e)) throw e;
  }
  profile.at = Date.now();
  activeCache.set(email, profile);
  return profile;
}

// Drop the cached active flag (call after activate/deactivate/delete so the
// change applies immediately on this instance).
export function forgetEmployeeActive(email) {
  activeCache.delete(String(email || '').trim().toLowerCase());
}

// The signed-in session for an API route, or null. CEO sessions are valid
// on signature+expiry; employee sessions must also still be active.
export async function getApiSession() {
  const store = await cookies();
  const session = verifySessionCookie(store.get(CEO_COOKIE)?.value);
  if (!session) return null;
  if (session.role === 'employee') {
    const profile = await employeeProfile(session.email);
    if (!profile.active) return null;
    return { ...session, empRole: profile.empRole, phone: profile.phone, permissions: profile.permissions };
  }
  return session;
}

// CSRF defence for state-changing API calls: the request must come from
// this site. Browsers always send Origin on POST/PATCH/DELETE fetches;
// a missing or foreign Origin is refused. SameSite=Lax cookie stays as
// the second layer. Returns true when the origin is acceptable.
export function sameOrigin(req) {
  const origin = req.headers.get('origin');
  if (!origin) return false;
  try {
    const originHost = new URL(origin).host;
    const host = req.headers.get('host') || new URL(req.url).host;
    return originHost === host;
  } catch {
    return false;
  }
}
