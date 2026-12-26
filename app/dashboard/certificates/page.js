'use client';
import { useEffect, useState } from 'react';
import Link from 'next/link';
import { loadRecords, deleteRecord, fmtDate } from '../../../lib/dashboard/store';

export default function CertificatesPage() {
  const [records, setRecords] = useState([]);
  const [q, setQ] = useState('');
  const [city, setCity] = useState('');
  const [company, setCompany] = useState('');
  const [examiner, setExaminer] = useState('');
  useEffect(() => { loadRecords().then(setRecords); }, []);
  function refresh() { loadRecords().then(setRecords); }
  function onDelete(r) {
    if (!window.confirm('Delete this certificate — ' + r.name + ' (' + r.certNo + ')?')) return;
    deleteRecord(r.id).then(refresh);
  }
  const cities = [...new Set(records.map((r) => r.city).filter(Boolean))].sort();
  const companies = [...new Set(records.map((r) => r.company).filter(Boolean))].sort();
  const examiners = [...new Set(records.map((r) => r.examiner).filter(Boolean))].sort();
  const query = q.trim().toLowerCase();
  const filtered = records.filter((r) =>
    (!city || r.city === city) &&
    (!company || r.company === company) &&
    (!examiner || r.examiner === examiner) &&
    (!query || [r.name, r.iqama, r.certNo, r.stickerNo, r.referenceId, r.company, r.trade, r.examiner, r.equipmentSerial, r.equipmentPlateId, r.certificateCategory, r.equipmentManufacturer, r.equipmentModel].join(' ').toLowerCase().includes(query))
  );
  return (
    <div>
      <h1>Certificates</h1>
      <p className="lead">Certificates — one per saved person, separate from Cards. The examiner&rsquo;s signature stays permanently on the certificate.</p>
      <div className="btn-row"><Link className="btn" href="/dashboard/new">+ New Entry</Link></div>
      <div className="panel" style={{ marginBottom: 16 }}>
        <div className="form" style={{ border: 0, padding: 0, maxWidth: 'none' }}>
          <label>Search
            <input type="search" value={q} placeholder="Name, ID, certificate, sticker…" onChange={(e) => setQ(e.target.value)} />
          </label>
          <label>City
            <select value={city} onChange={(e) => setCity(e.target.value)}>
              <option value="">All cities</option>
              {cities.map((c) => <option key={c}>{c}</option>)}
            </select>
          </label>
          <label>Company
            <select value={company} onChange={(e) => setCompany(e.target.value)}>
              <option value="">All companies</option>
              {companies.map((c) => <option key={c}>{c}</option>)}
            </select>
          </label>
          <label>Inspector
            <select value={examiner} onChange={(e) => setExaminer(e.target.value)}>
              <option value="">All inspectors</option>
              {examiners.map((n) => <option key={n}>{n}</option>)}
            </select>
          </label>
        </div>
        <p style={{ marginTop: 10 }}>{filtered.length} of {records.length} certificates shown.</p>
      </div>
      <table className="list">
        <thead><tr><th>Name</th><th>Trade</th><th>Company</th><th>Certificate No.</th><th>Sticker</th><th>Issued</th><th>Expiry</th><th>PDF</th><th></th></tr></thead>
        <tbody>
          {filtered.map((r) => (
            <tr key={r.id}>
              <td>{r.name}</td><td>{r.trade}</td><td>{r.company}</td><td>{r.certNo}</td><td>{r.stickerNo || '—'}</td><td>{fmtDate(r.issueDate)}</td><td>{fmtDate(r.expiryDate)}</td>
              <td>{r.certificatePdf ? <a href={r.certificatePdf.dataUrl} download={r.certificatePdf.name}>PDF</a> : '—'}</td>
              <td>
                <Link href={'/dashboard/records/' + r.id + '?view=certificate'}>View certificate</Link>
                {' · '}<Link href={'/dashboard/records/' + r.id + '/edit'}>Edit</Link>
                {' · '}<button type="button" className="link-btn" onClick={() => onDelete(r)}>Delete</button>
              </td>
            </tr>
          ))}
        </tbody>
      </table>
      {filtered.length === 0 && <p>No certificates match. {records.length === 0 ? 'No certificates yet.' : ''}</p>}
    </div>
  );
}
