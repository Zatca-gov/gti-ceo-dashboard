// CEO — Reports. Period summaries from the real records (counts only),
// plus a CSV download of every record for the CEO's own files.
'use client';
import { useEffect, useState } from 'react';
import Link from 'next/link';
import { loadRecords, isExpired, hasCertificate } from '../../../../lib/dashboard/store';
import { filterRecords } from '../../../../lib/dashboard/search';

function csvCell(v) {
  const s = String(v == null ? '' : v);
  return /[",\n]/.test(s) ? '"' + s.replace(/"/g, '""') + '"' : s;
}

export default function CeoReports() {
  const [records, setRecords] = useState(null);
  const [q, setQ] = useState('');

  useEffect(() => {
    loadRecords({ lite: true }).then((recs) => setRecords(recs || [])).catch(() => setRecords([]));
  }, []);

  if (records === null) {
    return (
      <div className="ceo-page">
        <h1>Reports</h1>
        <p className="ceo-note">Loading reports…</p>
      </div>
    );
  }

  const total = records.length;
  const monthStr = new Date().toLocaleDateString('en-CA').slice(0, 7);
  const todayStr = new Date().toLocaleDateString('en-CA');
  const thisMonth = records.filter((r) => (r.createdAt || '').slice(0, 7) === monthStr);
  const today = records.filter((r) => (r.createdAt || '').slice(0, 10) === todayStr);

  // Search narrows the summary tables and the CSV to matching records;
  // the cards above stay all-time totals.
  const matching = q.trim() ? filterRecords(records, { q }) : records;

  const byCity = {};
  const byPerson = {};
  const byTrade = {};
  matching.forEach((r) => {
    const city = (r.city || '').trim() || 'Not set';
    const who = (r.createdBy || '').trim() || 'Not named';
    const trade = (r.trade || '').trim() || 'Not set';
    byCity[city] = (byCity[city] || 0) + 1;
    byPerson[who] = (byPerson[who] || 0) + 1;
    byTrade[trade] = (byTrade[trade] || 0) + 1;
  });
  const top = (obj) => Object.entries(obj).sort((a, b) => b[1] - a[1]);

  function downloadCsv() {
    const header = ['Name', 'Trade', 'Company', 'City', 'Certificate no.', 'Sticker no.', 'Issue date', 'Expiry date', 'Examiner', 'Created by', 'Created at', 'Status'];
    const lines = [header.map(csvCell).join(',')];
    [...matching]
      .sort((a, b) => (b.createdAt || '').localeCompare(a.createdAt || ''))
      .forEach((r) => {
        lines.push([
          r.name, r.trade, r.company, r.city, r.certNo, r.stickerNo,
          r.issueDate, r.expiryDate, r.examiner, r.createdBy, r.createdAt,
          isExpired(r) ? 'Expired' : 'Valid',
        ].map(csvCell).join(','));
      });
    const blob = new Blob([lines.join('\n')], { type: 'text/csv;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = 'gti-records.csv';
    a.click();
    URL.revokeObjectURL(url);
  }

  return (
    <div className="ceo-page">
      <h1>Reports</h1>
      <p className="ceo-note">Summaries from the real records. Counts only — GTI keeps no money figures in this dashboard.</p>

      <div className="ceo-cards five">
        <div className="ceo-card hero"><span>Cards today</span><b>{today.length}</b><span>records created today</span></div>
        <div className="ceo-card"><span>Cards this month</span><b>{thisMonth.length}</b><span>records created this month</span></div>
        <div className="ceo-card"><span>Cards all time</span><b>{total}</b><span>records in total</span></div>
        <div className="ceo-card"><span>Certificates uploaded</span><b>{records.filter(hasCertificate).length}</b><span>records with a file</span></div>
        <div className="ceo-card"><span>Expired</span><b>{records.filter(isExpired).length}</b><span>past expiry date</span></div>
      </div>

      <div className="ceo-panel" id="search">
        <h2>Search reports</h2>
        <p className="ceo-note">
          Filter the tables and CSV below by name, company, city, trade, certificate or sticker number.
          {q.trim() ? ' ' + matching.length + ' of ' + total + ' records match “' + q.trim() + '”.' : ''}
        </p>
        <input
          type="search"
          value={q}
          onChange={(e) => setQ(e.target.value)}
          placeholder="e.g. Riyadh, a company, Crane Operator…"
          aria-label="Search reports"
          style={{ width: '100%' }}
        />
      </div>

      <div className="ceo-panel">
        <h2 id="download">Download</h2>
        <p className="ceo-note">{q.trim() ? 'The ' + matching.length + ' matching records' : 'Every record'} as a spreadsheet file (CSV) — name, trade, company, city, certificate and sticker numbers, dates, examiner, created by, status.</p>
        <button type="button" className="ceo-btn" onClick={downloadCsv} disabled={matching.length === 0}>
          {q.trim() ? 'Download matching records (CSV)' : 'Download all records (CSV)'}
        </button>
      </div>

      <div className="ceo-grid2">
        <div className="ceo-panel">
          <h2 id="by-city">By city</h2>
          {top(byCity).length === 0 && <p className="ceo-note">No records yet.</p>}
          {top(byCity).length > 0 && (
            <table className="ceo-table">
              <thead><tr><th>City</th><th>Cards</th></tr></thead>
              <tbody>
                {top(byCity).map(([city, n]) => (
                  <tr key={city}><td>{city}</td><td>{n}</td></tr>
                ))}
              </tbody>
            </table>
          )}
        </div>
        <div className="ceo-panel">
          <h2 id="by-employee">By employee — all time</h2>
          <p className="ceo-note">Names come from “Created by”. Older records show as “Not named”.</p>
          {top(byPerson).length === 0 && <p className="ceo-note">No records yet.</p>}
          {top(byPerson).length > 0 && (
            <table className="ceo-table">
              <thead><tr><th>Employee</th><th>Cards</th></tr></thead>
              <tbody>
                {top(byPerson).map(([who, n]) => (
                  <tr key={who}><td>{who}</td><td>{n}</td></tr>
                ))}
              </tbody>
            </table>
          )}
        </div>
      </div>

      <div className="ceo-panel">
        <h2 id="by-trade">By trade</h2>
        {top(byTrade).length === 0 && <p className="ceo-note">No records yet.</p>}
        {top(byTrade).length > 0 && (
          <table className="ceo-table">
            <thead><tr><th>Trade</th><th>Cards</th></tr></thead>
            <tbody>
              {top(byTrade).map(([trade, n]) => (
                <tr key={trade}><td>{trade}</td><td>{n}</td></tr>
              ))}
            </tbody>
          </table>
        )}
        <p className="ceo-note"><Link href="/dashboard/ceo">← Back to CEO Dashboard</Link></p>
      </div>
    </div>
  );
}
