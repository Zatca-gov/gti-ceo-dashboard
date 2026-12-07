import { NextResponse } from 'next/server';

export async function GET(req) {
  const res = NextResponse.redirect(new URL('/dashboard/login', req.url));
  res.cookies.set('gti_session', '', { httpOnly: true, path: '/dashboard', maxAge: 0 });
  return res;
}
