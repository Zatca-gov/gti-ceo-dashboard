import { NextResponse } from 'next/server';
import {
  CEO_COOKIE,
  SESSION_DAYS,
  ceoCredentialsConfigured,
  checkCeoCredentials,
  dummyVerifyPassword,
  signSessionToken,
  verifyPassword,
} from '../../../../lib/dashboard/auth';
import { getEmployee, isAdminConfigError } from '../../../../lib/dashboard/server-db';
import { clientIp, rateLimit } from '../../../../lib/dashboard/rate-limit';
import { sameOrigin } from '../../../../lib/dashboard/server-auth';


const COOKIE_OPTS = {
  httpOnly: true,
  secure: process.env.NODE_ENV === 'production',
  sameSite: 'lax',
  path: '/dashboard',
  maxAge: 60 * 60 * 24 * SESSION_DAYS,
};

const WRONG = { error: 'Wrong email or password. Try again.' };

export async function POST(req) {
  if (!sameOrigin(req)) return NextResponse.json({ error: 'Bad origin.' }, { status: 403 });
  try {
    const { email, password } = await req.json();
    if (!ceoCredentialsConfigured()) {
      return NextResponse.json({ error: 'Dashboard login is not configured yet.' }, { status: 503 });
    }
    // Slow password guessing: per IP + email, and per IP overall.
    const ip = clientIp(req);
    const emailKey = typeof email === 'string' ? email.trim().toLowerCase() : '';
    if (
      !rateLimit('login:' + ip + ':' + emailKey, 10, 15 * 60 * 1000) ||
      !rateLimit('login-ip:' + ip, 30, 15 * 60 * 1000)
    ) {
      return NextResponse.json(
        { error: 'Too many sign-in attempts. Please wait a few minutes and try again.' },
        { status: 429 },
      );
    }
    // 1. CEO login: the env-var email + password (constant-time compare).
    if (checkCeoCredentials(email, password)) {
      const token = signSessionToken({ role: 'ceo', email: emailKey });
      const res = NextResponse.json({ ok: true, role: 'ceo' });
      res.cookies.set(CEO_COOKIE, token, COOKIE_OPTS);
      return res;
    }
    // 2. Employee login: password checked against the salted scrypt hash
    // in Firestore via the Admin SDK — the browser never sees the hash.
    // Unknown email, deactivated login and wrong password all answer the
    // same way and take the same time, so nobody can probe which
    // employee emails exist.
    if (typeof email !== 'string' || typeof password !== 'string') {
      dummyVerifyPassword(password);
      return NextResponse.json(WRONG, { status: 401 });
    }
    try {
      const emp = await getEmployee(emailKey);
      if (!emp || !emp.active) {
        dummyVerifyPassword(password);
        return NextResponse.json(WRONG, { status: 401 });
      }
      if (!verifyPassword(password, emp.salt, emp.hash)) {
        return NextResponse.json(WRONG, { status: 401 });
      }
      const token = signSessionToken({ role: 'employee', email: emp.email, name: emp.name });
      const res = NextResponse.json({ ok: true, role: 'employee' });
      res.cookies.set(CEO_COOKIE, token, COOKIE_OPTS);
      return res;
    } catch (e) {
      if (isAdminConfigError(e)) {
        return NextResponse.json(
          { error: 'Employee logins are not set up yet. The server database access must be configured first.' },
          { status: 503 },
        );
      }
      dummyVerifyPassword(password);
      return NextResponse.json(WRONG, { status: 401 });
    }
  } catch {
    return NextResponse.json({ error: 'Something went wrong. Try again.' }, { status: 500 });
  }
}
