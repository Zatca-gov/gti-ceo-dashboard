'use client';
import { useEffect, useState } from 'react';
import Link from 'next/link';
import { loadRecords, loadCompanies, addCompany, fmtDate } from '../../../lib/dashboard/store';

export default function CompaniesPage() {
  const [records, setRecords] = useState([]);
  const [names, setNames] = useState([]);
  const [newName, setNewName] = useState('');
  const [msg, setMsg] = useState('');
  useEffect(() => { loadRecords({ lite: true }).then(setRecords); loadCompanies().then(setNames); }, []);
  const byCompany = {};
  records.forEach((r) => {
    const k = r.company || '—';
    byCompany[k] = byCompany[k] || [];
    byCompany[k].push(r);
  });
  return (
    <div>
      <h1>Company</h1>
      <p className="lead">Companies in the system. Add a company here and it appears in the New Entry company dropdown. {names.length} compan{names.length === 1 ? 'y' : 'ies'} so far.</p>
      <form className="form" style={{ display: 'block', marginBottom: 20 }} onSubmit={(e) => {
        e.preventDefault();
        if (!newName.trim()) return;
        addCompany(newName).then(setNames);
        setMsg('Company added: ' + newName.trim());
        setNewName('');
      }}>
        <h2 className="cf-section-title">Add company / client</h2>
        <label>Add new company
          <span className="inline-add">
            <input type="text" value={newName} placeholder="Company name" onChange={(e) => setNewName(e.target.value)} />
            <button className="btn" type="submit">Add Company</button>
          </span>
        </label>
        {msg && <p style={{ marginTop: 10 }}>{msg}</p>}
      </form>
      {names.length === 0 && <p>No records yet.</p>}
      {names.map((name) => (
        <div className="panel" key={name} style={{ marginBottom: 16 }}>
          <h2>{name} — {(byCompany[name] || []).length} card{(byCompany[name] || []).length === 1 ? '' : 's'}</h2>
          {(byCompany[name] || []).length === 0 && <p>No cards for this company yet.</p>}
          {(byCompany[name] || []).map((r) => (
            <div className="row" key={r.id}>
              <span><Link href={'/dashboard/records/' + r.id}>{r.name}</Link> — {r.trade}</span>
              <span>{r.certNo} · Expires {fmtDate(r.expiryDate)}</span>
            </div>
          ))}
        </div>
      ))}
    </div>
  );
}
