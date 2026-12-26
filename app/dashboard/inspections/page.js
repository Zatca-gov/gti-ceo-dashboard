'use client';
import { useEffect, useState } from 'react';
import Link from 'next/link';
import { loadRecords, fmtDate } from '../../../lib/dashboard/store';

export default function InspectionsPage() {
  const [records, setRecords] = useState([]);
  useEffect(() => { loadRecords({ lite: true }).then(setRecords); }, []);
  const sorted = [...records].sort((a, b) => (b.issueDate || '').localeCompare(a.issueDate || ''));
  return (
    <div>
      <h1>Inspections</h1>
      <p className="lead">Every saved inspection — one row per person, with the examiner and the dates.</p>
      <div className="btn-row"><Link className="btn" href="/dashboard/new">+ New Entry</Link></div>
      {sorted.length === 0 && <p>No records yet.</p>}
      {sorted.length > 0 && (
        <table className="list">
          <thead><tr><th>Name</th><th>Trade</th><th>Examiner</th><th>Issued</th><th>Expiry</th><th></th></tr></thead>
          <tbody>
            {sorted.map((r) => (
              <tr key={r.id}>
                <td>{r.name}</td><td>{r.trade}</td><td>{r.examiner}</td>
                <td>{fmtDate(r.issueDate)}</td><td>{fmtDate(r.expiryDate)}</td>
                <td><Link href={'/dashboard/records/' + r.id}>View</Link></td>
              </tr>
            ))}
          </tbody>
        </table>
      )}
    </div>
  );
}
