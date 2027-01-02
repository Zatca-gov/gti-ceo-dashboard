import { Suspense } from 'react';
import { headers, cookies } from 'next/headers';
import './dashboard.css';
import CeoSidebar from '../../components/dashboard/CeoSidebar';
import CeoTopbar from '../../components/dashboard/CeoTopbar';
import MobileBottomNav from '../../components/dashboard/MobileBottomNav';
import { PwaRegister } from '../../components/dashboard/PwaClient';
import { redirect } from 'next/navigation';
import { getApiSession } from '../../lib/dashboard/server-auth';
import { canAccessPath } from '../../lib/dashboard/permissions';

// Dashboard pages are signed-in and read live Firestore data, so this
// segment opts out of static-shell / instant-navigation validation.
// The session/cookie read lives behind a <Suspense> boundary (see
// DashboardShell below), per the Next 16 auth-with-cache-components guide.
export const instant = false;

export const metadata = {
  title: 'GTI Dashboard — Gulf Technical Inspection',
  description: 'Enter data once, get a Card and a Certificate.',
  manifest: '/manifest.webmanifest',
  applicationName: 'GTI Dashboard',
  appleWebApp: { capable: true, title: 'GTI', statusBarStyle: 'default' },
  icons: { apple: '/icons/apple-touch-icon.png' },
};
export const viewport = {
  width: 'device-width', initialScale: 1, viewportFit: 'cover',
  themeColor: '#E6EBF2',
};

export default function DashboardLayout({ children }) {
  return (
    <div className="dash-scope">
      <Suspense
        fallback={
          <div className="shell">
            <main className="main">{children}</main>
          </div>
        }
      >
        <DashboardShell>{children}</DashboardShell>
      </Suspense>
    </div>
  );
}

async function DashboardShell({ children }) {
  const headersList = await headers();
  const pathname = headersList.get('x-pathname') || '';
  const bare = pathname === '/dashboard/login';
  const cookieStore = await cookies();
  const signedIn = Boolean(cookieStore.get('gti_session')?.value);
  if (bare) {
    return <><PwaRegister />{children}</>;
  }
  // Direct-URL permission guard: an employee opening a page the CEO did
  // not grant goes back to their own dashboard (APIs also return 403).
  let session = null;
  if (signedIn && pathname.startsWith('/dashboard') && !pathname.startsWith('/dashboard/api')) {
    session = await getApiSession().catch(() => null);
    if (session && session.role === 'employee' && !canAccessPath(session, pathname)) {
      redirect('/dashboard?denied=1');
    }
  }
  // One IES-style shell for the whole GTI dashboard (CEO + employee
  // pages, generate picker and every form): dark sidebar with
  // Favourites/sections, teal top bar, GTI name and data inside.
  return (
    <div className="ceo-scope">
      <div className="ceo-shell">
        <CeoSidebar pathname={pathname} signedIn={signedIn} initialSession={session} />
        <main className="ceo-main"><CeoTopbar initialSession={session} />{children}</main>
        <MobileBottomNav initialSession={session} />
        <PwaRegister />
      </div>
    </div>
  );
}
