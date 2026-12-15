'use client';
import Link from 'next/link';
import { usePathname, useRouter } from 'next/navigation';
import { useState } from 'react';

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
        <Link href="/dashboard/expired" className="ceo-topbar-icon" aria-label="Expired inspections" title="Expired inspections">
          <TIcon d="M6 9a6 6 0 0 1 12 0c0 5 2 6 2 6H4s2-1 2-6M10 20a2 2 0 0 0 4 0" />
        </Link>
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
        <span className="ceo-topbar-avatar" title="Mehtab (CEO)">M</span>
      </div>
    </header>
  );
}
