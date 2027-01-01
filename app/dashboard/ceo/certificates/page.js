// CEO — Certificates. The real records as a searchable table: filter by
// type (equipment / operator / welder) and status (valid / expired),
// open a record to view/print its card and certificate. Sidebar links
// arrive as ?type=equipment|operator|welder and ?status=valid|expired
// (both can combine); ?q= pre-fills the search box.
'use client';
import { useEffect, useMemo, useState } from 'react';
import Link from 'next/link';
import { loadRecords, isExpired, hasCertificate, fmtDate } from '../../../../lib/dashboard/store';
import {
  filterRecords, recordTypeOf, recordStatusOf, RECORD_TYPE_LABELS,
} from '../../../../lib/dashboard/search';

const PAGE_SIZE = 200;
const TYPES = [
  ['all', 'All types'], ['equipment', 'Equipment'], ['operator', 'Operator'], ['welder', 'Welder'],
];
const STATUSES = [
  ['all', 'All statuses'], ['valid', 'Valid'], ['expired', 'Expired'],
];

export default function CeoCertificates() {
  const [records, setRecords] = useState(null);
  const [q, setQ] = useState('');
  const [type, setType] = useState('all');
  const [status, setStatus] = useState('all');
  const [shown, setShown] = useState(PAGE_SIZE);

  useEffect(() => {
    loadRecords({ lite: true }).then((recs) => setRecords(recs || [])).catch(() => setRecords([]));
    try {
      const params = new URLSearchParams(window.location.search);
      const t = params.get('type');
      const s = params.get('status');
      const initialQ = params.get('q');
      if (TYPES.some(([v]) => v === t)) setType(t);
      if (STATUSES.some(([v]) => v === s)) setStatus(s);
      if (initialQ) setQ(initialQ);
    } catch { /* no params — defaults */ }
  }, []);

  const rows = useMemo(() => {
    if (!records) return [];
    return filterRecords(records, { q, type, status })
      .sort((a, b) => String(b.createdAt || '').localeCompare(String(a.createdAt || '')));
  }, [records, q, type, status]);

  if (records === null) {
    return (
      <div className="ceo-page">
        <h1>Certificates</h1>
        <p className="ceo-note">Loading certificates…</p>
      </div>
    );
  }

  const total = records.length;
  const uploaded = records.filter(hasCertificate).length;
  const expired = records.filter(isExpired).length;
  const byType = (t) => records.filter((r) => recordTypeOf(r) === t).length;
  const visible = rows.slice(0, shown);
  const reset = (fn) => (e) => { fn(e.target.value); setShown(PAGE_SIZE); };

  return (
    <div className="ceo-page">
      <h1>Certificates</h1>
      <p className="ceo-note">Every card and certificate from the real records — {total} in total. Open a row to view or print it.</p>

      <div className="ceo-cards five">
        <div className="ceo-card hero"><span>All records</span><b>{total}</b><span>cards &amp; certificates</span></div>
        <div className="ceo-card"><span>Equipment</span><b>{byType('equipment')}</b><span>equipment certificates</span></div>
        <div className="ceo-card"><span>Operator</span><b>{byType('operator')}</b><span>operator cards</span></div>
        <div className="ceo-card"><span>Welder</span><b>{byType('welder')}</b><span>welder cards</span></div>
        <div className="ceo-card"><span>Expired</span><b>{expired}</b><span>past expiry date</span></div>
      </div>

      <div className="ceo-panel">
        <div className="ceo-panel-head">
          <h2>
            {type === 'all' ? 'All certificates' : RECORD_TYPE_LABELS[type] + ' certificates'}
            {status !== 'all' ? ' — ' + status : ''} ({rows.length})
          </h2>
          <Link href="/dashboard/ceo/generate" className="ceo-btn small">+ Generate certificate</Link>
        </div>
        <div style={{ display: 'flex', gap: 10, flexWrap: 'wrap', marginBottom: 14 }}>
          <input
            type="search"
            value={q}
            onChange={reset(setQ)}
            placeholder="Search name, certificate no., company, city, sticker, serial…"
            aria-label="Search certificates"
            style={{ flex: '1 1 260px' }}
          />
          <select value={type} onChange={reset(setType)} aria-label="Certificate type">
            {TYPES.map(([v, label]) => <option key={v} value={v}>{label}</option>)}
          </select>
          <select value={status} onChange={reset(setStatus)} aria-label="Certificate status">
            {STATUSES.map(([v, label]) => <option key={v} value={v}>{label}</option>)}
          </select>
          {(q || type !== 'all' || status !== 'all') && (
            <button
              type="button"
              className="ceo-btn small ghost"
              onClick={() => { setQ(''); setType('all'); setStatus('all'); setShown(PAGE_SIZE); }}
            >
              Clear filters
            </button>
          )}
        </div>
        <p className="ceo-note">{uploaded} of {total} records have a certificate file uploaded.</p>
        {rows.length === 0 && <p className="ceo-note">No certificates match{q ? ' “' + q + '”' : ' these filters'}.</p>}
        {visible.length > 0 && (
          <table className="ceo-table">
            <thead>
              <tr>
                <th>Name</th><th>Type</th><th>Trade / category</th><th>Company</th><th>City</th>
                <th>Certificate no.</th><th>Sticker</th><th>Issued</th><th>Expiry</th><th>Status</th><th></th>
              </tr>
            </thead>
            <tbody>
              {visible.map((r) => (
                <tr key={r.id}>
                  <td><Link href={'/dashboard/records/' + r.id}>{r.name || '—'}</Link></td>
                  <td>{RECORD_TYPE_LABELS[recordTypeOf(r)]}</td>
                  <td>{r.trade || r.certificateCategory || '—'}</td>
                  <td>{r.company || '—'}</td>
                  <td>{r.city || '—'}</td>
                  <td>{r.certNo || '—'}</td>
                  <td>{r.stickerNo || '—'}</td>
                  <td>{r.issueDate ? fmtDate(r.issueDate) : '—'}</td>
                  <td>{r.expiryDate ? fmtDate(r.expiryDate) : '—'}</td>
                  <td>{recordStatusOf(r)}</td>
                  <td style={{ whiteSpace: 'nowrap' }}>
                    <Link href={'/dashboard/records/' + r.id}>View</Link>
                    {' · '}
                    <Link href={'/dashboard/records/' + r.id} title="Open the record — Print Card / Print Certificate are on that page">Print</Link>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
        {rows.length > shown && (
          <p className="ceo-note" style={{ marginTop: 12 }}>
            Showing {shown} of {rows.length}.{' '}
            <button type="button" className="ceo-btn small ghost" onClick={() => setShown((n) => n + PAGE_SIZE)}>
              Show {Math.min(PAGE_SIZE, rows.length - shown)} more
            </button>
          </p>
        )}
      </div>

      <div className="ceo-panel">
        <h2>Certificate pages</h2>
        <div className="ceo-link-list">
          <Link className="ceo-link-row" href="/dashboard/cards"><b>Issue cards</b><span>All cards — issuing a new card starts from Generate certificate.</span></Link>
          <Link className="ceo-link-row" href="/dashboard/certificates"><b>Certificate review</b><span>Review the uploaded certificate files.</span></Link>
          <Link className="ceo-link-row" href="/dashboard/welder-cards"><b>Welder cards</b><span>{byType('welder')} welder card{byType('welder') === 1 ? '' : 's'}.</span></Link>
          <Link className="ceo-link-row" href="/dashboard/checklists"><b>Checklists</b><span>Inspection checklists for every type.</span></Link>
          <Link className="ceo-link-row" href="/dashboard/ceo/stickers"><b>Sticker stock</b><span>Sticker numbers available, used and void.</span></Link>
          <Link className="ceo-link-row" href="/dashboard/import"><b>Import Cards data</b><span>Bring card data in from a file.</span></Link>
          <Link className="ceo-link-row" href="/verification"><b>Verify a certificate</b><span>Public verification page — the same page a QR code opens.</span></Link>
        </div>
      </div>
    </div>
  );
}
