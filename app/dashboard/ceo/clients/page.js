// CEO — Clients. Companies and inspectors from the real records: who
// GTI works with and who examines the cards.
'use client';
import { useEffect, useState } from 'react';
import Link from 'next/link';
import { loadRecords } from '../../../../lib/dashboard/store';

export default function CeoClients() {
  const [records, setRecords] = useState(null);

  useEffect(() => {
    loadRecords({ lite: true }).then((recs) => setRecords(recs || [])).catch(() => setRecords([]));
  }, []);

  if (records === null) {
    return (
      <div className="ceo-page">
        <h1>Clients</h1>
        <p className="ceo-note">Loading clients…</p>
      </div>
    );
  }

  const byCompany = {};
  const byInspector = {};
  records.forEach((r) => {
    const company = (r.company || '').trim() || 'Not set';
    const examiner = (r.examiner || '').trim() || 'Not set';
    byCompany[company] = (byCompany[company] || 0) + 1;
    byInspector[examiner] = (byInspector[examiner] || 0) + 1;
  });
  const top = (obj) => Object.entries(obj).sort((a, b) => b[1] - a[1]);

  return (
    <div className="ceo-page">
      <h1>Clients</h1>
      <p className="ceo-note">Companies and inspectors named on the real records — {records.length} cards in total.</p>

      <div className="ceo-grid2">
        <div className="ceo-panel">
          <h2>Companies</h2>
          {top(byCompany).length === 0 && <p className="ceo-note">No companies yet.</p>}
          {top(byCompany).length > 0 && (
            <table className="ceo-table">
              <thead><tr><th>Company</th><th>Cards</th></tr></thead>
              <tbody>
                {top(byCompany).map(([company, n]) => (
                  <tr key={company}><td>{company}</td><td>{n}</td></tr>
                ))}
              </tbody>
            </table>
          )}
          <p className="ceo-note"><Link href="/dashboard/companies">Manage companies →</Link></p>
        </div>
        <div className="ceo-panel">
          <h2>Inspectors</h2>
          {top(byInspector).length === 0 && <p className="ceo-note">No inspectors yet.</p>}
          {top(byInspector).length > 0 && (
            <table className="ceo-table">
              <thead><tr><th>Inspector</th><th>Cards</th></tr></thead>
              <tbody>
                {top(byInspector).map(([who, n]) => (
                  <tr key={who}><td>{who}</td><td>{n}</td></tr>
                ))}
              </tbody>
            </table>
          )}
          <p className="ceo-note"><Link href="/dashboard/inspectors">Manage inspectors →</Link></p>
        </div>
      </div>
    </div>
  );
}
