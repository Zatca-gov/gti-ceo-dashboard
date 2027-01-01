// CEO — Orders & Jobs. Top: the real jobs workflow (billing `orders`
// CRUD — client, site, city, service, date, inspector, status, linked
// quote/invoice/payment). Below: every inspection job that produced a
// card/certificate (records), newest first, searchable and filterable
// by status. Counts only on the records list, no money.
'use client';
import { useEffect, useState } from 'react';
import Link from 'next/link';
import { loadRecords, isExpired, fmtDate } from '../../../../lib/dashboard/store';
import CeoBilling from '../../../../components/dashboard/CeoBilling';

const DAY = 24 * 60 * 60 * 1000;

function daysToExpiry(rec) {
  if (!rec.expiryDate) return null;
  return Math.ceil((new Date(rec.expiryDate).getTime() - Date.now()) / DAY);
}

function statusOf(rec) {
  if (isExpired(rec)) return 'Expired';
  const d = daysToExpiry(rec);
  if (d !== null && d <= 30) return 'Expiring soon';
  return 'Valid';
}

function RecordJobs() {
  const [records, setRecords] = useState(null);
  const [filter, setFilter] = useState('all');
  const [query, setQuery] = useState('');

  useEffect(() => {
    loadRecords({ lite: true }).then((recs) => setRecords(recs || [])).catch(() => setRecords([]));
  }, []);

  if (records === null) {
    return (
      <div className="ceo-panel">
        <h2>Inspection jobs (cards &amp; certificates)</h2>
        <p className="ceo-note">Loading jobs…</p>
      </div>
    );
  }

  const total = records.length;
  const expired = records.filter(isExpired);
  const expiringSoon = records.filter((r) => !isExpired(r) && daysToExpiry(r) !== null && daysToExpiry(r) <= 30);
  const valid = total - expired.length;
  const words = query.trim().toLowerCase().split(/\s+/).filter(Boolean);

  const shown = [...records]
    .sort((a, b) => (b.createdAt || '').localeCompare(a.createdAt || ''))
    .filter((r) => {
      if (filter === 'valid' && statusOf(r) !== 'Valid') return false;
      if (filter === 'expiring' && statusOf(r) !== 'Expiring soon') return false;
      if (filter === 'expired' && statusOf(r) !== 'Expired') return false;
      if (!words.length) return true;
      const hay = [r.name, r.trade, r.company, r.city, r.id, statusOf(r)]
        .map((v) => String(v || '').toLowerCase()).join(' ');
      return words.every((w) => hay.includes(w));
    });

  return (
    <>
      <div className="ceo-greet">
        <div>
          <h1>Inspection Jobs</h1>
          <p className="ceo-note">Every inspection job that produced a card or certificate. Newest first — {total} in total.</p>
        </div>
      </div>

      <div className="ceo-cards">
        <div className="ceo-card hero"><span>Total jobs</span><b>{total}</b><span>cards issued</span></div>
        <div className="ceo-card"><span>Valid</span><b>{valid}</b><span>not expired</span></div>
        <div className="ceo-card"><span>Expiring soon</span><b>{expiringSoon.length}</b><span>within 30 days</span></div>
        <div className="ceo-card"><span>Expired</span><b>{expired.length}</b><span>past expiry date</span></div>
      </div>

      <div className="ceo-panel">
        <div className="ceo-panel-head">
          <h2>Jobs</h2>
          <div className="ceo-tabs" role="group" aria-label="Filter jobs">
            <button type="button" className={filter === 'all' ? 'on' : ''} onClick={() => setFilter('all')}>All</button>
            <button type="button" className={filter === 'valid' ? 'on' : ''} onClick={() => setFilter('valid')}>Valid</button>
            <button type="button" className={filter === 'expiring' ? 'on' : ''} onClick={() => setFilter('expiring')}>Expiring soon</button>
            <button type="button" className={filter === 'expired' ? 'on' : ''} onClick={() => setFilter('expired')}>Expired</button>
          </div>
        </div>
        <div className="ceo-controls" style={{ marginBottom: 12 }}>
          <label style={{ display: 'block' }}>Search jobs
            <input type="search" value={query} placeholder="Person, trade, company, city…"
              onChange={(e) => setQuery(e.target.value)} />
          </label>
        </div>
        <p className="ceo-note">{shown.length} of {total} jobs shown.</p>
        {shown.length === 0 && <p className="ceo-note">No jobs in this view yet.</p>}
        {shown.length > 0 && (
          <table className="ceo-table">
            <thead><tr><th>Job (person)</th><th>Trade</th><th>Company</th><th>City</th><th>Status</th><th>Created</th></tr></thead>
            <tbody>
              {shown.map((r) => (
                <tr key={r.id}>
                  <td><Link href={'/dashboard/records/' + r.id}>{r.name}</Link></td>
                  <td>{r.trade}</td>
                  <td>{r.company || '—'}</td>
                  <td>{r.city || '—'}</td>
                  <td>{statusOf(r)}</td>
                  <td>{r.createdAt ? fmtDate(r.createdAt.slice(0, 10)) : '—'}</td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </div>
    </>
  );
}

export default function CeoOrders() {
  return (
    <>
      <CeoBilling
        kind="orders"
        heading="Orders & Jobs"
        subheading="Job orders — client, site, service, inspector, linked quote / invoice / payment"
      />
      <div className="ceo-page">
        <RecordJobs />
      </div>
    </>
  );
}
