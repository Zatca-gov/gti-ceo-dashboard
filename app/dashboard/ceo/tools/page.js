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

  if (records === null) {
    return (
      <div className="ceo-page">
        <h1>Tools</h1>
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
