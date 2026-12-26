'use client';
import { useEffect, useState } from 'react';
import Link from 'next/link';
import { useParams } from 'next/navigation';
import { loadRecords, fmtDate } from '../../../../lib/dashboard/store';

const CITIES = {
  jeddah: 'Jeddah',
  riyadh: 'Riyadh',
  neom: 'Neom',
  jizan: 'Jizan',
  dammam: 'Dammam',
  redsea: 'RedSea',
};

export default function CityPage() {
  const params = useParams();
  const slug = String(params.city || '').toLowerCase();
  const city = CITIES[slug] || slug;
  const [records, setRecords] = useState([]);
  useEffect(() => { loadRecords({ lite: true }).then(setRecords); }, []);
  const list = records.filter((r) => (r.city || '').toLowerCase().replace(/\s+/g, '') === slug);
  return (
    <div>
      <h1>{city} Cards</h1>
      <p className="lead">Cards saved for {city}. {list.length} card{list.length === 1 ? '' : 's'}.</p>
      <div className="btn-row"><Link className="btn" href="/dashboard/new">+ New Entry</Link></div>
      {list.length === 0 && <p>No records yet. No cards have been saved for {city}.</p>}
      {list.length > 0 && (
        <table className="list">
          <thead><tr><th>Name</th><th>Trade</th><th>Company</th><th>Certificate No.</th><th>Expiry</th><th></th></tr></thead>
          <tbody>
            {list.map((r) => (
              <tr key={r.id}>
                <td>{r.name}</td><td>{r.trade}</td><td>{r.company}</td><td>{r.certNo}</td><td>{fmtDate(r.expiryDate)}</td>
                <td><Link href={'/dashboard/records/' + r.id}>View card</Link></td>
              </tr>
            ))}
          </tbody>
        </table>
      )}
    </div>
  );
}
