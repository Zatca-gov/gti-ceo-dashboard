import { Suspense } from 'react';
import { headers, cookies } from 'next/headers';
import './dashboard.css';
import CeoSidebar from '../../components/dashboard/CeoSidebar';
import CeoTopbar from '../../components/dashboard/CeoTopbar';

// Dashboard pages are signed-in and read live Firestore data, so this
// segment opts out of static-shell / instant-navigation validation.
// The session/cookie read lives behind a <Suspense> boundary (see
// DashboardShell below), per the Next 16 auth-with-cache-components guide.
export const instant = false;

export const metadata = { title: 'GTI Dashboard — Gulf Technical Inspection', description: 'Enter data once, get a Card and a Certificate.' };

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
    return <>{children}</>;
  }
  // One IES-style shell for the whole GTI dashboard (CEO + employee
  // pages, generate picker and every form): dark sidebar with
  // Favourites/sections, teal top bar, GTI name and data inside.
  return (
    <div className="ceo-scope">
      <div className="ceo-shell">
        <CeoSidebar pathname={pathname} signedIn={signedIn} />
        <main className="ceo-main"><CeoTopbar />{children}</main>
      </div>
    </div>
  );
}
