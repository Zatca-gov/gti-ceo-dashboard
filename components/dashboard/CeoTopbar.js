'use client';
import Link from 'next/link';
import { usePathname, useRouter } from 'next/navigation';
import { useEffect, useState } from 'react';
import CeoNotifications from './CeoNotifications';

// Teal top bar, style copied from Sameer's IES screenshot — GTI name and
// real GTI pages only. Shown on every CEO dashboard page.
const TITLES = [
  ['/dashboard/ceo/generate', 'Generate Certificate'],
  ['/dashboard/ceo/orders', 'Orders & Jobs'],
  ['/dashboard/ceo/certificates', 'Certificates'],
  ['/dashboard/ceo/clients', 'Clients'],
  ['/dashboard/ceo/quotes', 'Quotes'],
  ['/dashboard/ceo/invoices', 'Invoices'],
  ['/dashboard/ceo/payments', 'Payments'],
  ['/dashboard/ceo/team', 'Team'],
  ['/dashboard/ceo/registers', 'Registers'],
  ['/dashboard/ceo/reports', 'Reports'],
  ['/dashboard/ceo/stickers', 'Sticker stock'],
  ['/dashboard/ceo/tools', 'Tools'],
  ['/dashboard/ceo/settings', 'Settings'],
  ['/dashboard/ceo', 'Dashboard'],
  ['/dashboard/new', 'Generate Certificate'],
  ['/dashboard/welder/new', 'Generate Certificate'],
  ['/dashboard/cards', 'Cards'],
  ['/dashboard/certificates', 'Certificates'],
  ['/dashboard/inspectors', 'Team'],
  ['/dashboard/companies', 'Clients'],
  ['/dashboard/inspections', 'Orders & Jobs'],
  ['/dashboard/welder-cards', 'Certificates'],
  ['/dashboard/todos', 'Todo List'],
  ['/dashboard/search', 'Search'],
  ['/dashboard/expired', 'Expired Inspections'],
  ['/dashboard/import', 'Import'],
  ['/dashboard/records', 'Certificate'],
  ['/dashboard/cities', 'Registers'],
  ['/dashboard', 'Dashboard'],
];

function TIcon({ d }) {
  return (
    <svg viewBox="0 0 24 24" width="17" height="17" fill="none" stroke="currentColor" strokeWidth="1.9" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d={d} /></svg>
  );
}

export default function CeoTopbar() {
  const pathname = usePathname() || '';
  const router = useRouter();
  const [q, setQ] = useState('');
  const [theme, setTheme] = useState('dark');
  useEffect(() => {
    const saved = localStorage.getItem('gti-theme') === 'light' ? 'light' : 'dark';
    setTheme(saved);
    document.documentElement.dataset.theme = saved;
  }, []);
  const toggleTheme = () => {
    const next = theme === 'dark' ? 'light' : 'dark';
    setTheme(next);
    document.documentElement.dataset.theme = next;
    try { localStorage.setItem('gti-theme', next); } catch {}
  };
  const title = (TITLES.find(([p]) => pathname === p || pathname.startsWith(p + '/')) || [])[1] || 'Dashboard';
  return (
    <header className="ceo-topbar">
      <div className="ceo-topbar-left">
        <Link href="/dashboard/ceo" className="ceo-topbar-back" aria-label="Back to dashboard">
          <TIcon d="M15 5l-7 7 7 7" />
        </Link>
        <span className="ceo-topbar-title">GTI <span aria-hidden="true">·</span> {title}</span>
      </div>
      <div className="ceo-topbar-right">
        <Link href="/dashboard/ceo/generate" className="ceo-topbar-new">+ New</Link>
        <CeoNotifications />
        <form
          className="ceo-topbar-search"
          onSubmit={(e) => { e.preventDefault(); router.push('/dashboard/search' + (q.trim() ? '?q=' + encodeURIComponent(q.trim()) : '')); }}
        >
          <TIcon d="M11 5a6 6 0 1 0 0 12 6 6 0 0 0 0-12zM20 20l-3.8-3.8" />
          <input value={q} onChange={(e) => setQ(e.target.value)} placeholder="Search pages, clients, certificates..." aria-label="Search pages, clients, certificates" />
          <kbd>/</kbd>
        </form>
        <Link href="/dashboard/todos" className="ceo-topbar-msg">
          <TIcon d="M4 5h16v11H9l-5 4z" /> Messages
        </Link>
        <Link href="/dashboard/ceo/settings" className="ceo-topbar-icon" aria-label="Settings" title="Settings">
          <TIcon d="M12 9a3 3 0 1 0 0 6 3 3 0 0 0 0-6zM12 3v3M12 18v3M3 12h3M18 12h3M5.5 5.5l2 2M16.5 16.5l2 2M18.5 5.5l-2 2M7.5 16.5l-2 2" />
        </Link>
        <button type="button" className="ceo-theme-toggle" onClick={toggleTheme} aria-label="Toggle dark and light mode" title={theme === 'dark' ? 'Light mode' : 'Dark mode'}>{theme === 'dark' ? '☀' : '☾'}</button>
        <span className="ceo-topbar-avatar" title="Mehtab (CEO)">M</span>
      </div>
    </header>
  );
}
