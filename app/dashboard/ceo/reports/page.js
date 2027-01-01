// CEO — Reports. Every view is computed from real CEO data: records
// (lite), billing quotes/invoices/payments/orders, saved clients, and
// the ceo-data kinds `targets` / `incentiveRules`. Views switch with
// ?view= (tabs below do the same without a reload). Every view has the
// search box above it and CSV export. Pure maths lives in
// lib/dashboard/reports.js (tested by scripts/check-reports.mjs).
'use client';
import { useEffect, useState } from 'react';
import Link from 'next/link';
import { loadRecords } from '../../../../lib/dashboard/store';
import { loadBilling, fmtSAR } from '../../../../lib/dashboard/billing';
import { deleteCeoData, loadCeoData, saveCeoData } from '../../../../lib/dashboard/ceo-data';
import { filterRecords } from '../../../../lib/dashboard/search';
import {
  REPORT_VIEWS, TARGET_METRICS, toCsv, filterRows, recordStatus,
  overviewReport, technicalReport, settledReport, renewalReport,
  demandReport, inspectorReport, driftingReport, winbackReport,
  targetProgress, incentiveCalc, needsFixingReport, dataQualityReport,
} from '../../../../lib/dashboard/reports';

const VIEW_KEYS = REPORT_VIEWS.map(([k]) => k);
const PERIODS = [
  ['monthly', 'Monthly (this month)'],
  ['quarterly', 'Quarterly (this quarter)'],
  ['yearly', 'Yearly (this year)'],
  ['weekly', 'Weekly (this week)'],
  ['custom', 'Custom dates'],
  ['all-time', 'All time'],
];
const EMPTY_TARGET = { name: '', metric: 'records', period: 'monthly', targetAmount: '', startDate: '', endDate: '', note: '' };
const EMPTY_RULE = { name: '', basis: 'records', rate: '', threshold: '0', period: 'monthly', note: '' };
const RENDER_CAP = 200;

