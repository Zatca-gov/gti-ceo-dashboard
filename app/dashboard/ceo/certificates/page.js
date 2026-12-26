// CEO — Certificates. Index of everything certificate-related in GTI:
// issue cards, review certificates, welder cards, expired inspections,
// import and sticker stock — each linking to its real page with real counts.
'use client';
import { useEffect, useState } from 'react';
import Link from 'next/link';
import { loadRecords, isExpired, isWelder, hasCertificate, fmtDate } from '../../../../lib/dashboard/store';

export default function CeoCertificates() {
  const [records, setRecords] = useState(null);

  useEffect(() => {
    loadRecords({ lite: true }).then((recs) => setRecords(recs || [])).catch(() => setRecords([]));
  }, []);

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
  const welders = records.filter(isWelder).length;
  const expired = records.filter(isExpired).length;
  const latest = [...records]
    .filter(hasCertificate)
    .sort((a, b) => (b.createdAt || '').localeCompare(a.createdAt || ''))
    .slice(0, 6);

  const links = [
    { href: '/dashboard/cards', label: 'Issue cards', note: 'All cards — issuing a new card starts from Generate certificate.' },
    { href: '/dashboard/certificates', label: 'Certificate review', note: 'Review the uploaded certificate files.' },
    { href: '/dashboard/welder-cards', label: 'Welder cards', note: welders + ' welder card' + (welders === 1 ? '' : 's') + '.' },
    { href: '/dashboard/expired', label: 'Expired inspections', note: expired + ' expired.' },
    { href: '/dashboard/ceo/stickers', label: 'Sticker stock', note: 'Sticker numbers issued, missing and duplicated.' },
    { href: '/dashboard/import', label: 'Import Cards data', note: 'Bring card data in from a file.' },
    { href: '/dashboard/ceo/generate', label: 'Generate certificate', note: 'Create a new card and certificate.' },
  ];

  return (
    <div className="ceo-page">
      <h1>Certificates</h1>
      <p className="ceo-note">Certificates and cards, from the real records — {total} cards in total.</p>

      <div className="ceo-cards">
        <div className="ceo-card hero"><span>Cards issued</span><b>{total}</b><span>records in total</span></div>
        <div className="ceo-card"><span>Certificates uploaded</span><b>{uploaded}</b><span>records with a file</span></div>
        <div className="ceo-card"><span>Welder cards</span><b>{welders}</b><span>welder records</span></div>
        <div className="ceo-card"><span>Expired</span><b>{expired}</b><span>past expiry date</span></div>
      </div>

      <div className="ceo-panel">
        <h2>Certificate pages</h2>
        <div className="ceo-link-list">
          {links.map((l) => (
            <Link key={l.href + l.label} className="ceo-link-row" href={l.href}>
              <b>{l.label}</b><span>{l.note}</span>
            </Link>
          ))}
        </div>
      </div>

      <div className="ceo-panel">
        <h2>Latest certificates uploaded</h2>
        {latest.length === 0 && <p className="ceo-note">No certificates uploaded yet.</p>}
        {latest.length > 0 && (
          <table className="ceo-table">
            <thead><tr><th>Name</th><th>Certificate no.</th><th>Trade</th><th>Issued</th></tr></thead>
            <tbody>
              {latest.map((r) => (
                <tr key={r.id}>
                  <td><Link href={'/dashboard/records/' + r.id}>{r.name}</Link></td>
                  <td>{r.certNo || '—'}</td>
                  <td>{r.trade}</td>
                  <td>{r.issueDate ? fmtDate(r.issueDate) : '—'}</td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </div>
    </div>
  );
}
