'use client';
import { useEffect, useState } from 'react';
import Link from 'next/link';
import { loadRecords, loadInspectors, addInspector, fmtDate } from '../../../lib/dashboard/store';

export default function InspectorsPage() {
  const [records, setRecords] = useState([]);
  const [names, setNames] = useState([]);
  const [newName, setNewName] = useState('');
  const [msg, setMsg] = useState('');
  useEffect(() => { loadRecords({ lite: true }).then(setRecords); loadInspectors().then(setNames); }, []);
  const byExaminer = {};
  records.forEach((r) => {
    const k = r.examiner || '—';
    byExaminer[k] = byExaminer[k] || [];
    byExaminer[k].push(r);
  });
  return (
    <div>
      <h1>Inspectors</h1>
      <p className="lead">Inspectors are the examiners named on saved records. Add an inspector here and it appears in the New Entry examiner dropdown. {names.length} inspector{names.length === 1 ? '' : 's'} so far.</p>
      <form className="form" style={{ display: 'block', marginBottom: 20 }} onSubmit={(e) => {
        e.preventDefault();
        if (!newName.trim()) return;
        addInspector(newName).then(setNames);
        setMsg('Inspector added: ' + newName.trim());
        setNewName('');
      }}>
        <h2 className="cf-section-title">Add inspector</h2>
        <label>Add new inspector
          <span className="inline-add">
            <input type="text" value={newName} placeholder="Inspector name" onChange={(e) => setNewName(e.target.value)} />
            <button className="btn" type="submit">Add Inspector</button>
          </span>
        </label>
        {msg && <p style={{ marginTop: 10 }}>{msg}</p>}
      </form>
      {names.length === 0 && <p>No records yet.</p>}
      {names.map((name) => (
        <div className="panel" key={name} style={{ marginBottom: 16 }}>
          <h2>{name} — {(byExaminer[name] || []).length} card{(byExaminer[name] || []).length === 1 ? '' : 's'}</h2>
          {(byExaminer[name] || []).length === 0 && <p>No cards for this inspector yet.</p>}
          {(byExaminer[name] || []).map((r) => (
            <div className="row" key={r.id}>
              <span><Link href={'/dashboard/records/' + r.id}>{r.name}</Link> — {r.trade}</span>
              <span>{r.company} · Expires {fmtDate(r.expiryDate)}</span>
            </div>
          ))}
        </div>
      ))}
    </div>
  );
}
