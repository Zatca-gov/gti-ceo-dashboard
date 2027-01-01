'use client';
// Search — pages + records + (CEO) clients/quotes/invoices/payments/
// orders, grouped and ranked. ?q= from the topbar/sidebar is the initial
// query; typing filters live. Billing is CEO-only: when it cannot load
// (employee account) those groups simply do not appear.
import { useEffect, useMemo, useState } from 'react';
import Link from 'next/link';
import { loadRecords, fmtDate } from '../../../lib/dashboard/store';
import { loadBilling, fmtSAR } from '../../../lib/dashboard/billing';
import {
  searchPages, searchRecords, countRecordMatches, searchBilling, billingHref,
  deriveClients, searchClients, recordTypeOf, recordStatusOf, RECORD_TYPE_LABELS,
} from '../../../lib/dashboard/search';
import { getSession } from '../../../lib/dashboard/session';
import { canAccessHref, hasPermission } from '../../../lib/dashboard/permissions';

const BILLING_GROUPS = [
  ['quotes', 'Quotes'],
  ['invoices', 'Invoices'],
  ['payments', 'Payments'],
  ['orders', 'Orders'],
];
const RECORD_CAP = 50;
const GROUP_CAP = 20;

export default function SearchPage() {
  const [records, setRecords] = useState(null);
  const [billing, setBilling] = useState({});
  const [q, setQ] = useState('');
  const [session, setSession] = useState(null);

  useEffect(() => {
    getSession().then((s) => {
      setSession(s);
      BILLING_GROUPS.filter(([kind]) => hasPermission(s, kind + '.view')).forEach(([kind]) => {
        loadBilling(kind).then((items) => setBilling((b) => ({ ...b, [kind]: items || [] }))).catch(() => {});
      });
    }).catch(() => {});
    loadRecords({ lite: true }).then((r) => setRecords(r || [])).catch(() => setRecords([]));
    try {
      const initial = new URLSearchParams(window.location.search).get('q');
      if (initial) setQ(initial);
    } catch { /* no query in the address — ignore */ }
  }, []);

  const query = q.trim();
  const pages = useMemo(() => (session ? searchPages(query, undefined, GROUP_CAP).filter(({ page }) => canAccessHref(session, page.href)) : []), [query, session]);
  const recordHits = useMemo(
    () => (records ? searchRecords(records, query, RECORD_CAP) : []),
    [records, query],
  );
  const recordTotal = useMemo(
    () => (records && query ? countRecordMatches(records, query) : 0),
    [records, query],
  );
  const clients = useMemo(
    () => (!hasPermission(session, 'clients.view') ? [] : searchClients(
      deriveClients(records || [], BILLING_GROUPS.map(([k]) => billing[k]).filter(Boolean)),
      query, GROUP_CAP,
    )),
    [records, billing, query, session],
  );
  const billingHits = useMemo(
    () => BILLING_GROUPS
      .map(([kind, label]) => ({ kind, label, hits: searchBilling(billing[kind] || [], query, GROUP_CAP) }))
      .filter((g) => g.hits.length > 0),
    [billing, query],
  );
  const nothing = query && records !== null && !pages.length && !recordHits.length &&
    !clients.length && !billingHits.length;

  return (
    <div className="ceo-page">
      <h1>Search</h1>
      <p className="ceo-note">
        Search pages, records by name, certificate number, company, trade, city, sticker or serial
        {Object.keys(billing).length ? ', plus clients, quotes, invoices, payments and orders' : ''}.
      </p>
      <div className="ceo-panel">
        <input
          type="search"
          value={q}
          placeholder="e.g. Ahmed, IRC2000000, a company, Riyadh, overdue…"
          onChange={(e) => setQ(e.target.value)}
          autoFocus
          aria-label="Search"
          style={{ width: '100%' }}
        />
        {!query && (
          <p className="ceo-note" style={{ marginTop: 12, marginBottom: 0 }}>
            Type above to search.{records !== null ? ' ' + records.length + ' record' + (records.length === 1 ? '' : 's') + ' saved.' : ' Loading records…'}
          </p>
        )}
        {nothing && (
          <p className="ceo-note" style={{ marginTop: 12, marginBottom: 0 }}>Nothing matches “{q}”.</p>
        )}
      </div>

      {pages.length > 0 && (
        <div className="ceo-panel">
          <h2>Pages</h2>
          <div className="ceo-link-list">
            {pages.map(({ page }) => (
              <Link key={page.href + page.label} className="ceo-link-row" href={page.href}>
                <b>{page.label}</b><span>{page.section}</span>
              </Link>
            ))}
          </div>
        </div>
      )}

      {recordHits.length > 0 && (
        <div className="ceo-panel">
          <h2>Records{recordTotal > recordHits.length ? ' — showing ' + recordHits.length + ' of ' + recordTotal : ' — ' + recordTotal}</h2>
          <table className="ceo-table">
            <thead><tr><th>Name</th><th>Type</th><th>Trade</th><th>Company</th><th>City</th><th>Certificate no.</th><th>Expiry</th><th>Status</th><th></th></tr></thead>
            <tbody>
              {recordHits.map(({ record: r }) => (
                <tr key={r.id}>
                  <td><Link href={'/dashboard/records/' + r.id}>{r.name || '—'}</Link></td>
                  <td>{RECORD_TYPE_LABELS[recordTypeOf(r)]}</td>
                  <td>{r.trade || '—'}</td>
                  <td>{r.company || '—'}</td>
                  <td>{r.city || '—'}</td>
                  <td>{r.certNo || '—'}</td>
                  <td>{r.expiryDate ? fmtDate(r.expiryDate) : '—'}</td>
                  <td>{recordStatusOf(r)}</td>
                  <td><Link href={'/dashboard/records/' + r.id}>View</Link></td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      {clients.length > 0 && (
        <div className="ceo-panel">
          <h2>Clients</h2>
          <div className="ceo-link-list">
            {clients.map(({ client }) => (
              <Link
                key={client.name}
                className="ceo-link-row"
                href={'/dashboard/ceo/clients?q=' + encodeURIComponent(client.name)}
              >
                <b>{client.name}</b>
                <span>
                  {client.records} record{client.records === 1 ? '' : 's'}
                  {client.billing ? ' · ' + client.billing + ' quote/invoice/payment/order item' + (client.billing === 1 ? '' : 's') : ''}
                </span>
              </Link>
            ))}
          </div>
        </div>
      )}

      {billingHits.map(({ kind, label, hits }) => (
        <div className="ceo-panel" key={kind}>
          <h2>{label}</h2>
          <table className="ceo-table">
            <thead><tr><th>Client</th><th>Title</th><th>Status</th><th>Amount</th><th>Date</th><th></th></tr></thead>
            <tbody>
              {hits.map(({ item }) => (
                <tr key={item.id || item.client + item.title + item.date}>
                  <td>{item.client || '—'}</td>
                  <td>{item.title || '—'}</td>
                  <td>{item.status || '—'}</td>
                  <td>{item.amount ? fmtSAR(item.amount) : '—'}</td>
                  <td>{item.date || '—'}</td>
                  <td><Link href={billingHref(kind, item)}>Open</Link></td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      ))}
    </div>
  );
}
