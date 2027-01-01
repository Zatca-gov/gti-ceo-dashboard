// CEO — Certificate review. Review queue over the real CEO portal
// records: approve / reject / back to pending, with a review note.
// The decision is stored on the record itself (reviewStatus /
// reviewNote, allowlisted in lib/dashboard/record-schema.js) through
// updateRecord(id, { reviewStatus, reviewNote }) — a partial PATCH, so
// nothing else on the certificate changes.
'use client';
import { useEffect, useMemo, useState } from 'react';
import Link from 'next/link';
import { loadRecords, updateRecord, fmtDate } from '../../../../lib/dashboard/store';
import {
  matchesQuery, recordSearchFields, recordTypeOf, RECORD_TYPE_LABELS,
} from '../../../../lib/dashboard/search';
import { reviewStatusOf, rowsToCsv } from '../../../../lib/dashboard/ceo-crud-helpers';
import { downloadCsvText } from '../../../../components/dashboard/CeoCrud';

const PAGE_SIZE = 100;
const STATUSES = [
  ['all', 'All review statuses'],
  ['Pending', 'Pending'],
  ['Approved', 'Approved'],
  ['Rejected', 'Rejected'],
];
const TYPES = [
  ['all', 'All types'], ['equipment', 'Equipment'], ['operator', 'Operator'], ['welder', 'Welder'],
];

