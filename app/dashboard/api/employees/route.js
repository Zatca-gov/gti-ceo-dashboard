import { NextResponse } from 'next/server';
import { cookies } from 'next/headers';
import { verifyCeoCookie, hashPassword } from '../../../../lib/dashboard/auth';
import {
  RULES_NEEDED,
  getEmployee,
  createEmployee,
  listEmployees,
  setEmployeeActive,
} from '../../../../lib/dashboard/firestore-rest';
import { EMPLOYEES_RULES_SNIPPET } from '../../../../lib/dashboard/employee-setup';

// Team & accounts — CEO only. This is where the CEO creates employee
// logins. No account is created anywhere else, and no account is created
// by this code on its own: every write here comes from the CEO's form.
//
// If the Firestore rule for `employees` has not been added yet (Firebase
// console > Firestore > Rules), every call answers 503 with rulesNeeded
// and the exact snippet to paste — the Team page shows it.
const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

async function ceoOnly() {
  const store = await cookies();
  return verifyCeoCookie(store.get('gti_session')?.value);
}

function rulesNeededResponse() {
  return NextResponse.json(
    {
      error:
        'Employee accounts are not set up yet. Add the rule below in Firebase console > Firestore Database > Rules, then try again.',
      rulesNeeded: true,
      rulesSnippet: EMPLOYEES_RULES_SNIPPET,
    },
    { status: 503 },
  );
}

function isRulesError(e) {
  return e && e.code === RULES_NEEDED;
}

export async function GET() {
  if (!(await ceoOnly())) {
    return NextResponse.json({ error: 'CEO only.' }, { status: 403 });
  }
  try {
    const employees = await listEmployees();
    return NextResponse.json({ employees });
  } catch (e) {
    if (isRulesError(e)) return rulesNeededResponse();
    return NextResponse.json({ error: 'Could not load employee accounts. Try again.' }, { status: 500 });
  }
}

export async function POST(req) {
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
    const employee = await createEmployee({ name, email, salt, hash });
    return NextResponse.json({ employee }, { status: 201 });
  } catch (e) {
    if (isRulesError(e)) return rulesNeededResponse();
    return NextResponse.json({ error: 'Could not create the login. Try again.' }, { status: 500 });
  }
}

export async function PATCH(req) {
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
  const active = (body && body.active) === true;
  if (!EMAIL_RE.test(email)) {
    return NextResponse.json({ error: 'Enter a valid email address.' }, { status: 400 });
  }
  try {
    const employee = await setEmployeeActive(email, active);
    return NextResponse.json({ employee });
  } catch (e) {
    if (isRulesError(e)) return rulesNeededResponse();
    return NextResponse.json({ error: 'Could not update the login. Try again.' }, { status: 500 });
  }
}
