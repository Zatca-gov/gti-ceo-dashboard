'use client';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useEffect, useMemo, useState } from 'react';
import { loadRecords, loadStickerStock } from '../../lib/dashboard/store';
import { loadBilling } from '../../lib/dashboard/billing';
import { recordTypeOf, recordStatusOf, dataQuality, deriveClients } from '../../lib/dashboard/search';
import { getSession } from '../../lib/dashboard/session';
import { canAccessHref, hasPermission } from '../../lib/dashboard/permissions';

// GTI CEO sidebar — style copied from Sameer's screenshot (dark, coloured
// icon chips, counts, chevrons).
//
// Counts are REAL and fetched: records (Certificates / Registers),
// distinct clients, billing lists (Orders / Quotes / Invoices /
// Payments), employee logins (Team), sticker stock available, and
// data-quality flagged records (Tools). A count shows only when its
// source actually loaded — while loading, or when a source is not
// available to this account (billing/employees/stickers are CEO-only,
// so an employee simply sees no number there), nothing is shown.
// The section header number is the sub-page count (items.length),
// like IES; sub-items show real record counts where a countKey exists.
//
// Sub-items are distinct views, mostly via query filters. Params used
// (target pages read them; certificates/registers/tools are implemented
// in this change, billing/orders/clients pages read the same contract):
//   orders?status=New|In progress|Completed|Cancelled
//   quotes?status=Draft|Sent|Accepted|Rejected
//   invoices?status=Draft|Sent|Paid|Overdue|Cancelled
//   payments?status=Received|Pending|Failed
//   certificates?type=equipment|operator|welder, ?status=valid|expired
//   registers?city=<City>, registers#all|#cities|#stickers
//   tools#letterhead|#checks|#missing-sticker|#duplicates
//   clients#companies|#inspectors, clients?q=<name> (topbar/search)
//   billing pages also accept ?q=<text> (topbar/search result clicks)
const ICONS = {
  file: 'M7 3h7l4 4v14H7zM14 3v4h4M10 12h5M10 16h5',
  grid: 'M4 4h7v7H4zM13 4h7v7h-7zM4 13h7v7H4zM13 13h7v7h-7z',
  chat: 'M4 5h16v11H9l-5 4zM8 9h8M8 12h5',
  clipboard: 'M8 4h8M9 2h6v4H9zM6 4H5v18h14V4h-1M9 11l2 2 4-4',
  award: 'M12 3a6 6 0 1 0 0 12 6 6 0 0 0 0-12zM9 14l-2 7 5-3 5 3-2-7',
  users: 'M9 11a4 4 0 1 0 0-8 4 4 0 0 0 0 8zM3 21c0-3 3-5 6-5s6 2 6 5M16 4a4 4 0 0 1 0 7M21 21c0-3-2-4.5-4-5',
  doc: 'M7 3h7l4 4v14H7zM14 3v4h4M10 13h5M10 17h5',
  receipt: 'M6 3h12v18l-2-1.5L14 21l-2-1.5L10 21l-2-1.5L6 21zM9 8h6M9 12h6',
  card: 'M3 6h18v12H3zM3 10h18M7 15h4',
  book: 'M5 3h13v18H5zM5 3v18M9 7h6M9 11h6',
  chart: 'M4 20V10M10 20V4M16 20v-8M22 20H2',
  wrench: 'M14 7a4 4 0 0 1 5-4l-3 3 1 3 3 1a4 4 0 0 1-5 4L7 22l-3-3 8-8a4 4 0 0 1 2-4z',
  gear: 'M12 9a3 3 0 1 0 0 6 3 3 0 0 0 0-6zM12 3v3M12 18v3M3 12h3M18 12h3M5.5 5.5l2 2M16.5 16.5l2 2M18.5 5.5l-2 2M7.5 16.5l-2 2',
};
function Icon({ name }) {
  return (
    <svg viewBox="0 0 24 24" width="17" height="17" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <path d={ICONS[name]} />
    </svg>
  );
}

