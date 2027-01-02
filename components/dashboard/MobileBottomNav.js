'use client';
import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { useEffect, useState } from 'react';
import { getSession } from '../../lib/dashboard/session';
import { canAccessHref, hasPermission } from '../../lib/dashboard/permissions';

// Phone bottom navigation (app feel). Shown only on small screens via
// CSS. Links respect the same permissions as the sidebar; "More"
// opens the sidebar drawer. CEO and employee routes differ, so hrefs
// resolve from the session like the sidebar favourites do.
const ICONS = {
  grid: 'M4 4h7v7H4zM13 4h7v7h-7zM4 13h7v7H4zM13 13h7v7h-7z',
  plus: 'M12 5v14M5 12h14',
  award: 'M12 3a6 6 0 1 0 0 12 6 6 0 0 0 0-12zM9 14l-2 7 5-3 5 3-2-7',
  check: 'M8 4h8M9 2h6v4H9zM6 4H5v18h14V4h-1M9 11l2 2 4-4',
  menu: 'M4 7h16M4 12h16M4 17h16',
};

function Icon({ name }) {
  return (
    <svg viewBox="0 0 24 24" width="22" height="22" fill="none" stroke="currentColor" strokeWidth="1.9" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <path d={ICONS[name]} />
    </svg>
  );
}

export default function MobileBottomNav({ initialSession = null }) {
  const pathname = usePathname() || '';
  const [session, setSession] = useState(initialSession);
  useEffect(() => { getSession().then(setSession).catch(() => {}); }, []);
  if (!session) return null;

  const full = hasPermission(session, 'dashboard.full');
  const items = [
    { label: 'Dashboard', icon: 'grid', href: full ? '/dashboard/ceo' : '/dashboard' },
    { label: 'Generate', icon: 'plus', href: '/dashboard/ceo/generate' },
    { label: 'Certificates', icon: 'award', href: full ? '/dashboard/ceo/certificates' : '/dashboard/certificates' },
    { label: 'Checklists', icon: 'check', href: '/dashboard/checklists' },
  ].filter((i) => canAccessHref(session, i.href));

  const isActive = (href) => href === '/dashboard/ceo' || href === '/dashboard'
    ? pathname === href
    : pathname === href || pathname.startsWith(href + '/');

  return (
    <nav className="mobile-bottom-nav" aria-label="Main">
      {items.map((i) => (
        <Link key={i.label} href={i.href}
          className={'mbn-item' + (isActive(i.href) ? ' active' : '')}
          aria-current={isActive(i.href) ? 'page' : undefined}>
          <Icon name={i.icon} /><span>{i.label}</span>
        </Link>
      ))}
      <button type="button" className="mbn-item"
        onClick={() => window.dispatchEvent(new CustomEvent('gti-open-menu'))}
        aria-label="Open menu">
        <Icon name="menu" /><span>More</span>
      </button>
    </nav>
  );
}
