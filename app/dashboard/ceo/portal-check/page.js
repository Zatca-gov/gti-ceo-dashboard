// CEO — “Is this in the portal?” One search across the real CEO
// portal data: records (certificate / sticker / name / company),
// saved clients, and billing (quotes, invoices, payments, orders).
// Answers YES with the matching results, or NO when nothing matches.
// Loads each source once; a source that fails is named, so a NO is
// never silently based on missing data.
'use client';
import { useEffect, useMemo, useState } from 'react';
import Link from 'next/link';
import { loadRecords } from '../../../../lib/dashboard/store';
import { loadCeoData } from '../../../../lib/dashboard/ceo-data';
import { loadBilling, BILLING_KINDS } from '../../../../lib/dashboard/billing';
import {
  billingHref, countRecordMatches, matchesQuery, recordStatusOf, recordTypeOf,
  RECORD_TYPE_LABELS, searchBilling, searchRecords,
} from '../../../../lib/dashboard/search';

const BILLING = ['quotes', 'invoices', 'payments', 'orders'];

export default function CeoPortalCheck() {
  const [data, setData] = useState(null); // null = loading
  const [q, setQ] = useState('');

  useEffect(() => {
    try {
      const initialQ = new URLSearchParams(window.location.search).get('q');
      if (initialQ) setQ(initialQ);
    } catch { /* ignore */ }
    let live = true;
    const sources = [
      ['records', () => loadRecords({ lite: true })],
      ['clients', () => loadCeoData('clients')],
      ...BILLING.map((kind) => [kind, () => loadBilling(kind)]),
    ];
    Promise.allSettled(sources.map(([, load]) => load())).then((results) => {
      if (!live) return;
      const next = { failed: [] };
      sources.forEach(([name], i) => {
        if (results[i].status === 'fulfilled') next[name] = results[i].value || [];
        else {
          next[name] = [];
          next.failed.push(name);
        }
      });
      setData(next);
    });
    return () => { live = false; };
  }, []);

  const query = q.trim();
  const result = useMemo(() => {
    if (!data || !query) return null;
    const records = searchRecords(data.records, query, 20);
    const recordCount = countRecordMatches(data.records, query);
    const clients = data.clients.filter((c) =>
      matchesQuery(
        [
          { value: c.company, weight: 3 }, { value: c.contactPerson, weight: 2 },
          { value: c.phone, weight: 2 }, { value: c.email, weight: 2 },
          { value: c.city, weight: 1 }, { value: c.vat, weight: 1 },
        ],
        query,
      ),
    );
    const billing = {};
    const billingCounts = {};
    let billingCount = 0;
    for (const kind of BILLING) {
      const all = searchBilling(data[kind], query, Number.MAX_SAFE_INTEGER);
      billing[kind] = all.slice(0, 10);
      billingCounts[kind] = all.length;
      billingCount += all.length;
    }
    const total = recordCount + clients.length + billingCount;
    return { records, recordCount, clients, billing, billingCounts, total };
  }, [data, query]);

  if (data === null) {
    return (
      <div className="ceo-page">
        <h1>Is this in the portal?</h1>
        <p className="ceo-note">Loading portal data…</p>
      </div>
    );
  }

  const billingTotal = BILLING.reduce((n, kind) => n + data[kind].length, 0);

  return (
    <div className="ceo-page">
      <h1>Is this in the portal?</h1>
      <p className="ceo-note">
        Search a certificate number, sticker, name or company across the CEO portal records,
        saved clients and billing. Loaded: {data.records.length} records, {data.clients.length}{' '}
        clients, {billingTotal} billing rows.
      </p>
      {data.failed.length > 0 && (
        <p className="ceo-form-error">
          Could not load: {data.failed.join(', ')}. Results below may be incomplete — reload
          the page to try again.
        </p>
      )}

      <div className="ceo-panel">
        <label>
          Search the portal
          <input
            type="search"
            value={q}
            autoFocus
            placeholder="Certificate no., sticker, name, company…"
            aria-label="Search the portal"
            onChange={(e) => setQ(e.target.value)}
          />
        </label>
        {!query && (
          <p className="ceo-note" style={{ marginTop: 12 }}>
            Type above and the answer appears here — YES with the matching results, or NO when
            nothing in the portal matches.
          </p>
        )}
        {result && result.total === 0 && (
          <div style={{ marginTop: 16 }}>
            <p style={{ fontSize: 22, fontWeight: 800, margin: '0 0 6px' }}>
              NO — “{query}” is not in the portal.
            </p>
            <p className="ceo-note">
              No record, client, quote, invoice, payment or order matches
              {data.failed.length > 0 ? ' in the sources that loaded' : ''}. Check the spelling
              or try part of the number / name.
            </p>
          </div>
        )}
        {result && result.total > 0 && (
          <div style={{ marginTop: 16 }}>
            <p style={{ fontSize: 22, fontWeight: 800, margin: '0 0 6px' }}>
              YES — “{query}” is in the portal ({result.total} match{result.total === 1 ? '' : 'es'}).
            </p>
          </div>
        )}
      </div>

      {result && result.recordCount > 0 && (
        <div className="ceo-panel">
          <h2>Records ({result.recordCount})</h2>
          <table className="ceo-table">
            <thead>
              <tr>
                <th>Name</th><th>Type</th><th>Company</th><th>Certificate no.</th>
                <th>Sticker</th><th>Expiry</th><th>Status</th><th></th>
              </tr>
            </thead>
            <tbody>
              {result.records.map(({ record: r }) => (
                <tr key={r.id}>
                  <td><Link href={'/dashboard/records/' + r.id}>{r.name || '—'}</Link></td>
                  <td>{RECORD_TYPE_LABELS[recordTypeOf(r)]}</td>
                  <td>{r.company || '—'}</td>
                  <td>{r.certNo || '—'}</td>
                  <td>{r.stickerNo || '—'}</td>
                  <td>{r.expiryDate || '—'}</td>
                  <td>{recordStatusOf(r)}</td>
                  <td><Link href={'/dashboard/records/' + r.id}>View</Link></td>
                </tr>
              ))}
            </tbody>
          </table>
          {result.recordCount > result.records.length && (
            <p className="ceo-note" style={{ marginTop: 10 }}>
              Showing the best {result.records.length} of {result.recordCount} record matches.{' '}
              <Link href={'/dashboard/ceo/certificates?q=' + encodeURIComponent(query)}>
                See all in Certificates →
              </Link>
            </p>
          )}
        </div>
      )}

      {result && result.clients.length > 0 && (
        <div className="ceo-panel">
          <h2>Clients ({result.clients.length})</h2>
          <table className="ceo-table">
            <thead><tr><th>Company</th><th>Contact</th><th>City</th><th></th></tr></thead>
            <tbody>
              {result.clients.slice(0, 20).map((c) => (
                <tr key={c.id}>
                  <td>{c.company}</td>
                  <td>
                    {c.contactPerson || '—'}
                    {c.phone && <div className="ceo-note">{c.phone}</div>}
                    {c.email && <div className="ceo-note">{c.email}</div>}
                  </td>
                  <td>{c.city || '—'}</td>
                  <td>
                    <Link href={'/dashboard/ceo/clients?q=' + encodeURIComponent(c.company)}>
                      Open in Clients
                    </Link>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      {result && BILLING.map((kind) => {
        const hits = result.billing[kind];
        if (!hits.length) return null;
        return (
          <div className="ceo-panel" key={kind}>
            <h2>{BILLING_KINDS[kind].label} ({result.billingCounts[kind]})</h2>
            <table className="ceo-table">
              <thead><tr><th>Client</th><th>Title</th><th>Status</th><th>Date</th><th></th></tr></thead>
              <tbody>
                {hits.map(({ item }) => (
                  <tr key={item.id}>
                    <td>{item.client || '—'}</td>
                    <td>{item.title || '—'}</td>
                    <td>{item.status || '—'}</td>
                    <td>{item.date || '—'}</td>
                    <td><Link href={billingHref(kind, item)}>Open</Link></td>
                  </tr>
                ))}
              </tbody>
            </table>
            {result.billingCounts[kind] > hits.length && (
              <p className="ceo-note" style={{ marginTop: 10 }}>
                Showing the best {hits.length} of {result.billingCounts[kind]} matches.{' '}
                <Link href={'/dashboard/ceo/' + kind + '?q=' + encodeURIComponent(query)}>
                  See all in {BILLING_KINDS[kind].label} →
                </Link>
              </p>
            )}
          </div>
        );
      })}
    </div>
  );
}
