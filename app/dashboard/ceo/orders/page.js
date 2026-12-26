// CEO — Orders & Jobs. In GTI every job is an inspection that produced a
// card/certificate, so this page lists the real records as jobs: newest
// first, filterable by status. Counts only, no money.
'use client';
import { useEffect, useState } from 'react';
import Link from 'next/link';
import { loadRecords, isExpired, fmtDate } from '../../../../lib/dashboard/store';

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

export default function CeoOrders() {
  const [records, setRecords] = useState(null);
  const [filter, setFilter] = useState('all');

  useEffect(() => {
    loadRecords({ lite: true }).then((recs) => setRecords(recs || [])).catch(() => setRecords([]));
  }, []);

  if (records === null) {
    return (
      <div className="ceo-page">
        <h1>Orders &amp; Jobs</h1>
        <p className="ceo-note">Loading jobs…</p>
      </div>
    );
  }

  const total = records.length;
  const expired = records.filter(isExpired);
  const expiringSoon = records.filter((r) => !isExpired(r) && daysToExpiry(r) !== null && daysToExpiry(r) <= 30);
  const valid = total - expired.length;

  const shown = [...records]
    .sort((a, b) => (b.createdAt || '').localeCompare(a.createdAt || ''))
    .filter((r) => {
      if (filter === 'valid') return statusOf(r) === 'Valid';
      if (filter === 'expiring') return statusOf(r) === 'Expiring soon';
      if (filter === 'expired') return statusOf(r) === 'Expired';
      return true;
    });

  return (
    <div className="ceo-page">
      <h1>Orders &amp; Jobs</h1>
      <p className="ceo-note">Every inspection job that produced a card or certificate. Newest first — {total} in total.</p>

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
    </div>
  );
}
