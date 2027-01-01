// CEO — Tools. GTI letterhead (download PDF/DOCX, printable page) and
// data-quality checks over the real records. Checks only report and
// link to the fix (record edit page / sticker stock) — nothing here
// changes data on its own. Sidebar anchors: #letterhead, #checks,
// #missing-sticker, #duplicates.
'use client';
import { useEffect, useMemo, useState } from 'react';
import Link from 'next/link';
import { loadRecords } from '../../../../lib/dashboard/store';
import { dataQuality, recordSearchFields, scoreFields } from '../../../../lib/dashboard/search';
import { CERTIFICATE_TYPES } from '../../../../lib/dashboard/certificate-types';
import {
  calculateLoadTest, swlTable, standardsRows, searchStandards,
  filterSavedCalculations, toCsv,
} from '../../../../lib/dashboard/load-calc';

const SAVED_KEY = 'gti-load-calculations';

function downloadCsv(filename, csv) {
  const url = URL.createObjectURL(new Blob([csv], { type: 'text/csv;charset=utf-8' }));
  const a = document.createElement('a');
  a.href = url; a.download = filename; a.click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

function LoadCalculator() {
  const [form, setForm] = useState({
    label: '', ratedCapacity: '', referenceRadius: '3', radius: '', boomLength: '', testLoadPercent: '100',
  });
  const [saved, setSaved] = useState([]);
  const [savedQ, setSavedQ] = useState('');
  const [notice, setNotice] = useState('');
  useEffect(() => {
    try {
      const raw = JSON.parse(window.localStorage.getItem(SAVED_KEY) || '[]');
      // eslint-disable-next-line react-hooks/set-state-in-effect -- one-time restore of saved calculations
      if (Array.isArray(raw)) setSaved(raw);
    } catch { setSaved([]); }
  }, []);
  const set = (patch) => setForm((f) => ({ ...f, ...patch }));
  const calc = calculateLoadTest(form);
  const table = calc.ok ? swlTable(form) : [];
  const shownSaved = filterSavedCalculations(saved, savedQ);

  function persist(list) {
    setSaved(list);
    try { window.localStorage.setItem(SAVED_KEY, JSON.stringify(list)); } catch { /* storage full/blocked */ }
  }
  function save() {
    if (!calc.ok) return;
    const row = {
      id: 'calc-' + Date.now(), // eslint-disable-line react-hooks/purity -- event handler, not render
      label: form.label.trim() || 'Load test calculation',
      savedAt: new Date().toISOString().slice(0, 10),
      ratedCapacity: calc.ratedCapacity, referenceRadius: calc.referenceRadius,
      radius: calc.radius, boomLength: calc.boomLength || '',
      testLoadPercent: calc.testLoadPercent, swlAtRadius: calc.swlAtRadius,
      testLoad: calc.testLoad, testMoment: calc.testMoment,
    };
    persist([row, ...saved]);
    setNotice('Saved “' + row.label + '” — saved calculations stay in this browser.');
  }
  const field = (label, key, step) => (
    <label>{label}
      <input type="number" min="0" step={step || 'any'} value={form[key]}
        onChange={(e) => set({ [key]: e.target.value })} style={{ width: '100%', marginTop: 6 }} />
    </label>
  );
  return (
    <div>
      <div className="ceo-panel">
        <h2>Load test calculator</h2>
        <p className="ceo-note">
          Estimate only: allowable load = rated capacity × reference radius ÷ radius, never above the
          rated capacity. <b>The inspector must verify every figure against the crane manufacturer’s
          load chart</b> before any test — this does not replace the load chart.
        </p>
        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(180px, 1fr))', gap: 14 }}>
          <label>Label (crane / site)
            <input type="text" value={form.label} placeholder="e.g. Mobile crane — Jubail site"
              onChange={(e) => set({ label: e.target.value })} style={{ width: '100%', marginTop: 6 }} />
          </label>
          {field('Rated capacity (tonnes)', 'ratedCapacity')}
          {field('Reference radius — rated at (m)', 'referenceRadius')}
          {field('Test radius (m)', 'radius')}
          {field('Boom length (m)', 'boomLength')}
          {field('Test load (% of SWL at radius)', 'testLoadPercent')}
        </div>
        {!calc.ok && form.ratedCapacity !== '' && (
          <p className="ceo-note" style={{ marginTop: 12 }}>{calc.errors.join(' · ')}</p>
        )}
        {calc.ok && (
          <>
            <div className="ceo-cards" style={{ marginTop: 16 }}>
              <div className="ceo-card hero"><span>Test load</span><b>{calc.testLoad} t</b><span>{calc.testLoadPercent}% of SWL at {calc.radius} m</span></div>
              <div className="ceo-card"><span>SWL at {calc.radius} m (estimate)</span><b>{calc.swlAtRadius} t</b><span>verify against load chart</span></div>
              <div className="ceo-card"><span>Test load moment</span><b>{calc.testMoment} t·m</b><span>test load × radius</span></div>
              <div className="ceo-card"><span>Utilisation</span><b>{calc.utilisationPercent}%</b><span>of SWL at this radius</span></div>
            </div>
            {calc.warnings.map((w) => <p key={w} className="ceo-note">⚠ {w}</p>)}
            <div className="ceo-btn-row">
              <button type="button" className="ceo-btn" onClick={save}>Save calculation</button>
              <button type="button" className="ceo-btn ghost" onClick={() => downloadCsv(
                'swl-at-radius.csv',
                toCsv(table, [
                  { key: 'radius', label: 'Radius (m)' },
                  { key: 'allowableLoad', label: 'Allowable load estimate (t)' },
                  { key: 'loadMoment', label: 'Load moment (t·m)' },
                ]))}>Export SWL table (CSV)</button>
            </div>
            {notice && <p className="ceo-note">{notice}</p>}
            <h3 style={{ marginTop: 20 }}>SWL at radius — estimate</h3>
            <table className="ceo-table">
              <thead><tr><th>Radius (m)</th><th>Allowable load (t)</th><th>Load moment (t·m)</th><th></th></tr></thead>
              <tbody>
                {table.map((r) => (
                  <tr key={r.radius} style={Math.abs(r.radius - calc.radius) < 0.005 ? { fontWeight: 700 } : undefined}>
                    <td>{r.radius}</td><td>{r.allowableLoad}</td><td>{r.loadMoment}</td>
                    <td>{Math.abs(r.radius - calc.radius) < 0.005 ? '← test radius' : ''}</td>
                  </tr>
                ))}
              </tbody>
            </table>
            <p className="ceo-note">Radii beyond the boom length are not shown. Always confirm with the manufacturer load chart for the exact boom configuration.</p>
          </>
        )}
      </div>

      <div className="ceo-panel">
        <div className="ceo-panel-head">
          <h2>Saved calculations — {saved.length}</h2>
          {saved.length > 0 && (
            <button type="button" className="ceo-btn small ghost" onClick={() => downloadCsv(
              'load-test-calculations.csv',
              toCsv(shownSaved, [
                { key: 'label', label: 'Label' }, { key: 'savedAt', label: 'Saved' },
                { key: 'ratedCapacity', label: 'Rated capacity (t)' },
                { key: 'referenceRadius', label: 'Reference radius (m)' },
                { key: 'radius', label: 'Test radius (m)' },
                { key: 'boomLength', label: 'Boom length (m)' },
                { key: 'testLoadPercent', label: 'Test load %' },
                { key: 'swlAtRadius', label: 'SWL at radius estimate (t)' },
                { key: 'testLoad', label: 'Test load (t)' },
                { key: 'testMoment', label: 'Test moment (t·m)' },
              ]))}>Export CSV</button>
          )}
        </div>
        <input type="search" value={savedQ} onChange={(e) => setSavedQ(e.target.value)}
          placeholder="Search saved calculations…" aria-label="Search saved calculations" style={{ width: '100%' }} />
        {saved.length === 0 && <p className="ceo-note">No saved calculations yet — run a calculation above and save it. Saved calculations stay in this browser.</p>}
        {saved.length > 0 && shownSaved.length === 0 && <p className="ceo-note">No saved calculation matches “{savedQ}”.</p>}
        {shownSaved.length > 0 && (
          <table className="ceo-table">
            <thead><tr><th>Label</th><th>Saved</th><th>Rated</th><th>Radius</th><th>Test load</th><th></th></tr></thead>
            <tbody>
              {shownSaved.map((c) => (
                <tr key={c.id}>
                  <td>{c.label}</td><td>{c.savedAt}</td>
                  <td>{c.ratedCapacity} t @ {c.referenceRadius} m</td>
                  <td>{c.radius} m{c.boomLength ? ' · boom ' + c.boomLength + ' m' : ''}</td>
                  <td>{c.testLoad} t ({c.testLoadPercent}%)</td>
                  <td style={{ whiteSpace: 'nowrap' }}>
                    <button type="button" className="ceo-btn small ghost" onClick={() => setForm({
                      label: c.label, ratedCapacity: String(c.ratedCapacity),
                      referenceRadius: String(c.referenceRadius), radius: String(c.radius),
                      boomLength: String(c.boomLength || ''), testLoadPercent: String(c.testLoadPercent),
                    })}>Load</button>{' '}
                    <button type="button" className="ceo-btn small danger"
                      onClick={() => persist(saved.filter((x) => x.id !== c.id))}>Delete</button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </div>
    </div>
  );
}

function StandardsReference() {
  const rows = useMemo(() => standardsRows(CERTIFICATE_TYPES), []);
  const categories = useMemo(() => [...new Set(rows.map((r) => r.category).filter(Boolean))].sort(), [rows]);
  const [q, setQ] = useState('');
  const [category, setCategory] = useState('all');
  const [kind, setKind] = useState('all');
  const [shown, setShown] = useState(100);
  const filtered = searchStandards(rows, { query: q, category, kind });
  return (
    <div className="ceo-panel">
      <div className="ceo-panel-head">
        <h2>Standards reference — {filtered.length} of {rows.length} types</h2>
        <button type="button" className="ceo-btn small ghost" disabled={filtered.length === 0}
          onClick={() => downloadCsv('standards-reference.csv', toCsv(filtered, [
            { key: 'type', label: 'Type' }, { key: 'category', label: 'Category' },
            { key: 'kind', label: 'Kind' }, { key: 'standard', label: 'Reference standard' },
            { key: 'validity', label: 'Validity' },
          ]))}>Export CSV</button>
      </div>
      <p className="ceo-note">The reference standard recorded for each certificate type in the GTI catalogue. “Not recorded” means the catalogue has no standard for that type yet.</p>
      <div style={{ display: 'flex', gap: 10, flexWrap: 'wrap', marginBottom: 12 }}>
        <input type="search" value={q} onChange={(e) => { setQ(e.target.value); setShown(100); }}
          placeholder="Search type, category or standard (e.g. LOLER, EN 13000)…"
          aria-label="Search standards" style={{ flex: '1 1 260px' }} />
        <select value={category} aria-label="Category" onChange={(e) => { setCategory(e.target.value); setShown(100); }}>
          <option value="all">All categories</option>
          {categories.map((c) => <option key={c} value={c}>{c}</option>)}
        </select>
        <select value={kind} aria-label="Kind" onChange={(e) => { setKind(e.target.value); setShown(100); }}>
          <option value="all">Equipment + operator</option>
          <option value="equipment">Equipment</option>
          <option value="operator">Operator / welder</option>
        </select>
      </div>
      {filtered.length === 0 && <p className="ceo-note">No type matches this search/filter.</p>}
      {filtered.length > 0 && (
        <table className="ceo-table">
          <thead><tr><th>Type</th><th>Category</th><th>Reference standard</th><th>Validity</th></tr></thead>
          <tbody>
            {filtered.slice(0, shown).map((r) => (
              <tr key={r.id || r.type}>
                <td>{r.type}</td><td>{r.category || '—'}</td>
                <td>{r.standard || '— not recorded'}</td><td>{r.validity || '—'}</td>
              </tr>
            ))}
          </tbody>
        </table>
      )}
      {filtered.length > shown && (
        <p className="ceo-note" style={{ marginTop: 12 }}>
          Showing {shown} of {filtered.length}.{' '}
          <button type="button" className="ceo-btn small ghost" onClick={() => setShown((n) => n + 100)}>
            Show {Math.min(100, filtered.length - shown)} more
          </button>
        </p>
      )}
    </div>
  );
}


const ROW_CAP = 25;

function Check({ id, title, note, rows, problemOf, emptyText, q, fixHref, fixLabel }) {
  const [shown, setShown] = useState(ROW_CAP);
  const filtered = q
    ? rows.filter((r) => scoreFields(recordSearchFields(r), q) > 0)
    : rows;
  const visible = filtered.slice(0, shown);
  return (
    <div className="ceo-panel" id={id}>
      <div className="ceo-panel-head">
        <h2>{title} — {rows.length}</h2>
        {fixHref && rows.length > 0 && <Link href={fixHref} className="ceo-btn small ghost">{fixLabel}</Link>}
      </div>
      <p className="ceo-note">{note}</p>
      {rows.length === 0 && <p className="ceo-note">{emptyText}</p>}
      {rows.length > 0 && filtered.length === 0 && (
        <p className="ceo-note">None of these {rows.length} match “{q}”.</p>
      )}
      {visible.length > 0 && (
        <table className="ceo-table">
          <thead><tr><th>Name</th><th>Trade</th><th>Company</th><th>Certificate no.</th><th>Problem</th><th></th></tr></thead>
          <tbody>
            {visible.map((rec) => (
              <tr key={rec.id}>
                <td><Link href={'/dashboard/records/' + rec.id}>{rec.name || '—'}</Link></td>
                <td>{rec.trade || '—'}</td>
                <td>{rec.company || '—'}</td>
                <td>{rec.certNo || '—'}</td>
                <td>{problemOf(rec)}</td>
                <td style={{ whiteSpace: 'nowrap' }}>
                  <Link href={'/dashboard/records/' + rec.id + '/edit'}>Fix</Link>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      )}
      {filtered.length > shown && (
        <p className="ceo-note" style={{ marginTop: 12 }}>
          Showing {shown} of {filtered.length}.{' '}
          <button type="button" className="ceo-btn small ghost" onClick={() => setShown((n) => n + ROW_CAP)}>
            Show {Math.min(ROW_CAP, filtered.length - shown)} more
          </button>
        </p>
      )}
    </div>
  );
}

export default function CeoTools() {
  const [records, setRecords] = useState(null);
  const [q, setQ] = useState('');
  const [letter, setLetter] = useState('');
  const [view, setView] = useState('overview');

  // Sidebar links land with ?view=load-calculator / ?view=standards;
  // hash anchors (#checks, #letterhead…) stay on the overview.
  useEffect(() => {
    function readView() {
      try {
        const v = new URLSearchParams(window.location.search).get('view');
        setView(v === 'load-calculator' || v === 'standards' ? v : 'overview');
      } catch { setView('overview'); }
    }
    readView();
    window.addEventListener('popstate', readView);
    // Sidebar hash links (#checks, #letterhead) always mean overview.
    const onHash = () => { if (window.location.hash) setView('overview'); };
    window.addEventListener('hashchange', onHash);
    return () => {
      window.removeEventListener('popstate', readView);
      window.removeEventListener('hashchange', onHash);
    };
  }, []);
  function goView(v) {
    setView(v);
    const url = v === 'overview' ? window.location.pathname : window.location.pathname + '?view=' + v;
    window.history.pushState(null, '', url);
  }
  const tabs = (
    <div className="ceo-tabs" role="group" aria-label="Tools views" style={{ marginBottom: 16 }}>
      <button type="button" className={view === 'overview' ? 'on' : ''} onClick={() => goView('overview')}>Letterhead &amp; checks</button>
      <button type="button" className={view === 'load-calculator' ? 'on' : ''} onClick={() => goView('load-calculator')}>Load test calculator</button>
      <button type="button" className={view === 'standards' ? 'on' : ''} onClick={() => goView('standards')}>Standards reference</button>
    </div>
  );

  useEffect(() => {
    loadRecords({ lite: true }).then((recs) => setRecords(recs || [])).catch(() => setRecords([]));
  }, []);

  const dq = useMemo(() => dataQuality(records || []), [records]);

  // Printable letterhead: opens a clean A4 page (letterhead image with
  // the typed letter over the blank area) and prints that, not the
  // dashboard. Falls back to printing this page if popups are blocked.
  function printLetterhead() {
    const esc = (s) => s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
    const body = esc(letter).replace(/\n/g, '<br>');
    const win = window.open('', '_blank');
    if (!win) { window.print(); return; }
    win.document.write(
      '<!doctype html><html><head><title>GTI Letterhead</title><style>' +
      '@page{size:A4;margin:0}body{margin:0;font-family:Arial,sans-serif}' +
      '.sheet{position:relative;width:210mm;height:296mm;overflow:hidden}' +
      '.sheet img{position:absolute;inset:0;width:100%;height:100%}' +
      '.letter{position:absolute;top:42mm;left:20mm;right:20mm;bottom:34mm;' +
      'font-size:12pt;line-height:1.6;color:#111;white-space:normal}' +
      '</style></head><body><div class="sheet">' +
      '<img src="' + window.location.origin + '/letterhead/GTI-Letterhead.png" alt="">' +
      '<div class="letter">' + body + '</div></div>' +
      '<script>window.onload=function(){setTimeout(function(){window.print()},300)}<\/script>' +
      '</body></html>',
    );
    win.document.close();
  }

  if (view !== 'overview') {
    return (
      <div className="ceo-page">
        <h1>Tools</h1>
        {tabs}
        {view === 'load-calculator' ? <LoadCalculator /> : <StandardsReference />}
      </div>
    );
  }
  if (records === null) {
    return (
      <div className="ceo-page">
        <h1>Tools</h1>
        {tabs}
        <p className="ceo-note">Loading tools…</p>
      </div>
    );
  }

  const duplicateRows = [...new Map(
    [...dq.duplicateStickers, ...dq.duplicateCertNos].map((r) => [r.id, r]),
  ).values()];
  const duplicateProblem = (rec) => {
    const parts = [];
    if (dq.duplicateStickers.some((r) => r.id === rec.id)) parts.push('Sticker ' + rec.stickerNo + ' used more than once');
    if (dq.duplicateCertNos.some((r) => r.id === rec.id)) parts.push('Certificate no. ' + rec.certNo + ' used more than once');
    return parts.join('; ');
  };

  return (
    <div className="ceo-page">
      <h1>Tools</h1>
      <p className="ceo-note">
        Letterhead and checks over the real records ({records.length} records, {dq.flaggedCount} with a problem).
        Fix a row by opening it — the dashboard never changes data on its own.
      </p>
      {tabs}

      <div className="ceo-panel" id="letterhead">
        <h2>GTI letterhead</h2>
        <p className="ceo-note">
          The official GTI letterhead file. Download it, or type a letter below and print it on the letterhead page.
          For an exact blank sheet, print the PDF.
        </p>
        <div className="ceo-btn-row" style={{ marginTop: 0, marginBottom: 14 }}>
          <a className="ceo-btn" href="/letterhead/GTI-Letterhead.pdf" download>Download letterhead (PDF)</a>
          <a className="ceo-btn ghost" href="/letterhead/GTI-Letterhead.docx" download>Download letterhead (Word)</a>
          <a className="ceo-btn ghost" href="/letterhead/GTI-Letterhead.pdf" target="_blank" rel="noreferrer">Open PDF</a>
          <button type="button" className="ceo-btn ghost" onClick={printLetterhead}>Print letterhead page</button>
        </div>
        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(260px, 1fr))', gap: 16, alignItems: 'start' }}>
          <div>
            <label style={{ display: 'block', marginBottom: 8 }}>
              Letter text (optional — printed on the letterhead)
              <textarea
                value={letter}
                onChange={(e) => setLetter(e.target.value)}
                rows={12}
                placeholder={'Date: …\nTo: …\nSubject: …\n\nDear Sir,\n\n…'}
                style={{ width: '100%', marginTop: 8 }}
              />
            </label>
            <p className="ceo-note">Leave it empty to print a blank letterhead sheet. Check the print preview before printing.</p>
          </div>
          <div style={{ background: '#fff', borderRadius: 8, padding: 8 }}>
            <img
              src="/letterhead/GTI-Letterhead.png"
              alt="GTI letterhead preview"
              style={{ width: '100%', height: 'auto', display: 'block' }}
            />
          </div>
        </div>
      </div>

      <div className="ceo-cards five">
        <div className={'ceo-card' + (dq.flaggedCount ? ' hero' : '')}>
          <span>Records with a problem</span><b>{dq.flaggedCount}</b><span>of {records.length} records</span>
        </div>
        <div className="ceo-card"><span>Missing sticker</span><b>{dq.missingSticker.length}</b><span>no sticker number</span></div>
        <div className="ceo-card"><span>Duplicates</span><b>{duplicateRows.length}</b><span>sticker / certificate no.</span></div>
        <div className="ceo-card"><span>Missing expiry</span><b>{dq.missingExpiry.length}</b><span>no expiry date</span></div>
        <div className="ceo-card"><span>Missing company</span><b>{dq.missingCompany.length}</b><span>no company name</span></div>
      </div>

      <div className="ceo-panel" id="checks">
        <h2>Data-quality checks</h2>
        <p className="ceo-note">Search inside the checks below by name, certificate number, company or city.</p>
        <input
          type="search"
          value={q}
          onChange={(e) => setQ(e.target.value)}
          placeholder="Search problem records…"
          aria-label="Search problem records"
          style={{ width: '100%' }}
        />
        <div className="ceo-link-list" style={{ marginTop: 8 }}>
          <Link className="ceo-link-row" href="/dashboard/ceo/stickers"><b>Sticker stock</b><span>Add sticker numbers and see which are available, used or void.</span></Link>
          <Link className="ceo-link-row" href="/dashboard/import"><b>Import Cards data</b><span>Bring card data in from a file.</span></Link>
          <Link className="ceo-link-row" href="/dashboard/search"><b>Search</b><span>Find any record, client, quote or invoice.</span></Link>
          <Link className="ceo-link-row" href="/verification"><b>Verify a certificate</b><span>Public verification page — the same page a QR code opens.</span></Link>
          <Link className="ceo-link-row" href="/dashboard/ceo/reports"><b>Reports</b><span>Summaries and a CSV download of every record.</span></Link>
        </div>
      </div>

      <Check
        id="missing-sticker"
        title="Records missing a sticker number"
        note="Every issued certificate should carry a sticker from stock. Open sticker stock to add numbers, then fix the record."
        rows={dq.missingSticker}
        problemOf={() => 'No sticker number'}
        emptyText="All records have a sticker number."
        q={q}
        fixHref="/dashboard/ceo/stickers"
        fixLabel="Open sticker stock"
      />
      <Check
        id="duplicates"
        title="Duplicated sticker / certificate numbers"
        note="Each sticker number and certificate number should belong to one record only. Open the rows and correct the wrong one — nothing is changed automatically."
        rows={duplicateRows}
        problemOf={duplicateProblem}
        emptyText="No sticker or certificate number is used twice."
        q={q}
        fixHref="/dashboard/ceo/stickers"
        fixLabel="Open sticker stock"
      />
      <Check
        id="missing-expiry"
        title="Records missing an expiry date"
        note="Without an expiry date a card never shows as expiring — it also never shows as valid for long."
        rows={dq.missingExpiry}
        problemOf={() => 'No expiry date'}
        emptyText="All records have an expiry date."
        q={q}
      />
      <Check
        id="missing-cert"
        title="Records missing a certificate number"
        note="The certificate number is what verification looks up."
        rows={dq.missingCertNo}
        problemOf={() => 'No certificate number'}
        emptyText="All records have a certificate number."
        q={q}
      />
      <Check
        id="missing-company"
        title="Records missing a company"
        note="Company is used on the card and in the Clients pages."
        rows={dq.missingCompany}
        problemOf={() => 'No company'}
        emptyText="All records have a company."
        q={q}
        fixHref="/dashboard/ceo/clients"
        fixLabel="Open clients"
      />
      <Check
        id="missing-city"
        title="Records missing a city"
        note="City decides which city register the record appears in."
        rows={dq.missingCity}
        problemOf={() => 'No city'}
        emptyText="All records have a city."
        q={q}
        fixHref="/dashboard/ceo/registers#cities"
        fixLabel="Open city registers"
      />
    </div>
  );
}
