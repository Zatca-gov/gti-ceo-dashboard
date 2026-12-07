import Link from 'next/link';
import { Suspense } from 'react';
import { headers, cookies } from 'next/headers';
import './dashboard.css';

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

// CEO sidebar — the full manager structure, page by page, in GTI's own
// words. Every entry is a real GTI page with real GTI data (or a real
// empty state where GTI keeps no such data, e.g. Quotes / Invoices /
// Payments). Nothing here links to Inspectify, and nothing in the
// employee sidebar links here.
const CEO_GROUPS = [
  {
    label: 'FAVOURITES',
    links: [
      { href: '/dashboard/new', label: 'Generate certificate' },
      { href: '/dashboard/ceo', label: 'CEO Dashboard' },
      { href: '/dashboard/search', label: 'Ask the portal' },
    ],
  },
  {
    label: 'ORDERS & JOBS',
    links: [
      { href: '/dashboard/ceo/orders', label: 'Orders & Jobs' },
      { href: '/dashboard/inspections', label: 'Inspections' },
      { href: '/dashboard/cards', label: 'Cards' },
    ],
  },
  {
    label: 'CERTIFICATES',
    links: [
      { href: '/dashboard/ceo/certificates', label: 'Certificates' },
      { href: '/dashboard/cards', label: 'Issue cards' },
      { href: '/dashboard/certificates', label: 'Certificate review' },
      { href: '/dashboard/ceo/stickers', label: 'Sticker stock' },
      { href: '/dashboard/welder-cards', label: 'Welder cards' },
      { href: '/dashboard/expired', label: 'Expired inspections' },
      { href: '/dashboard/import', label: 'Import Cards data' },
    ],
  },
  {
    label: 'CLIENTS',
    links: [
      { href: '/dashboard/ceo/clients', label: 'Clients' },
      { href: '/dashboard/companies', label: 'Companies' },
      { href: '/dashboard/inspectors', label: 'Inspectors' },
    ],
  },
  {
    label: 'QUOTES',
    links: [
      { href: '/dashboard/ceo/quotes', label: 'Quotes' },
    ],
  },
  {
    label: 'INVOICES',
    links: [
      { href: '/dashboard/ceo/invoices', label: 'Invoices' },
    ],
  },
  {
    label: 'PAYMENTS',
    links: [
      { href: '/dashboard/ceo/payments', label: 'Payments' },
    ],
  },
  {
    label: 'TEAM',
    links: [
      { href: '/dashboard/ceo/team', label: 'Team & accounts' },
      { href: '/dashboard/todos', label: 'Todo List' },
    ],
  },
  {
    label: 'REGISTERS',
    links: [
      { href: '/dashboard/ceo/registers', label: 'Registers' },
    ],
  },
  {
    label: 'REPORTS',
    links: [
      { href: '/dashboard/ceo/reports', label: 'Reports' },
      { href: '/dashboard/ceo#by-employee', label: 'By employee' },
    ],
  },
  {
    label: 'TOOLS',
    links: [
      { href: '/dashboard/ceo/tools', label: 'Tools' },
    ],
  },
  {
    label: 'SETTINGS',
    links: [
      { href: '/dashboard/ceo/settings', label: 'Settings' },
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
      { href: '/dashboard', label: 'Employee view' },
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
          <aside className="ceo-sidebar">
            <div className="ceo-brand">
              <img src="/card-logos/gti-shield-white.png" alt="GTI shield" />
            </div>
            <nav>
              {CEO_GROUPS.map((g, i) => (
                <div key={i} className="ceo-nav-group">
                  {g.label && <div className="ceo-nav-group-label">{g.label}</div>}
                  {g.links.map((n) => {
                    const active = n.href === '/dashboard/ceo'
                      ? pathname === '/dashboard/ceo'
                      : pathname === n.href || pathname.startsWith(n.href + '/');
                    return (
                      <Link key={n.href + n.label} href={n.href} className={'ceo-nav-link' + (active ? ' active' : '')}>{n.label}</Link>
                    );
                  })}
                </div>
              ))}
            </nav>
            <div className="ceo-sidebar-foot">
              <div>+966 50 962 4697</div>
              <div>info@gulftechnicalinspection.com</div>
              <div>Dammam · Riyadh · Jeddah · Jubail</div>
              {signedIn && <div style={{ marginTop: 10 }}><a href="/dashboard/api/logout" style={{ color: '#7fd6bd', fontWeight: 700 }}>Sign out</a></div>}
            </div>
          </aside>
          <main className="ceo-main">{children}</main>
        </div>
      </div>
    );
  }
  return (
        <div className="shell">
          <aside className="sidebar">
            <div className="brand">
              <img src="/card-logos/gti-shield-white.png" alt="GTI shield" className="brand-logo brand-logo-shield" />
            </div>
            <nav>
              {GROUPS.map((g, i) => (
                <div key={i} className="nav-group">
                  {g.label && <div className="nav-group-label">{g.label}</div>}
                  {g.links.map((n) => (
                    <Link key={n.href} href={n.href} className={'nav-link' + (n.href === '/dashboard/todos' ? ' nav-todo' : '')}>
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
