// CEO — Registers. The real registers as tables, not just links: the
// all-records register (search + type/status/city filter + CSV of what
// is shown), one register per city, and a sticker summary. Sidebar
// links arrive as ?city=<City> or #all / #cities / #stickers.
'use client';
import { useEffect, useMemo, useState } from 'react';
import Link from 'next/link';
import { loadRecords, loadStickerStock, fmtDate } from '../../../../lib/dashboard/store';
import {
  filterRecords, recordTypeOf, recordStatusOf, RECORD_TYPE_LABELS, recordsToCsv,
} from '../../../../lib/dashboard/search';

const CITIES = ['Jeddah', 'Riyadh', 'Neom', 'Jizan', 'RedSea', 'Dammam'];
const PAGE_SIZE = 200;
const TYPES = [
  ['all', 'All types'], ['equipment', 'Equipment'], ['operator', 'Operator'], ['welder', 'Welder'],
];
const STATUSES = [
  ['all', 'All statuses'], ['valid', 'Valid'], ['expired', 'Expired'],
];

function downloadCsv(rows, filename) {
  const blob = new Blob([recordsToCsv(rows)], { type: 'text/csv;charset=utf-8' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  a.click();
  URL.revokeObjectURL(url);
}

export default function CeoRegisters() {
  const [records, setRecords] = useState(null);
  const [stickers, setStickers] = useState(null); // null = not loaded / not available
  const [q, setQ] = useState('');
  const [type, setType] = useState('all');
  const [status, setStatus] = useState('all');
  const [city, setCity] = useState('');
  const [shown, setShown] = useState(PAGE_SIZE);

  useEffect(() => {
    loadRecords({ lite: true }).then((recs) => setRecords(recs || [])).catch(() => setRecords([]));
    loadStickerStock().then(setStickers).catch(() => setStickers(null));
    try {
      const params = new URLSearchParams(window.location.search);
      const c = params.get('city');
      const initialQ = params.get('q');
      if (c) setCity(c);
      if (initialQ) setQ(initialQ);
    } catch { /* no params — defaults */ }
  }, []);

  const rows = useMemo(() => {
    if (!records) return [];
    return filterRecords(records, { q, type, status, city })
      .sort((a, b) => String(b.createdAt || '').localeCompare(String(a.createdAt || '')));
  }, [records, q, type, status, city]);

  if (records === null) {
    return (
      <div className="ceo-page">
        <h1>Registers</h1>
        <p className="ceo-note">Loading registers…</p>
      </div>
    );
  }

  const total = records.length;
  const normCity = (c) => String(c || '').trim().toLowerCase().replace(/\s+/g, '');
  const cityCount = (name) => records.filter((r) => normCity(r.city) === normCity(name)).length;
  const otherCities = [...new Set(records.map((r) => (r.city || '').trim()).filter(Boolean))]
    .filter((c) => !CITIES.some((known) => normCity(known) === normCity(c)))
    .sort();
  const visible = rows.slice(0, shown);
  const reset = (fn) => (e) => { fn(e.target.value); setShown(PAGE_SIZE); };
  const pickCity = (name) => { setCity(name); setShown(PAGE_SIZE); };
  const csvName = 'gti-register' + (city ? '-' + city.toLowerCase().replace(/\s+/g, '-') : '-all') + '.csv';

  return (
    <div className="ceo-page">
      <h1>Registers</h1>
      <p className="ceo-note">GTI’s registers from the real records — {total} records in total. Search, filter, then download exactly what is shown as CSV.</p>

      <div className="ceo-panel" id="all">
        <div className="ceo-panel-head">
          <h2>{city ? city + ' register' : 'All records register'} ({rows.length})</h2>
          <button
            type="button"
            className="ceo-btn small"
            disabled={rows.length === 0}
            onClick={() => downloadCsv(rows, csvName)}
          >
            Download shown as CSV
          </button>
        </div>
        <div style={{ display: 'flex', gap: 10, flexWrap: 'wrap', marginBottom: 14 }}>
          <input
            type="search"
            value={q}
            onChange={reset(setQ)}
            placeholder="Search name, certificate no., company, sticker, serial…"
            aria-label="Search register"
            style={{ flex: '1 1 260px' }}
          />
          <select value={type} onChange={reset(setType)} aria-label="Record type">
            {TYPES.map(([v, label]) => <option key={v} value={v}>{label}</option>)}
          </select>
          <select value={status} onChange={reset(setStatus)} aria-label="Record status">
            {STATUSES.map(([v, label]) => <option key={v} value={v}>{label}</option>)}
          </select>
          <select value={city} onChange={reset(setCity)} aria-label="City">
            <option value="">All cities</option>
            {[...CITIES, ...otherCities].map((c) => (
              <option key={c} value={c}>{c} ({cityCount(c)})</option>
            ))}
          </select>
          {(q || type !== 'all' || status !== 'all' || city) && (
            <button
              type="button"
              className="ceo-btn small ghost"
              onClick={() => { setQ(''); setType('all'); setStatus('all'); setCity(''); setShown(PAGE_SIZE); }}
            >
              Clear filters
            </button>
          )}
        </div>
        {rows.length === 0 && <p className="ceo-note">No records match{q ? ' “' + q + '”' : ' these filters'}.</p>}
        {visible.length > 0 && (
          <table className="ceo-table">
            <thead>
              <tr>
                <th>Name</th><th>Type</th><th>Trade / category</th><th>Company</th><th>City</th>
                <th>Certificate no.</th><th>Sticker</th><th>Serial / plate</th>
                <th>Issued</th><th>Expiry</th><th>Status</th><th>Examiner</th><th></th>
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
                  <td>{r.equipmentSerial || r.equipmentPlateId || '—'}</td>
                  <td>{r.issueDate ? fmtDate(r.issueDate) : '—'}</td>
                  <td>{r.expiryDate ? fmtDate(r.expiryDate) : '—'}</td>
                  <td>{recordStatusOf(r)}</td>
                  <td>{r.examiner || '—'}</td>
                  <td><Link href={'/dashboard/records/' + r.id}>View</Link></td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
        {rows.length > shown && (
          <p className="ceo-note" style={{ marginTop: 12 }}>
            Showing {shown} of {rows.length} (CSV downloads all {rows.length}).{' '}
            <button type="button" className="ceo-btn small ghost" onClick={() => setShown((n) => n + PAGE_SIZE)}>
              Show {Math.min(PAGE_SIZE, rows.length - shown)} more
            </button>
          </p>
        )}
      </div>

      <div className="ceo-panel" id="cities">
        <h2>City registers</h2>
        <p className="ceo-note">Pick a city to filter the register above, or open its own city page.</p>
        <div className="ceo-link-list">
          {[...CITIES, ...otherCities].map((name) => (
            <div key={name} className="ceo-link-row" style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', gap: 12 }}>
              <span>
                <b style={{ color: 'inherit' }}>{name} <span className="ceo-count">{cityCount(name)}</span></b>
                <span style={{ display: 'block' }}>Cards registered in {name}.</span>
              </span>
              <span style={{ whiteSpace: 'nowrap' }}>
                <button type="button" className="ceo-btn small ghost" onClick={() => pickCity(name)}>Show register</button>
                {' '}
                <Link href={'/dashboard/cities/' + name.toLowerCase().replace(/\s+/g, '')}>City page</Link>
              </span>
            </div>
          ))}
        </div>
        {city && (
          <p className="ceo-note" style={{ marginTop: 10 }}>
            Showing the {city} register above.{' '}
            <button type="button" className="ceo-btn small ghost" onClick={() => pickCity('')}>Back to all cities</button>
          </p>
        )}
      </div>

      <div className="ceo-panel" id="stickers">
        <h2>Sticker summary</h2>
        {stickers && stickers.counts ? (
          <>
            <div className="ceo-cards">
              <div className={'ceo-card' + (stickers.counts.available ? ' hero' : '')}>
                <span>Available</span><b>{stickers.counts.available}</b><span>ready to use</span>
              </div>
              <div className="ceo-card"><span>Used</span><b>{stickers.counts.used}</b><span>on certificates</span></div>
              <div className="ceo-card"><span>Void</span><b>{stickers.counts.void}</b><span>spoiled / cancelled</span></div>
              <div className="ceo-card"><span>Next up</span><b>{stickers.nextUp || '—'}</b><span>{stickers.nextUp ? 'goes on the next certificate' : 'no sticker ready'}</span></div>
            </div>
            <p className="ceo-note"><Link href="/dashboard/ceo/stickers">Open sticker stock →</Link></p>
          </>
        ) : (
          <p className="ceo-note">
            Sticker counts are on the sticker stock page.{' '}
            <Link href="/dashboard/ceo/stickers">Open sticker stock →</Link>
          </p>
        )}
      </div>
    </div>
  );
}
