import { NextResponse } from 'next/server';
import { cookies } from 'next/headers';
import { verifySessionCookie } from '../../../../lib/dashboard/auth';

// Who is signed in, for the browser. The session cookie is httpOnly, so
// client code asks here instead of reading the cookie.
export async function GET() {
  const store = await cookies();
  const session = verifySessionCookie(store.get('gti_session')?.value);
  if (!session) return NextResponse.json({ error: 'Not signed in.' }, { status: 401 });
  if (session.role === 'ceo') return NextResponse.json({ role: 'ceo' });
  return NextResponse.json({ role: 'employee', email: session.email, name: session.name });
}
