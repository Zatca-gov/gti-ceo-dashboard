// Companies — shared Firestore list (via /dashboard/api/ceo-data/
// companies) plus names derived from records, with card counts.
// Any signed-in session can read and add a name (entry-form dropdowns);
// editing details and deleting are CEO-only (enforced on the server).
// Legacy names saved only in this browser are imported into the shared
// list on load and the local copy is cleared only after that succeeds.
'use client';
import { useEffect, useState } from 'react';
import Link from 'next/link';
import { loadRecords, fmtDate } from '../../../lib/dashboard/store';
import {
  deleteCeoData,
  importLegacyNames,
  loadCeoData,
  saveCeoData,
} from '../../../lib/dashboard/ceo-data';
import { normalizeNameKey } from '../../../lib/dashboard/ceo-data-schema';

const KIND = 'companies';
const FIELDS = [
  { key: 'name', label: 'Company name *' },
  { key: 'city', label: 'City' },
  { key: 'phone', label: 'Phone' },
  { key: 'email', label: 'Email', type: 'email' },
  { key: 'vat', label: 'VAT number' },
  { key: 'note', label: 'Note' },
];
const EMPTY = Object.fromEntries(FIELDS.map((f) => [f.key, '']));

export default function CompaniesPage() {
  const [records, setRecords] = useState([]);
  const [items, setItems] = useState(null); // null = loading
  const [isCeo, setIsCeo] = useState(false);
  const [form, setForm] = useState(null);
  const [search, setSearch] = useState('');
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState('');
  const [error, setError] = useState('');

  async function reload() {
    try {
      setItems(await loadCeoData(KIND));
    } catch (e) {
      setItems([]);
      setError('Could not load shared companies: ' + e.message + ' Companies from records are still shown below.');
    }
  }

  useEffect(() => {
    loadRecords({ lite: true }).then((r) => setRecords(r || [])).catch(() => setRecords([]));
    fetch('/dashboard/api/session', { credentials: 'same-origin' })
      .then((r) => (r.ok ? r.json().catch(() => null) : null))
      .then((j) => setIsCeo(!!j && j.role === 'ceo'))
      .catch(() => setIsCeo(false));
    (async () => {
      try {
        const { imported } = await importLegacyNames(KIND);
        if (imported > 0) {
          setMsg('Imported ' + imported + ' compan' + (imported === 1 ? 'y' : 'ies') + ' saved in this browser into the shared list.');
        }
      } catch (e) {
        setError('Could not import companies saved in this browser (' + e.message + '). They are kept in this browser and still appear in dropdowns.');
      }
      await reload();
    })();
  }, []);

  async function onSave(e) {
    e.preventDefault();
    if (!form || busy) return;
    setBusy(true);
    setMsg('');
    setError('');
    try {
      // Employees add a name only; the CEO sends full details.
      const saved = await saveCeoData(KIND, isCeo ? form : { name: form.name });
      setMsg((form.id ? 'Company updated: ' : 'Company added: ') + saved.name);
      setForm(null);
      await reload();
    } catch (err) {
      setError(err.message || 'Could not save company. Try again.');
    } finally {
      setBusy(false);
    }
  }

  async function onDelete(item) {
    if (!window.confirm('Delete company ' + item.name + ' from the shared list? Records are not changed.')) return;
    setBusy(true);
    setMsg('');
    setError('');
    try {
      await deleteCeoData(KIND, item.id);
      setMsg('Company deleted: ' + item.name);
      if (form && form.id === item.id) setForm(null);
      await reload();
    } catch (err) {
      setError(err.message || 'Could not delete company. Try again.');
    } finally {
      setBusy(false);
    }
  }

  const byCompany = new Map(); // normalizeNameKey -> { name, records }
  records.forEach((r) => {
    const name = (r.company || '').trim();
    if (!name) return;
    const key = normalizeNameKey(name);
    const hit = byCompany.get(key) || { name, records: [] };
    hit.records.push(r);
    byCompany.set(key, hit);
  });
  const recordsFor = (name) => (byCompany.get(normalizeNameKey(name)) || {}).records || [];

  const q = search.trim().toLowerCase();
  const matches = (text) => !q || String(text || '').toLowerCase().includes(q);
  const shown = (items || []).filter((x) => FIELDS.some((f) => matches(x[f.key])));
  const sharedKeys = new Set((items || []).map((x) => normalizeNameKey(x.name)));
  const recordOnly = [...byCompany.values()]
    .filter((c) => !sharedKeys.has(normalizeNameKey(c.name)) && matches(c.name))
    .sort((a, b) => b.records.length - a.records.length);

  const cardList = (list) => (
    <details>
      <summary>{list.length} card{list.length === 1 ? '' : 's'}</summary>
      {list.map((r) => (
        <div className="row" key={r.id}>
          <span><Link href={'/dashboard/records/' + r.id}>{r.name}</Link> — {r.trade}</span>
          <span>{r.certNo} · Expires {fmtDate(r.expiryDate)}</span>
        </div>
      ))}
    </details>
  );

  return (
    <div className="ceo-page">
      <h1>Companies</h1>
      <p className="ceo-note">
        Shared company list — add a company here and it appears in the New Entry company dropdown
        for the whole team. {items === null ? 'Loading…' : items.length + ' shared compan' + (items.length === 1 ? 'y' : 'ies') + ' so far.'}
        {!isCeo && ' You can add a company name; editing details and deleting are CEO-only.'}
      </p>

      <div className="ceo-controls" style={{ display: 'flex', gap: 10, flexWrap: 'wrap', marginBottom: 16 }}>
        <label>
          <input
            type="search"
            value={search}
            placeholder="Search companies…"
            onChange={(e) => setSearch(e.target.value)}
          />
        </label>
        <button type="button" className="ceo-btn" onClick={() => { setForm({ ...EMPTY }); setMsg(''); setError(''); }}>
          Add company
        </button>
      </div>
      {msg && <p className="ceo-form-ok">{msg}</p>}
      {error && <p className="ceo-form-error">{error}</p>}

      {form && (
        <div className="ceo-panel">
          <h2>{form.id ? 'Edit company' : 'Add company / client'}</h2>
          <form className="ceo-form" onSubmit={onSave}>
            {(isCeo ? FIELDS : FIELDS.slice(0, 1)).map((f) => (
              <label key={f.key}>
                {f.label}
                <input
                  type={f.type || 'text'}
                  value={form[f.key] || ''}
                  disabled={busy}
                  onChange={(e) => setForm({ ...form, [f.key]: e.target.value })}
                />
              </label>
            ))}
            <div className="ceo-btn-row">
              <button type="submit" className="ceo-btn" disabled={busy}>
                {busy ? 'Saving…' : form.id ? 'Save changes' : 'Add company'}
              </button>
              <button type="button" className="ceo-btn ghost" disabled={busy} onClick={() => setForm(null)}>
                Cancel
              </button>
            </div>
          </form>
        </div>
      )}

      <div className="ceo-panel">
        <h2>Shared companies</h2>
        {items === null && <p className="ceo-note">Loading companies…</p>}
        {items !== null && shown.length === 0 && (
          <p className="ceo-note">{q ? 'No shared companies match the search.' : 'No shared companies yet. Add the first one above.'}</p>
        )}
        {shown.length > 0 && (
          <table className="ceo-table">
            <thead><tr><th>Company</th><th>Contact</th><th>Cards</th><th></th></tr></thead>
            <tbody>
              {shown.map((x) => (
                <tr key={x.id}>
                  <td>
                    {x.name}
                    {(x.city || x.vat) && (
                      <div className="ceo-note">{[x.city, x.vat ? 'VAT ' + x.vat : ''].filter(Boolean).join(' · ')}</div>
                    )}
                    {x.note && <div className="ceo-note">{x.note}</div>}
                  </td>
                  <td>
                    {x.phone || '—'}
                    {x.email && <div className="ceo-note">{x.email}</div>}
                  </td>
                  <td>{recordsFor(x.name).length > 0 ? cardList(recordsFor(x.name)) : '0'}</td>
                  <td style={{ whiteSpace: 'nowrap' }}>
                    {isCeo && (
                      <>
                        <button type="button" className="ceo-btn ghost small" disabled={busy} onClick={() => setForm({ ...EMPTY, ...x })}>
                          Edit
                        </button>{' '}
                        <button type="button" className="ceo-btn danger small" disabled={busy} onClick={() => onDelete(x)}>
                          Delete
                        </button>
                      </>
                    )}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </div>

      <div className="ceo-panel">
        <h2>Companies on records (not in shared list yet)</h2>
        {recordOnly.length === 0 && (
          <p className="ceo-note">{q ? 'No record companies match the search.' : 'Every company on the records is in the shared list.'}</p>
        )}
        {recordOnly.length > 0 && (
          <table className="ceo-table">
            <thead><tr><th>Company</th><th>Cards</th><th></th></tr></thead>
            <tbody>
              {recordOnly.map((c) => (
                <tr key={c.name}>
                  <td>{c.name}</td>
                  <td>{cardList(c.records)}</td>
                  <td>
                    <button
                      type="button"
                      className="ceo-btn ghost small"
                      onClick={() => setForm({ ...EMPTY, name: c.name })}
                    >
                      Add to shared list
                    </button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </div>
    </div>
  );
}
