// CEO billing page (Quotes / Invoices / Payments): real list + add/edit/
// delete, backed by the server billing API. Honest empty state when
// nothing is recorded yet.
'use client';
import { useEffect, useState } from 'react';
import Link from 'next/link';
import { BILLING_KINDS, loadBilling, saveBilling, deleteBilling, fmtSAR } from '../../lib/dashboard/billing';
import { FormHeader, FormTabs, FormSection, FormFooter } from './FormChrome';

// Kept only so the old setup panel, if it ever renders, shows the safe
// deny-all rule instead of the old permissive one. Billing now goes
// through the server API; no Firestore rule needs adding.
const RULE_SNIPPET = `match /{document=**} {
  // No direct client access. The GTI server (Admin SDK) is the only
  // reader/writer of records, todos, employees and billing.
  allow read, write: if false;
}`;

export default function CeoBilling({ kind }) {
  const meta = BILLING_KINDS[kind];
  const [items, setItems] = useState(null);
  const [error, setError] = useState('');
  const [form, setForm] = useState(null);
  const [busy, setBusy] = useState(false);
  const [errors, setErrors] = useState([]);
  const [checked, setChecked] = useState(false);

  function refresh() {
    loadBilling(kind)
      .then((list) => { setItems(list); setError(''); })
      .catch((e) => { setItems([]); setError(e && e.code === 'permission-denied' ? 'rules' : 'load'); });
  }
  useEffect(refresh, [kind]);

  // Sidebar "New quote/invoice/payment" links land here with #new —
  // open the add form straight away instead of just showing the list.
  useEffect(() => {
    function openFromHash() {
      if (window.location.hash === '#new') {
        setForm((f) => f || { status: meta.statuses[0], date: new Date().toISOString().slice(0, 10), amount: '', client: '', title: '', dueDate: '', note: '' });
      }
    }
    openFromHash();
    window.addEventListener('hashchange', openFromHash);
    return () => window.removeEventListener('hashchange', openFromHash);
  }, [kind]); // eslint-disable-line react-hooks/exhaustive-deps

  function checkEntries() {
    const errs = [];
    if (!String(form.client || '').trim()) errs.push('Client is required');
    if (!(Number(form.amount) > 0)) errs.push('Amount (SAR) must be more than 0');
    if (!form.date) errs.push('Date is required');
    setErrors(errs); setChecked(true);
    return errs;
  }

  async function onSave(ev) {
    ev.preventDefault();
    if (checkEntries().length) return;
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
        <form id="new" className="cf-form" onSubmit={onSave} noValidate>
          <FormHeader title={(form.id ? 'Edit ' : 'New ') + kind.slice(0, -1)} backHref="/dashboard/ceo" right="GTI · CEO dashboard" />
          <FormTabs items={[
            { label: 'Client', href: '#cf-client', active: true },
            { label: meta.label, href: '#cf-particulars' },
            { label: 'Dates & Sign-off', href: '#cf-dates' },
          ]} />
          <FormSection id="cf-client" title="Client">
            <label>Client<input required value={form.client} onChange={(e) => setForm({ ...form, client: e.target.value })} /></label>
            <label>Title / description<input value={form.title} onChange={(e) => setForm({ ...form, title: e.target.value })} /></label>
          </FormSection>
          <FormSection id="cf-particulars" title={meta.label + ' particulars'}>
            <label>Amount (SAR)<input required type="number" min="0" step="0.01" value={form.amount} onChange={(e) => setForm({ ...form, amount: e.target.value })} /></label>
            <div>
              <span className="cf-hint" style={{ display: 'block', marginBottom: 8 }}>Status</span>
              <div className="cf-status-pills">
                {meta.statuses.map((st) => (
                  <button key={st} type="button" className={'cf-status-pill' + (form.status === st ? ' on' : '')}
                    onClick={() => setForm({ ...form, status: st })}>{st}</button>
                ))}
              </div>
            </div>
          </FormSection>
          <FormSection id="cf-dates" title="Dates & Sign-off">
            <label>Date<input type="date" value={form.date} onChange={(e) => setForm({ ...form, date: e.target.value })} /></label>
            <label>Due date<input type="date" value={form.dueDate || ''} onChange={(e) => setForm({ ...form, dueDate: e.target.value })} /></label>
            <label className="full">Note<input value={form.note || ''} onChange={(e) => setForm({ ...form, note: e.target.value })} /></label>
          </FormSection>
          <FormFooter errors={errors} checked={checked} onCheck={checkEntries}
            submitLabel={busy ? 'Saving…' : 'Save ' + kind.slice(0, -1)} saving={busy} />
          <div><button type="button" className="btn ghost" onClick={() => setForm(null)}>Cancel</button></div>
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
