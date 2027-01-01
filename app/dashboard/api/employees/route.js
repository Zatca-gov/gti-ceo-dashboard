import { NextResponse } from 'next/server';
import { hashPassword } from '../../../../lib/dashboard/auth';
import {
  createEmployee,
  getEmployee,
  isAdminConfigError,
  listEmployees,
  updateEmployeeAccess,
} from '../../../../lib/dashboard/server-db';
import { forgetEmployeeActive, getApiSession, sameOrigin } from '../../../../lib/dashboard/server-auth';


// Team & accounts — CEO only, exactly as before. This is where the CEO
// creates employee logins. No account is created anywhere else, and no
// account is created by this code on its own: every write here comes from
// the CEO's form. Data access is server-side via the Firebase Admin SDK;
// the browser never touches Firestore and never sees password hashes.
const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

async function ceoOnly() {
  const session = await getApiSession();
  return !!session && session.role === 'ceo';
}

function notConfigured() {
  return NextResponse.json(
    {
      error:
        'Employee accounts are not set up yet. The server database access must be configured first.',
    },
    { status: 503 },
  );
}

export async function GET() {
  if (!(await ceoOnly())) {
    return NextResponse.json({ error: 'CEO only.' }, { status: 403 });
  }
  try {
    const employees = await listEmployees();
    return NextResponse.json({ employees });
  } catch (e) {
    if (isAdminConfigError(e)) return notConfigured();
    return NextResponse.json({ error: 'Could not load employee accounts. Try again.' }, { status: 500 });
  }
}

export async function POST(req) {
  if (!sameOrigin(req)) return NextResponse.json({ error: 'Bad origin.' }, { status: 403 });
  if (!(await ceoOnly())) {
    return NextResponse.json({ error: 'CEO only.' }, { status: 403 });
  }
  let body = null;
  try {
    body = await req.json();
  } catch {
    return NextResponse.json({ error: 'Send name, email and password.' }, { status: 400 });
  }
  const name = String((body && body.name) || '').trim();
  const email = String((body && body.email) || '').trim().toLowerCase();
  const password = String((body && body.password) || '');
  const empRole = body && body.empRole === 'manager' ? 'manager' : 'employee';
  const phone = String((body && body.phone) || '').trim().slice(0, 40);
  const permissions = body && body.permissions && typeof body.permissions === 'object' ? body.permissions : undefined;
  if (name.length < 2 || name.length > 80) {
    return NextResponse.json({ error: 'Enter the employee’s full name.' }, { status: 400 });
  }
  if (!EMAIL_RE.test(email)) {
    return NextResponse.json({ error: 'Enter a valid email address.' }, { status: 400 });
  }
  if (password.length < 8) {
    return NextResponse.json({ error: 'Password must be at least 8 characters. Use 12 or more.' }, { status: 400 });
  }
  try {
    const existing = await getEmployee(email);
    if (existing) {
      return NextResponse.json(
        { error: 'An employee login with this email already exists.' },
        { status: 409 },
      );
    }
    const { salt, hash } = hashPassword(password);
    const employee = await createEmployee({ name, email, salt, hash, empRole, phone, permissions });
    forgetEmployeeActive(email);
    return NextResponse.json({ employee }, { status: 201 });
  } catch (e) {
    if (isAdminConfigError(e)) return notConfigured();
    return NextResponse.json({ error: 'Could not create the login. Try again.' }, { status: 500 });
  }
}

export async function PATCH(req) {
  if (!sameOrigin(req)) return NextResponse.json({ error: 'Bad origin.' }, { status: 403 });
  if (!(await ceoOnly())) {
    return NextResponse.json({ error: 'CEO only.' }, { status: 403 });
  }
  let body = null;
  try {
    body = await req.json();
  } catch {
    return NextResponse.json({ error: 'Send email and active.' }, { status: 400 });
  }
  const email = String((body && body.email) || '').trim().toLowerCase();
  const patch = {};
  if (body && 'active' in body) patch.active = body.active === true;
  if (body && 'empRole' in body) patch.empRole = body.empRole === 'manager' ? 'manager' : 'employee';
  if (body && 'phone' in body) patch.phone = String(body.phone || '').trim().slice(0, 40);
  if (body && body.permissions && typeof body.permissions === 'object') patch.permissions = body.permissions;
  if (!EMAIL_RE.test(email)) {
    return NextResponse.json({ error: 'Enter a valid email address.' }, { status: 400 });
  }
  try {
    const employee = await updateEmployeeAccess(email, patch);
    if (!employee) return NextResponse.json({ error: 'Employee not found.' }, { status: 404 });
    forgetEmployeeActive(email);
    return NextResponse.json({ employee });
  } catch (e) {
    if (isAdminConfigError(e)) return notConfigured();
    return NextResponse.json({ error: 'Could not update the login. Try again.' }, { status: 500 });
  }
}
