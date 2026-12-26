'use client';
import { useEffect, useState } from 'react';
import Link from 'next/link';
import { loadRecords, fmtDate } from '../../../lib/dashboard/store';

export default function SearchPage() {
  const [records, setRecords] = useState([]);
  const [q, setQ] = useState('');
  useEffect(() => { loadRecords({ lite: true }).then(setRecords); }, []);
  // The CEO dashboard 'Ask' box links here with ?q= — pick it up.
  useEffect(() => {
    try {
      const q = new URLSearchParams(window.location.search).get('q');
      if (q) setQ(q);
    } catch { /* no query in the address — ignore */ }
  }, []);
  const query = q.trim().toLowerCase();
  const results = query
    ? records.filter((r) => [r.name, r.iqama, r.certNo, r.company, r.trade, r.examiner, r.city, r.equipmentSerial, r.equipmentPlateId, r.certificateCategory, r.equipmentManufacturer, r.equipmentModel].join(' ').toLowerCase().includes(query))
    : [];
  return (
    <div>
      <h1>Search</h1>
      <p className="lead">Search saved records by name, ID, certificate number, company, trade, examiner or city.</p>
      <form className="form" onSubmit={(e) => e.preventDefault()} style={{ display: 'block' }}>
        <h2 className="cf-section-title">Search records</h2>
        <label>Search
          <input type="search" value={q} placeholder="e.g. Ahmed, 2000000000 or IRC2000000" onChange={(e) => setQ(e.target.value)} autoFocus />
        </label>
      </form>
      {!query && <p style={{ marginTop: 16 }}>Type above to search. {records.length} record{records.length === 1 ? '' : 's'} saved.</p>}
      {query && results.length === 0 && <p style={{ marginTop: 16 }}>No records yet. Nothing matches “{q}”.</p>}
      {results.length > 0 && (
        <table className="list" style={{ marginTop: 16 }}>
          <thead><tr><th>Name</th><th>Trade</th><th>Company</th><th>Certificate No.</th><th>Expiry</th><th></th></tr></thead>
          <tbody>
            {results.map((r) => (
              <tr key={r.id}>
                <td>{r.name}</td><td>{r.trade}</td><td>{r.company}</td><td>{r.certNo}</td><td>{fmtDate(r.expiryDate)}</td>
                <td><Link href={'/dashboard/records/' + r.id}>View</Link></td>
              </tr>
            ))}
          </tbody>
        </table>
      )}
    </div>
  );
}
