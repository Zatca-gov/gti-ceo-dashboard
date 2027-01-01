// CEO — Welder qualification. The welder records from the real CEO
// portal records (lite list): search, validity filter
// (valid / expiring within 30 days / expired), days left, CSV export
// of what is shown, and a link to create a new welder record.
'use client';
import { useEffect, useMemo, useState } from 'react';
import Link from 'next/link';
import { loadRecords, fmtDate } from '../../../../lib/dashboard/store';
import { matchesQuery, recordSearchFields, recordTypeOf } from '../../../../lib/dashboard/search';
import { daysUntil, expiryBucket, rowsToCsv } from '../../../../lib/dashboard/ceo-crud-helpers';
import { downloadCsvText } from '../../../../components/dashboard/CeoCrud';

const PAGE_SIZE = 200;
const STATUSES = [
  ['all', 'All statuses'],
  ['valid', 'Valid (over 30 days)'],
  ['expiring', 'Expiring within 30 days'],
  ['expired', 'Expired'],
  ['none', 'No expiry date'],
];
const BUCKET_LABELS = {
  valid: 'Valid', expiring: 'Expiring soon', expired: 'Expired', none: 'No expiry',
};

export default function CeoWelderQualification() {
  const [records, setRecords] = useState(null); // null = loading
  const [error, setError] = useState('');
  const [q, setQ] = useState('');
  const [status, setStatus] = useState('all');
  const [shown, setShown] = useState(PAGE_SIZE);

  useEffect(() => {
    try {
      const initialQ = new URLSearchParams(window.location.search).get('q');
      if (initialQ) setQ(initialQ);
    } catch { /* ignore */ }
    loadRecords({ lite: true })
      .then((recs) => setRecords(recs || []))
      .catch((e) => {
        setRecords([]);
        setError('Could not load welder records: ' + e.message);
      });
  }, []);

  const welders = useMemo(
    () => (records || []).filter((r) => recordTypeOf(r) === 'welder'),
    [records],
  );
  const rows = useMemo(
    () =>
      welders
        .filter((r) => status === 'all' || expiryBucket(r.expiryDate) === status)
        .filter((r) => matchesQuery(recordSearchFields(r), q))
        .sort((a, b) => String(a.expiryDate || '9999').localeCompare(String(b.expiryDate || '9999'))),
    [welders, q, status],
  );

  if (records === null) {
    return (
      <div className="ceo-page">
        <h1>Welder qualification</h1>
        <p className="ceo-note">Loading welder records…</p>
      </div>
    );
  }

  const count = (bucket) => welders.filter((r) => expiryBucket(r.expiryDate) === bucket).length;
  const visible = rows.slice(0, shown);
  const reset = (fn) => (e) => { fn(e.target.value); setShown(PAGE_SIZE); };

  function exportCsv() {
    downloadCsvText(
      rowsToCsv(
        ['Name', 'Company', 'Trade', 'Certificate no.', 'Sticker no.', 'Issue date',
          'Expiry date', 'Days left', 'Status', 'City', 'Examiner'],
        rows.map((r) => {
          const days = daysUntil(r.expiryDate);
          return [
            r.name || '', r.company || '', r.trade || '', r.certNo || '',
            r.stickerNo || '', r.issueDate || '', r.expiryDate || '',
            days == null ? '' : days, BUCKET_LABELS[expiryBucket(r.expiryDate)],
            r.city || '', r.examiner || '',
          ];
        }),
      ),
      'gti-welder-qualification.csv',
    );
  }

  return (
    <div className="ceo-page">
      <h1>Welder qualification</h1>
      <p className="ceo-note">
        Every welder qualification in the CEO portal — {welders.length} in total, soonest
        expiry first.
      </p>
      {error && <p className="ceo-form-error">{error}</p>}

      <div className="ceo-cards">
        <div className="ceo-card hero">
          <span>All welders</span><b>{welders.length}</b><span>qualification records</span>
        </div>
        <div className="ceo-card">
          <span>Valid</span><b>{count('valid')}</b><span>over 30 days left</span>
        </div>
        <div className="ceo-card">
          <span>Expiring soon</span><b>{count('expiring')}</b><span>within 30 days</span>
        </div>
        <div className="ceo-card">
          <span>Expired</span><b>{count('expired')}</b><span>past expiry date</span>
        </div>
      </div>

      <div className="ceo-panel">
        <div className="ceo-panel-head">
          <h2>Welder records ({rows.length})</h2>
          <span style={{ display: 'flex', gap: 10, flexWrap: 'wrap' }}>
            <button type="button" className="ceo-btn small ghost" disabled={rows.length === 0}
              onClick={exportCsv}>
              Export CSV ({rows.length})
            </button>
            <Link href="/dashboard/welder/new" className="ceo-btn small">+ New welder</Link>
          </span>
        </div>
        <div style={{ display: 'flex', gap: 10, flexWrap: 'wrap', marginBottom: 14 }}>
          <input
            type="search"
            value={q}
            onChange={reset(setQ)}
            placeholder="Search name, certificate no., company, sticker…"
            aria-label="Search welder records"
            style={{ flex: '1 1 260px' }}
          />
          <select value={status} onChange={reset(setStatus)} aria-label="Validity status">
            {STATUSES.map(([v, label]) => <option key={v} value={v}>{label}</option>)}
          </select>
          {(q || status !== 'all') && (
            <button type="button" className="ceo-btn small ghost"
              onClick={() => { setQ(''); setStatus('all'); setShown(PAGE_SIZE); }}>
              Clear filters
            </button>
          )}
        </div>
        {rows.length === 0 && (
          <p className="ceo-note">
            {welders.length === 0
              ? 'No welder records in the CEO portal yet. Use New welder to create the first one.'
              : 'No welder records match the search / filter.'}
          </p>
        )}
        {visible.length > 0 && (
          <table className="ceo-table">
            <thead>
              <tr>
                <th>Name</th><th>Company</th><th>Certificate no.</th><th>Issued</th>
                <th>Expiry</th><th>Days left</th><th>Status</th><th></th>
              </tr>
            </thead>
            <tbody>
              {visible.map((r) => {
                const days = daysUntil(r.expiryDate);
                const bucket = expiryBucket(r.expiryDate);
                return (
                  <tr key={r.id}>
                    <td>
                      <Link href={'/dashboard/records/' + r.id}>{r.name || '—'}</Link>
                      {r.trade && <div className="ceo-note">{r.trade}</div>}
                    </td>
                    <td>{r.company || '—'}</td>
                    <td>{r.certNo || '—'}</td>
                    <td>{r.issueDate ? fmtDate(r.issueDate) : '—'}</td>
                    <td>{r.expiryDate ? fmtDate(r.expiryDate) : '—'}</td>
                    <td>{days == null ? '—' : days}</td>
                    <td>{BUCKET_LABELS[bucket]}</td>
                    <td><Link href={'/dashboard/records/' + r.id}>View</Link></td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        )}
        {rows.length > shown && (
          <p className="ceo-note" style={{ marginTop: 12 }}>
            Showing {shown} of {rows.length} (CSV exports all {rows.length}).{' '}
            <button type="button" className="ceo-btn small ghost"
              onClick={() => setShown((n) => n + PAGE_SIZE)}>
              Show {Math.min(PAGE_SIZE, rows.length - shown)} more
            </button>
          </p>
        )}
      </div>
    </div>
  );
}
