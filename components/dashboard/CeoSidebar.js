'use client';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useMemo, useState } from 'react';

// GTI CEO sidebar — style copied from Sameer's screenshot (dark, coloured
// icon chips, counts, chevrons). Counts are the real number of sub-items
// listed under each section; every sub-item is a real GTI page/anchor.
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

const SECTIONS = [
  { label: 'Orders & Jobs', icon: 'clipboard', color: '#2563eb', href: '/dashboard/ceo/orders', items: [
    ['All orders & jobs', '/dashboard/ceo/orders'], ['Inspections', '/dashboard/inspections'],
    ['Cards', '/dashboard/cards'], ['New entry', '/dashboard/new'],
    ['New welder entry', '/dashboard/welder/new'], ['Expired inspections', '/dashboard/expired'],
    ['Todo List', '/dashboard/todos'],
  ] },
  { label: 'Certificates', icon: 'award', color: '#0e8a6d', href: '/dashboard/ceo/certificates', items: [
    ['All certificates', '/dashboard/ceo/certificates'], ['Generate certificate', '/dashboard/ceo/generate'],
    ['Checklists', '/dashboard/checklists'],
    ['Certificate review', '/dashboard/certificates'], ['Issue cards', '/dashboard/cards'],
    ['Welder cards', '/dashboard/welder-cards'], ['Sticker register', '/dashboard/ceo/stickers'], ['Sticker stock', '/dashboard/ceo/stickers#stock'],
    ['Expired inspections', '/dashboard/expired'], ['Import Cards data', '/dashboard/import'],
    ['Search records', '/dashboard/search'], ['Verify a certificate', '/verification'],
  ] },
  { label: 'Clients', icon: 'users', color: '#7c3aed', href: '/dashboard/ceo/clients', items: [
    ['All clients', '/dashboard/ceo/clients'], ['Companies', '/dashboard/companies'],
    ['Inspectors', '/dashboard/inspectors'], ['Search records', '/dashboard/search'],
  ] },
  { label: 'Quotes', icon: 'doc', color: '#92400e', href: '/dashboard/ceo/quotes', items: [
    ['All quotes', '/dashboard/ceo/quotes'], ['New quote', '/dashboard/ceo/quotes#new'],
    ['Clients', '/dashboard/ceo/clients'], ['Companies', '/dashboard/companies'],
    ['Orders & Jobs', '/dashboard/ceo/orders'], ['Invoices', '/dashboard/ceo/invoices'],
    ['Reports', '/dashboard/ceo/reports'],
  ] },
  { label: 'Invoices', icon: 'receipt', color: '#991b1b', href: '/dashboard/ceo/invoices', items: [
    ['All invoices', '/dashboard/ceo/invoices'], ['New invoice', '/dashboard/ceo/invoices#new'],
    ['Payments', '/dashboard/ceo/payments'], ['Reports', '/dashboard/ceo/reports'],
  ] },
  { label: 'Payments', icon: 'card', color: '#15803d', href: '/dashboard/ceo/payments', items: [
    ['All payments', '/dashboard/ceo/payments'], ['New payment', '/dashboard/ceo/payments#new'],
    ['Invoices', '/dashboard/ceo/invoices'], ['Quotes', '/dashboard/ceo/quotes'],
    ['Orders & Jobs', '/dashboard/ceo/orders'], ['Clients', '/dashboard/ceo/clients'],
    ['Reports', '/dashboard/ceo/reports'], ['Settings', '/dashboard/ceo/settings'],
  ] },
  { label: 'Team', icon: 'users', color: '#c2410c', href: '/dashboard/ceo/team', items: [
    ['Team & accounts', '/dashboard/ceo/team'], ['Create employee login', '/dashboard/ceo/team#create'],
    ['Employee logins', '/dashboard/ceo/team#logins'], ['Todo List', '/dashboard/todos'],
    ['Inspectors', '/dashboard/inspectors'], ['Companies', '/dashboard/companies'],
    ['Cards', '/dashboard/cards'], ['Inspections', '/dashboard/inspections'],
    ['Search records', '/dashboard/search'], ['Reports', '/dashboard/ceo/reports'],
    ['Settings', '/dashboard/ceo/settings'], ['Employee view', '/dashboard'],
  ] },
  { label: 'Registers', icon: 'book', color: '#be185d', href: '/dashboard/ceo/registers', items: [
    ['All registers', '/dashboard/ceo/registers'], ['Sticker stock', '/dashboard/ceo/stickers'],
    ['Jeddah', '/dashboard/cities/jeddah'], ['Riyadh', '/dashboard/cities/riyadh'],
    ['Neom', '/dashboard/cities/neom'], ['Jizan', '/dashboard/cities/jizan'],
    ['Dammam', '/dashboard/cities/dammam'], ['RedSea', '/dashboard/cities/redsea'],
  ] },
  { label: 'Reports', icon: 'chart', color: '#1d4ed8', href: '/dashboard/ceo/reports', items: [
    ['All reports', '/dashboard/ceo/reports'], ['Download records (CSV)', '/dashboard/ceo/reports#download'],
    ['By city', '/dashboard/ceo/reports#by-city'], ['By employee', '/dashboard/ceo/reports#by-employee'],
    ['By trade', '/dashboard/ceo/reports#by-trade'], ['CEO Dashboard', '/dashboard/ceo'],
    ['Cards by city', '/dashboard/ceo#by-city'], ['Recent records', '/dashboard/ceo#recent'],
    ['Sticker numbers', '/dashboard/ceo/stickers'], ['Orders & Jobs', '/dashboard/ceo/orders'],
    ['Certificates', '/dashboard/ceo/certificates'], ['Clients', '/dashboard/ceo/clients'],
  ] },
  { label: 'Tools', icon: 'wrench', color: '#4b5563', href: '/dashboard/ceo/tools', items: [
    ['Data-quality checks', '/dashboard/ceo/tools'], ['Search records', '/dashboard/search'],
  ] },
  { label: 'Settings', icon: 'gear', color: '#4b5563', href: '/dashboard/ceo/settings', items: [
    ['All settings', '/dashboard/ceo/settings'], ['Signed in', '/dashboard/ceo/settings#signed-in'],
    ['Dashboard setup', '/dashboard/ceo/settings#dashboard'], ['Employee accounts', '/dashboard/ceo/settings#employees'],
    ['Team & accounts', '/dashboard/ceo/team'], ['Employee view', '/dashboard'],
    ['Sign out', '/dashboard/api/logout'],
  ] },
];

