import Link from 'next/link';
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

const GROUPS = [
  {
    label: null,
    links: [
      { href: '/dashboard', label: 'Dashboard' },
    ],
  },
  {
    label: 'MANAGE',
    links: [
      { href: '/dashboard/cards', label: 'Cards' },
      { href: '/dashboard/inspectors', label: 'Inspectors' },
      { href: '/dashboard/companies', label: 'Company' },
      { href: '/dashboard/certificates', label: 'Certificates' },
      { href: '/dashboard/todos', label: 'Todo List' },
      { href: '/dashboard/inspections', label: 'Inspections' },
      { href: '/dashboard/welder-cards', label: 'WelderCard' },
    ],
  },
  {
    label: 'CITIES',
    links: [
      { href: '/dashboard/cities/jeddah', label: 'Jeddah' },
      { href: '/dashboard/cities/riyadh', label: 'Riyadh' },
      { href: '/dashboard/cities/neom', label: 'Neom' },
      { href: '/dashboard/cities/jizan', label: 'Jizan' },
      { href: '/dashboard/cities/dammam', label: 'Dammam' },
      { href: '/dashboard/cities/redsea', label: 'RedSea' },
    ],
  },
  {
    label: null,
    links: [
      { href: '/dashboard/expired', label: 'Expired Inspections' },
      { href: '/dashboard/search', label: 'Search' },
      { href: '/dashboard/new', label: 'New Entry' },
      { href: '/dashboard/welder/new', label: 'New Welder Entry' },
    ],
  },
];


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
  const isCeo = pathname.startsWith('/dashboard/ceo');
  const bare = pathname === '/dashboard/login';
  const cookieStore = await cookies();
  const signedIn = Boolean(cookieStore.get('gti_session')?.value);
  if (bare) {
    return <>{children}</>;
  }
  if (isCeo) {
    return (
      <div className="ceo-scope">
        <div className="ceo-shell">
          <CeoSidebar pathname={pathname} signedIn={signedIn} />
          <main className="ceo-main"><CeoTopbar />{children}</main>
        </div>
      </div>
    );
  }
  return (
        <div className="shell">
          <aside className="sidebar">
            <div className="brand">
              <img src="/card-logos/gti-shield.png" alt="GTI shield" className="brand-logo brand-logo-shield" />
            </div>
            <nav>
              {GROUPS.map((g, i) => (
                <div key={i} className="nav-group">
                  {g.label && <div className="nav-group-label">{g.label}</div>}
                  {g.links.map((n) => (
                    <Link key={n.href} href={n.href} className={'nav-link' + (n.href === '/dashboard/todos' ? ' nav-todo' : '') + (pathname === n.href || (n.href !== '/dashboard' && pathname.startsWith(n.href + '/')) ? ' active' : '')}>
                      {n.href === '/dashboard/todos' && <span className="nav-todo-check">✓</span>}
                      {n.label}
                    </Link>
                  ))}
                </div>
              ))}
            </nav>
            <div className="sidebar-foot">
              <div>+966 50 962 4697</div>
              <div>info@gulftechnicalinspection.com</div>
              <div>Dammam · Riyadh · Jeddah · Jubail</div>
              {signedIn && <div style={{ marginTop: 10 }}><a href="/dashboard/api/logout" style={{ color: '#d9c48f', fontWeight: 700 }}>Sign out</a></div>}
            </div>
          </aside>
          <main className="main">{children}</main>
        </div>
  );
}
