'use client';
import { useEffect, useState } from 'react';
import Link from 'next/link';
import { loadRecords, isExpired, hasCertificate, fmtDate } from '../../../lib/dashboard/store';
import { loadTodos } from '../../../lib/dashboard/todos';
import { loadBilling, billingTotals, fmtSAR } from '../../../lib/dashboard/billing';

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

export default function CeoDashboard() {
  const [records, setRecords] = useState(null);
  const [todos, setTodos] = useState([]);
  const [period, setPeriod] = useState('month');
  const [chartMode, setChartMode] = useState('daily');
  const [team, setTeam] = useState(null);
  const [ask, setAsk] = useState('');
  const [loadError, setLoadError] = useState(false);
  const [money, setMoney] = useState(null);
  const [invoices, setInvoices] = useState([]);
  const [showMoney, setShowMoney] = useState(false);

  function refresh() {
    loadRecords({ lite: true })
      .then((recs) => setRecords(recs || []))
      .catch(() => { setRecords([]); setLoadError(true); });
    loadTodos().then((tds) => setTodos(tds || [])).catch(() => []);
  }

  useEffect(refresh, []);
  useEffect(() => {
    Promise.all([loadBilling('invoices'), loadBilling('payments')])
      .then(([inv, pay]) => { setMoney(billingTotals(inv, pay)); setInvoices(inv || []); })
      .catch(() => setMoney(null));
  }, []);
  useEffect(() => {
    fetch('/dashboard/api/employees', { credentials: 'same-origin' })
      .then((r) => r.json().then((j) => ({ ok: r.ok, ...j })).catch(() => ({ ok: false })))
      .then((j) => setTeam(j))
      .catch(() => setTeam({ ok: false }));
  }, []);

  if (records === null) {
    return (
      <div className="ceo-page">
        <h1>CEO Dashboard</h1>
        <p className="ceo-note">Loading your dashboard…</p>
      </div>
    );
  }

  const total = records.length;
  const expired = records.filter(isExpired);
  const expiringSoon = records.filter((r) => !isExpired(r) && daysToExpiry(r) !== null && daysToExpiry(r) <= 30);
  const valid = total - expired.length;
  const certs = records.filter(hasCertificate).length;
  const companies = [...new Set(records.map((r) => (r.company || '').trim()).filter(Boolean))];
  const inspectors = [...new Set(records.map((r) => (r.examiner || '').trim()).filter(Boolean))];
  const needsFix = records.filter((r) => !r.expiryDate || !r.certNo);
  const openTodos = todos.filter((t) => !t.done);
  const todayStr = new Date().toLocaleDateString('en-CA');
  const monthStr = todayStr.slice(0, 7);
  const thisMonth = records.filter((r) => (r.createdAt || '').slice(0, 7) === monthStr);
  const todayCards = records.filter((r) => (r.createdAt || '').slice(0, 10) === todayStr).length;
  const issuedShown = period === 'month' ? thisMonth.length : total;

  // Sticker numbers — counts only, from real records.
  const stickerCounts = {};
  records.forEach((r) => {
    const s = (r.stickerNo || '').trim();
    if (s) stickerCounts[s] = (stickerCounts[s] || 0) + 1;
  });
  const withSticker = Object.values(stickerCounts).reduce((a, n) => a + n, 0);
  const missingSticker = total - withSticker;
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
    records.forEach((r) => {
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
    records.forEach((r) => {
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
    records.forEach((r) => {
      const bucket = chartBuckets.find((b) => b.key === (r.createdAt || '').slice(0, 7));
      if (bucket) bucket.n += 1;
    });
  } else {
    chartTitle = 'Records overview — by year';
    const thisYear = new Date().getFullYear();
    for (let y = thisYear - 4; y <= thisYear; y += 1) {
      chartBuckets.push({ key: String(y), label: String(y), n: 0 });
    }
    records.forEach((r) => {
      const bucket = chartBuckets.find((b) => b.key === (r.createdAt || '').slice(0, 4));
      if (bucket) bucket.n += 1;
    });
  }
  const maxBucket = Math.max.apply(null, chartBuckets.map((b) => b.n).concat([1]));

  const recent = [...records].sort((a, b) => (b.createdAt || '').localeCompare(a.createdAt || '')).slice(0, 6);

  const byPerson = {};
  records.forEach((r) => {
    const who = (r.createdBy || '').trim() || 'Not named';
    const created = (r.createdAt || '').slice(0, 10);
    const createdMonth = (r.createdAt || '').slice(0, 7);
    const cert = hasCertificate(r);
    if (!byPerson[who]) byPerson[who] = { name: who, todayCards: 0, todayCerts: 0, monthCards: 0, monthCerts: 0 };
    if (created === todayStr) { byPerson[who].todayCards += 1; if (cert) byPerson[who].todayCerts += 1; }
    if (createdMonth === monthStr) { byPerson[who].monthCards += 1; if (cert) byPerson[who].monthCerts += 1; }
  });
  const people = Object.values(byPerson).sort((a, b) => (b.monthCards - a.monthCards) || a.name.localeCompare(b.name));

  const dateLine = new Date().toLocaleDateString('en-GB', { weekday: 'long', day: 'numeric', month: 'short', year: 'numeric' });
  const fmtMoney = (n) => (showMoney ? fmtSAR(n) : '•••••• SAR');
  const debtors = invoices.filter((x) => x.status === 'Sent' || x.status === 'Overdue')
    .sort((a, b) => (a.dueDate || a.date || '').localeCompare(b.dueDate || b.date || '')).slice(0, 6);
  const attention = [
    { n: todayCards, label: 'New cards today', href: '/dashboard/ceo/orders', tone: 'ok' },
    { n: expired.length, label: 'Expired cards', href: '/dashboard/expired', tone: 'bad' },
    { n: expiringSoon.length, label: 'Expiring in 30 days', href: '/dashboard/expired', tone: 'warn' },
    { n: needsFix.length, label: 'Records that need fixing', href: '/dashboard/search', tone: 'warn' },
    { n: openTodos.length, label: 'Open todos', href: '/dashboard/todos', tone: 'ok' },
  ];

  // Cards by city — same six cities as the sidebar registers.
  const CITIES = [
    { name: 'Jeddah', slug: 'jeddah' },
    { name: 'Riyadh', slug: 'riyadh' },
    { name: 'Neom', slug: 'neom' },
    { name: 'Jizan', slug: 'jizan' },
    { name: 'RedSea', slug: 'redsea' },
    { name: 'Dammam', slug: 'dammam' },
  ];
  const normCity = (c) => (c || '').trim().toLowerCase().replace(/\s+/g, '');
  const cityCount = (name) => records.filter((r) => normCity(r.city) === normCity(name)).length;

  return (
    <div className="ceo-page">
      <div className="ceo-greet">
        <div>
          <h1>{greeting()}, Mehtab</h1>
          <p className="ceo-note">{dateLine} · Gulf Technical Inspection</p>
        </div>
        <div className="ceo-controls">
          <select value={period} onChange={(e) => setPeriod(e.target.value)} aria-label="Period">
            <option value="month">This month</option>
            <option value="all">All time</option>
          </select>
          <button type="button" className="ceo-btn ghost" onClick={() => setShowMoney(!showMoney)}>{showMoney ? 'Hide amounts' : 'Show amounts'}</button>
          <button type="button" className="ceo-btn ghost" onClick={refresh}>Refresh</button>
          <a href="#by-employee">By employee</a>
          <Link href="/dashboard">Employee view</Link>
        </div>
      </div>
      {loadError && <p className="ceo-note">Could not reach the saved data — showing an empty dashboard. Check your connection and refresh.</p>}

      <form id="ask" className="ceo-ask" method="get" action="/dashboard/search">
        <input type="search" name="q" value={ask} onChange={(e) => setAsk(e.target.value)} placeholder="Ask or search — e.g. a name, certificate number, company or city" aria-label="Search records" />
        <button type="submit" className="ceo-btn">Ask</button>
      </form>

      <div className="ceo-panel">
        <h2>Needs attention today</h2>
        <div className="ceo-attention five">
          {attention.map((a) => (
            <Link key={a.label} className={'ceo-att ' + a.tone} href={a.href}>
              <b>{a.n}</b><span>{a.label}</span>
            </Link>
          ))}
        </div>
        <p className="ceo-note">Money below comes from invoices and payments recorded in this dashboard — empty means a real zero.</p>
      </div>

      <div className="ceo-cards">
        <div className="ceo-card hero"><span>Revenue (billed)</span><b>{money ? fmtMoney(money.billed) : '—'}</b><span>issued invoices</span></div>
        <div className="ceo-card"><span>Received</span><b>{money ? fmtMoney(money.received) : '—'}</b><span>payments received</span></div>
        <div className="ceo-card"><span>Pending</span><b>{money ? fmtMoney(money.pending) : '—'}</b><span>billed, not yet paid</span></div>
        <div className="ceo-card"><span>Overdue</span><b>{money ? fmtMoney(money.overdue) : '—'}</b><span>past due date</span></div>
        <div className="ceo-card"><span>Processed</span><b>{total}</b><span>completed records</span></div>
      </div>
      <div className="ceo-cards">
        <div className="ceo-card hero"><span>Cards issued · {period === 'month' ? 'this month' : 'all time'}</span><b>{issuedShown}</b><span>records created</span></div>
        <div className="ceo-card"><span>Inspectors</span><b>{inspectors.length}</b><span>on saved records</span></div>
        <div className="ceo-card"><span>Companies</span><b>{companies.length}</b><span>on saved records</span></div>
        <div className="ceo-card"><span>Certificates uploaded</span><b>{certs}</b><span>records with a file</span></div>
        <div className="ceo-card"><span>Valid</span><b>{valid}</b><span>not expired</span></div>
        <div className="ceo-card"><span>Expiring in 30 days</span><b>{expiringSoon.length}</b><span>need renewal soon</span></div>
        <div className="ceo-card"><span>Expired</span><b>{expired.length}</b><span>past expiry date</span></div>
      </div>

      <div className="ceo-panel">
        <h2>Who owes us</h2>
        {debtors.length === 0 && <p className="ceo-note">No unpaid invoices recorded. <Link href="/dashboard/ceo/invoices">Open Invoices →</Link></p>}
        {debtors.length > 0 && (
          <table className="ceo-table">
            <thead><tr><th>Client</th><th>Invoice</th><th>Amount</th><th>Due</th><th>Status</th></tr></thead>
            <tbody>
              {debtors.map((x) => (
                <tr key={x.id}><td>{x.client || '—'}</td><td>{x.title || '—'}</td><td>{fmtMoney(x.amount)}</td><td>{x.dueDate ? fmtDate(x.dueDate) : '—'}</td><td>{x.status}</td></tr>
              ))}
            </tbody>
          </table>
        )}
      </div>

      <div className="ceo-panel">
        <h2 id="by-city">Cards by city</h2>
        <div className="ceo-attention">
          {CITIES.map((c) => (
            <Link key={c.slug} className="ceo-att" href={'/dashboard/cities/' + c.slug}>
              <b>{cityCount(c.name)}</b><span>{c.name} cards</span>
            </Link>
          ))}
        </div>
      </div>

      <div className="ceo-grid2">
        <div className="ceo-panel">
          <div className="ceo-panel-head">
            <h2>{chartTitle}</h2>
            <div className="ceo-tabs" role="group" aria-label="Chart period">
              <button type="button" className={chartMode === 'daily' ? 'on' : ''} onClick={() => setChartMode('daily')}>Daily</button>
              <button type="button" className={chartMode === 'weekly' ? 'on' : ''} onClick={() => setChartMode('weekly')}>Weekly</button>
              <button type="button" className={chartMode === 'monthly' ? 'on' : ''} onClick={() => setChartMode('monthly')}>Monthly</button>
              <button type="button" className={chartMode === 'yearly' ? 'on' : ''} onClick={() => setChartMode('yearly')}>Yearly</button>
            </div>
          </div>
          <div className="ceo-chart">
            {chartBuckets.map((b) => (
              <div className="ceo-bar" key={b.key} title={b.label + ': ' + b.n + ' record' + (b.n === 1 ? '' : 's')}>
                <i style={{ height: Math.max(4, (b.n / maxBucket) * 100) + '%' }} />
                <span>{b.label}</span>
              </div>
            ))}
          </div>
          <p className="ceo-note">{total} records in total · {inspectors.length} inspectors</p>
        </div>
        <div className="ceo-panel">
          <h2 id="recent">Recent records</h2>
          {recent.length === 0 && <p className="ceo-note">No records yet. <Link href="/dashboard/new">Add the first entry →</Link></p>}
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
      </div>

      <div className="ceo-panel" id="stickers">
        <h2>Sticker numbers</h2>
        <div className="ceo-attention">
          <div className="ceo-att"><b>{withSticker}</b><span>Sticker numbers issued</span></div>
          <div className="ceo-att"><b>{Object.keys(stickerCounts).length}</b><span>Different sticker numbers</span></div>
          <div className="ceo-att"><b>{missingSticker}</b><span>Records missing a sticker number</span></div>
          <div className="ceo-att"><b>{duplicateStickerRecords}</b><span>Records sharing a sticker number</span></div>
        </div>
        <p className="ceo-note"><Link href="/dashboard/ceo/stickers">Open Sticker stock →</Link></p>
      </div>

      <div className="ceo-panel" id="by-employee">
        <h2>By employee — today &amp; this month</h2>
        <p className="ceo-note">Cards and certificates each person created. Names come from “Created by” on new entries — older records show as “Not named”.</p>
        {people.length === 0 && <p className="ceo-note">No records yet.</p>}
        {people.length > 0 && (
          <table className="ceo-table">
            <thead><tr><th>Employee</th><th>Cards today</th><th>Certificates today</th><th>Cards this month</th><th>Certificates this month</th></tr></thead>
            <tbody>
              {people.map((pp) => (
                <tr key={pp.name}><td>{pp.name}</td><td>{pp.todayCards}</td><td>{pp.todayCerts}</td><td>{pp.monthCards}</td><td>{pp.monthCerts}</td></tr>
              ))}
            </tbody>
          </table>
        )}
      </div>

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
    </div>
  );
}
