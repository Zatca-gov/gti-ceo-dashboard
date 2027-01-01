import { NextResponse } from 'next/server';
import { getApiSession } from '../../../../lib/dashboard/server-auth';


// Who is signed in, for the browser. The session cookie is httpOnly, so
// client code asks here instead of reading the cookie. A deactivated or
// deleted employee session answers 401 at once. Response shape is
// unchanged: CEO answers { role: 'ceo' } only.
export async function GET() {
  const session = await getApiSession();
  if (!session) return NextResponse.json({ error: 'Not signed in.' }, { status: 401 });
  if (session.role === 'ceo') return NextResponse.json({ role: 'ceo' });
  return NextResponse.json({ role: 'employee', email: session.email, name: session.name, empRole: session.empRole, phone: session.phone, permissions: session.permissions });
}
