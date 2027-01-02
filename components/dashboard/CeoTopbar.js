'use client';
import Link from 'next/link';
import { usePathname, useRouter } from 'next/navigation';
import { useEffect, useMemo, useRef, useState } from 'react';
import CeoNotifications from './CeoNotifications';
import { InstallAppButton } from './PwaClient';
import { loadRecords } from '../../lib/dashboard/store';
import { loadBilling, fmtSAR } from '../../lib/dashboard/billing';
import {
  searchPages, searchRecords, searchBilling, billingHref,
  deriveClients, searchClients, recordTypeOf, RECORD_TYPE_LABELS,
} from '../../lib/dashboard/search';
import { getSession } from '../../lib/dashboard/session';
import { canAccessHref, hasPermission } from '../../lib/dashboard/permissions';

// Teal top bar, style copied from Sameer's IES screenshot — GTI name and
// real GTI pages only. Shown on every dashboard page (CEO + employee).
// Search: live dropdown as you type — pages, records (name / cert /
// company / trade / city / sticker / serial), and for the CEO also
// clients, quotes, invoices, payments and orders. Billing is CEO-only,
// so for an employee those loads fail quietly and only pages + their own
// records show. Enter opens the highlighted/first result, or the full
// search page when nothing matches. Data loads lazily on first use.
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

const BILLING_GROUPS = [
  ['quotes', 'Quotes'],
  ['invoices', 'Invoices'],
  ['payments', 'Payments'],
  ['orders', 'Orders'],
];

function TIcon({ d }) {
  return (
    <svg viewBox="0 0 24 24" width="17" height="17" fill="none" stroke="currentColor" strokeWidth="1.9" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d={d} /></svg>
  );
}

const dropStyle = {
  position: 'absolute', top: 'calc(100% + 8px)', right: 0, width: 'min(420px, 92vw)',
  maxHeight: '70vh', overflowY: 'auto', zIndex: 60, textAlign: 'left',
  background: '#101820', border: '1px solid #2a3831', borderRadius: 12,
  boxShadow: '0 18px 44px rgba(0,0,0,.5)', padding: 6, color: '#eef4f1',
};
const groupStyle = {
  padding: '8px 10px 4px', fontSize: 11, fontWeight: 800,
  letterSpacing: '.08em', textTransform: 'uppercase', color: '#8fa3b3',
};
const rowStyle = (active) => ({
  display: 'flex', flexDirection: 'column', gap: 1, width: '100%',
  padding: '8px 10px', borderRadius: 8, border: 0, cursor: 'pointer',
  background: active ? '#1a2b24' : 'transparent', color: '#eef4f1',
  font: 'inherit', textAlign: 'left',
});
const subStyle = { fontSize: 12, color: '#93a3b3' };