const FAVOURITES = [
  { href: '/dashboard/ceo/generate', label: 'Generate certificate', icon: 'file' },
  { href: '/dashboard/ceo', label: 'Dashboard', icon: 'grid' },
  { href: '/dashboard/ceo#ask', label: 'Ask the portal', icon: 'chat' },
];

// items: [label, href, countKey?] — countKey looks up the fetched counts.
const SECTIONS = [
  { label: 'Orders & Jobs', icon: 'clipboard', color: '#2563eb', href: '/dashboard/ceo/orders', items: [
    ['All orders & jobs', '/dashboard/ceo/orders', 'orders'],
    ['New orders', '/dashboard/ceo/orders?status=New', 'orders:New'],
    ['In progress', '/dashboard/ceo/orders?status=In%20progress', 'orders:In progress'],
    ['Completed', '/dashboard/ceo/orders?status=Completed', 'orders:Completed'],
    ['Cancelled', '/dashboard/ceo/orders?status=Cancelled', 'orders:Cancelled'],
    ['Inspections', '/dashboard/inspections'],
    ['Todo List', '/dashboard/todos'],
  ] },
  { label: 'Certificates', icon: 'award', color: '#0e8a6d', href: '/dashboard/ceo/certificates', items: [
    ['Field inspection reports', '/dashboard/ceo/field-reports'],
    ['Generate certificate', '/dashboard/ceo/generate'],
    ['Issue cards', '/dashboard/cards', 'records'],
    ['Welder qualification', '/dashboard/ceo/welder-qualification', 'type:welder'],
    ['Certificate review', '/dashboard/ceo/certificate-review'],
    ['Certificates & Cards', '/dashboard/ceo/certificates', 'records'],
    ['Sticker stock', '/dashboard/ceo/stickers', 'stickersAvailable'],
    ['Calibration gas cylinders', '/dashboard/ceo/gas-cylinders'],
    ['Checklists', '/dashboard/checklists'],
    ['Is this in the portal?', '/dashboard/ceo/portal-check'],
  ] },
  { label: 'Clients', icon: 'users', color: '#7c3aed', href: '/dashboard/ceo/clients', items: [
    ['Clients', '/dashboard/ceo/clients', 'clients'],
    ['Messages', '/dashboard/ceo/client-messages'],
    ['Client feedback', '/dashboard/ceo/client-feedback'],
    ['Notice to clients', '/dashboard/ceo/client-notices'],
  ] },
  { label: 'Quotes', icon: 'doc', color: '#92400e', href: '/dashboard/ceo/quotes', items: [
    ['All quotes', '/dashboard/ceo/quotes', 'quotes'],
    ['Draft', '/dashboard/ceo/quotes?status=Draft', 'quotes:Draft'],
    ['Sent', '/dashboard/ceo/quotes?status=Sent', 'quotes:Sent'],
    ['Accepted', '/dashboard/ceo/quotes?status=Accepted', 'quotes:Accepted'],
    ['Rejected', '/dashboard/ceo/quotes?status=Rejected', 'quotes:Rejected'],
    ['Expired', '/dashboard/ceo/quotes?status=Expired', 'quotes:Expired'],
    ['New quote', '/dashboard/ceo/quotes#new'],
  ] },
  { label: 'Invoices', icon: 'receipt', color: '#991b1b', href: '/dashboard/ceo/invoices', items: [
    ['All invoices', '/dashboard/ceo/invoices', 'invoices'],
    ['Unpaid', '/dashboard/ceo/invoices?status=Sent', 'invoices:Sent'],
    ['Paid', '/dashboard/ceo/invoices?status=Paid', 'invoices:Paid'],
    ['Overdue', '/dashboard/ceo/invoices?status=Overdue', 'invoices:Overdue'],
  ] },
  { label: 'Payments', icon: 'card', color: '#15803d', href: '/dashboard/ceo/payments', items: [
    ['All payments', '/dashboard/ceo/payments', 'payments'],
    ['Received', '/dashboard/ceo/payments?status=Received', 'payments:Received'],
    ['Pending', '/dashboard/ceo/payments?status=Pending', 'payments:Pending'],
    ['Failed', '/dashboard/ceo/payments?status=Failed', 'payments:Failed'],
    ['This month', '/dashboard/ceo/payments?view=month', 'paymentsMonth'],
    ['By method', '/dashboard/ceo/payments?view=method'],
    ['Who owes us', '/dashboard/ceo#who-owes', 'whoOwes'],
    ['New payment', '/dashboard/ceo/payments#new'],
  ] },
  { label: 'Team', icon: 'users', color: '#c2410c', href: '/dashboard/ceo/team', items: [
    ['Team & accounts', '/dashboard/ceo/team', 'team'],
    ['Create employee login', '/dashboard/ceo/team#create'],
    ['Employee logins', '/dashboard/ceo/team#logins', 'team'],
    ['Active logins', '/dashboard/ceo/team?view=active', 'teamActive'],
    ['Inactive logins', '/dashboard/ceo/team?view=inactive', 'teamInactive'],
    ['Inspectors', '/dashboard/inspectors', 'inspectors'],
    ['Companies', '/dashboard/companies', 'companies'],
    ['Todo List', '/dashboard/todos'],
    ['By employee', '/dashboard/ceo/reports?view=inspector'],
    ['Inspector performance', '/dashboard/ceo/reports?view=inspector'],
    ['Staff incentives', '/dashboard/ceo/reports?view=incentives'],
    ['Portal home', '/dashboard'],
  ] },
  { label: 'Registers', icon: 'book', color: '#be185d', href: '/dashboard/ceo/registers', items: [
    ['All records register', '/dashboard/ceo/registers#all', 'records'],
    ['City registers', '/dashboard/ceo/registers#cities'],
    ['Jeddah', '/dashboard/ceo/registers?city=Jeddah', 'city:Jeddah'],
    ['Riyadh', '/dashboard/ceo/registers?city=Riyadh', 'city:Riyadh'],
    ['Neom', '/dashboard/ceo/registers?city=Neom', 'city:Neom'],
    ['Jizan', '/dashboard/ceo/registers?city=Jizan', 'city:Jizan'],
    ['Dammam', '/dashboard/ceo/registers?city=Dammam', 'city:Dammam'],
    ['Sticker summary', '/dashboard/ceo/registers#stickers', 'stickersAvailable'],
  ] },
  { label: 'Reports', icon: 'chart', color: '#1d4ed8', href: '/dashboard/ceo/reports', items: [
    ['Reports', '/dashboard/ceo/reports?view=overview'],
    ['Technical reports', '/dashboard/ceo/reports?view=technical'],
    ['Settled breakdown', '/dashboard/ceo/reports?view=settled'],
    ['Renewal forecast', '/dashboard/ceo/reports?view=renewal'],
    ['Demand by month', '/dashboard/ceo/reports?view=demand'],
    ['Inspector performance', '/dashboard/ceo/reports?view=inspector'],
    ['Clients drifting away', '/dashboard/ceo/reports?view=drifting'],
    ['Win back clients', '/dashboard/ceo/reports?view=winback'],
    ['Targets', '/dashboard/ceo/reports?view=targets'],
    ['Staff incentives', '/dashboard/ceo/reports?view=incentives'],
    ['Needs fixing', '/dashboard/ceo/reports?view=needs-fixing'],
    ['Data quality by person', '/dashboard/ceo/reports?view=data-quality'],
  ] },
  { label: 'Tools', icon: 'wrench', color: '#4b5563', href: '/dashboard/ceo/tools', items: [
    ['Load test calculator', '/dashboard/ceo/tools?view=load-calculator'],
    ['Standards reference', '/dashboard/ceo/tools?view=standards'],
    ['Data-quality checks', '/dashboard/ceo/tools#checks', 'flagged'],
    ['Letterhead', '/dashboard/ceo/tools#letterhead'],
    ['Search records', '/dashboard/search'],
    ['Import', '/dashboard/import'],
  ] },
  { label: 'Settings', icon: 'gear', color: '#4b5563', href: '/dashboard/ceo/settings', items: [
    ['Settings', '/dashboard/ceo/settings'],
    ['Services & prices', '/dashboard/ceo/settings#services'],
    ['Scope & exclusions', '/dashboard/ceo/settings#scope-exclusions'],
    ['Price list tools', '/dashboard/ceo/settings#price-list-tools'],
    ['Import from Excel', '/dashboard/ceo/settings#import-excel'],
    ['Regenerate certificates', '/dashboard/ceo/settings#regenerate'],
    ['System health & backup', '/dashboard/ceo/settings#system-health'],
  ] },
];

