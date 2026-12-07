import { NextResponse } from 'next/server';
import { createHmac } from 'crypto';
import { signEmployeeToken, verifyPassword } from '../../../../lib/dashboard/auth';
import { RULES_NEEDED, getEmployee } from '../../../../lib/dashboard/firestore-rest';

const COOKIE_OPTS = {
  httpOnly: true,
  secure: process.env.NODE_ENV === 'production',
  sameSite: 'lax',
  path: '/dashboard',
  maxAge: 60 * 60 * 24 * 7,
};

export async function POST(req) {
  try {
    const { email, password } = await req.json();
    const wantEmail = (process.env.DASHBOARD_EMAIL || '').trim().toLowerCase();
    const wantPass = process.env.DASHBOARD_PASSWORD || '';
    if (!wantEmail || !wantPass) {
      return NextResponse.json({ error: 'Dashboard login is not configured yet.' }, { status: 503 });
    }
    // 1. CEO login (unchanged): the env-var email + password.
    const ceoOk =
      typeof email === 'string' &&
      typeof password === 'string' &&
      email.trim().toLowerCase() === wantEmail &&
      password === wantPass;
    if (ceoOk) {
      const token = createHmac('sha256', wantPass).update(wantEmail).digest('hex');
      const res = NextResponse.json({ ok: true, role: 'ceo' });
      res.cookies.set('gti_session', token, COOKIE_OPTS);
      return res;
    }
    // 2. Employee login: the CEO creates these in Team & accounts. The
    // password is checked against the salted scrypt hash in Firestore —
    // the browser never sees the hash. A wrong email and a wrong password
    // answer the same way, so nobody can probe which emails exist.
    if (typeof email !== 'string' || typeof password !== 'string') {
      return NextResponse.json({ error: 'Wrong email or password. Try again.' }, { status: 401 });
    }
    try {
      const emp = await getEmployee(email.trim().toLowerCase());
      if (!emp || !emp.active) {
        if (emp && !emp.active) {
          return NextResponse.json(
            { error: 'This employee login is deactivated. Ask the CEO to reactivate it.' },
            { status: 403 },
          );
        }
        return NextResponse.json({ error: 'Wrong email or password. Try again.' }, { status: 401 });
      }
      if (!verifyPassword(password, emp.salt, emp.hash)) {
        return NextResponse.json({ error: 'Wrong email or password. Try again.' }, { status: 401 });
      }
      const token = signEmployeeToken({ email: emp.email, name: emp.name });
      const res = NextResponse.json({ ok: true, role: 'employee' });
      res.cookies.set('gti_session', token, COOKIE_OPTS);
      return res;
    } catch (e) {
      if (e && e.code === RULES_NEEDED) {
        return NextResponse.json(
          {
            error:
              'Employee logins are not set up yet. The CEO must add the Firestore rule for employee accounts first (Team & accounts in the CEO dashboard).',
          },
          { status: 503 },
        );
      }
      return NextResponse.json({ error: 'Wrong email or password. Try again.' }, { status: 401 });
    }
  } catch {
    return NextResponse.json({ error: 'Something went wrong. Try again.' }, { status: 500 });
  }
}
