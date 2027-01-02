'use client';
import { useEffect, useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { loadRecords, deleteRecord, fmtDate, isExpired } from '../../../lib/dashboard/store';
import { sharedNavigate, restoreScroll, HoldConfirmSheet } from '../../../components/dashboard/motion';

export default function CardsPage() {
  const router = useRouter();
  const [records, setRecords] = useState([]);
  const [q, setQ] = useState('');
  const [city, setCity] = useState('');
  const [company, setCompany] = useState('');
  const [examiner, setExaminer] = useState('');
  const [deleteTarget, setDeleteTarget] = useState(null);
  useEffect(() => { restoreScroll(); loadRecords({ lite: true }).then(setRecords); }, []);
  function refresh() { loadRecords({ lite: true }).then(setRecords); }
  function onDelete(r) { setDeleteTarget(r); }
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
    <div className="cards-page">
      <header className="page-head">
        <div>
          <div className="page-title">
            <img src="/card-logos/gti-shield.png" alt="GTI shield" className="page-shield" width="44" height="44" />
            <h1>Cards</h1>
          </div>
          <p className="lead">Operator cards — one per saved person. Open a card to print it. The signature is not on the card.</p>
        </div>
        <div className="page-head-side">
          <span className="count-pill">{records.length} {records.length === 1 ? 'card' : 'cards'}</span>
          <Link className="btn" href="/dashboard/new">+ New Entry</Link>
        </div>
      </header>

      <section className="panel filters-panel" aria-label="Filter cards">
        <div className="filters-grid">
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
        <p className="filter-count">{filtered.length} of {records.length} cards shown.</p>
      </section>

      <div className="table-card">
        <table className="list cards-table">
          <thead><tr><th className="name-col">Name</th><th className="company-col">Company</th><th>Certificate No.</th><th>Sticker</th><th>Expiry</th><th className="actions-col">Actions</th></tr></thead>
          <tbody>
            {filtered.map((r) => {
              const initials = r.name.split(' ').filter(Boolean).slice(0, 2).map((w) => w[0]).join('').toUpperCase();
              const expired = isExpired(r);
              return (
              <tr key={r.id}>
                <td className="cell-person">
                  <div className="person-cell">
                  <span className="person-avatar" aria-hidden="true">{initials || '—'}</span>
                  <span className="person-text">
                    <strong className="person-name">{r.name}</strong>
                    <span className="person-sub">ID {r.iqama || '—'}</span>
                    <span className="trade-pill">{r.trade}</span>
                  </span>
                  </div>
                </td>
                <td className="cell-company"><span className="company-name">{r.company}</span></td>
                <td className="cell-code">{r.certNo}</td>
                <td className="cell-code">{r.stickerNo || '—'}</td>
                <td className="cell-expiry"><span className="expiry-date">{fmtDate(r.expiryDate)}</span><span className={expired ? 'pill pill-expired' : 'pill pill-valid'}>{expired ? 'Expired' : 'Valid'}</span></td>
                <td className="actions-cell">
                  <div className="row-actions">
                    <Link className="btn-icon btn-icon-view" href={'/dashboard/records/' + r.id}
                      onClick={(e) => { e.preventDefault(); sharedNavigate(router, '/dashboard/records/' + r.id, e.currentTarget.closest('tr')?.querySelector('.person-name')); }} title="View card" aria-label="View card"><svg viewBox="0 0 24 24" width="17" height="17" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="M2 12s3.5-7 10-7 10 7 10 7-3.5 7-10 7-10-7-10-7Z" /><circle cx="12" cy="12" r="3" /></svg></Link>
                    <Link className="btn-icon btn-icon-print" href={'/dashboard/records/' + r.id + '?print=card'} title="Print card" aria-label="Print card"><svg viewBox="0 0 24 24" width="17" height="17" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="M6 9V2h12v7" /><path d="M6 18H4a2 2 0 0 1-2-2v-5a2 2 0 0 1 2-2h16a2 2 0 0 1 2 2v5a2 2 0 0 1-2 2h-2" /><rect x="6" y="14" width="12" height="8" /></svg></Link>
                    <Link className="btn-icon btn-icon-edit" href={'/dashboard/records/' + r.id + '/edit'} title="Edit" aria-label="Edit"><svg viewBox="0 0 24 24" width="17" height="17" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="M17 3a2.8 2.8 0 1 1 4 4L7.5 20.5 2 22l1.5-5.5Z" /></svg></Link>
                    <button type="button" className="btn-icon btn-icon-delete" onClick={() => onDelete(r)} title="Delete" aria-label="Delete"><svg viewBox="0 0 24 24" width="17" height="17" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="M3 6h18" /><path d="M19 6v14a2 2 0 0 1-2 2H7a2 2 0 0 1-2-2V6" /><path d="M8 6V4a2 2 0 0 1 2-2h4a2 2 0 0 1 2 2v2" /></svg></button>
                  </div>
                </td>
              </tr>
              );
            })}
          </tbody>
        </table>
        {filtered.length === 0 && <p className="empty-state">No cards match. {records.length === 0 ? 'No cards yet.' : ''}</p>}
      </div>
      <HoldConfirmSheet open={!!deleteTarget} title="Delete this card?"
        body={deleteTarget ? deleteTarget.name + ' (' + deleteTarget.certNo + ') will be deleted. This cannot be undone.' : ''}
        confirmLabel="Delete"
        onClose={() => setDeleteTarget(null)}
        onConfirm={() => { const r = deleteTarget; setDeleteTarget(null); if (r) deleteRecord(r.id).then(refresh); }} />
    </div>
  );
}