const CITIES = ['Jeddah', 'Riyadh', 'Neom', 'Jizan', 'Dammam', 'RedSea'];
const BILLING_KINDS = ['orders', 'quotes', 'invoices', 'payments'];

// Fetch every count source once; each fails independently to null
// (no number shown) instead of breaking the sidebar.
function fetchCounts(session) {
  const billingKinds = BILLING_KINDS.filter((k) => hasPermission(session, k + '.view'));
  const safe = (p) => p.then((v) => v).catch(() => null);
  return Promise.all([
    safe(loadRecords({ lite: true })),
    ...billingKinds.map((kind) => safe(loadBilling(kind))),
    session && session.role === 'ceo'
      ? safe(fetch('/dashboard/api/employees', { credentials: 'same-origin' }).then((r) => (r.ok ? r.json() : null)))
      : Promise.resolve(null),
    hasPermission(session, 'certificates.stickers') ? safe(loadStickerStock()) : Promise.resolve(null),
  ]).then(([records, ...rest]) => {
    const billing = {};
    billingKinds.forEach((kind, i) => { billing[kind] = rest[i]; });
    const employeesJson = rest[billingKinds.length];
    const stickers = rest[billingKinds.length + 1];
    const counts = {};

    if (Array.isArray(records)) {
      counts.records = records.length;
      ['equipment', 'operator', 'welder'].forEach((t) => {
        counts['type:' + t] = records.filter((r) => recordTypeOf(r) === t).length;
      });
      counts['status:valid'] = records.filter((r) => recordStatusOf(r) === 'Valid').length;
      counts['status:expired'] = records.filter((r) => recordStatusOf(r) === 'Expired').length;
      const normCity = (c) => String(c || '').trim().toLowerCase().replace(/\s+/g, '');
      CITIES.forEach((city) => {
        counts['city:' + city] = records.filter((r) => normCity(r.city) === normCity(city)).length;
      });
      counts.companies = new Set(records.map((r) => (r.company || '').trim()).filter(Boolean)).size;
      counts.inspectors = new Set(records.map((r) => (r.examiner || '').trim()).filter(Boolean)).size;
      const dq = dataQuality(records);
      counts.flagged = dq.flaggedCount;
      counts.missingSticker = dq.missingSticker.length;
      counts.duplicates = new Set(
        [...dq.duplicateStickers, ...dq.duplicateCertNos].map((r) => r.id),
      ).size;
      // Clients = distinct companies on records plus billing client names
      // (billing lists that failed to load contribute nothing).
      counts.clients = deriveClients(
        records,
        BILLING_KINDS.map((k) => billing[k]).filter(Array.isArray),
      ).length;
    }
    BILLING_KINDS.forEach((kind) => {
      const list = billing[kind];
      if (!Array.isArray(list)) return;
      counts[kind] = list.length;
      list.forEach((item) => {
        if (item && item.status) counts[kind + ':' + item.status] = (counts[kind + ':' + item.status] || 0) + 1;
      });
      // Statuses with no rows are a real 0 once the list loaded.
      const known = {
        orders: ['New', 'In progress', 'Completed', 'Cancelled'],
        quotes: ['Draft', 'Sent', 'Accepted', 'Rejected'],
        invoices: ['Draft', 'Sent', 'Paid', 'Overdue', 'Cancelled'],
        payments: ['Received', 'Pending', 'Failed'],
      }[kind];
      known.forEach((s) => { if (counts[kind + ':' + s] == null) counts[kind + ':' + s] = 0; });
    });
    // Derived counts: expired quotes (valid-until passed, not decided),
    // payments dated this month, and unpaid invoices (who owes us).
    const today = new Date().toLocaleDateString('en-CA');
    if (Array.isArray(billing.quotes)) {
      counts['quotes:Expired'] = billing.quotes.filter((x) =>
        x.status === 'Expired'
        || ((x.status === 'Draft' || x.status === 'Sent') && x.dueDate && x.dueDate < today)).length;
    }
    if (Array.isArray(billing.payments)) {
      counts.paymentsMonth = billing.payments
        .filter((x) => (x.date || '').slice(0, 7) === today.slice(0, 7)).length;
    }
    if (Array.isArray(billing.invoices)) {
      counts.whoOwes = billing.invoices
        .filter((x) => x.status === 'Sent' || x.status === 'Overdue').length;
    }
    if (employeesJson && Array.isArray(employeesJson.employees)) {
      counts.team = employeesJson.employees.length;
      counts.teamActive = employeesJson.employees.filter((e) => e.active).length;
      counts.teamInactive = employeesJson.employees.filter((e) => !e.active).length;
    }
    if (stickers && stickers.counts && typeof stickers.counts.available === 'number') {
      counts.stickersAvailable = stickers.counts.available;
    }
    return counts;
  });
}

