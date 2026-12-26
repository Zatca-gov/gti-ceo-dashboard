'use client';
import { useEffect, useState } from 'react';
import Link from 'next/link';
import { loadRecords, fmtDate, isExpired } from '../../../lib/dashboard/store';

export default function ExpiredPage() {
  const [records, setRecords] = useState([]);
  useEffect(() => { loadRecords({ lite: true }).then(setRecords); }, []);
  const expired = records.filter(isExpired);
  return (
    <div>
      <h1>Expired Inspections</h1>
      <p className="lead">Saved records whose expiry date has passed.</p>
      {expired.length === 0 && <p>No records yet. No inspections have expired.</p>}
      {expired.length > 0 && (
        <table className="list">
          <thead><tr><th>Name</th><th>Trade</th><th>Company</th><th>Certificate No.</th><th>Expired</th><th></th></tr></thead>
          <tbody>
            {expired.map((r) => (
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
