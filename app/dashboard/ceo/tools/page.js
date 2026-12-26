// CEO — Tools. Data-quality checks over the real records (things that
// need fixing), plus links to the dashboard's other tools.
'use client';
import { useEffect, useState } from 'react';
import Link from 'next/link';
import { loadRecords } from '../../../../lib/dashboard/store';

function Check({ title, note, rows, emptyText }) {
  return (
    <div className="ceo-panel">
      <h2>{title} — {rows.length}</h2>
      <p className="ceo-note">{note}</p>
      {rows.length === 0 && <p className="ceo-note">{emptyText}</p>}
      {rows.length > 0 && (
        <table className="ceo-table">
          <thead><tr><th>Name</th><th>Trade</th><th>Problem</th></tr></thead>
          <tbody>
            {rows.slice(0, 10).map(({ rec, problem }) => (
              <tr key={rec.id}>
                <td><Link href={'/dashboard/records/' + rec.id}>{rec.name}</Link></td>
                <td>{rec.trade}</td>
                <td>{problem}</td>
              </tr>
            ))}
          </tbody>
        </table>
      )}
      {rows.length > 10 && <p className="ceo-note">Showing 10 of {rows.length}.</p>}
    </div>
  );
}

export default function CeoTools() {
  const [records, setRecords] = useState(null);

  useEffect(() => {
    loadRecords({ lite: true }).then((recs) => setRecords(recs || [])).catch(() => setRecords([]));
  }, []);

  if (records === null) {
    return (
      <div className="ceo-page">
        <h1>Tools</h1>
        <p className="ceo-note">Loading tools…</p>
      </div>
    );
  }

  const missingExpiry = records
    .filter((r) => !(r.expiryDate || '').trim())
    .map((rec) => ({ rec, problem: 'No expiry date' }));
  const missingCert = records
    .filter((r) => !(r.certNo || '').trim())
    .map((rec) => ({ rec, problem: 'No certificate number' }));
  const missingCompany = records
    .filter((r) => !(r.company || '').trim())
    .map((rec) => ({ rec, problem: 'No company' }));
  const stickerCounts = {};
  records.forEach((r) => {
    const s = (r.stickerNo || '').trim();
    if (s) stickerCounts[s] = (stickerCounts[s] || 0) + 1;
  });
  const duplicateStickers = records
    .filter((r) => (r.stickerNo || '').trim() && stickerCounts[(r.stickerNo || '').trim()] > 1)
    .map((rec) => ({ rec, problem: 'Sticker no. ' + (rec.stickerNo || '').trim() + ' is used more than once' }));

  return (
    <div className="ceo-page">
      <h1>Tools</h1>
      <p className="ceo-note">Checks over the real records. Fix a row by opening it — the CEO dashboard never changes data on its own.</p>

      <div className="ceo-panel">
        <h2>Other tools</h2>
        <div className="ceo-link-list">
          <Link className="ceo-link-row" href="/dashboard/import"><b>Import Cards data</b><span>Bring card data in from a file.</span></Link>
          <Link className="ceo-link-row" href="/dashboard/search"><b>Search</b><span>Find a record by name, certificate number, company or city.</span></Link>
          <Link className="ceo-link-row" href="/verification"><b>Verify a certificate</b><span>Public verification page — the same page a QR code opens.</span></Link>
          <Link className="ceo-link-row" href="/dashboard/ceo/reports"><b>Reports</b><span>Summaries and a CSV download of every record.</span></Link>
        </div>
      </div>

      <div className="ceo-panel" id="letterhead">
        <h2>Letterhead printing</h2>
        <p className="ceo-note">Certificates and cards print from each saved record — open a record and use its Print buttons. The printed certificate already carries the GTI header and footer; there is no separate letterhead file to set up here.</p>
        <div className="ceo-link-list">
          <Link className="ceo-link-row" href="/dashboard/cards"><b>Cards</b><span>Open a card to print it.</span></Link>
          <Link className="ceo-link-row" href="/dashboard/certificates"><b>Certificates</b><span>Open a certificate to print or download it.</span></Link>
        </div>
      </div>

      <div className="ceo-panel" id="repair-specifications">
        <h2>Repair specifications</h2>
        <p className="ceo-note">Record problems that need fixing are listed in the checks below — missing expiry dates, missing certificate numbers, missing companies and duplicated sticker numbers. Open a row to repair it.</p>
      </div>

      <Check title="Records missing an expiry date" note="Without an expiry date a card never shows as expiring — it also never shows as valid for long." rows={missingExpiry} emptyText="All records have an expiry date." />
      <Check title="Records missing a certificate number" note="The certificate number is what verification looks up." rows={missingCert} emptyText="All records have a certificate number." />
      <Check title="Records missing a company" note="Company is used on the card and in the Clients pages." rows={missingCompany} emptyText="All records have a company." />
      <Check title="Duplicated sticker numbers" note="Each sticker number should belong to one card only." rows={duplicateStickers} emptyText="No sticker number is used twice." />
    </div>
  );
}
