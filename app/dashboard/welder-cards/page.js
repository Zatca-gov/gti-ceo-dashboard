'use client';
import { useEffect, useState } from 'react';
import Link from 'next/link';
import { loadRecords, fmtDate, isWelder } from '../../../lib/dashboard/store';

export default function WelderCardsPage() {
  const [records, setRecords] = useState([]);
  useEffect(() => { loadRecords({ lite: true }).then(setRecords); }, []);
  const welders = records.filter(isWelder);
  return (
    <div>
      <h1>WelderCard</h1>
      <p className="lead">Cards for welders only — saved records from the Welder Entry form.</p>
      <div className="btn-row"><Link className="btn" href="/dashboard/welder/new">+ New Entry</Link></div>
      {welders.length === 0 && <p>No records yet. No welder cards have been saved — add a New Welder Entry to see one here.</p>}
      {welders.length > 0 && (
        <table className="list">
          <thead><tr><th>Name</th><th>Trade</th><th>Company</th><th>Certificate No.</th><th>Expiry</th><th>Status</th><th></th></tr></thead>
          <tbody>
            {welders.map((r) => (
              <tr key={r.id}>
                <td>{r.name}</td><td>{r.trade}</td><td>{r.company}</td><td>{r.certNo}</td><td>{fmtDate(r.expiryDate)}</td><td>{r.status || 'Enabled'}</td>
                <td><Link href={'/dashboard/records/' + r.id}>View card</Link></td>
              </tr>
            ))}
          </tbody>
        </table>
      )}
    </div>
  );
}