export default function CeoTopbar({ initialSession = null }) {
  const pathname = usePathname() || '';
  const router = useRouter();
  const [q, setQ] = useState('');
  const [debouncedQ, setDebouncedQ] = useState('');
  const [open, setOpen] = useState(false);
  const [highlight, setHighlight] = useState(0);
  const [data, setData] = useState(null); // { records, billing: {kind: []} }
  const [loading, setLoading] = useState(false);
  const [theme, setTheme] = useState('light');
  const [session, setSession] = useState(initialSession);
  useEffect(() => { getSession().then(setSession).catch(() => {}); }, []);
  const inputRef = useRef(null);
  const loadStarted = useRef(false);

  useEffect(() => {
    const saved = localStorage.getItem('gti-theme-v2') === 'dark' ? 'dark' : 'light';
    setTheme(saved);
    document.documentElement.dataset.theme = saved;
  }, []);
  const toggleTheme = () => {
    const next = theme === 'dark' ? 'light' : 'dark';
    setTheme(next);
    document.documentElement.dataset.theme = next;
    try { localStorage.setItem('gti-theme-v2', next); } catch {}
  };

  // "/" focuses search from anywhere (unless already typing somewhere).
  useEffect(() => {
    const onKey = (e) => {
      if (e.key !== '/' || e.metaKey || e.ctrlKey || e.altKey) return;
      const t = e.target;
      if (t && (t.tagName === 'INPUT' || t.tagName === 'TEXTAREA' || t.tagName === 'SELECT' || t.isContentEditable)) return;
      e.preventDefault();
      inputRef.current?.focus();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, []);

  // Debounce typing before searching.
  useEffect(() => {
    const t = setTimeout(() => { setDebouncedQ(q); setHighlight(0); }, 180);
    return () => clearTimeout(t);
  }, [q]);

  // Lazy one-time data load; every source fails independently (employee
  // accounts get no billing, and that must never break search).
  const ensureData = () => {
    if (loadStarted.current) return;
    loadStarted.current = true;
    setLoading(true);
    const safe = (p, fallback) => p.then((v) => v || fallback).catch(() => fallback);
    const kinds = BILLING_GROUPS.filter(([kind]) => hasPermission(session, kind + '.view'));
    Promise.all([
      safe(loadRecords({ lite: true }), []),
      ...kinds.map(([kind]) => safe(loadBilling(kind), [])),
    ]).then(([records, ...lists]) => {
      const billing = {};
      kinds.forEach(([kind], i) => { billing[kind] = lists[i]; });
      setData({ records, billing });
      setLoading(false);
    });
  };

  const groups = useMemo(() => {
    const query = debouncedQ.trim();
    if (!query) return [];
    const out = [];
    const pages = searchPages(query, undefined, 12).filter(({ page }) => session && canAccessHref(session, page.href)).slice(0, 4);
    if (pages.length) {
      out.push({
        label: 'Pages',
        rows: pages.map(({ page }) => ({
          key: 'page-' + page.href, href: page.href,
          title: page.label, sub: page.section,
        })),
      });
    }
    if (data) {
      const recs = searchRecords(data.records, query, 6);
      if (recs.length) {
        out.push({
          label: 'Records',
          rows: recs.map(({ record: r }) => ({
            key: 'rec-' + r.id, href: '/dashboard/records/' + r.id,
            title: r.name || r.certNo || 'Record',
            sub: [RECORD_TYPE_LABELS[recordTypeOf(r)], r.certNo, r.company, r.city].filter(Boolean).join(' · '),
          })),
        });
      }
      const clients = !hasPermission(session, 'clients.view') ? [] : searchClients(
        deriveClients(data.records, BILLING_GROUPS.map(([k]) => data.billing[k])),
        query, 3,
      );
      if (clients.length) {
        out.push({
          label: 'Clients',
          rows: clients.map(({ client }) => ({
            key: 'client-' + client.name,
            href: '/dashboard/ceo/clients?q=' + encodeURIComponent(client.name),
            title: client.name,
            sub: client.records + ' record' + (client.records === 1 ? '' : 's') +
              (client.billing ? ' · ' + client.billing + ' billing' : ''),
          })),
        });
      }
      BILLING_GROUPS.forEach(([kind, label]) => {
        const hits = searchBilling(data.billing[kind], query, 3);
        if (hits.length) {
          out.push({
            label,
            rows: hits.map(({ item }) => ({
              key: kind + '-' + (item.id || item.client + item.title),
              href: billingHref(kind, item),
              title: item.client || item.title || label.slice(0, -1),
              sub: [item.title, item.status, item.amount ? fmtSAR(item.amount) : ''].filter(Boolean).join(' · '),
            })),
          });
        }
      });
    }
    return out;
  }, [debouncedQ, data, session]);

  const flat = useMemo(() => groups.flatMap((g) => g.rows), [groups]);
  const showDrop = open && q.trim().length > 0;

  const go = (href) => {
    setOpen(false);
    router.push(href);
  };
  const goSearchPage = () => go('/dashboard/search' + (q.trim() ? '?q=' + encodeURIComponent(q.trim()) : ''));

  const onKeyDown = (e) => {
    if (e.key === 'ArrowDown' && flat.length) {
      e.preventDefault();
      setOpen(true);
      setHighlight((h) => Math.min(h + 1, flat.length - 1));
    } else if (e.key === 'ArrowUp' && flat.length) {
      e.preventDefault();
      setHighlight((h) => Math.max(h - 1, 0));
    } else if (e.key === 'Escape') {
      setOpen(false);
    }
  };

  const title = (TITLES.find(([p]) => pathname === p || pathname.startsWith(p + '/')) || [])[1] || 'Dashboard';
  let rowIndex = -1;
  return (
    <header className="ceo-topbar">
      <div className="ceo-topbar-left">
        <Link href={hasPermission(session, 'dashboard.full') ? '/dashboard/ceo' : '/dashboard'} className="ceo-topbar-back" aria-label="Back to dashboard">
          <TIcon d="M15 5l-7 7 7 7" />
        </Link>
        <span className="ceo-topbar-title">GTI <span aria-hidden="true">·</span> {title}</span>
      </div>
      <div className="ceo-topbar-right">
        {hasPermission(session, 'certificates.generate') && <Link href="/dashboard/ceo/generate" className="ceo-topbar-new">+ New</Link>}
        <CeoNotifications />
        <form
          className="ceo-topbar-search"
          style={{ position: 'relative' }}
          onSubmit={(e) => {
            e.preventDefault();
            if (showDrop && flat[highlight]) go(flat[highlight].href);
            else if (flat[0]) go(flat[0].href);
            else goSearchPage();
          }}
        >
          <TIcon d="M11 5a6 6 0 1 0 0 12 6 6 0 0 0 0-12zM20 20l-3.8-3.8" />
          <input
            ref={inputRef}
            value={q}
            onChange={(e) => { setQ(e.target.value); setOpen(true); ensureData(); }}
            onFocus={() => { setOpen(true); ensureData(); }}
            onBlur={() => setTimeout(() => setOpen(false), 150)}
            onKeyDown={onKeyDown}
            placeholder="Search pages, clients, certificates..."
            aria-label="Search pages, clients, certificates"
            role="combobox"
            aria-expanded={showDrop}
            aria-controls="ceo-topbar-results"
          />
          <kbd>/</kbd>
          {showDrop && (
            <div id="ceo-topbar-results" role="listbox" style={dropStyle}>
              {loading && !data && <div style={{ ...subStyle, padding: '10px' }}>Searching…</div>}
              {!loading && flat.length === 0 && (
                <div style={{ ...subStyle, padding: '10px' }}>
                  No matches for “{q.trim()}” — press Enter to open the search page.
                </div>
              )}
              {groups.map((g) => (
                <div key={g.label}>
                  <div style={groupStyle}>{g.label}</div>
                  {g.rows.map((row) => {
                    rowIndex += 1;
                    const i = rowIndex;
                    return (
                      <button
                        key={row.key}
                        type="button"
                        role="option"
                        aria-selected={i === highlight}
                        style={rowStyle(i === highlight)}
                        onMouseEnter={() => setHighlight(i)}
                        onMouseDown={(e) => { e.preventDefault(); go(row.href); }}
                      >
                        <span>{row.title}</span>
                        {row.sub && <span style={subStyle}>{row.sub}</span>}
                      </button>
                    );
                  })}
                </div>
              ))}
              {flat.length > 0 && (
                <button
                  type="button"
                  style={{ ...rowStyle(false), color: '#7fd6bd', fontWeight: 700, fontSize: 13 }}
                  onMouseDown={(e) => { e.preventDefault(); goSearchPage(); }}
                >
                  See all results for “{q.trim()}” →
                </button>
              )}
            </div>
          )}
        </form>
        {hasPermission(session, 'team.view') && (
        <Link href="/dashboard/todos" className="ceo-topbar-msg">
          <TIcon d="M4 5h16v11H9l-5 4z" /> Messages
        </Link>)}
        {hasPermission(session, 'settings.view') && (
        <Link href="/dashboard/ceo/settings" className="ceo-topbar-icon" aria-label="Settings" title="Settings">
          <TIcon d="M12 9a3 3 0 1 0 0 6 3 3 0 0 0 0-6zM12 3v3M12 18v3M3 12h3M18 12h3M5.5 5.5l2 2M16.5 16.5l2 2M18.5 5.5l-2 2M7.5 16.5l-2 2" />
        </Link>)}
        <InstallAppButton className="pwa-install-topbar" />
        <button type="button" className="ceo-theme-toggle" onClick={toggleTheme} aria-label="Toggle dark and light mode" title={theme === 'dark' ? 'Light mode' : 'Dark mode'}>{theme === 'dark' ? '☀' : '☾'}</button>
        <span className="ceo-topbar-avatar" title={session && session.role === 'employee' ? session.name : 'Mehtab (CEO)'}>{session && session.role === 'employee' ? (session.name || 'E').slice(0, 1).toUpperCase() : 'M'}</span>
      </div>
    </header>
  );
}