export default function CeoCertificateReview() {
  const [records, setRecords] = useState(null); // null = loading
  const [notes, setNotes] = useState({}); // record id -> edited note text
  const [q, setQ] = useState('');
  const [status, setStatus] = useState('Pending');
  const [type, setType] = useState('all');
  const [shown, setShown] = useState(PAGE_SIZE);
  const [busyId, setBusyId] = useState('');
  const [msg, setMsg] = useState('');
  const [error, setError] = useState('');

  useEffect(() => {
    try {
      const params = new URLSearchParams(window.location.search);
      const initialQ = params.get('q');
      const s = params.get('status');
      if (initialQ) setQ(initialQ);
      if (STATUSES.some(([v]) => v === s)) setStatus(s);
    } catch { /* ignore */ }
    loadRecords({ lite: true })
      .then((recs) => setRecords(recs || []))
      .catch((e) => {
        setRecords([]);
        setError('Could not load records for review: ' + e.message);
      });
  }, []);

  const rows = useMemo(
    () =>
      (records || [])
        .filter((r) => status === 'all' || reviewStatusOf(r) === status)
        .filter((r) => type === 'all' || recordTypeOf(r) === type)
        .filter((r) => matchesQuery(recordSearchFields(r), q))
        .sort((a, b) => String(b.createdAt || '').localeCompare(String(a.createdAt || ''))),
    [records, q, status, type],
  );

  async function review(rec, nextStatus) {
    if (busyId) return;
    const note = notes[rec.id] != null ? notes[rec.id] : rec.reviewNote || '';
    setBusyId(rec.id);
    setMsg('');
    setError('');
    try {
      const saved = await updateRecord(rec.id, {
        reviewStatus: nextStatus,
        reviewNote: note.trim(),
      });
      if (!saved) throw new Error('Record not found. Reload the page and try again.');
      setRecords((prev) =>
        (prev || []).map((r) =>
          r.id === rec.id
            ? { ...r, reviewStatus: saved.reviewStatus || nextStatus, reviewNote: saved.reviewNote || '' }
            : r,
        ),
      );
      setNotes((prev) => {
        const next = { ...prev };
        delete next[rec.id];
        return next;
      });
      setMsg((rec.name || rec.certNo || 'Record') + ' marked ' + nextStatus + '.');
    } catch (e) {
      setError('Could not save the review: ' + e.message);
    } finally {
      setBusyId('');
    }
  }

  if (records === null) {
    return (
      <div className="ceo-page">
        <h1>Certificate review</h1>
        <p className="ceo-note">Loading records for review…</p>
      </div>
    );
  }

  const count = (s) => records.filter((r) => reviewStatusOf(r) === s).length;
  const visible = rows.slice(0, shown);
  const reset = (fn) => (e) => { fn(e.target.value); setShown(PAGE_SIZE); };

  function exportCsv() {
    downloadCsvText(
      rowsToCsv(
        ['Name', 'Type', 'Company', 'Certificate no.', 'Sticker no.', 'Issue date',
          'Expiry date', 'Review status', 'Review note', 'Examiner'],
        rows.map((r) => [
          r.name || '', RECORD_TYPE_LABELS[recordTypeOf(r)], r.company || '',
          r.certNo || '', r.stickerNo || '', r.issueDate || '', r.expiryDate || '',
          reviewStatusOf(r), r.reviewNote || '', r.examiner || '',
        ]),
      ),
      'gti-certificate-review.csv',
    );
  }

  return (
    <div className="ceo-page">
      <h1>Certificate review</h1>
      <p className="ceo-note">
        Review queue for the CEO portal records. Approve or reject with a note — the decision
        is saved on the record.
      </p>
      {msg && <p className="ceo-form-ok">{msg}</p>}
      {error && <p className="ceo-form-error">{error}</p>}

      <div className="ceo-cards">
        <div className="ceo-card hero">
          <span>Pending</span><b>{count('Pending')}</b><span>waiting for review</span>
        </div>
        <div className="ceo-card">
          <span>Approved</span><b>{count('Approved')}</b><span>reviewed and accepted</span>
        </div>
        <div className="ceo-card">
          <span>Rejected</span><b>{count('Rejected')}</b><span>reviewed and refused</span>
        </div>
        <div className="ceo-card">
          <span>All records</span><b>{records.length}</b><span>in the CEO portal</span>
        </div>
      </div>

      <div className="ceo-panel">
        <div className="ceo-panel-head">
          <h2>Review queue ({rows.length})</h2>
          <button type="button" className="ceo-btn small ghost" disabled={rows.length === 0}
            onClick={exportCsv}>
            Export CSV ({rows.length})
          </button>
        </div>
        <div style={{ display: 'flex', gap: 10, flexWrap: 'wrap', marginBottom: 14 }}>
          <input
            type="search"
            value={q}
            onChange={reset(setQ)}
            placeholder="Search name, certificate no., company, sticker, serial…"
            aria-label="Search review queue"
            style={{ flex: '1 1 260px' }}
          />
          <select value={status} onChange={reset(setStatus)} aria-label="Review status">
            {STATUSES.map(([v, label]) => <option key={v} value={v}>{label}</option>)}
          </select>
          <select value={type} onChange={reset(setType)} aria-label="Record type">
            {TYPES.map(([v, label]) => <option key={v} value={v}>{label}</option>)}
          </select>
          {(q || status !== 'Pending' || type !== 'all') && (
            <button type="button" className="ceo-btn small ghost"
              onClick={() => { setQ(''); setStatus('Pending'); setType('all'); setShown(PAGE_SIZE); }}>
              Clear filters
            </button>
          )}
        </div>
        {rows.length === 0 && (
          <p className="ceo-note">
            {records.length === 0
              ? 'No records in the CEO portal yet.'
              : status === 'Pending' && !q && type === 'all'
                ? 'Nothing waiting — every record has been reviewed.'
                : 'No records match the search / filters.'}
          </p>
        )}
        {visible.length > 0 && (
          <table className="ceo-table">
            <thead>
              <tr>
                <th>Name</th><th>Type</th><th>Company</th><th>Certificate no.</th>
                <th>Expiry</th><th>Review</th><th>Review note</th><th>Decision</th>
              </tr>
            </thead>
            <tbody>
              {visible.map((r) => {
                const current = reviewStatusOf(r);
                const noteValue = notes[r.id] != null ? notes[r.id] : r.reviewNote || '';
                const noteDirty = notes[r.id] != null && notes[r.id] !== (r.reviewNote || '');
                const busy = busyId === r.id;
                return (
                  <tr key={r.id}>
                    <td>
                      <Link href={'/dashboard/records/' + r.id}>{r.name || '—'}</Link>
                      {r.trade && <div className="ceo-note">{r.trade}</div>}
                    </td>
                    <td>{RECORD_TYPE_LABELS[recordTypeOf(r)]}</td>
                    <td>{r.company || '—'}</td>
                    <td>{r.certNo || '—'}</td>
                    <td>{r.expiryDate ? fmtDate(r.expiryDate) : '—'}</td>
                    <td>{current}</td>
                    <td style={{ minWidth: 200 }}>
                      <input
                        type="text"
                        value={noteValue}
                        placeholder="Review note…"
                        aria-label={'Review note for ' + (r.name || r.certNo || 'record')}
                        disabled={busy}
                        style={{ width: '100%' }}
                        onChange={(e) => setNotes((prev) => ({ ...prev, [r.id]: e.target.value }))}
                      />
                    </td>
                    <td style={{ whiteSpace: 'nowrap' }}>
                      <button type="button" className="ceo-btn small" disabled={busy || (current === 'Approved' && !noteDirty)}
                        onClick={() => review(r, 'Approved')}>
                        {busy ? 'Saving…' : 'Approve'}
                      </button>{' '}
                      <button type="button" className="ceo-btn danger small" disabled={busy || (current === 'Rejected' && !noteDirty)}
                        onClick={() => review(r, 'Rejected')}>
                        Reject
                      </button>{' '}
                      {current !== 'Pending' && (
                        <button type="button" className="ceo-btn ghost small" disabled={busy}
                          onClick={() => review(r, 'Pending')}>
                          Pending
                        </button>
                      )}
                      {noteDirty && current !== 'Pending' && (
                        <>
                          {' '}
                          <button type="button" className="ceo-btn ghost small" disabled={busy}
                            onClick={() => review(r, current)}>
                            Save note
                          </button>
                        </>
                      )}
                    </td>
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