export default function CeoSidebar({ pathname = '', signedIn = false, initialSession = null }) {
  const router = useRouter();
  const [query, setQuery] = useState('');
  const [collapsed, setCollapsed] = useState(false);
  const [mobileOpen, setMobileOpen] = useState(false);
  const [counts, setCounts] = useState({});
  const [session, setSession] = useState(initialSession);
  const activeSection = SECTIONS.findIndex((s) => pathname === s.href || pathname.startsWith(s.href + '/'));
  const [open, setOpen] = useState(activeSection >= 0 ? activeSection : -1);

  useEffect(() => {
    const openMenu = () => setMobileOpen(true);
    window.addEventListener('gti-open-menu', openMenu);
    return () => window.removeEventListener('gti-open-menu', openMenu);
  }, []);

  useEffect(() => {
    let alive = true;
    getSession().then((s) => {
      if (!alive) return;
      setSession(s);
      fetchCounts(s).then((c) => { if (alive) setCounts(c); }).catch(() => {});
    }).catch(() => {});
    return () => { alive = false; };
  }, []);

  const q = query.trim().toLowerCase();
  const match = (label) => !q || label.toLowerCase().includes(q);
  // Permission filter: until the session loads, show nothing sectioned
  // (never flash sections the employee was not granted).
  const allowed = (href) => !!session && canAccessHref(session, href);
  const favs = !session ? [] : FAVOURITES
    .map((f) => (f.label === 'Dashboard' && !hasPermission(session, 'dashboard.full') ? { ...f, href: '/dashboard' } : f))
    .filter((f) => match(f.label) && allowed(f.href));
  const sections = useMemo(
    () => (!session ? [] : SECTIONS
      .map((s) => ({ ...s, items: s.items.filter(([, href]) => canAccessHref(session, href)) }))
      .filter((s) => s.items.length > 0)
      .map((s) => ({ ...s, shown: s.items.filter(([label]) => match(label) || match(s.label)) }))
      .filter((s) => !q || match(s.label) || s.shown.length > 0)),
    [q, session]
  );
  const firstMatch = favs[0]?.href || sections[0]?.shown[0]?.[1] || sections[0]?.href;
  const countOf = (key) => (key && typeof counts[key] === 'number' ? counts[key] : null);

  return (
    <>
    {mobileOpen && <button type="button" className="ceo-drawer-backdrop" aria-label="Close menu" onClick={() => setMobileOpen(false)} />}
    <aside className={'ceo-sidebar' + (collapsed ? ' collapsed' : '') + (mobileOpen ? ' mobile-open' : '')}>
      <div className="ceo-side-top">
        <img className="ceo-side-shield" src="/card-logos/gti-shield.png" alt="GTI shield" />
        <button type="button" className="ceo-collapse-btn" aria-label={collapsed ? 'Expand sidebar' : 'Collapse sidebar'}
          onClick={() => { setCollapsed(!collapsed); setMobileOpen(!mobileOpen); }}>
          <svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" strokeWidth="1.8" aria-hidden="true">
            <rect x="3" y="4" width="18" height="16" rx="2" /><path d="M9 4v16" />
          </svg>
        </button>
      </div>
      <form className="ceo-side-search" onSubmit={(e) => { e.preventDefault(); if (firstMatch) router.push(firstMatch); }}>
        <svg viewBox="0 0 24 24" width="15" height="15" fill="none" stroke="currentColor" strokeWidth="2" aria-hidden="true">
          <circle cx="11" cy="11" r="7" /><path d="m20 20-3.5-3.5" />
        </svg>
        <input value={query} onChange={(e) => setQuery(e.target.value)} placeholder="Go to a page..." aria-label="Go to a page" />
      </form>
      <nav className="ceo-side-nav">
        {favs.length > 0 && (
          <div className="ceo-fav">
            <div className="ceo-fav-label"><span aria-hidden="true">★</span> FAVOURITES</div>
            {favs.map((f) => (
              <Link key={f.label} href={f.href} title={f.label}
                className={'ceo-fav-link' + (pathname === f.href ? ' active' : '')} onClick={() => setMobileOpen(false)}>
                <span className="ceo-chip dark"><Icon name={f.icon} /></span>
                <span className="ceo-side-text">{f.label}</span>
              </Link>
            ))}
          </div>
        )}
        {sections.map((s, i) => {
          const expanded = q ? true : open === i;
          const active = pathname === s.href || pathname.startsWith(s.href + '/');
          const sectionCount = s.items.length; // sub-page count, like IES
          return (
            <div key={s.label} className="ceo-section">
              <button type="button" title={s.label} aria-expanded={expanded}
                className={'ceo-section-btn' + (active ? ' active' : '')}
                onClick={() => setOpen(expanded && !q ? -1 : i)}>
                <span className="ceo-chip" style={{ background: s.color }}><Icon name={s.icon} /></span>
                <span className="ceo-side-text ceo-section-label">{s.label}</span>
                <span className="ceo-side-text ceo-section-count" title={sectionCount + ' pages in ' + s.label}>{sectionCount}</span>
                <span className={'ceo-side-text ceo-chevron' + (expanded ? ' open' : '')} aria-hidden="true">›</span>
              </button>
              {expanded && (
                <div className="ceo-subnav">
                  {s.shown.map(([label, href, countKey]) => {
                    const n = countOf(countKey);
                    const base = href.split('#')[0].split('?')[0];
                    return (
                      <Link key={label + href} href={href} onClick={() => setMobileOpen(false)}
                        className={'ceo-sub-link' + (pathname === base && !href.includes('#') && !href.includes('?') ? ' active' : '')}
                        style={{ display: 'flex', justifyContent: 'space-between', gap: 8 }}>
                        <span>{label}</span>
                        {n !== null && <span style={{ opacity: 0.65, fontSize: 12 }}>{n}</span>}
                      </Link>
                    );
                  })}
                </div>
              )}
            </div>
          );
        })}
        {q && favs.length === 0 && sections.length === 0 && <p className="ceo-side-empty">No page matches “{query}”.</p>}
      </nav>
      <div className="ceo-sidebar-foot ceo-side-text">
        <div>+966 50 962 4697</div>
        <div>info@gulftechnicalinspection.com</div>
        <div>Dammam · Riyadh · Jeddah · Jubail</div>
        {signedIn && <div style={{ marginTop: 10 }}><a href="/dashboard/api/logout" className="ceo-signout">Sign out</a></div>}
      </div>
    </aside>
    </>
  );
}
