'use client';
import { useEffect, useState } from 'react';
import Link from 'next/link';
import { loadRecords, isExpired, hasCertificate, fmtDate } from '../../../lib/dashboard/store';
import { loadTodos } from '../../../lib/dashboard/todos';
import { loadBilling, billingTotals, fmtSAR, grandTotal } from '../../../lib/dashboard/billing';
import { loadCeoData } from '../../../lib/dashboard/ceo-data';
import { getSession } from '../../../lib/dashboard/session';
import { NumberRoll, TabPill, SkeletonCards, useDelayed } from '../../../components/dashboard/motion';

const DAY = 24 * 60 * 60 * 1000;

function daysToExpiry(rec) {
  if (!rec.expiryDate) return null;
  return Math.ceil((new Date(rec.expiryDate).getTime() - Date.now()) / DAY);
}

function statusOf(rec) {
  if (isExpired(rec)) return 'Expired';
  const d = daysToExpiry(rec);
  if (d !== null && d <= 30) return 'Expiring soon';
  return 'Valid';
}

function greeting() {
  const h = new Date().getHours();
  if (h < 12) return 'Good morning';
  if (h < 17) return 'Good afternoon';
  return 'Good evening';
}

function dayStartMs(d) {
  const x = new Date(d);
  x.setHours(0, 0, 0, 0);
  return x.getTime();
}

const iso = (d) => d.toLocaleDateString('en-CA');

// Date-range bounds as inclusive YYYY-MM-DD strings (null = open end).
function rangeBounds(range, customFrom, customTo) {
  const now = new Date();
  const y = now.getFullYear(); const m = now.getMonth();
  switch (range) {
    case 'today': return { from: iso(now), to: iso(now), label: 'Today' };
    case 'week': {
      const monday = new Date(now); monday.setDate(now.getDate() - ((now.getDay() + 6) % 7));
      const sunday = new Date(monday); sunday.setDate(monday.getDate() + 6);
      return { from: iso(monday), to: iso(sunday), label: 'This week' };
    }
    case 'month': return { from: iso(new Date(y, m, 1)), to: iso(new Date(y, m + 1, 0)), label: 'This month' };
    case 'last-month': return { from: iso(new Date(y, m - 1, 1)), to: iso(new Date(y, m, 0)), label: 'Last month' };
    case 'year': return { from: y + '-01-01', to: y + '-12-31', label: 'This year' };
    case 'custom': return { from: customFrom || null, to: customTo || null, label: 'Custom range' };
    default: return { from: null, to: null, label: 'All time' };
  }
}
const inRange = (dateStr, bounds) => {
  const d = String(dateStr || '').slice(0, 10);
  if (!d) return !bounds.from && !bounds.to;
  return (!bounds.from || d >= bounds.from) && (!bounds.to || d <= bounds.to);
};

// "Choose what shows" panels, saved in this browser.
const PANELS = [
  ['attention', 'Needs attention'], ['kpis', 'Money KPIs'], ['stats', 'Record stats'],
  ['whoOwes', 'Who owes us'], ['chart', 'Revenue / records chart'], ['recent', 'Recent records'],
  ['stickers', 'Sticker numbers'], ['byEmployee', 'By employee'], ['team', 'Team & accounts'],
];
const PANELS_KEY = 'gti-dashboard-panels';
const normName = (v) => String(v || '').trim().toLowerCase().replace(/\s+/g, ' ');