export default function CeoSidebar({ pathname = '', signedIn = false }) {
  const router = useRouter();
  const [query, setQuery] = useState('');
  const [collapsed, setCollapsed] = useState(false);
  const [mobileOpen, setMobileOpen] = useState(false);
  const activeSection = SECTIONS.findIndex((s) => pathname === s.href || pathname.startsWith(s.href + '/'));
  const [open, setOpen] = useState(activeSection >= 0 ? activeSection : -1);
  const q = query.trim().toLowerCase();
  const match = (label) => !q || label.toLowerCase().includes(q);
  const favs = FAVOURITES.filter((f) => match(f.label));
  const sections = useMemo(
    () => SECTIONS.map((s) => ({ ...s, shown: s.items.filter(([label]) => match(label) || match(s.label)) }))
      .filter((s) => !q || match(s.label) || s.shown.length > 0),
    [q]
  );
  const firstMatch = favs[0]?.href || sections[0]?.shown[0]?.[1] || sections[0]?.href;

  return (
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
        {sections.map((s) => {
          const i = SECTIONS.indexOf(SECTIONS.find((x) => x.label === s.label));
          const expanded = q ? true : open === i;
          const active = pathname === s.href || pathname.startsWith(s.href + '/');
          return (
            <div key={s.label} className="ceo-section">
              <button type="button" title={s.label} aria-expanded={expanded}
                className={'ceo-section-btn' + (active ? ' active' : '')}
                onClick={() => setOpen(expanded && !q ? -1 : i)}>
                <span className="ceo-chip" style={{ background: s.color }}><Icon name={s.icon} /></span>
                <span className="ceo-side-text ceo-section-label">{s.label}</span>
                <span className="ceo-side-text ceo-section-count">{s.items.length}</span>
                <span className={'ceo-side-text ceo-chevron' + (expanded ? ' open' : '')} aria-hidden="true">›</span>
              </button>
              {expanded && (
                <div className="ceo-subnav">
                  {s.shown.map(([label, href]) => (
                    <Link key={label + href} href={href} onClick={() => setMobileOpen(false)}
                      className={'ceo-sub-link' + (pathname === href.split('#')[0] && !href.includes('#') ? ' active' : '')}>{label}</Link>
                  ))}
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
  );
}
