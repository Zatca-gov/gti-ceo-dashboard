// CEO billing page (Quotes / Invoices / Payments): real list + add/edit/
// delete, backed by Firestore collections of the same name. Honest empty
// state when nothing is recorded yet.
'use client';
import { useEffect, useState } from 'react';
import Link from 'next/link';
import { BILLING_KINDS, loadBilling, saveBilling, deleteBilling, fmtSAR } from '../../lib/dashboard/billing';

const RULE_SNIPPET = `match /quotes/{id} { allow read, write: if request.auth != null; }
match /invoices/{id} { allow read, write: if request.auth != null; }
match /payments/{id} { allow read, write: if request.auth != null; }
match /orders/{id} { allow read, write: if request.auth != null; }`;

export default function CeoBilling({ kind }) {
  const meta = BILLING_KINDS[kind];
  const [items, setItems] = useState(null);
  const [error, setError] = useState('');
  const [form, setForm] = useState(null);
  const [busy, setBusy] = useState(false);

  function refresh() {
    loadBilling(kind)
      .then((list) => { setItems(list); setError(''); })
      .catch((e) => { setItems([]); setError(e && e.code === 'permission-denied' ? 'rules' : 'load'); });
  }
  useEffect(refresh, [kind]);

  async function onSave(ev) {
    ev.preventDefault();
    setBusy(true);
    try {
      await saveBilling(kind, form);
      setForm(null);
      refresh();
    } catch (e) {
      setError(e && e.code === 'permission-denied' ? 'rules' : 'load');
    } finally { setBusy(false); }
  }

  async function onDelete(item) {
    if (!window.confirm('Delete this ' + kind.slice(0, -1) + ' for ' + (item.client || '—') + '?')) return;
    setBusy(true);
    try { await deleteBilling(kind, item.id); refresh(); }
    catch (e) { setError(e && e.code === 'permission-denied' ? 'rules' : 'load'); }
    finally { setBusy(false); }
  }

  const total = (items || []).reduce((a, x) => a + (Number(x.amount) || 0), 0);

  return (
    <div className="ceo-page">
      <div className="ceo-greet">
        <div>
          <h1>{meta.label}</h1>
          <p className="ceo-note">Gulf Technical Inspection · CEO dashboard</p>
        </div>
        <div className="ceo-controls">
          <button type="button" className="ceo-btn" onClick={() => setForm({ status: meta.statuses[0], date: new Date().toISOString().slice(0, 10), amount: '', client: '', title: '', dueDate: '', note: '' })}>
            + New {kind.slice(0, -1)}
          </button>
        </div>
      </div>

      {error === 'rules' && (
        <div className="ceo-panel">
          <h2>One-time setup needed</h2>
          <p className="ceo-note">
            Firestore rules do not allow the billing collections yet. In Firebase console
            (project gti-dashboard-86fc5 → Firestore Database → Rules) add these lines inside
            the documents match, then refresh:
          </p>
          <pre className="ceo-pre">{RULE_SNIPPET}</pre>
        </div>
      )}
      {error === 'load' && <p className="ceo-note">Could not load {meta.label.toLowerCase()}. Check your connection and refresh.</p>}

      {form && (
        <form id="new" className="ceo-panel" onSubmit={onSave}>
          <h2>{form.id ? 'Edit' : 'New'} {kind.slice(0, -1)}</h2>
          <div className="ceo-form-grid">
            <label>Client<input required value={form.client} onChange={(e) => setForm({ ...form, client: e.target.value })} /></label>
            <label>Title / description<input value={form.title} onChange={(e) => setForm({ ...form, title: e.target.value })} /></label>
            <label>Amount (SAR)<input required type="number" min="0" step="0.01" value={form.amount} onChange={(e) => setForm({ ...form, amount: e.target.value })} /></label>
            <label>Status
              <select value={form.status} onChange={(e) => setForm({ ...form, status: e.target.value })}>
                {meta.statuses.map((s) => <option key={s} value={s}>{s}</option>)}
              </select>
            </label>
            <label>Date<input type="date" value={form.date} onChange={(e) => setForm({ ...form, date: e.target.value })} /></label>
            <label>Due date<input type="date" value={form.dueDate || ''} onChange={(e) => setForm({ ...form, dueDate: e.target.value })} /></label>
            <label>Note<input value={form.note || ''} onChange={(e) => setForm({ ...form, note: e.target.value })} /></label>
          </div>
          <div className="ceo-btn-row">
            <button type="submit" className="ceo-btn" disabled={busy}>{busy ? 'Saving…' : 'Save'}</button>
            <button type="button" className="ceo-btn ghost" onClick={() => setForm(null)}>Cancel</button>
          </div>
        </form>
      )}

      <div className="ceo-panel">
        {items === null && <p className="ceo-note">Loading…</p>}
        {items !== null && items.length === 0 && !error && (
          <>
            <div className="ceo-empty"><b>0</b><span>{meta.label} recorded</span></div>
            <p className="ceo-note">Nothing recorded yet — this is a real zero. Use “+ New {kind.slice(0, -1)}” to add the first one.</p>
          </>
        )}
        {items !== null && items.length > 0 && (
          <>
            <p className="ceo-note">{items.length} {meta.label.toLowerCase()} · total {fmtSAR(total)}</p>
            <table className="ceo-table">
              <thead><tr><th>Client</th><th>Title</th><th>Amount</th><th>Status</th><th>Date</th><th>Due</th><th></th></tr></thead>
              <tbody>
                {items.map((x) => (
                  <tr key={x.id}>
                    <td>{x.client || '—'}</td><td>{x.title || '—'}</td><td>{fmtSAR(x.amount)}</td>
                    <td>{x.status}</td><td>{x.date || '—'}</td><td>{x.dueDate || '—'}</td>
                    <td>
                      <button type="button" className="ceo-btn ghost small" onClick={() => setForm({ ...x })}>Edit</button>{' '}
                      <button type="button" className="ceo-btn danger small" disabled={busy} onClick={() => onDelete(x)}>Delete</button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </>
        )}
        <p className="ceo-note"><Link href="/dashboard/ceo">← Back to CEO Dashboard</Link></p>
      </div>
    </div>
  );
}
