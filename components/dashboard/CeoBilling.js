// CEO billing page (Quotes / Invoices / Payments / Orders): real list +
// add/edit/delete, backed by the server billing API. Search + status
// filter, linked records (payment→invoice, order→quote/invoice/payment,
// quote→invoice conversion), computed invoice paid/partial/unpaid from
// linked Received payments, and a printable quote/invoice view.
// Honest empty state when nothing is recorded yet.
'use client';
import { useEffect, useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import {
  BILLING_KINDS, loadBilling, saveBilling, deleteBilling, fmtSAR,
  filterBilling, grandTotal, vatTotals, invoicePaymentState,
  billingTotals, quoteToInvoice,
} from '../../lib/dashboard/billing';
import { FormHeader, FormTabs, FormSection, FormFooter } from './FormChrome';
import { openBillingPrint } from './BillingPrint';
import { loadExtendedSettings } from '../../lib/dashboard/settings-extended';
import { safeNextNumber } from '../../lib/dashboard/settings-extended-schema';

// Next quote/invoice reference from Settings numbering: configured
// prefix + safe next (never reuses an existing reference). Editable
// in the form; empty when numbering settings are unavailable.
function nextReference(kind, numbering, existing) {
  if (!numbering || (kind !== 'quotes' && kind !== 'invoices')) return '';
  const prefix = kind === 'quotes' ? numbering.quotePrefix : numbering.invoicePrefix;
  const configured = kind === 'quotes' ? numbering.quoteNext : numbering.invoiceNext;
  const refs = (existing || []).map((x) => x && (x.reference || x.id));
  const next = safeNextNumber(prefix || '', configured, refs);
  return String(prefix || '') + String(next).padStart(4, '0');
}

// Kept only so the old setup panel, if it ever renders, shows the safe
// deny-all rule instead of the old permissive one. Billing now goes
// through the server API; no Firestore rule needs adding.
const RULE_SNIPPET = `match /{document=**} {
  // No direct client access. The GTI server (Admin SDK) is the only
  // reader/writer of records, todos, employees and billing.
  allow read, write: if false;
}`;

// Related collections each kind needs for links/badges. A failed related
// load is non-fatal: selects just stay empty.
const RELATED = {
  quotes: ['invoices'],
  invoices: ['payments'],
  payments: ['invoices'],
  orders: ['quotes', 'invoices', 'payments'],
};

function blankForm(kind) {
  return {
    status: BILLING_KINDS[kind].statuses[0],
    date: new Date().toISOString().slice(0, 10),
    amount: '', vatPercent: '',
    client: '', clientId: '', title: '', dueDate: '', note: '',
    site: '', city: '', service: '', inspector: '', reference: '', paymentMethod: '',
    itemsText: '', quoteId: '', invoiceId: '', paymentId: '',
  };
}

function optionLabel(x) {
  const ref = x.reference || x.id;
  return ref + ' · ' + (x.client || '—') + ' · ' + fmtSAR(grandTotal(x)) + ' · ' + x.status;
}

// Payment method for the By-method view. There is no dedicated method
// field in the billing schema yet, so read an explicit field if a row
// has one, else a method named in the title/note, else be honest:
// "Not recorded" (never invent a method).
export function paymentMethodOf(item) {
  const explicit = String((item && (item.paymentMethod || item.method)) || '').trim();
  if (explicit) return explicit;
  const hay = [item && item.title, item && item.note].join(' ').toLowerCase();
  if (/bank transfer|wire transfer|iban/.test(hay)) return 'Bank transfer';
  if (/\bcash\b/.test(hay)) return 'Cash';
  if (/cheque|\bcheck\b/.test(hay)) return 'Cheque';
  if (/card|visa|mastercard|mada/.test(hay)) return 'Card';
  if (/online|payment link|stc pay|apple pay/.test(hay)) return 'Online';
  return 'Not recorded';
}

export default function CeoBilling({ kind, heading, subheading }) {
  const meta = BILLING_KINDS[kind];
  const router = useRouter();
  const [items, setItems] = useState(null);
  const [related, setRelated] = useState({});
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');
  const [form, setForm] = useState(null);
  const [busy, setBusy] = useState(false);
  const [errors, setErrors] = useState([]);
  const [checked, setChecked] = useState(false);
  const [query, setQuery] = useState('');
  const [statusFilter, setStatusFilter] = useState('all');
  const [view, setView] = useState('all'); // payments: all | month | method
  const [numbering, setNumbering] = useState(null);

  // Settings numbering (prefix/next) for new quote/invoice references.
  // Fail soft: loadExtendedSettings returns defaults on error.
  useEffect(() => {
    let live = true;
    loadExtendedSettings()
      .then((s) => { if (live) setNumbering(s.numbering); })
      .catch(() => {});
    return () => { live = false; };
  }, []);

  const newForm = () => ({
    ...blankForm(kind),
    reference: nextReference(kind, numbering, items || []),
  });

  // The #new hash can open the form before items/numbering load; fill
  // the reference once they arrive, only while it is still empty and
  // the form is a new (unsaved) quote/invoice.
  useEffect(() => {
    if (!numbering || items === null) return;
    // eslint-disable-next-line react-hooks/set-state-in-effect -- one-time fill of an empty reference once async data lands
    setForm((f) => (f && !f.id && !String(f.reference || '').trim()
      ? { ...f, reference: nextReference(kind, numbering, items) }
      : f));
  }, [numbering, items, kind]);

  function refresh() {
    loadBilling(kind)
      .then((list) => { setItems(list); setError(''); })
      .catch((e) => { setItems([]); setError(e && e.code === 'permission-denied' ? 'rules' : 'load'); });
    for (const rel of RELATED[kind] || []) {
      loadBilling(rel)
        .then((list) => setRelated((r) => ({ ...r, [rel]: list })))
        .catch(() => setRelated((r) => ({ ...r, [rel]: [] })));
    }
  }
  useEffect(refresh, [kind]); // eslint-disable-line react-hooks/exhaustive-deps

  // Sidebar/top-search links land with ?status=… and/or ?q=… — apply them.
  useEffect(() => {
    try {
      const p = new URLSearchParams(window.location.search);
      const st = p.get('status');
      // Expired is a derived quote filter (valid-until passed), not a
      // stored status — the sidebar Quotes → Expired link lands here.
      if (st && (meta.statuses.includes(st) || (kind === 'quotes' && st === 'Expired'))) {
        setStatusFilter(st);
      }
      const v = p.get('view');
      if (kind === 'payments' && (v === 'month' || v === 'method')) setView(v);
      const q = p.get('q');
      if (q) setQuery(q);
    } catch { /* no query — ignore */ }
  }, [kind]); // eslint-disable-line react-hooks/exhaustive-deps

  // Sidebar "New quote/invoice/payment" links land here with #new —
  // open the add form straight away instead of just showing the list.
  useEffect(() => {
    function openFromHash() {
      if (window.location.hash === '#new') setForm((f) => f || blankForm(kind));
    }
    openFromHash();
    window.addEventListener('hashchange', openFromHash);
    return () => window.removeEventListener('hashchange', openFromHash);
  }, [kind]);

  const set = (patch) => setForm((f) => ({ ...f, ...patch }));

  function checkEntries() {
    const errs = [];
    if (!String(form.client || '').trim()) errs.push('Client is required');
    if (kind === 'orders') {
      if (form.amount !== '' && !(Number(form.amount) >= 0)) errs.push('Amount (SAR) cannot be negative');
    } else if (!(Number(form.amount) > 0)) {
      errs.push('Amount (SAR) must be more than 0');
    }
    const vat = Number(form.vatPercent);
    if (form.vatPercent !== '' && form.vatPercent != null && !(vat >= 0 && vat <= 100)) {
      errs.push('VAT % must be between 0 and 100');
    }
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
      setForm(null); setErrors([]); setChecked(false);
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

  async function onQuickStatus(item, status) {
    setBusy(true);
    try { await saveBilling(kind, { ...item, status }); refresh(); }
    catch { setError('load'); }
    finally { setBusy(false); }
  }

  async function onConvert(quote) {
    if (!window.confirm('Create a draft invoice from this quote for ' + (quote.client || '—') + '?')) return;
    setBusy(true);
    try {
      const draft = quoteToInvoice(quote);
      // Converted invoice gets the next invoice number (Settings
      // numbering) instead of inheriting the quote reference, when
      // the invoice list is loaded so the number cannot be reused.
      if (numbering && Array.isArray(related.invoices)) {
        draft.reference = nextReference('invoices', numbering, related.invoices);
      }
      await saveBilling('invoices', draft);
      router.push('/dashboard/ceo/invoices');
    } catch { setError('load'); setBusy(false); }
  }

  async function onPrint(item) {
    const state = kind === 'invoices'
      ? invoicePaymentState(item, related.payments || []) : null;
    const ok = await openBillingPrint(kind, item, state);
    if (!ok) setNotice('Print window was blocked — allow pop-ups for this site, then try again.');
  }

  // Picking a linked record fills empty client/detail fields from it.
  function onLink(field, id, list) {
    const linked = (list || []).find((x) => x.id === id);
    const patch = { [field]: id };
    if (linked) {
      if (!String(form.client || '').trim()) patch.client = linked.client || '';
      if (!form.clientId && linked.clientId) patch.clientId = linked.clientId;
      if (field === 'invoiceId' && !String(form.reference || '').trim()) {
        patch.reference = linked.reference || linked.id || '';
      }
      if (field === 'quoteId') {
        for (const f of ['site', 'city', 'service', 'inspector']) {
          if (!String(form[f] || '').trim() && linked[f]) patch[f] = linked[f];
        }
        if (!String(form.title || '').trim() && linked.title) patch.title = linked.title;
      }
    }
    set(patch);
  }

  const todayStr = new Date().toLocaleDateString('en-CA');
  const isExpiredQuote = (x) => x.status === 'Expired'
    || ((x.status === 'Draft' || x.status === 'Sent') && x.dueDate && x.dueDate < todayStr);
  let shown = statusFilter === 'Expired' && kind === 'quotes'
    ? filterBilling((items || []).filter(isExpiredQuote), { query, status: 'all' })
    : filterBilling(items || [], { query, status: statusFilter });
  if (kind === 'payments' && view === 'month') {
    shown = shown.filter((x) => (x.date || '').slice(0, 7) === todayStr.slice(0, 7));
  }
  // By-method summary over the shown payments.
  const methodRows = kind === 'payments' && view === 'method'
    ? [...shown.reduce((map, x) => {
        const method = paymentMethodOf(x);
        const row = map.get(method) || { method, count: 0, received: 0, total: 0 };
        row.count += 1;
        row.total += Number(x.amount) || 0;
        if (x.status === 'Received') row.received += Number(x.amount) || 0;
        map.set(method, row);
        return map;
      }, new Map()).values()].sort((a, b) => b.received - a.received || b.total - a.total)
    : [];
  function goView(v) {
    setView(v);
    try {
      const url = new URL(window.location.href);
      if (v === 'all') url.searchParams.delete('view'); else url.searchParams.set('view', v);
      window.history.replaceState(null, '', url);
    } catch { /* view state still applies */ }
  }
  const shownTotal = shown.reduce((a, x) => a + grandTotal(x), 0);
  const money = kind === 'invoices'
    ? billingTotals(items || [], related.payments || []) : null;
  const convertedQuoteIds = new Set((related.invoices || []).map((x) => x.quoteId).filter(Boolean));

  function summaryLine() {
    if (!items || items.length === 0) return '';
    const base = shown.length + ' of ' + items.length + ' ' + meta.label.toLowerCase()
      + ' shown · shown total ' + fmtSAR(shownTotal)
      + (kind === 'quotes' || kind === 'invoices' ? ' (incl. VAT)' : '');
    if (kind === 'invoices' && money) {
      return base + ' · billed ' + fmtSAR(money.billed) + ' · received '
        + fmtSAR(money.received) + ' · pending ' + fmtSAR(money.pending)
        + ' · overdue ' + fmtSAR(money.overdue);
    }
    if (kind === 'payments') {
      const received = shown.filter((x) => x.status === 'Received')
        .reduce((a, x) => a + (Number(x.amount) || 0), 0);
      return base + ' · received (shown) ' + fmtSAR(received);
    }
    return base;
  }

  const linkSelect = (label, field, list) => (
    <label>{label}
      <select value={form[field] || ''} onChange={(e) => onLink(field, e.target.value, list)}>
        <option value="">— None —</option>
        {(list || []).map((x) => <option key={x.id} value={x.id}>{optionLabel(x)}</option>)}
      </select>
    </label>
  );

  return (
    <div className="ceo-page">
      <div className="ceo-greet">
        <div>
          <h1>{heading || meta.label}</h1>
          <p className="ceo-note">{subheading || 'Gulf Technical Inspection · CEO dashboard'}</p>
        </div>
        <div className="ceo-controls">
          <button type="button" className="ceo-btn" onClick={() => setForm(newForm())}>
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
      {notice && <p className="ceo-note">{notice}</p>}

      {form && (
        <form id="new" className="cf-form" onSubmit={onSave} noValidate>
          <FormHeader title={(form.id ? 'Edit ' : 'New ') + kind.slice(0, -1)} backHref="/dashboard/ceo" right="GTI · CEO dashboard" />
          <FormTabs items={[
            { label: 'Client', href: '#cf-client', active: true },
            { label: meta.label, href: '#cf-particulars' },
            { label: 'Dates & Sign-off', href: '#cf-dates' },
          ]} />
          <FormSection id="cf-client" title="Client">
            <label>Client<input required value={form.client || ''} onChange={(e) => set({ client: e.target.value })} /></label>
            <label>Title / description<input value={form.title || ''} onChange={(e) => set({ title: e.target.value })} /></label>
            <label>Reference<input value={form.reference || ''} placeholder="e.g. GTI-Q-0001" onChange={(e) => set({ reference: e.target.value })} /></label>
            {(kind === 'orders' || kind === 'quotes' || kind === 'invoices') && (
              <>
                <label>Site<input value={form.site || ''} onChange={(e) => set({ site: e.target.value })} /></label>
                <label>City<input value={form.city || ''} onChange={(e) => set({ city: e.target.value })} /></label>
                <label>Service<input value={form.service || ''} placeholder="e.g. Crane load test" onChange={(e) => set({ service: e.target.value })} /></label>
              </>
            )}
            {(kind === 'orders' || kind === 'payments') && (
              <label>Inspector<input value={form.inspector || ''} onChange={(e) => set({ inspector: e.target.value })} /></label>
            )}
            {kind === 'payments' && (
                <label>Payment method
                  <select value={form.paymentMethod || ''} onChange={(e) => set({ paymentMethod: e.target.value })}>
                    <option value="">Not recorded</option>
                    <option>Bank transfer</option><option>Cash</option><option>Cheque</option>
                    <option>Card</option><option>Online</option><option>Other</option>
                  </select>
                </label>
            )}
          </FormSection>
          <FormSection id="cf-particulars" title={meta.label + ' particulars'}>
            <label>{kind === 'orders' ? 'Amount (SAR, optional)' : 'Amount (SAR, before VAT)'}
              <input type="number" min="0" step="0.01" value={form.amount}
                onChange={(e) => set({ amount: e.target.value })} />
            </label>
            {(kind === 'quotes' || kind === 'invoices') && (
              <>
                <label>VAT %
                  <input type="number" min="0" max="100" step="0.01" placeholder="e.g. 15" value={form.vatPercent ?? ''}
                    onChange={(e) => set({ vatPercent: e.target.value })} />
                </label>
                <p className="ceo-note">
                  Total incl. VAT: {fmtSAR(vatTotals(form.amount, form.vatPercent).total)}
                  {' '}(VAT {fmtSAR(vatTotals(form.amount, form.vatPercent).vat)})
                </p>
                <label className="full">Line items (one per line: description | qty | unit price)
                  <textarea rows={4} value={form.itemsText || ''}
                    placeholder={'Crane load test | 2 | 1500\nMobilisation | 500'}
                    onChange={(e) => set({ itemsText: e.target.value })} />
                </label>
              </>
            )}
            {kind === 'payments' && linkSelect('Invoice', 'invoiceId', related.invoices)}
            {kind === 'orders' && (
              <>
                {linkSelect('Linked quote', 'quoteId', related.quotes)}
                {linkSelect('Linked invoice', 'invoiceId', related.invoices)}
                {linkSelect('Linked payment', 'paymentId', related.payments)}
              </>
            )}
            <div>
              <span className="cf-hint" style={{ display: 'block', marginBottom: 8 }}>Status</span>
              <div className="cf-status-pills">
                {meta.statuses.map((st) => (
                  <button key={st} type="button" className={'cf-status-pill' + (form.status === st ? ' on' : '')}
                    onClick={() => set({ status: st })}>{st}</button>
                ))}
              </div>
            </div>
          </FormSection>
          <FormSection id="cf-dates" title="Dates & Sign-off">
            <label>Date<input type="date" value={form.date || ''} onChange={(e) => set({ date: e.target.value })} /></label>
            {kind !== 'payments' && (
              <label>{kind === 'quotes' ? 'Valid until' : kind === 'orders' ? 'Target date' : 'Due date'}
                <input type="date" value={form.dueDate || ''} onChange={(e) => set({ dueDate: e.target.value })} />
              </label>
            )}
            <label className="full">Note
              <textarea rows={2} value={form.note || ''} onChange={(e) => set({ note: e.target.value })} />
            </label>
          </FormSection>
          <FormFooter errors={errors} checked={checked} onCheck={checkEntries}
            submitLabel={busy ? 'Saving…' : 'Save ' + kind.slice(0, -1)} saving={busy} />
          <div><button type="button" className="btn ghost" onClick={() => setForm(null)}>Cancel</button></div>
        </form>
      )}

      <div className="ceo-panel">
        <div className="ceo-controls" style={{ display: 'flex', gap: 10, flexWrap: 'wrap', marginBottom: 12 }}>
          <label style={{ flex: '1 1 220px' }}>Search
            <input type="search" value={query} placeholder="Client, title, reference, site, inspector…"
              onChange={(e) => setQuery(e.target.value)} />
          </label>
          <label>Status
            <select value={statusFilter} onChange={(e) => setStatusFilter(e.target.value)}>
              <option value="all">All statuses</option>
              {meta.statuses.map((st) => <option key={st} value={st}>{st}</option>)}
              {kind === 'quotes' && <option value="Expired">Expired (valid-until passed)</option>}
            </select>
          </label>
        </div>

        {kind === 'payments' && (
          <div className="ceo-tabs" role="group" aria-label="Payments view" style={{ marginBottom: 12 }}>
            <button type="button" className={view === 'all' ? 'on' : ''} onClick={() => goView('all')}>All payments</button>
            <button type="button" className={view === 'month' ? 'on' : ''} onClick={() => goView('month')}>This month</button>
            <button type="button" className={view === 'method' ? 'on' : ''} onClick={() => goView('method')}>By method</button>
          </div>
        )}
        {kind === 'payments' && view === 'month' && (
          <p className="ceo-note">Showing payments dated in {todayStr.slice(0, 7)} only. Search and status still apply.</p>
        )}
        {kind === 'payments' && view === 'method' && items !== null && (
          <>
            <p className="ceo-note">
              Grouped by the Payment method saved on each payment (older payments: a method named in title/note, else “Not recorded”).
            </p>
            {methodRows.length > 0 && (
              <table className="ceo-table" style={{ marginBottom: 16 }}>
                <thead><tr><th>Method</th><th>Payments</th><th>Received</th><th>Total (all statuses)</th></tr></thead>
                <tbody>
                  {methodRows.map((r) => (
                    <tr key={r.method}><td>{r.method}</td><td>{r.count}</td>
                      <td>{fmtSAR(r.received)}</td><td>{fmtSAR(r.total)}</td></tr>
                  ))}
                </tbody>
              </table>
            )}
          </>
        )}

        {items === null && <p className="ceo-note">Loading…</p>}
        {items !== null && items.length === 0 && !error && (
          <>
            <div className="ceo-empty"><b>0</b><span>{meta.label} recorded</span></div>
            <p className="ceo-note">Nothing recorded yet — this is a real zero. Use “+ New {kind.slice(0, -1)}” to add the first one.</p>
          </>
        )}
        {items !== null && items.length > 0 && shown.length === 0 && (
          <p className="ceo-note">No {meta.label.toLowerCase()} match this search/filter.</p>
        )}
        {items !== null && shown.length > 0 && (
          <>
            <p className="ceo-note">{summaryLine()}</p>
            <table className="ceo-table">
              <thead><tr>
                <th>Client</th>
                <th>{kind === 'orders' ? 'Service / site' : kind === 'payments' ? 'Invoice' : 'Title'}</th>
                <th>Amount</th>
                {kind === 'invoices' && <th>Paid / balance</th>}
                <th>Status</th><th>Date</th>
                {kind === 'payments' && view === 'method' && <th>Method</th>}
                {kind !== 'payments' && <th>{kind === 'quotes' ? 'Valid until' : 'Due'}</th>}
                <th></th>
              </tr></thead>
              <tbody>
                {shown.map((x) => {
                  const pay = kind === 'invoices'
                    ? invoicePaymentState(x, related.payments || []) : null;
                  const linkedInvoice = kind === 'payments'
                    ? (related.invoices || []).find((i) => i.id === x.invoiceId) : null;
                  return (
                    <tr key={x.id}>
                      <td>{x.client || '—'}
                        {x.reference && <><br /><span className="ceo-note">{x.reference}</span></>}
                      </td>
                      <td>
                        {kind === 'orders' && ([x.service, x.site, x.city].filter(Boolean).join(' · ') || x.title || '—')}
                        {kind === 'orders' && x.inspector && <><br /><span className="ceo-note">Inspector: {x.inspector}</span></>}
                        {kind === 'payments' && (linkedInvoice
                          ? <Link href="/dashboard/ceo/invoices">{linkedInvoice.reference || linkedInvoice.id}</Link>
                          : (x.invoiceId || '—'))}
                        {(kind === 'quotes' || kind === 'invoices') && (x.title || x.service || '—')}
                        {kind === 'invoices' && x.quoteId && <><br /><span className="ceo-note">From quote {x.quoteId}</span></>}
                        {kind === 'orders' && (x.quoteId || x.invoiceId || x.paymentId) && (
                          <><br /><span className="ceo-note">
                            {[x.quoteId && 'Quote ' + x.quoteId, x.invoiceId && 'Invoice ' + x.invoiceId,
                              x.paymentId && 'Payment ' + x.paymentId].filter(Boolean).join(' · ')}
                          </span></>
                        )}
                      </td>
                      <td>{fmtSAR(grandTotal(x))}
                        {(kind === 'quotes' || kind === 'invoices') && Number(x.vatPercent) > 0 && (
                          <><br /><span className="ceo-note">incl. {x.vatPercent}% VAT</span></>
                        )}
                      </td>
                      {kind === 'invoices' && (
                        <td>
                          <span className="ceo-badge">{pay.state}</span>
                          <br /><span className="ceo-note">
                            Paid {fmtSAR(pay.paid)} · Balance {fmtSAR(pay.balance)}
                            {pay.overpaid > 0 ? ' · Overpaid ' + fmtSAR(pay.overpaid) : ''}
                          </span>
                        </td>
                      )}
                      <td>
                        {kind === 'orders' ? (
                          <select aria-label="Order status" value={x.status} disabled={busy}
                            onChange={(e) => onQuickStatus(x, e.target.value)}>
                            {meta.statuses.map((st) => <option key={st} value={st}>{st}</option>)}
                          </select>
                        ) : x.status}
                      </td>
                      <td>{x.date || '—'}</td>
                      {kind === 'payments' && view === 'method' && <td>{paymentMethodOf(x)}</td>}
                      {kind !== 'payments' && <td>{x.dueDate || '—'}</td>}
                      <td>
                        {(kind === 'quotes' || kind === 'invoices') && (
                          <><button type="button" className="ceo-btn ghost small" onClick={() => onPrint(x)}>Print / PDF</button>{' '}</>
                        )}
                        {kind === 'quotes' && (convertedQuoteIds.has(x.id)
                          ? <><Link className="ceo-btn ghost small" href="/dashboard/ceo/invoices">Invoice created</Link>{' '}</>
                          : <><button type="button" className="ceo-btn ghost small" disabled={busy}
                              onClick={() => onConvert(x)}>Convert to invoice</button>{' '}</>)}
                        <button type="button" className="ceo-btn ghost small"
                          onClick={() => setForm({ ...blankForm(kind), ...x })}>Edit</button>{' '}
                        <button type="button" className="ceo-btn danger small" disabled={busy}
                          onClick={() => onDelete(x)}>Delete</button>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </>
        )}
        <p className="ceo-note"><Link href="/dashboard/ceo">← Back to CEO Dashboard</Link></p>
      </div>
    </div>
  );
}
