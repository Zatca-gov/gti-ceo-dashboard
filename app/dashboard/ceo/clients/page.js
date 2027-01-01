// CEO — Clients. Saved client details (shared Firestore list via
// /dashboard/api/ceo-data/clients, CEO-only) plus companies and
// inspectors derived from the real records, with card counts.
'use client';
import { useEffect, useState } from 'react';
import Link from 'next/link';
import { loadRecords } from '../../../../lib/dashboard/store';
import { deleteCeoData, loadCeoData, saveCeoData } from '../../../../lib/dashboard/ceo-data';
import { normalizeNameKey } from '../../../../lib/dashboard/ceo-data-schema';

const FIELDS = [
  { key: 'company', label: 'Company *' },
  { key: 'contactPerson', label: 'Contact person' },
  { key: 'phone', label: 'Phone' },
  { key: 'email', label: 'Email', type: 'email' },
  { key: 'address', label: 'Address' },
  { key: 'city', label: 'City' },
  { key: 'vat', label: 'VAT number' },
  { key: 'note', label: 'Note' },
];
const EMPTY = Object.fromEntries(FIELDS.map((f) => [f.key, '']));

export default function CeoClients() {
  const [records, setRecords] = useState(null);
  const [clients, setClients] = useState(null); // null = loading
  const [form, setForm] = useState(null); // null = closed
  const [search, setSearch] = useState('');
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState('');
  const [error, setError] = useState('');

  async function reloadClients() {
    try {
      setClients(await loadCeoData('clients'));
    } catch (e) {
      setClients([]);
      setError('Could not load saved clients: ' + e.message);
    }
  }

  useEffect(() => {
    try {
      const q = new URLSearchParams(window.location.search).get('q');
      if (q) setSearch(q);
    } catch { /* ignore */ }
    loadRecords({ lite: true }).then((recs) => setRecords(recs || [])).catch(() => setRecords([]));
    loadCeoData('clients')
      .then(setClients)
      .catch((e) => {
        setClients([]);
        setError('Could not load saved clients: ' + e.message);
      });
  }, []);

  async function onSave(e) {
    e.preventDefault();
    if (!form || busy) return;
    setBusy(true);
    setMsg('');
    setError('');
    try {
      const saved = await saveCeoData('clients', form);
      setMsg((form.id ? 'Client updated: ' : 'Client added: ') + saved.company);
      setForm(null);
      await reloadClients();
    } catch (err) {
      setError(err.message || 'Could not save client. Try again.');
    } finally {
      setBusy(false);
    }
  }

  async function onDelete(client) {
    if (!window.confirm('Delete client ' + client.company + '? Records are not changed.')) return;
    setBusy(true);
    setMsg('');
    setError('');
    try {
      await deleteCeoData('clients', client.id);
      setMsg('Client deleted: ' + client.company);
      if (form && form.id === client.id) setForm(null);
      await reloadClients();
    } catch (err) {
      setError(err.message || 'Could not delete client. Try again.');
    } finally {
      setBusy(false);
    }
  }

  if (records === null || clients === null) {
    return (
      <div className="ceo-page">
        <h1>Clients</h1>
        <p className="ceo-note">Loading clients…</p>
      </div>
    );
  }

  // Card counts per company / inspector from the real records.
  const cardsByCompany = new Map(); // normalizeNameKey -> { name, n }
  const byInspector = {};
  records.forEach((r) => {
    const company = (r.company || '').trim();
    if (company) {
      const key = normalizeNameKey(company);
      const hit = cardsByCompany.get(key) || { name: company, n: 0 };
      hit.n += 1;
      cardsByCompany.set(key, hit);
    }
    const examiner = (r.examiner || '').trim() || 'Not set';
    byInspector[examiner] = (byInspector[examiner] || 0) + 1;
  });
  const cardsFor = (company) => (cardsByCompany.get(normalizeNameKey(company)) || {}).n || 0;
  const topInspectors = Object.entries(byInspector).sort((a, b) => b[1] - a[1]);

  const q = search.trim().toLowerCase();
  const matches = (text) => !q || String(text || '').toLowerCase().includes(q);
  const shownClients = clients.filter((c) =>
    FIELDS.some((f) => matches(c[f.key])),
  );
  const savedKeys = new Set(clients.map((c) => normalizeNameKey(c.company)));
  const recordCompanies = [...cardsByCompany.values()]
    .filter((c) => !savedKeys.has(normalizeNameKey(c.name)) && matches(c.name))
    .sort((a, b) => b.n - a.n);

  return (
    <div className="ceo-page">
      <h1>Clients</h1>
      <p className="ceo-note">
        Saved client details, plus companies named on the real records — {records.length} cards in total.
      </p>

      <div className="ceo-controls" style={{ display: 'flex', gap: 10, flexWrap: 'wrap', marginBottom: 16 }}>
        <label>
          <input
            type="search"
            value={search}
            placeholder="Search clients and companies…"
            onChange={(e) => setSearch(e.target.value)}
          />
        </label>
        <button type="button" className="ceo-btn" onClick={() => { setForm({ ...EMPTY }); setMsg(''); setError(''); }}>
          Add client
        </button>
      </div>
      {msg && <p className="ceo-form-ok">{msg}</p>}
      {error && <p className="ceo-form-error">{error}</p>}

      {form && (
        <div className="ceo-panel">
          <h2>{form.id ? 'Edit client' : 'Add client'}</h2>
          <form className="ceo-form" onSubmit={onSave}>
            {FIELDS.map((f) => (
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
                {busy ? 'Saving…' : form.id ? 'Save changes' : 'Add client'}
              </button>
              <button type="button" className="ceo-btn ghost" disabled={busy} onClick={() => setForm(null)}>
                Cancel
              </button>
            </div>
          </form>
        </div>
      )}

      <div className="ceo-grid2">
        <div className="ceo-panel">
          <h2>Saved clients</h2>
          {shownClients.length === 0 && (
            <p className="ceo-note">{q ? 'No saved clients match the search.' : 'No saved clients yet. Add the first one above.'}</p>
          )}
          {shownClients.length > 0 && (
            <table className="ceo-table">
              <thead>
                <tr><th>Company</th><th>Contact</th><th>Cards</th><th></th></tr>
              </thead>
              <tbody>
                {shownClients.map((c) => (
                  <tr key={c.id}>
                    <td>
                      {c.company}
                      {(c.city || c.vat) && (
                        <div className="ceo-note">{[c.city, c.vat ? 'VAT ' + c.vat : ''].filter(Boolean).join(' · ')}</div>
                      )}
                      {c.address && <div className="ceo-note">{c.address}</div>}
                      {c.note && <div className="ceo-note">{c.note}</div>}
                    </td>
                    <td>
                      {c.contactPerson || '—'}
                      {c.phone && <div className="ceo-note">{c.phone}</div>}
                      {c.email && <div className="ceo-note">{c.email}</div>}
                    </td>
                    <td>{cardsFor(c.company)}</td>
                    <td style={{ whiteSpace: 'nowrap' }}>
                      <button type="button" className="ceo-btn ghost small" disabled={busy} onClick={() => setForm({ ...EMPTY, ...c })}>
                        Edit
                      </button>{' '}
                      <button type="button" className="ceo-btn danger small" disabled={busy} onClick={() => onDelete(c)}>
                        Delete
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          )}

          <h2 style={{ marginTop: 24 }}>Companies on records (not saved yet)</h2>
          {recordCompanies.length === 0 && (
            <p className="ceo-note">{q ? 'No record companies match the search.' : 'Every company on the records is saved above.'}</p>
          )}
          {recordCompanies.length > 0 && (
            <table className="ceo-table">
              <thead><tr><th>Company</th><th>Cards</th><th></th></tr></thead>
              <tbody>
                {recordCompanies.map((c) => (
                  <tr key={c.name}>
                    <td>{c.name}</td>
                    <td>{c.n}</td>
                    <td>
                      <button
                        type="button"
                        className="ceo-btn ghost small"
                        onClick={() => setForm({ ...EMPTY, company: c.name })}
                      >
                        Save as client
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          )}
          <p className="ceo-note"><Link href="/dashboard/companies">Manage companies →</Link></p>
        </div>

        <div className="ceo-panel">
          <h2>Inspectors</h2>
          {topInspectors.length === 0 && <p className="ceo-note">No inspectors yet.</p>}
          {topInspectors.length > 0 && (
            <table className="ceo-table">
              <thead><tr><th>Inspector</th><th>Cards</th></tr></thead>
              <tbody>
                {topInspectors.map(([who, n]) => (
                  <tr key={who}><td>{who}</td><td>{n}</td></tr>
                ))}
              </tbody>
            </table>
          )}
          <p className="ceo-note"><Link href="/dashboard/inspectors">Manage inspectors →</Link></p>
        </div>
      </div>
    </div>
  );
}