function downloadCsv(filename, headers, rows) {
  const blob = new Blob([toCsv(headers, rows)], { type: 'text/csv;charset=utf-8' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  a.click();
  URL.revokeObjectURL(url);
}

function CsvBtn({ filename, headers, rows, label }) {
  return (
    <button
      type="button"
      className="ceo-btn ghost small"
      disabled={!rows.length}
      onClick={() => downloadCsv(filename, headers, rows)}
    >
      {label || 'Export CSV'}
    </button>
  );
}

// head: [labels]; rows: arrays of cells (already search-filtered).
function Table({ head, rows, empty }) {
  if (!rows.length) return <p className="ceo-note">{empty || 'Nothing to show.'}</p>;
  const shown = rows.slice(0, RENDER_CAP);
  return (
    <>
      <table className="ceo-table">
        <thead><tr>{head.map((h) => <th key={h}>{h}</th>)}</tr></thead>
        <tbody>
          {shown.map((cells, i) => (
            <tr key={i}>{cells.map((c, j) => <td key={j}>{c}</td>)}</tr>
          ))}
        </tbody>
      </table>
      {rows.length > RENDER_CAP && (
        <p className="ceo-note">Showing first {RENDER_CAP} of {rows.length} rows — search to narrow, or export the CSV for all of them.</p>
      )}
    </>
  );
}

function PanelHead({ title, note, csv }) {
  return (
    <>
      <div style={{ display: 'flex', justifyContent: 'space-between', gap: 10, flexWrap: 'wrap', alignItems: 'center' }}>
        <h2 style={{ margin: 0 }}>{title}</h2>
        {csv}
      </div>
      {note && <p className="ceo-note" style={{ marginTop: 8 }}>{note}</p>}
    </>
  );
}

const recLink = (r) => (r.id
  ? <Link href={'/dashboard/records/' + r.id}>{r.name || '—'}</Link>
  : (r.name || '—'));
const fixLink = (r) => (r.id
  ? <Link href={'/dashboard/records/' + r.id + '/edit'}>Fix</Link>
  : '—');

export default function CeoReports() {
  const [data, setData] = useState(null); // null = loading
  const [warnings, setWarnings] = useState([]);
  const [view, setView] = useState('overview');
  const [q, setQ] = useState('');
  const [horizon, setHorizon] = useState(90);
  const [targetForm, setTargetForm] = useState(null);
  const [ruleForm, setRuleForm] = useState(null);
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState('');
  const [error, setError] = useState('');

  useEffect(() => {
    // ?view= / ?q= are applied when the data lands (the loading screen
    // shows until then), so no synchronous setState in the effect.
    let initialView = '';
    let initialQ = '';
    try {
      const params = new URLSearchParams(window.location.search);
      initialView = params.get('view') || '';
      initialQ = params.get('q') || '';
    } catch { /* ignore */ }
    const warn = [];
    const grab = (label, promise) => promise.catch((e) => {
      warn.push(label + ': ' + (e.message || 'could not load'));
      return [];
    });
    Promise.all([
      grab('Records', loadRecords({ lite: true })),
      grab('Quotes', loadBilling('quotes')),
      grab('Invoices', loadBilling('invoices')),
      grab('Payments', loadBilling('payments')),
      grab('Orders', loadBilling('orders')),
      // Clients may fail (e.g. not saved yet): drifting/win-back then
      // derive companies from records + invoices, without phone numbers.
      loadCeoData('clients').catch(() => []),
      grab('Targets', loadCeoData('targets')),
      grab('Incentive rules', loadCeoData('incentiveRules')),
    ]).then(([records, quotes, invoices, payments, orders, clients, targets, incentiveRules]) => {
      if (VIEW_KEYS.includes(initialView)) setView(initialView);
      if (initialQ) setQ(initialQ);
      setWarnings(warn);
      setData({ records, quotes, invoices, payments, orders, clients, targets, incentiveRules });
    });
  }, []);

  function switchView(next) {
    setView(next);
    setMsg('');
    setError('');
    try {
      const url = new URL(window.location.href);
      url.searchParams.set('view', next);
      window.history.replaceState(null, '', url);
    } catch { /* tabs still work without the URL update */ }
  }

  async function reloadKind(kind, key) {
    const items = await loadCeoData(kind);
    setData((d) => ({ ...d, [key]: items }));
  }

  async function saveTarget(e) {
    e.preventDefault();
    if (!targetForm || busy) return;
    if (!targetForm.name.trim()) { setError('Enter a target name.'); return; }
    if (!(Number(targetForm.targetAmount) > 0)) { setError('Enter a target amount above zero.'); return; }
    if (targetForm.period === 'custom' && (!targetForm.startDate || !targetForm.endDate)) {
      setError('Custom period needs a start and an end date.');
      return;
    }
    setBusy(true); setMsg(''); setError('');
    try {
      // ceo-data stores text fields; numbers are sent as strings and
      // coerced back by lib/dashboard/reports.js.
      const payload = {
        name: targetForm.name.trim(),
        metric: targetForm.metric,
        period: targetForm.period,
        targetAmount: String(targetForm.targetAmount),
        startDate: targetForm.period === 'custom' ? targetForm.startDate : '',
        endDate: targetForm.period === 'custom' ? targetForm.endDate : '',
        note: targetForm.note.trim(),
      };
      if (targetForm.id) payload.id = targetForm.id;
      const saved = await saveCeoData('targets', payload);
      setMsg((targetForm.id ? 'Target updated: ' : 'Target added: ') + (saved.name || payload.name));
      setTargetForm(null);
      await reloadKind('targets', 'targets');
    } catch (err) {
      setError(err.message || 'Could not save the target. Try again.');
    } finally { setBusy(false); }
  }

  async function saveRule(e) {
    e.preventDefault();
    if (!ruleForm || busy) return;
    if (!ruleForm.name.trim()) { setError('Enter an incentive rule name.'); return; }
    if (!(Number(ruleForm.rate) > 0)) { setError('Enter a rate above zero.'); return; }
    setBusy(true); setMsg(''); setError('');
    try {
      const payload = {
        name: ruleForm.name.trim(),
        basis: ruleForm.basis,
        rate: String(ruleForm.rate),
        threshold: String(ruleForm.threshold || '0'),
        period: ruleForm.period,
        note: ruleForm.note.trim(),
      };
      if (ruleForm.id) payload.id = ruleForm.id;
      const saved = await saveCeoData('incentiveRules', payload);
      setMsg((ruleForm.id ? 'Incentive rule updated: ' : 'Incentive rule added: ') + (saved.name || payload.name));
      setRuleForm(null);
      await reloadKind('incentiveRules', 'incentiveRules');
    } catch (err) {
      setError(err.message || 'Could not save the incentive rule. Try again.');
    } finally { setBusy(false); }
  }

  async function remove(kind, key, item, label) {
    if (!window.confirm('Delete ' + label + ' “' + item.name + '”?')) return;
    setBusy(true); setMsg(''); setError('');
    try {
      await deleteCeoData(kind, item.id);
      setMsg(label + ' deleted: ' + item.name);
      if (kind === 'targets' && targetForm && targetForm.id === item.id) setTargetForm(null);
      if (kind === 'incentiveRules' && ruleForm && ruleForm.id === item.id) setRuleForm(null);
      await reloadKind(kind, key);
    } catch (err) {
      setError(err.message || 'Could not delete. Try again.');
    } finally { setBusy(false); }
  }

  async function copyMessage(row) {
    try {
      await navigator.clipboard.writeText(row.message);
      setMsg('Win-back message copied for ' + row.company + '. Paste it into WhatsApp.');
      setError('');
    } catch {
      setError('Copy failed in this browser — open the WhatsApp link instead, the message is filled in there.');
    }
  }

  if (data === null) {
    return (
      <div className="ceo-page">
        <h1>Reports</h1>
        <p className="ceo-note">Loading reports…</p>
      </div>
    );
  }

  const { records, quotes, invoices, payments, orders, clients, targets, incentiveRules } = data;
  const now = new Date();
  const search = (rows) => filterRows(rows, q);

  // ---- view bodies -------------------------------------------------------
  let body = null;

  if (view === 'overview') {
    const ov = overviewReport(records, now);
    const matching = q.trim() ? filterRecords(records, { q }) : records;
    const sub = overviewReport(matching, now);
    const csvRows = [...matching]
      .sort((a, b) => String(b.createdAt || '').localeCompare(String(a.createdAt || '')))
      .map((r) => [r.name, r.trade, r.company, r.city, r.certNo, r.stickerNo, r.issueDate,
        r.expiryDate, r.examiner, r.createdBy, r.createdAt, recordStatus(r, now)]);
    const summary = (rows) => rows.map((r) => [r.key, r.count]);
    body = (
      <>
        <div className="ceo-cards five">
          <div className="ceo-card hero"><span>Cards today</span><b>{ov.today}</b><span>records created today</span></div>
          <div className="ceo-card"><span>Cards this month</span><b>{ov.thisMonth}</b><span>records created this month</span></div>
          <div className="ceo-card"><span>Cards all time</span><b>{ov.total}</b><span>records in total</span></div>
          <div className="ceo-card"><span>Certificates uploaded</span><b>{ov.withCertificate}</b><span>records with a file</span></div>
          <div className="ceo-card"><span>Expired</span><b>{ov.expired}</b><span>past expiry date</span></div>
        </div>
        <div className="ceo-panel">
          <PanelHead
            title="Download records"
            note={(q.trim() ? matching.length + ' of ' + ov.total + ' records match the search. ' : 'Every record ')
              + 'as a spreadsheet file (CSV) — name, trade, company, city, certificate and sticker numbers, dates, examiner, created by, status.'}
            csv={<CsvBtn filename="gti-records.csv" label={q.trim() ? 'Download matching records (CSV)' : 'Download all records (CSV)'}
              headers={['Name', 'Trade', 'Company', 'City', 'Certificate no.', 'Sticker no.', 'Issue date', 'Expiry date', 'Examiner', 'Created by', 'Created at', 'Status']}
              rows={csvRows} />}
          />
        </div>
        <div className="ceo-grid2">
          <div className="ceo-panel">
            <PanelHead title="By city" csv={<CsvBtn filename="gti-by-city.csv" headers={['City', 'Cards']} rows={summary(sub.byCity)} />} />
            <Table head={['City', 'Cards']} rows={summary(sub.byCity)} empty="No records match." />
          </div>
          <div className="ceo-panel">
            <PanelHead title="By employee — all time" note="Names come from “Created by”. Older records show as “Not named”."
              csv={<CsvBtn filename="gti-by-employee.csv" headers={['Employee', 'Cards']} rows={summary(sub.byEmployee)} />} />
            <Table head={['Employee', 'Cards']} rows={summary(sub.byEmployee)} empty="No records match." />
          </div>
        </div>
        <div className="ceo-panel">
          <PanelHead title="By trade" csv={<CsvBtn filename="gti-by-trade.csv" headers={['Trade', 'Cards']} rows={summary(sub.byTrade)} />} />
          <Table head={['Trade', 'Cards']} rows={summary(sub.byTrade)} empty="No records match." />
        </div>
      </>
    );
  }

  if (view === 'technical') {
    const tech = technicalReport(records, now);
    const groupCsv = (rows) => rows.map((r) => [r.key, r.total, r.valid, r.expired, r.noExpiry]);
    const groupTable = (title, rows, file, firstCol) => (
      <div className="ceo-panel">
        <PanelHead title={title} csv={<CsvBtn filename={file} headers={[firstCol, 'Total', 'Valid', 'Expired', 'No expiry']} rows={groupCsv(rows)} />} />
        <Table head={[firstCol, 'Total', 'Valid', 'Expired', 'No expiry']}
          rows={rows.map((r) => [r.key, r.total, r.valid, r.expired, r.noExpiry])} empty="No records match the search." />
      </div>
    );
    const buckets = search(tech.expiryBuckets);
    body = (
      <>
        <p className="ceo-note">{tech.total} records — by trade, type and status, with expiry buckets. Search narrows every table.</p>
        <div className="ceo-grid2">
          {groupTable('By trade', search(tech.byTrade), 'gti-technical-by-trade.csv', 'Trade')}
          {groupTable('By type', search(tech.byType), 'gti-technical-by-type.csv', 'Type')}
        </div>
        <div className="ceo-grid2">
          <div className="ceo-panel">
            <PanelHead title="Expiry buckets"
              csv={<CsvBtn filename="gti-expiry-buckets.csv" headers={['Expiry', 'Records']} rows={buckets.map((b) => [b.label, b.count])} />} />
            <Table head={['Expiry', 'Records']} rows={buckets.map((b) => [b.label, b.count])} empty="No buckets match." />
          </div>
          <div className="ceo-panel">
            <PanelHead title="By record status"
              csv={<CsvBtn filename="gti-by-status.csv" headers={['Status', 'Records']}
                rows={search([...tech.byStatus, ...tech.byValidity]).map((r) => [r.key, r.count])} />} />
            <Table head={['Status', 'Records']}
              rows={search([...tech.byStatus, ...tech.byValidity]).map((r) => [r.key, r.count])} empty="No statuses match." />
          </div>
        </div>
      </>
    );
  }

  if (view === 'settled') {
    const s = settledReport(invoices, payments);
    const t = s.totals;
    const moneyTable = (title, rows, file, firstCol) => (
      <div className="ceo-panel">
        <PanelHead title={title} csv={<CsvBtn filename={file} headers={[firstCol, 'Payments', 'Received (SAR)']}
          rows={rows.map((r) => [r.key, r.count, r.amount])} />} />
        <Table head={[firstCol, 'Payments', 'Received']}
          rows={rows.map((r) => [r.key, r.count, fmtSAR(r.amount)])} empty="No received payments match." />
      </div>
    );
    const invRows = search(s.invoiceRows);
    body = (
      <>
        <div className="ceo-cards five">
          <div className="ceo-card hero"><span>Received</span><b>{fmtSAR(t.received)}</b><span>{t.receivedCount} received payments</span></div>
          <div className="ceo-card"><span>Billed</span><b>{fmtSAR(t.billed)}</b><span>invoices sent, incl. VAT</span></div>
          <div className="ceo-card"><span>Still to collect</span><b>{fmtSAR(t.pendingAmount)}</b><span>{t.unpaidInvoices} unpaid, {t.partialInvoices} part-paid</span></div>
          <div className="ceo-card"><span>Paid invoices</span><b>{t.paidInvoices}</b><span>{fmtSAR(t.paidAmount)} fully paid</span></div>
          <div className="ceo-card"><span>Pending payments</span><b>{fmtSAR(t.pendingPayments)}</b><span>{t.pendingPaymentsCount} pending, {t.failedCount} failed</span></div>
        </div>
        <p className="ceo-note">
          Payments do not store a payment method yet, so method shows “Not recorded” until that field exists.
          Orders on file: {orders.length}. <Link href="/dashboard/ceo/payments">Open payments →</Link>
        </p>
        <div className="ceo-grid2">
          {moneyTable('Received by month', search(s.byMonth), 'gti-settled-by-month.csv', 'Month')}
          {moneyTable('Received by method', search(s.byMethod), 'gti-settled-by-method.csv', 'Method')}
        </div>
        <div className="ceo-panel">
          <PanelHead title="Received by client"
            csv={<CsvBtn filename="gti-settled-by-client.csv" headers={['Client', 'Payments', 'Received (SAR)']}
              rows={search(s.byClient).map((r) => [r.key, r.count, r.amount])} />} />
          <Table head={['Client', 'Payments', 'Received']}
            rows={search(s.byClient).map((r) => [r.key, r.count, fmtSAR(r.amount)])} empty="No received payments match." />
        </div>
        <div className="ceo-panel">
          <PanelHead title="Invoices — paid vs pending" note="Paid / part-paid / unpaid is worked out from the received payments linked to each invoice."
            csv={<CsvBtn filename="gti-invoices-paid-pending.csv"
              headers={['Client', 'Title', 'Reference', 'Date', 'Due date', 'Status', 'Payment state', 'Total (SAR)', 'Paid (SAR)', 'Balance (SAR)']}
              rows={invRows.map((r) => [r.client, r.title, r.reference, r.date, r.dueDate, r.status, r.state, r.total, r.paid, r.balance])} />} />
          <Table head={['Client', 'Date', 'Status', 'Payment state', 'Total', 'Paid', 'Balance']}
            rows={invRows.map((r) => [r.client, r.date || '—', r.status, r.state, fmtSAR(r.total), fmtSAR(r.paid), fmtSAR(r.balance)])}
            empty="No invoices match." />
        </div>
      </>
    );
  }

  if (view === 'renewal') {
    const ren = renewalReport(records, now);
    const rows = search(ren.rows.filter((r) => r.daysLeft <= horizon));
    body = (
      <>
        <div className="ceo-cards">
          {[30, 60, 90, 180].map((n) => (
            <div className={'ceo-card' + (horizon === n ? ' hero' : '')} key={n}>
              <span>Expiring in next {n} days</span>
              <b>{ren.counts['next' + n]}</b>
              <span>certificates to renew</span>
            </div>
          ))}
        </div>
        <div className="ceo-panel">
          <PanelHead title="Renewal forecast"
            note={'Certificates expiring within the chosen window, soonest first. ' + ren.expired + ' already expired — see '}
            csv={<CsvBtn filename={'gti-renewals-' + horizon + 'd.csv'}
              headers={['Name', 'Trade', 'Type', 'Company', 'City', 'Certificate no.', 'Sticker no.', 'Expiry date', 'Days left', 'Examiner', 'Created by']}
              rows={rows.map((r) => [r.name, r.trade, r.type, r.company, r.city, r.certNo, r.stickerNo, r.expiryDate, r.daysLeft, r.examiner, r.createdBy])} />} />
          <p className="ceo-note"><Link href="/dashboard/expired">Expired inspections →</Link></p>
          <div className="ceo-controls" style={{ marginBottom: 12 }}>
            {[30, 60, 90, 180].map((n) => (
              <button key={n} type="button" onClick={() => setHorizon(n)}
                style={horizon === n ? { background: '#0e8a6d', color: '#fff' } : undefined}>
                Next {n} days
              </button>
            ))}
          </div>
          <Table head={['Name', 'Trade', 'Company', 'City', 'Certificate no.', 'Expiry', 'Days left']}
            rows={rows.map((r) => [recLink(r), r.trade || '—', r.company || '—', r.city || '—', r.certNo || '—', r.expiryDate, r.daysLeft])}
            empty={'No certificates expire in the next ' + horizon + ' days matching the search.'} />
        </div>
      </>
    );
  }

  if (view === 'demand') {
    const dem = demandReport(records, quotes, now);
    const rows = search(dem.rows);
    const max = Math.max(1, ...dem.rows.map((r) => Math.max(r.records, r.quotes)));
    body = (
      <div className="ceo-panel">
        <PanelHead title="Demand — last 12 months"
          note={'Records created and quotes sent per month. Totals: ' + dem.totals.records + ' records, '
            + dem.totals.quotes + ' quotes worth ' + fmtSAR(dem.totals.quoteAmount) + ' (incl. VAT). Green = records, gold = quotes.'}
          csv={<CsvBtn filename="gti-demand-12-months.csv"
            headers={['Month', 'Records', 'Quotes', 'Accepted quotes', 'Quote value (SAR)']}
            rows={rows.map((r) => [r.month, r.records, r.quotes, r.acceptedQuotes, r.quoteAmount])} />} />
        <div style={{ display: 'flex', alignItems: 'flex-end', gap: 8, height: 150, margin: '10px 0 18px' }}>
          {dem.rows.map((r) => (
            <div key={r.month} style={{ flex: 1, minWidth: 0, display: 'flex', flexDirection: 'column', alignItems: 'center', gap: 6, height: '100%', justifyContent: 'flex-end' }}
              title={r.month + ': ' + r.records + ' records, ' + r.quotes + ' quotes'}>
              <div style={{ display: 'flex', alignItems: 'flex-end', gap: 2, height: 110, width: '100%', justifyContent: 'center' }}>
                <i style={{ display: 'block', width: '42%', background: '#0e8a6d', borderRadius: '4px 4px 0 0', height: Math.max(2, (r.records / max) * 110) }} />
                <i style={{ display: 'block', width: '42%', background: '#c6a15b', borderRadius: '4px 4px 0 0', height: Math.max(2, (r.quotes / max) * 110) }} />
              </div>
              <span style={{ fontSize: 11, color: '#9aa7b4', whiteSpace: 'nowrap' }}>{r.month.slice(2)}</span>
            </div>
          ))}
        </div>
        <Table head={['Month', 'Records', 'Quotes', 'Accepted quotes', 'Quote value']}
          rows={rows.map((r) => [r.month, r.records, r.quotes, r.acceptedQuotes, fmtSAR(r.quoteAmount)])}
          empty="No months match the search." />
      </div>
    );
  }

  if (view === 'inspector') {
    const insp = inspectorReport(records, now);
    const all = search([...insp.byExaminer, ...insp.byCreator]);
    const tableFor = (title, rows, file) => (
      <div className="ceo-panel">
        <PanelHead title={title} csv={<CsvBtn filename={file}
          headers={['Person', 'Total', 'Valid', 'Expired', 'No expiry', 'This month', 'Last record']}
          rows={rows.map((r) => [r.person, r.total, r.valid, r.expired, r.noExpiry, r.thisMonth, r.lastDate])} />} />
        <Table head={['Person', 'Total', 'Valid', 'Expired', 'This month', 'Last record']}
          rows={rows.map((r) => [r.person, r.total, r.valid, r.expired, r.thisMonth, r.lastDate || '—'])}
          empty="Nobody matches the search." />
      </div>
    );
    body = (
      <>
        <p className="ceo-note">
          Work per examiner (named on the certificate) and per creator (who entered the record).
          {' '}<CsvBtn filename="gti-inspectors.csv"
            headers={['Role', 'Person', 'Total', 'Valid', 'Expired', 'No expiry', 'This month', 'Last record']}
            rows={all.map((r) => [r.role, r.person, r.total, r.valid, r.expired, r.noExpiry, r.thisMonth, r.lastDate])}
            label="Export both (CSV)" />
        </p>
        <div className="ceo-grid2">
          {tableFor('By examiner', search(insp.byExaminer), 'gti-by-examiner.csv')}
          {tableFor('By created by', search(insp.byCreator), 'gti-by-creator.csv')}
        </div>
      </>
    );
  }

  if (view === 'drifting' || view === 'winback') {
    const isWin = view === 'winback';
    const rows = search(isWin
      ? winbackReport({ records, invoices, clients }, now)
      : driftingReport({ records, invoices, clients }, now));
    const csvHeaders = ['Company', 'Contact', 'Phone', 'Email', 'City', 'Records', 'Invoices', 'Last record', 'Last invoice', 'Last activity', 'Days since'];
    const csvRows = rows.map((r) => [r.company, r.contactPerson, r.phone, r.email, r.city, r.records,
      r.invoices, r.lastRecordDate, r.lastInvoiceDate, r.lastActivity, r.daysSince == null ? 'Never' : r.daysSince]);
    body = (
      <div className="ceo-panel">
        <PanelHead
          title={isWin ? 'Win-back — drifting clients' : 'Drifting clients'}
          note={'Companies with no record or invoice in 90+ days, longest-quiet first. '
            + (clients.length ? 'Phone numbers come from saved clients.' : 'No saved clients loaded, so companies come from records and invoices and phone numbers are missing — add them on the Clients page.')
            + (isWin ? ' WhatsApp opens a chat with the message filled in; Copy puts the same message on your clipboard.' : '')}
          csv={<CsvBtn filename={isWin ? 'gti-winback.csv' : 'gti-drifting-clients.csv'} headers={csvHeaders} rows={csvRows} />} />
        <Table
          head={isWin
            ? ['Company', 'Contact', 'Phone', 'Last activity', 'Days since', 'Records', 'Invoices', 'Win-back']
            : ['Company', 'Contact', 'Phone', 'City', 'Last activity', 'Days since', 'Records', 'Invoices']}
          rows={rows.map((r) => {
            const base = [r.company, r.contactPerson || '—', r.phone || '—'];
            const tail = [r.lastActivity || 'Never', r.daysSince == null ? 'Never' : r.daysSince, r.records, r.invoices];
            if (!isWin) return [...base, r.city || '—', ...tail];
            return [...base, ...tail, (
              <span key="act" style={{ whiteSpace: 'nowrap' }}>
                {r.whatsapp
                  ? <a className="ceo-btn ghost small" href={r.whatsapp} target="_blank" rel="noreferrer">WhatsApp</a>
                  : <span className="ceo-note">No phone</span>}
                {' '}
                <button type="button" className="ceo-btn ghost small" onClick={() => copyMessage(r)}>Copy message</button>
              </span>
            )];
          })}
          empty="No drifting clients match — every company has recent activity." />
      </div>
    );
  }

  if (view === 'targets') {
    const progress = search(targets.map((t) => targetProgress(t, data, now)));
    body = (
      <>
        <div className="ceo-controls" style={{ marginBottom: 16 }}>
          <button type="button" className="ceo-btn" onClick={() => { setTargetForm({ ...EMPTY_TARGET }); setMsg(''); setError(''); }}>
            Add target
          </button>
          <CsvBtn filename="gti-targets.csv"
            headers={['Target', 'Metric', 'Period', 'From', 'To', 'Actual', 'Goal', 'Unit', 'Percent', 'Remaining', 'Note']}
            rows={progress.map((p) => [p.name, p.metricLabel, p.period, p.range.start, p.range.end, p.actual, p.targetAmount, p.unit, p.percent, p.remaining, p.note])} />
        </div>
        {targetForm && (
          <div className="ceo-panel">
            <h2>{targetForm.id ? 'Edit target' : 'Add target'}</h2>
            <form className="ceo-form" onSubmit={saveTarget}>
              <label>Target name *
                <input value={targetForm.name} disabled={busy} placeholder="e.g. January records"
                  onChange={(e) => setTargetForm({ ...targetForm, name: e.target.value })} />
              </label>
              <label>Metric
                <select value={targetForm.metric} disabled={busy}
                  onChange={(e) => setTargetForm({ ...targetForm, metric: e.target.value })}>
                  {TARGET_METRICS.map(([k, label]) => <option key={k} value={k}>{label}</option>)}
                </select>
              </label>
              <label>Period
                <select value={targetForm.period} disabled={busy}
                  onChange={(e) => setTargetForm({ ...targetForm, period: e.target.value })}>
                  {PERIODS.map(([k, label]) => <option key={k} value={k}>{label}</option>)}
                </select>
              </label>
              <label>{targetForm.metric === 'invoices' || targetForm.metric === 'payments' ? 'Target amount (SAR) *' : 'Target count *'}
                <input type="number" min="0" step="any" value={targetForm.targetAmount} disabled={busy}
                  onChange={(e) => setTargetForm({ ...targetForm, targetAmount: e.target.value })} />
              </label>
              {targetForm.period === 'custom' && (
                <>
                  <label>Start date
                    <input type="date" value={targetForm.startDate} disabled={busy}
                      onChange={(e) => setTargetForm({ ...targetForm, startDate: e.target.value })} />
                  </label>
                  <label>End date
                    <input type="date" value={targetForm.endDate} disabled={busy}
                      onChange={(e) => setTargetForm({ ...targetForm, endDate: e.target.value })} />
                  </label>
                </>
              )}
              <label>Note
                <input value={targetForm.note} disabled={busy}
                  onChange={(e) => setTargetForm({ ...targetForm, note: e.target.value })} />
              </label>
              <div className="ceo-btn-row">
                <button type="submit" className="ceo-btn" disabled={busy}>{busy ? 'Saving…' : targetForm.id ? 'Save changes' : 'Add target'}</button>
                <button type="button" className="ceo-btn ghost" disabled={busy} onClick={() => setTargetForm(null)}>Cancel</button>
              </div>
            </form>
          </div>
        )}
        <div className="ceo-panel">
          <PanelHead title="Targets and progress"
            note="Progress is computed live from records, invoices billed (incl. VAT, drafts/cancelled excluded), payments received and quotes in the target period." />
          <Table head={['Target', 'Metric', 'Period', 'Progress', 'Actual / goal', 'Remaining', '']}
            rows={progress.map((p) => {
              const target = targets.find((t) => t.id === p.id) || {};
              const fmt = (n) => (p.unit === 'SAR' ? fmtSAR(n) : n);
              return [
                <span key="n">{p.name}{p.note && <div className="ceo-note">{p.note}</div>}</span>,
                p.metricLabel,
                p.range.label + (p.range.start > '0000' ? ' (' + p.range.start + ' to ' + p.range.end + ')' : ''),
                <span key="bar" style={{ display: 'block', minWidth: 130 }}>
                  <span style={{ display: 'block', height: 10, background: '#232b34', borderRadius: 5, overflow: 'hidden' }}>
                    <i style={{ display: 'block', height: '100%', width: Math.min(100, p.percent) + '%', background: p.reached ? '#0e8a6d' : '#c6a15b' }} />
                  </span>
                  <span className="ceo-note">{p.percent}%{p.reached ? ' — reached' : ''}</span>
                </span>,
                fmt(p.actual) + ' / ' + fmt(p.targetAmount),
                fmt(p.remaining),
                <span key="act" style={{ whiteSpace: 'nowrap' }}>
                  <button type="button" className="ceo-btn ghost small" disabled={busy}
                    onClick={() => setTargetForm({ ...EMPTY_TARGET, ...target, targetAmount: String(target.targetAmount == null ? '' : target.targetAmount) })}>Edit</button>
                  {' '}
                  <button type="button" className="ceo-btn danger small" disabled={busy}
                    onClick={() => remove('targets', 'targets', target, 'Target')}>Delete</button>
                </span>,
              ];
            })}
            empty={targets.length ? 'No targets match the search.' : 'No targets yet. Add the first one above.'} />
        </div>
      </>
    );
  }

  if (view === 'incentives') {
    const calcs = incentiveRules.map((r) => incentiveCalc(r, data, now));
    const allRows = search(calcs.flatMap((c) => c.rows));
    body = (
      <>
        <div className="ceo-panel">
          <PanelHead title="How incentives are calculated"
            note={'Basis “Records”: rate is SAR paid per record above the threshold, counted per person (created by, else examiner). '
              + 'Basis “Payments”: rate is a percent (%) of received payments above the threshold in SAR, counted per payment inspector. '
              + 'Example: records, rate 10, threshold 20, monthly — a person with 25 records this month earns 5 × SAR 10 = SAR 50.'} />
          <div className="ceo-controls">
            <button type="button" className="ceo-btn" onClick={() => { setRuleForm({ ...EMPTY_RULE }); setMsg(''); setError(''); }}>
              Add incentive rule
            </button>
            <CsvBtn filename="gti-incentives.csv"
              headers={['Rule', 'Basis', 'Person', 'Count', 'Amount (SAR)', 'Base', 'Threshold', 'Above threshold', 'Rate', 'Incentive (SAR)']}
              rows={allRows.map((r) => [r.ruleName, r.basis, r.person, r.count, r.amount, r.base, r.threshold, r.above, r.rate, r.incentive])} />
          </div>
        </div>
        {ruleForm && (
          <div className="ceo-panel">
            <h2>{ruleForm.id ? 'Edit incentive rule' : 'Add incentive rule'}</h2>
            <form className="ceo-form" onSubmit={saveRule}>
              <label>Rule name *
                <input value={ruleForm.name} disabled={busy} placeholder="e.g. Monthly record bonus"
                  onChange={(e) => setRuleForm({ ...ruleForm, name: e.target.value })} />
              </label>
              <label>Basis
                <select value={ruleForm.basis} disabled={busy}
                  onChange={(e) => setRuleForm({ ...ruleForm, basis: e.target.value })}>
                  <option value="records">Records — SAR per record above threshold</option>
                  <option value="payments">Payments — % of received above threshold</option>
                </select>
              </label>
              <label>{ruleForm.basis === 'payments' ? 'Rate (% of amount above threshold) *' : 'Rate (SAR per record above threshold) *'}
                <input type="number" min="0" step="any" value={ruleForm.rate} disabled={busy}
                  onChange={(e) => setRuleForm({ ...ruleForm, rate: e.target.value })} />
              </label>
              <label>{ruleForm.basis === 'payments' ? 'Threshold (SAR received before bonus starts)' : 'Threshold (records before bonus starts)'}
                <input type="number" min="0" step="any" value={ruleForm.threshold} disabled={busy}
                  onChange={(e) => setRuleForm({ ...ruleForm, threshold: e.target.value })} />
              </label>
              <label>Period
                <select value={ruleForm.period} disabled={busy}
                  onChange={(e) => setRuleForm({ ...ruleForm, period: e.target.value })}>
                  {PERIODS.filter(([k]) => k !== 'custom').map(([k, label]) => <option key={k} value={k}>{label}</option>)}
                </select>
              </label>
              <label>Note
                <input value={ruleForm.note} disabled={busy}
                  onChange={(e) => setRuleForm({ ...ruleForm, note: e.target.value })} />
              </label>
              <div className="ceo-btn-row">
                <button type="submit" className="ceo-btn" disabled={busy}>{busy ? 'Saving…' : ruleForm.id ? 'Save changes' : 'Add rule'}</button>
                <button type="button" className="ceo-btn ghost" disabled={busy} onClick={() => setRuleForm(null)}>Cancel</button>
              </div>
            </form>
          </div>
        )}
        {calcs.length === 0 && (
          <div className="ceo-panel"><p className="ceo-note">No incentive rules yet. Add the first one above — the calculation per person appears here straight away.</p></div>
        )}
        {calcs.map((calc) => {
          const rule = incentiveRules.find((r) => r.id === calc.ruleId) || {};
          const rows = search(calc.rows);
          return (
            <div className="ceo-panel" key={calc.ruleId || calc.ruleName}>
              <PanelHead
                title={calc.ruleName}
                note={(calc.basis === 'records'
                  ? 'SAR ' + calc.rate + ' per record above ' + calc.threshold + ' records'
                  : calc.rate + '% of received payments above ' + fmtSAR(calc.threshold))
                  + ' — ' + calc.range.label.toLowerCase() + ' (' + calc.range.start + ' to ' + calc.range.end + '). Total incentive: ' + fmtSAR(calc.totalIncentive) + '.'
                  + (rule.note ? ' ' + rule.note : '')}
                csv={<CsvBtn filename={'gti-incentive-' + (calc.ruleName || 'rule').replace(/[^\w-]+/g, '-').toLowerCase() + '.csv'}
                  headers={['Person', 'Count', 'Amount (SAR)', 'Base', 'Threshold', 'Above threshold', 'Rate', 'Incentive (SAR)']}
                  rows={rows.map((r) => [r.person, r.count, r.amount, r.base, r.threshold, r.above, r.rate, r.incentive])} />} />
              <div className="ceo-controls" style={{ marginBottom: 12 }}>
                <button type="button" className="ceo-btn ghost small" disabled={busy}
                  onClick={() => setRuleForm({ ...EMPTY_RULE, ...rule, rate: String(rule.rate == null ? '' : rule.rate), threshold: String(rule.threshold == null ? '0' : rule.threshold) })}>Edit rule</button>
                <button type="button" className="ceo-btn danger small" disabled={busy}
                  onClick={() => remove('incentiveRules', 'incentiveRules', rule, 'Incentive rule')}>Delete rule</button>
              </div>
              <Table head={calc.basis === 'records'
                ? ['Person', 'Records', 'Threshold', 'Above', 'Rate', 'Incentive']
                : ['Person', 'Payments', 'Received', 'Threshold', 'Above', 'Rate', 'Incentive']}
                rows={rows.map((r) => (calc.basis === 'records'
                  ? [r.person, r.count, r.threshold, r.above, fmtSAR(r.rate) + ' / record', fmtSAR(r.incentive)]
                  : [r.person, r.count, fmtSAR(r.amount), fmtSAR(r.threshold), fmtSAR(r.above), r.rate + '%', fmtSAR(r.incentive)]))}
                empty="No records or payments in this period match the search." />
            </div>
          );
        })}
      </>
    );
  }

  if (view === 'needs-fixing') {
    const rows = search(needsFixingReport(records));
    body = (
      <div className="ceo-panel">
        <PanelHead title="Records that need fixing"
          note={rows.length + ' records are missing a certificate number, expiry date, sticker number, company or city. Fix opens the record edit page.'}
          csv={<CsvBtn filename="gti-needs-fixing.csv"
            headers={['Name', 'Trade', 'Type', 'Company', 'City', 'Certificate no.', 'Sticker no.', 'Expiry date', 'Examiner', 'Created by', 'Created', 'Missing']}
            rows={rows.map((r) => [r.name, r.trade, r.type, r.company, r.city, r.certNo, r.stickerNo, r.expiryDate, r.examiner, r.createdBy, r.createdAt, r.missing.join('; ')])} />} />
        <Table head={['Name', 'Trade', 'Company', 'City', 'Missing', '']}
          rows={rows.map((r) => [recLink(r), r.trade || '—', r.company || '—', r.city || '—', r.missing.join(', '), fixLink(r)])}
          empty="Nothing needs fixing — every record has certificate, expiry, sticker, company and city." />
      </div>
    );
  }

  if (view === 'data-quality') {
    const dq = dataQualityReport(records);
    const rows = search(dq.rows);
    body = (
      <>
        <div className="ceo-panel">
          <PanelHead title="Data quality by person"
            note={dq.flaggedCount + ' of ' + dq.total + ' records are flagged. Person is “created by”, or the examiner on older records with no creator. '
              + dq.issues.map((i) => i.label + ': ' + i.count).join(' · ') + '.'}
            csv={<CsvBtn filename="gti-data-quality.csv"
              headers={['Person', 'Records', 'Flagged', ...dq.issues.map((i) => i.label)]}
              rows={rows.map((r) => [r.person, r.total, r.flagged, ...dq.issues.map((i) => r[i.key])])} />} />
          <Table head={['Person', 'Records', 'Flagged', ...dq.issues.map((i) => i.label)]}
            rows={rows.map((r) => [r.person, r.total, r.flagged, ...dq.issues.map((i) => r[i.key])])}
            empty="Nobody matches the search." />
          <p className="ceo-note" style={{ marginTop: 12 }}>
            <Link href="/dashboard/ceo/reports?view=needs-fixing">See the records to fix →</Link>
            {' · '}<Link href="/dashboard/ceo/tools">Tools data-quality checks →</Link>
          </p>
        </div>
      </>
    );
  }

  return (
    <div className="ceo-page">
      <h1>Reports</h1>
      <p className="ceo-note">
        Real CEO data only — {records.length} records, {invoices.length} invoices, {payments.length} payments,
        {' '}{quotes.length} quotes, {orders.length} orders. Pick a report, search it, export it as CSV.
      </p>
      {warnings.length > 0 && (
        <p className="ceo-form-error">Some data could not load, so those figures may be empty: {warnings.join(' · ')}</p>
      )}

      <div className="ceo-controls" style={{ marginBottom: 16 }}>
        {REPORT_VIEWS.map(([key, label]) => (
          <button key={key} type="button" onClick={() => switchView(key)}
            style={view === key ? { background: '#0e8a6d', color: '#fff' } : undefined}>
            {label}
          </button>
        ))}
      </div>

      <div className="ceo-panel" id="search">
        <h2>Search this report</h2>
        <input
          type="search"
          value={q}
          onChange={(e) => setQ(e.target.value)}
          placeholder="e.g. Riyadh, a company, Crane Operator, 2027-01…"
          aria-label="Search this report"
          style={{ width: '100%' }}
        />
      </div>

      {msg && <p className="ceo-form-ok">{msg}</p>}
      {error && <p className="ceo-form-error">{error}</p>}

      {body}

      <p className="ceo-note"><Link href="/dashboard/ceo">← Back to CEO Dashboard</Link></p>
    </div>
  );
}