export default function CeoDashboard() {
  const [records, setRecords] = useState(null);
  const [todos, setTodos] = useState([]);
  const [range, setRange] = useState('month');
  const [customFrom, setCustomFrom] = useState('');
  const [customTo, setCustomTo] = useState('');
  const [chartMode, setChartMode] = useState('daily');
  const [chartKind, setChartKind] = useState('revenue');
  const [payments, setPayments] = useState([]);
  const [clients, setClients] = useState([]);
  const [showPanelPicker, setShowPanelPicker] = useState(false);
  const [visible, setVisible] = useState(() => Object.fromEntries(PANELS.map(([k]) => [k, true])));
  const [copiedId, setCopiedId] = useState('');
  const [team, setTeam] = useState(null);
  const [ask, setAsk] = useState('');
  const [loadError, setLoadError] = useState(false);
  const [money, setMoney] = useState(null);
  const [invoices, setInvoices] = useState([]);
  const [showMoney, setShowMoney] = useState(false);
  const [isCeo, setIsCeo] = useState(false);
  const showSkeleton = useDelayed(records === null, 200);
  useEffect(() => { getSession().then((s) => setIsCeo(!!s && s.role === 'ceo')).catch(() => {}); }, []);

  function refresh() {
    loadRecords({ lite: true })
      .then((recs) => setRecords(recs || []))
      .catch(() => { setRecords([]); setLoadError(true); });
    loadTodos().then((tds) => setTodos(tds || [])).catch(() => []);
  }

  useEffect(refresh, []);
  useEffect(() => {
    Promise.all([loadBilling('invoices'), loadBilling('payments')])
      .then(([inv, pay]) => {
        setMoney(billingTotals(inv, pay));
        setInvoices(inv || []); setPayments(pay || []);
      })
      .catch(() => setMoney(null));
    loadCeoData('clients').then((c) => setClients(c || [])).catch(() => setClients([]));
  }, []);
  useEffect(() => {
    fetch('/dashboard/api/employees', { credentials: 'same-origin' })
      .then((r) => r.json().then((j) => ({ ok: r.ok, ...j })).catch(() => ({ ok: false })))
      .then((j) => setTeam(j))
      .catch(() => setTeam({ ok: false }));
  }, []);
  useEffect(() => {
    try {
      const saved = JSON.parse(window.localStorage.getItem(PANELS_KEY) || 'null');
      if (saved && typeof saved === 'object') {
        // eslint-disable-next-line react-hooks/set-state-in-effect -- one-time restore of saved panel choices
        setVisible((v) => ({ ...v, ...Object.fromEntries(
          PANELS.map(([k]) => [k, saved[k] !== false])) }));
      }
    } catch { /* keep defaults */ }
  }, []);
  function togglePanel(key) {
    setVisible((v) => {
      const next = { ...v, [key]: !v[key] };
      try { window.localStorage.setItem(PANELS_KEY, JSON.stringify(next)); } catch { /* ignore */ }
      return next;
    });
  }

  if (records === null) {
    // Skeleton only if data takes >200ms; shapes match the real
    // attention + KPI cards so nothing moves when content arrives.
    return (
      <div className="ceo-page ceo-home" aria-busy="true">
        <div className="ceo-greet"><div><h1>CEO Dashboard</h1>
        <p className="ceo-note">Gulf Technical Inspection</p></div></div>
        {showSkeleton && <>
          <div className="ceo-panel"><h2>Needs attention today</h2><SkeletonCards count={5} /></div>
          <SkeletonCards count={5} />
        </>}
      </div>
    );
  }

  const total = records.length;
  const expired = records.filter(isExpired);
  const expiringSoon = records.filter((r) => !isExpired(r) && daysToExpiry(r) !== null && daysToExpiry(r) <= 30);
  const valid = total - expired.length;
  const needsFix = records.filter((r) => !r.expiryDate || !r.certNo);
  const openTodos = todos.filter((t) => !t.done);
  const todayStr = new Date().toLocaleDateString('en-CA');
  const todayCards = records.filter((r) => (r.createdAt || '').slice(0, 10) === todayStr).length;
  // Selected date range filters created records, invoices and payments.
  // Expiry/attention/debt stay current-state (they are "now", not a period).
  const bounds = rangeBounds(range, customFrom, customTo);
  const rangeRecords = records.filter((r) => inRange(r.createdAt, bounds));
  const rangeInvoices = invoices.filter((x) => inRange(x.date, bounds));
  const rangePayments = payments.filter((x) => inRange(x.date, bounds));
  const rangeMoney = money ? billingTotals(rangeInvoices, rangePayments) : null;
  const issuedShown = rangeRecords.length;
  const rangeInspectors = [...new Set(rangeRecords.map((r) => (r.examiner || '').trim()).filter(Boolean))];
  const rangeCompanies = [...new Set(rangeRecords.map((r) => (r.company || '').trim()).filter(Boolean))];
  const rangeCerts = rangeRecords.filter(hasCertificate).length;

  // Sticker numbers — counts only, from real records.
  const stickerCounts = {};
  rangeRecords.forEach((r) => {
    const s = (r.stickerNo || '').trim();
    if (s) stickerCounts[s] = (stickerCounts[s] || 0) + 1;
  });
  const withSticker = Object.values(stickerCounts).reduce((a, n) => a + n, 0);
  const missingSticker = rangeRecords.length - withSticker;
  const duplicateStickerRecords = Object.values(stickerCounts)
    .filter((n) => n > 1)
    .reduce((a, n) => a + n, 0);

  // Records overview chart: daily (last 14 days), weekly (last 8 weeks),
  // monthly (last 6 months) or yearly (last 5 years). Every bar is a
  // count of real records created in that bucket — no money anywhere.
  let chartTitle = 'Records overview — last 14 days';
  let chartBuckets = [];
  if (chartMode === 'daily') {
    for (let i = 13; i >= 0; i -= 1) {
      const d = new Date(Date.now() - i * DAY);
      chartBuckets.push({ key: d.toLocaleDateString('en-CA'), label: d.toLocaleDateString('en-GB', { day: '2-digit', month: 'short' }), n: 0 });
    }
    rangeRecords.forEach((r) => {
      const bucket = chartBuckets.find((b) => b.key === (r.createdAt || '').slice(0, 10));
      if (bucket) bucket.n += 1;
    });
  } else if (chartMode === 'weekly') {
    chartTitle = 'Records overview — last 8 weeks';
    for (let i = 7; i >= 0; i -= 1) {
      const end = new Date(Date.now() - i * 7 * DAY);
      const start = new Date(end.getTime() - 6 * DAY);
      chartBuckets.push({
        key: start.toLocaleDateString('en-CA'),
        label: start.toLocaleDateString('en-GB', { day: '2-digit', month: 'short' }),
        from: dayStartMs(start),
        to: dayStartMs(end) + DAY,
        n: 0,
      });
    }
    rangeRecords.forEach((r) => {
      const t = dayStartMs(new Date((r.createdAt || '').slice(0, 10) + 'T00:00:00'));
      const bucket = chartBuckets.find((b) => t >= b.from && t < b.to);
      if (bucket) bucket.n += 1;
    });
  } else if (chartMode === 'monthly') {
    chartTitle = 'Records overview — last 6 months';
    for (let i = 5; i >= 0; i -= 1) {
      const d = new Date();
      d.setDate(1);
      d.setMonth(d.getMonth() - i);
      const key = d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0');
      chartBuckets.push({ key, label: d.toLocaleDateString('en-GB', { month: 'short' }), n: 0 });
    }
    rangeRecords.forEach((r) => {
      const bucket = chartBuckets.find((b) => b.key === (r.createdAt || '').slice(0, 7));
      if (bucket) bucket.n += 1;
    });
  } else {
    chartTitle = 'Records overview — by year';
    const thisYear = new Date().getFullYear();
    for (let y = thisYear - 4; y <= thisYear; y += 1) {
      chartBuckets.push({ key: String(y), label: String(y), n: 0 });
    }
    rangeRecords.forEach((r) => {
      const bucket = chartBuckets.find((b) => b.key === (r.createdAt || '').slice(0, 4));
      if (bucket) bucket.n += 1;
    });
  }
  const maxBucket = Math.max.apply(null, chartBuckets.map((b) => b.n).concat([1]));
  // Revenue per bucket: billed (issued invoices, incl. VAT) and
  // received (Received payments), same buckets and range as records.
  const bucketOf = (dateStr) => {
    const d = String(dateStr || '').slice(0, 10);
    if (!d) return null;
    if (chartMode === 'daily') return chartBuckets.find((b) => b.key === d) || null;
    if (chartMode === 'weekly') {
      const t = dayStartMs(new Date(d + 'T00:00:00'));
      return chartBuckets.find((b) => t >= b.from && t < b.to) || null;
    }
    if (chartMode === 'monthly') return chartBuckets.find((b) => b.key === d.slice(0, 7)) || null;
    return chartBuckets.find((b) => b.key === d.slice(0, 4)) || null;
  };
  chartBuckets.forEach((b) => { b.billed = 0; b.received = 0; });
  rangeInvoices.forEach((x) => {
    if (x.status === 'Draft' || x.status === 'Cancelled') return;
    const b = bucketOf(x.date); if (b) b.billed += grandTotal(x);
  });
  rangePayments.forEach((x) => {
    if (x.status !== 'Received') return;
    const b = bucketOf(x.date); if (b) b.received += Number(x.amount) || 0;
  });
  const maxMoneyBucket = Math.max.apply(null,
    chartBuckets.flatMap((b) => [b.billed, b.received]).concat([1]));
  const chartBilled = chartBuckets.reduce((a, b) => a + b.billed, 0);
  const chartReceived = chartBuckets.reduce((a, b) => a + b.received, 0);

  const recent = [...rangeRecords].sort((a, b) => (b.createdAt || '').localeCompare(a.createdAt || '')).slice(0, 6);

  const byPerson = {};
  records.forEach((r) => {
    const who = (r.createdBy || '').trim() || 'Not named';
    const created = (r.createdAt || '').slice(0, 10);
    const cert = hasCertificate(r);
    if (!byPerson[who]) byPerson[who] = { name: who, todayCards: 0, todayCerts: 0, monthCards: 0, monthCerts: 0 };
    if (created === todayStr) { byPerson[who].todayCards += 1; if (cert) byPerson[who].todayCerts += 1; }
    if (inRange(created, bounds)) { byPerson[who].monthCards += 1; if (cert) byPerson[who].monthCerts += 1; }
  });
  const people = Object.values(byPerson).sort((a, b) => (b.monthCards - a.monthCards) || a.name.localeCompare(b.name));

  const dateLine = new Date().toLocaleDateString('en-GB', { weekday: 'long', day: 'numeric', month: 'short', year: 'numeric' });
  const fmtMoney = (n) => (showMoney ? fmtSAR(n) : '•••••• SAR');
  const debtors = invoices.filter((x) => x.status === 'Sent' || x.status === 'Overdue')
    .sort((a, b) => (a.dueDate || a.date || '').localeCompare(b.dueDate || b.date || '')).slice(0, 6);
  const attention = [
    { n: todayCards, label: 'New CEO certificates today', href: '/dashboard/ceo/orders', tone: 'ok' },
    { n: expired.length, label: 'Expired certificates', href: '/dashboard/expired', tone: 'bad' },
    { n: expiringSoon.length, label: 'Expiring in 30 days', href: '/dashboard/expired', tone: 'warn' },
    { n: needsFix.length, label: 'Records that need fixing', href: '/dashboard/search', tone: 'warn' },
    { n: openTodos.length, label: 'Open todos', href: '/dashboard/todos', tone: 'ok' },
  ];

  // WhatsApp reminder per debtor: match the saved client by id, then
  // by company/contact name. Manual click only — nothing auto-sends.
  function reminderFor(inv) {
    const client = clients.find((c) => inv.clientId && c.id === inv.clientId)
      || clients.find((c) => normName(c.company) === normName(inv.client)
        || normName(c.contactPerson) === normName(inv.client));
    const text = 'Assalamu alaikum ' + (inv.client || '') + ', this is Gulf Technical Inspection. '
      + 'A friendly reminder: invoice ' + (inv.reference || inv.title || inv.id)
      + ' of ' + fmtSAR(grandTotal(inv))
      + (inv.dueDate ? ' was due on ' + fmtDate(inv.dueDate) : '') + ' is still unpaid. '
      + 'Please arrange payment, or reply here if you need anything from us. Thank you.';
    const digits = String((client && client.phone) || '').replace(/[^0-9]/g, '');
    return { text, phone: digits.length >= 7 ? digits : '' };
  }
  async function copyReminder(inv) {
    try {
      await navigator.clipboard.writeText(reminderFor(inv).text);
      setCopiedId(inv.id);
    } catch { setCopiedId(''); }
  }
  function exportRangeCsv() {
    const esc = (v) => {
      const t = String(v ?? '');
      return /[",\n]/.test(t) ? '"' + t.replace(/"/g, '""') + '"' : t;
    };
    const rows = [['Name', 'Trade', 'Company', 'City', 'Certificate no.', 'Created', 'Expiry', 'Status'],
      ...rangeRecords.map((r) => [r.name, r.trade, r.company, r.city, r.certNo,
        (r.createdAt || '').slice(0, 10), r.expiryDate, statusOf(r)])];
    const url = URL.createObjectURL(new Blob(
      [rows.map((row) => row.map(esc).join(',')).join('\r\n')], { type: 'text/csv;charset=utf-8' }));
    const a = document.createElement('a');
    a.href = url; a.download = 'gti-records-' + range + '.csv'; a.click();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
  }

  return (
    <div className="ceo-page ceo-home">
      <div className="ceo-greet">
        <div>
          <h1>{greeting()}, Mehtab</h1>
          <p className="ceo-note">{dateLine} · Gulf Technical Inspection</p>
        </div>
        <div className="ceo-controls">
          <select value={range} onChange={(e) => setRange(e.target.value)} aria-label="Date range">
            <option value="today">Today</option>
            <option value="week">This week</option>
            <option value="month">This month</option>
            <option value="last-month">Last month</option>
            <option value="year">This year</option>
            <option value="all">All time</option>
            <option value="custom">Custom</option>
          </select>
          {range === 'custom' && (
            <>
              <input type="date" value={customFrom} aria-label="From date"
                onChange={(e) => setCustomFrom(e.target.value)} />
              <input type="date" value={customTo} aria-label="To date"
                onChange={(e) => setCustomTo(e.target.value)} />
            </>
          )}
          <button type="button" className="ceo-btn ghost"
            onClick={() => setShowPanelPicker(!showPanelPicker)}>Choose what shows</button>
          <button type="button" className="ceo-btn ghost" onClick={exportRangeCsv}>
            Export records CSV</button>
          <button type="button" className="ceo-btn ghost" onClick={() => setShowMoney(!showMoney)}>{showMoney ? 'Hide amounts' : 'Show amounts'}</button>
          <button type="button" className="ceo-btn ghost" onClick={refresh}>Refresh</button>
          <a href="#by-employee">By employee</a>
          <Link href="/dashboard?view=portal">Portal home</Link>
        </div>
      </div>
      {loadError && <p className="ceo-note">Could not reach the saved data — showing an empty dashboard. Check your connection and refresh.</p>}

      <form id="ask" className="ceo-ask" method="get" action="/dashboard/search">
        <input type="search" name="q" value={ask} onChange={(e) => setAsk(e.target.value)} placeholder="Ask or search — e.g. a name, certificate number, company or city" aria-label="Search records" />
        <button type="submit" className="ceo-btn">Ask</button>
      </form>

      {showPanelPicker && (
        <div className="ceo-panel">
          <h2>Choose what shows</h2>
          <p className="ceo-note">Tick the panels to show on this dashboard. Saved in this browser. Date range: {bounds.label}
            {bounds.from ? ' (' + bounds.from + ' to ' + bounds.to + ')' : ''} — money, records, recent and chart follow it.</p>
          <div style={{ display: 'flex', gap: 14, flexWrap: 'wrap' }}>
            {PANELS.map(([key, label]) => (
              <label key={key} style={{ display: 'flex', gap: 6, alignItems: 'center' }}>
                <input type="checkbox" checked={!!visible[key]} onChange={() => togglePanel(key)} />
                {label}
              </label>
            ))}
          </div>
        </div>
      )}

      {visible.attention && (
      <div className="ceo-panel">
        <h2>Needs attention today</h2>
        <div className="ceo-attention five content-in">
          {attention.map((a) => (
            <Link key={a.label} className={'ceo-att ' + a.tone} href={a.href}>
              <b><NumberRoll value={a.n} /></b><span>{a.label}</span>
            </Link>
          ))}
        </div>
        <p className="ceo-note">Money below comes from invoices and payments recorded in this dashboard — empty means a real zero.</p>
      </div>
      )}

      {visible.kpis && (
      <div className="ceo-cards five ceo-kpis content-in">
        <div className="ceo-card hero"><span>Revenue (billed) · {bounds.label}</span><b>{rangeMoney ? fmtMoney(rangeMoney.billed) : '—'}</b><span>issued invoices in range</span></div>
        <div className="ceo-card"><span>Received · {bounds.label}</span><b>{rangeMoney ? fmtMoney(rangeMoney.received) : '—'}</b><span>payments received in range</span></div>
        <div className="ceo-card"><span>Pending · {bounds.label}</span><b>{rangeMoney ? fmtMoney(rangeMoney.pending) : '—'}</b><span>billed in range, not yet paid</span></div>
        <div className="ceo-card"><span>Overdue · {bounds.label}</span><b>{rangeMoney ? fmtMoney(rangeMoney.overdue) : '—'}</b><span>invoices in range past due</span></div>
        <div className="ceo-card"><span>CEO portal certificates</span><b><NumberRoll value={total} /></b><span>generated in this portal</span></div>
      </div>
      )}
      {visible.stats && (
      <div className="ceo-cards ceo-stats content-in">
        <div className="ceo-card hero"><span>CEO portal certificates · {bounds.label}</span><b><NumberRoll value={issuedShown} /></b><span>records created in range</span></div>
        <div className="ceo-card"><span>Inspectors · {bounds.label}</span><b>{rangeInspectors.length}</b><span>on records in range</span></div>
        <div className="ceo-card"><span>Companies · {bounds.label}</span><b>{rangeCompanies.length}</b><span>on records in range</span></div>
        <div className="ceo-card"><span>Certificates uploaded · {bounds.label}</span><b>{rangeCerts}</b><span>records in range with a file</span></div>
        <div className="ceo-card"><span>Valid</span><b><NumberRoll value={valid} /></b><span>not expired</span></div>
        <div className="ceo-card"><span>Expiring in 30 days</span><b>{expiringSoon.length}</b><span>need renewal soon</span></div>
        <div className="ceo-card"><span>Expired</span><b>{expired.length}</b><span>past expiry date</span></div>
      </div>
      )}

      {visible.whoOwes && (
      <div className="ceo-panel" id="who-owes">
        <h2>Who owes us</h2>
        <p className="ceo-note">All unpaid invoices (not date-filtered — this is money owed now). WhatsApp opens a ready reminder when the saved client has a phone number; otherwise copy the reminder text.</p>
        {debtors.length === 0 && <p className="ceo-note">No unpaid invoices recorded. <Link href="/dashboard/ceo/invoices">Open Invoices →</Link></p>}
        {debtors.length > 0 && (
          <table className="ceo-table">
            <thead><tr><th>Client</th><th>Invoice</th><th>Amount</th><th>Due</th><th>Status</th><th>Reminder</th></tr></thead>
            <tbody>
              {debtors.map((x) => {
                const rem = reminderFor(x);
                return (
                  <tr key={x.id}>
                    <td>{x.client || '—'}</td><td>{x.reference || x.title || '—'}</td>
                    <td>{fmtMoney(grandTotal(x))}</td>
                    <td>{x.dueDate ? fmtDate(x.dueDate) : '—'}</td><td>{x.status}</td>
                    <td style={{ whiteSpace: 'nowrap' }}>
                      {rem.phone
                        ? <a className="ceo-btn small" target="_blank" rel="noreferrer"
                            href={'https://wa.me/' + rem.phone + '?text=' + encodeURIComponent(rem.text)}>
                            WhatsApp reminder</a>
                        : <button type="button" className="ceo-btn small ghost" onClick={() => copyReminder(x)}>
                            {copiedId === x.id ? 'Copied ✓' : 'Copy reminder'}</button>}
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        )}
      </div>
      )}

      <div className="ceo-grid2">
        {visible.chart && (
        <div className="ceo-panel">
          <div className="ceo-panel-head">
            <h2>{chartKind === 'revenue' ? chartTitle.replace('Records overview', 'Revenue overview') : chartTitle}</h2>
            <TabPill label="Chart type" value={chartKind} onChange={setChartKind}
              items={[{ value: 'revenue', label: 'Revenue' }, { value: 'records', label: 'Records' }]} />
            <TabPill label="Chart period" value={chartMode} onChange={setChartMode}
              items={[{ value: 'daily', label: 'Daily' }, { value: 'weekly', label: 'Weekly' }, { value: 'monthly', label: 'Monthly' }, { value: 'yearly', label: 'Yearly' }]} />
          </div>
          {chartKind === 'records' ? (
            <>
              <div className="ceo-chart">
                {chartBuckets.map((b) => (
                  <div className="ceo-bar" key={b.key} title={b.label + ': ' + b.n + ' record' + (b.n === 1 ? '' : 's')}>
                    <i style={{ height: Math.max(4, (b.n / maxBucket) * 100) + '%' }} />
                    <span>{b.label}</span>
                  </div>
                ))}
              </div>
              <p className="ceo-note">{rangeRecords.length} records in {bounds.label.toLowerCase()} · {total} CEO portal records in total</p>
            </>
          ) : (
            <>
              <div className="ceo-chart">
                {chartBuckets.map((b) => (
                  <div className="ceo-bar" key={b.key}
                    title={b.label + ': billed ' + fmtSAR(b.billed) + ' · received ' + fmtSAR(b.received)}>
                    <span style={{ display: 'flex', gap: 2, alignItems: 'flex-end', width: '100%', flex: 1 }}>
                      <i style={{ flex: 1, background: '#0e8a6d', borderRadius: '4px 4px 0 0',
                        height: Math.max(3, (b.billed / maxMoneyBucket) * 100) + '%' }} />
                      <i style={{ flex: 1, background: '#d9a441', borderRadius: '4px 4px 0 0',
                        height: Math.max(3, (b.received / maxMoneyBucket) * 100) + '%' }} />
                    </span>
                    <span>{b.label}</span>
                  </div>
                ))}
              </div>
              <p className="ceo-note">
                <span style={{ color: '#0e8a6d' }}>■</span> Billed {showMoney ? fmtSAR(chartBilled) : '•••••• SAR'}
                {'  '}<span style={{ color: '#d9a441' }}>■</span> Received {showMoney ? fmtSAR(chartReceived) : '•••••• SAR'}
                {' '}· {bounds.label} invoices &amp; payments in the chart window
              </p>
            </>
          )}
        </div>
        )}
        {visible.recent && (
        <div className="ceo-panel">
          <h2 id="recent">Recent records · {bounds.label}</h2>
          {recent.length === 0 && <p className="ceo-note">No records in this date range. <Link href="/dashboard/new">Add an entry →</Link></p>}
          {recent.length > 0 && (
            <table className="ceo-table">
              <thead><tr><th>Name</th><th>Trade</th><th>Company</th><th>Status</th><th>Created</th></tr></thead>
              <tbody>
                {recent.map((r) => (
                  <tr key={r.id}>
                    <td><Link href={'/dashboard' + '/records/' + r.id}>{r.name}</Link></td>
                    <td>{r.trade}</td>
                    <td>{r.company || '—'}</td>
                    <td>{statusOf(r)}</td>
                    <td>{r.createdAt ? fmtDate(r.createdAt.slice(0, 10)) : '—'}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          )}
          <p className="ceo-note"><Link href="/dashboard/cards">View all cards →</Link></p>
        </div>
        )}
      </div>

      {visible.stickers && (
      <div className="ceo-panel" id="stickers">
        <h2>Sticker numbers · {bounds.label}</h2>
        <div className="ceo-attention">
          <div className="ceo-att"><b>{withSticker}</b><span>Sticker numbers issued</span></div>
          <div className="ceo-att"><b>{Object.keys(stickerCounts).length}</b><span>Different sticker numbers</span></div>
          <div className="ceo-att"><b>{missingSticker}</b><span>Records missing a sticker number</span></div>
          <div className="ceo-att"><b>{duplicateStickerRecords}</b><span>Records sharing a sticker number</span></div>
        </div>
        <p className="ceo-note"><Link href="/dashboard/ceo/stickers">Open Sticker stock →</Link></p>
      </div>
      )}

      {visible.byEmployee && (
      <div className="ceo-panel" id="by-employee">
        <h2>By employee — today &amp; {bounds.label.toLowerCase()}</h2>
        <p className="ceo-note">Cards and certificates each person created. Names come from “Created by” on new entries — older records show as “Not named”.</p>
        {people.length === 0 && <p className="ceo-note">No records yet.</p>}
        {people.length > 0 && (
          <table className="ceo-table">
            <thead><tr><th>Employee</th><th>Cards today</th><th>Certificates today</th><th>Cards · {bounds.label}</th><th>Certificates · {bounds.label}</th></tr></thead>
            <tbody>
              {people.map((pp) => (
                <tr key={pp.name}><td>{pp.name}</td><td>{pp.todayCards}</td><td>{pp.todayCerts}</td><td>{pp.monthCards}</td><td>{pp.monthCerts}</td></tr>
              ))}
            </tbody>
          </table>
        )}
      </div>
      )}

      {visible.team && isCeo && (
      <div className="ceo-panel" id="team">
        <h2>Team &amp; accounts — CEO only</h2>
        {team === null && <p className="ceo-note">Loading team…</p>}
        {team && team.rulesNeeded && <p className="ceo-note">Employee logins are not set up yet — the Firestore rule for employee accounts is missing. Open Team &amp; accounts to see the exact rule to add.</p>}
        {team && team.ok && Array.isArray(team.employees) && (
          <p className="ceo-note">
            {team.employees.length === 0
              ? 'No employee accounts yet. '
              : team.employees.filter((e) => e.active).length + ' active employee login(s), ' + team.employees.length + ' in total. '}
            Accounts are created by the CEO here — no one can sign themselves up, and each employee sees only their own records.
          </p>
        )}
        {team && !team.ok && !team.rulesNeeded && <p className="ceo-note">Could not load the team list. Open Team &amp; accounts to try again.</p>}
        <p className="ceo-note"><Link href="/dashboard/ceo/team">Open Team &amp; accounts →</Link></p>
      </div>
      )}
    </div>
  );
}
