'use client';
import { useEffect, useState } from 'react';
import Link from 'next/link';
import { loadRecords, fmtDate, isExpired, hasCertificate, isEquipment, loadNextSticker } from '../../lib/dashboard/store';
import { loadBilling } from '../../lib/dashboard/billing';
import { loadCeoData } from '../../lib/dashboard/ceo-data';
import { CERTIFICATE_TYPES } from '../../lib/dashboard/certificate-types';
import { loadTodos } from '../../lib/dashboard/todos';
import { getSession } from '../../lib/dashboard/session';
import { hasPermission } from '../../lib/dashboard/permissions';

const DAY = 24 * 60 * 60 * 1000;

const ICON_CARD = (<svg viewBox="0 0 24 24" fill="currentColor" aria-hidden="true"><path d="M3 5h18a1 1 0 0 1 1 1v13a1 1 0 0 1-1 1H3a1 1 0 0 1-1-1V6a1 1 0 0 1 1-1Zm1 2v3h16V7H4Zm0 5v5h9v-5H4Z"/></svg>);
const ICON_PERSON = (<svg viewBox="0 0 24 24" fill="currentColor" aria-hidden="true"><path d="M12 11a4 4 0 1 0-4-4 4 4 0 0 0 4 4Zm0 2c-4 0-7 2-7 4.5V20h14v-2.5C19 15 16 13 12 13Z"/></svg>);
const ICON_PEOPLE = (<svg viewBox="0 0 24 24" fill="currentColor" aria-hidden="true"><path d="M8 11a3 3 0 1 0-3-3 3 3 0 0 0 3 3Zm8 0a3 3 0 1 0-3-3 3 3 0 0 0 3 3ZM1 19v-1.5C1 15 4 13.5 8 13.5c1.2 0 2.3.2 3.2.7A6.4 6.4 0 0 0 9 19H1Zm14-5.5c4 0 7 1.5 7 3.5V19h-8a6.4 6.4 0 0 1-2.2-4.8c.9-.5 2-.7 3.2-.7Z"/></svg>);
const ICON_DOC = (<svg viewBox="0 0 24 24" fill="currentColor" aria-hidden="true"><path d="M6 2h9l5 5v13a2 2 0 0 1-2 2H6a2 2 0 0 1-2-2V4a2 2 0 0 1 2-2Zm8 1.5V8h4.5L14 3.5ZM8 12h8v2H8v-2Zm0 4h8v2H8v-2Z"/></svg>);
const ICON_ID = (<svg viewBox="0 0 24 24" fill="currentColor" aria-hidden="true"><path d="M3 5h18a1 1 0 0 1 1 1v12a1 1 0 0 1-1 1H3a1 1 0 0 1-1-1V6a1 1 0 0 1 1-1Zm2 4a2 2 0 1 0 0-4 2 2 0 0 0 0 4Zm0 2c-1.7 0-3 1-3 2.5V15h6v-1.5C8 12 6.7 11 5 11Zm7-3h6v2h-6V8Zm0 4h6v2h-6v-2Z"/></svg>);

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

export default function Dashboard() {
  const [records, setRecords] = useState(null);
  const [todos, setTodos] = useState([]);
  const [loadError, setLoadError] = useState(false);
  const [period, setPeriod] = useState('month');
  const [business, setBusiness] = useState(null);
  const [session, setSession] = useState(null);
  const [denied, setDenied] = useState(false);

  useEffect(() => {
    try { setDenied(new URLSearchParams(window.location.search).get('denied') === '1'); } catch {}
    getSession().then(setSession).catch(() => {});
    loadRecords({ lite: true })
      .then((recs) => setRecords(recs || []))
      .catch(() => { setRecords([]); setLoadError(true); });
    loadTodos().then((tds) => setTodos(tds || [])).catch(() => []);
    // Business counts for the tiles (CEO portal data only). Any source
    // the signed-in role cannot read shows as —, never a fake zero.
    getSession().then((s) => {
      const maybe = (key, fn) => (hasPermission(s, key) ? fn().catch(() => null) : Promise.resolve(null));
      return Promise.all([
        maybe('quotes.view', () => loadBilling('quotes').then((x) => x.length)),
        maybe('invoices.view', () => loadBilling('invoices').then((x) => x.length)),
        maybe('payments.view', () => loadBilling('payments').then((x) => x.length)),
        maybe('orders.view', () => loadBilling('orders').then((x) => x.length)),
        maybe('clients.view', () => loadCeoData('clients').then((x) => x.length)),
        maybe('certificates.stickers', () => loadNextSticker().then((x) => (x ? x.available : null))),
      ]);
    }).then(([quotes, invoices, payments, orders, clients, stickers]) =>
      setBusiness({ quotes, invoices, payments, orders, clients, stickers })).catch(() => {});
  }, []);

  if (records === null) {
    return (
      <div>
        <h1>Dashboard</h1>
        <p className="lead">CEO portal — only certificates generated in this portal.</p>
        <p>Loading your dashboard…</p>
      </div>
    );
  }

  const total = records.length;
  const expired = records.filter(isExpired);
  const expiringSoon = records.filter((r) => !isExpired(r) && daysToExpiry(r) !== null && daysToExpiry(r) <= 30);
  const valid = total - expired.length;
  const validPct = total ? Math.round((valid / total) * 100) : 0;

  const equipment = records.filter(isEquipment).length;
  const operatorWelder = total - equipment;
  const biz = (v) => (business && v != null ? v : '—');



  // One-click result: Today / This week / This month, Asia/Karachi.
  // Cards = records saved. Certificates = records with a certificate file.
  const karachiDate = (iso) => {
    if (!iso) return '';
    try { return new Date(iso).toLocaleDateString('en-CA', { timeZone: 'Asia/Karachi' }); }
    catch { return (iso || '').slice(0, 10); }
  };
  const todayStr = karachiDate(new Date().toISOString());
  const todayDate = new Date(todayStr + 'T00:00:00Z');
  const dow = todayDate.getUTCDay(); // 0 Sun … 6 Sat
  const weekStart = new Date(todayDate.getTime() - (((dow + 6) % 7) * DAY));
  const weekStartStr = weekStart.toISOString().slice(0, 10);
  const weekEnd = new Date(weekStart.getTime() + 6 * DAY);
  const weekEndStr = weekEnd.toISOString().slice(0, 10);
  const monthStr = todayStr.slice(0, 7);
  const byPerson = {};
  records.forEach((r) => {
    const who = (r.createdBy || '').trim() || 'Not named';
    const created = karachiDate(r.createdAt);
    const cert = hasCertificate(r);
    if (!byPerson[who]) byPerson[who] = { name: who, today: { cards: 0, certs: 0 }, week: { cards: 0, certs: 0 }, month: { cards: 0, certs: 0 } };
    const p = byPerson[who];
    if (created === todayStr) { p.today.cards += 1; if (cert) p.today.certs += 1; }
    if (created >= weekStartStr && created <= weekEndStr) { p.week.cards += 1; if (cert) p.week.certs += 1; }
    if (created.slice(0, 7) === monthStr) { p.month.cards += 1; if (cert) p.month.certs += 1; }
  });
  const periodRows = Object.values(byPerson)
    .map((pp) => ({ name: pp.name, cards: pp[period].cards, certs: pp[period].certs }))
    .sort((a, b) => (b.cards - a.cards) || a.name.localeCompare(b.name));
  const periodTotals = periodRows.reduce((t, r) => ({ cards: t.cards + r.cards, certs: t.certs + r.certs }), { cards: 0, certs: 0 });
  const periodLabel = period === 'today'
    ? new Date(todayStr + 'T00:00:00Z').toLocaleDateString('en-GB', { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric', timeZone: 'UTC' })
    : period === 'week'
      ? 'Monday ' + fmtDate(weekStartStr) + ' \u2013 Sunday ' + fmtDate(weekEndStr)
      : new Date(todayStr + 'T00:00:00Z').toLocaleDateString('en-GB', { month: 'long', year: 'numeric', timeZone: 'UTC' });

  const soonest = [...expiringSoon].sort((a, b) => (a.expiryDate || '').localeCompare(b.expiryDate || '')).slice(0, 5);
  const recent = [...records].sort((a, b) => (b.createdAt || '').localeCompare(a.createdAt || '')).slice(0, 5);
  const openTodos = todos.filter((t) => !t.done).length;

  // Semicircle gauge: arc length for r=70 is pi*70 ≈ 219.9
  const arcLen = Math.PI * 70;
  const gaugeFill = (validPct / 100) * arcLen;

  return (
    <div className="dash-home">
      <div className="tiles-topbar">
        <div>
          <h1>Dashboard</h1>
          <p>CEO portal — only certificates generated in this portal. Main-dashboard cards are not shown here.</p>
          <p className="tiles-role">Generate certificates, quotes, invoices and jobs — and see your result below.</p>
        </div>
        <div className="crumb">Home &gt; Dashboard</div>
      </div>
      {denied && <p className="login-error" style={{ marginBottom: 16 }}>That page is not allowed for your account. Ask the CEO to give permission.</p>}
      <div className="tiles-row">
        <Link className="tile tile-cyan" href="/dashboard/ceo/certificates">
          <span className="tile-body"><b>{total}</b><span className="tile-label">Certificates generated in CEO portal</span><span className="tile-icon">{ICON_CARD}</span></span>
          <span className="tile-more">More info ›</span>
        </Link>
        <Link className="tile tile-green" href="/dashboard/ceo/generate">
          <span className="tile-body"><b>{equipment}</b><span className="tile-label">Equipment certificates</span><span className="tile-icon">{ICON_PERSON}</span></span>
          <span className="tile-more">Generate ›</span>
        </Link>
        <Link className="tile tile-orange" href="/dashboard/cards">
          <span className="tile-body"><b>{operatorWelder}</b><span className="tile-label">Operator / welder (CEO portal)</span><span className="tile-icon">{ICON_PEOPLE}</span></span>
          <span className="tile-more">More info ›</span>
        </Link>
        <Link className="tile tile-red" href="/dashboard/expired">
          <span className="tile-body"><b>{expiringSoon.length}</b><span className="tile-label">Expiring in 30 days</span><span className="tile-icon">{ICON_DOC}</span></span>
          <span className="tile-more">More info ›</span>
        </Link>
      </div>
      <div className="tiles-cities">
        {hasPermission(session, 'quotes.view') && (
<Link className="tile tile-blue" href="/dashboard/ceo/quotes">
          <span className="tile-body"><b>{biz(business && business.quotes)}</b><span className="tile-label">Quotes</span><span className="tile-icon">{ICON_ID}</span></span>
          <span className="tile-more">Open Quotes ›</span>
        </Link>
)}
        {hasPermission(session, 'invoices.view') && (
<Link className="tile tile-red" href="/dashboard/ceo/invoices">
          <span className="tile-body"><b>{biz(business && business.invoices)}</b><span className="tile-label">Invoices</span><span className="tile-icon">{ICON_ID}</span></span>
          <span className="tile-more">Open Invoices ›</span>
        </Link>
)}
        {hasPermission(session, 'payments.view') && (
<Link className="tile tile-pink" href="/dashboard/ceo/payments">
          <span className="tile-body"><b>{biz(business && business.payments)}</b><span className="tile-label">Payments</span><span className="tile-icon">{ICON_ID}</span></span>
          <span className="tile-more">Open Payments ›</span>
        </Link>
)}
        {hasPermission(session, 'orders.view') && (
<Link className="tile tile-cyan" href="/dashboard/ceo/orders">
          <span className="tile-body"><b>{biz(business && business.orders)}</b><span className="tile-label">Orders &amp; Jobs</span><span className="tile-icon">{ICON_ID}</span></span>
          <span className="tile-more">Open Orders ›</span>
        </Link>
)}
        {hasPermission(session, 'clients.view') && (
<Link className="tile tile-orangered" href="/dashboard/ceo/clients">
          <span className="tile-body"><b>{biz(business && business.clients)}</b><span className="tile-label">Clients</span><span className="tile-icon">{ICON_ID}</span></span>
          <span className="tile-more">Open Clients ›</span>
        </Link>
)}
        {hasPermission(session, 'certificates.stickers') && (
<Link className="tile tile-grey" href="/dashboard/ceo/stickers">
          <span className="tile-body"><b>{biz(business && business.stickers)}</b><span className="tile-label">Stickers available</span><span className="tile-icon">{ICON_ID}</span></span>
          <span className="tile-more">Sticker stock ›</span>
        </Link>
)}
        {hasPermission(session, 'certificates.checklists') && (
<Link className="tile tile-green" href="/dashboard/checklists">
          <span className="tile-body"><b>{CERTIFICATE_TYPES.length}</b><span className="tile-label">Checklists</span><span className="tile-icon">{ICON_ID}</span></span>
          <span className="tile-more">Open Checklists ›</span>
        </Link>
)}
      </div>
      <div className="btn-row dash-actions">
        {hasPermission(session, 'certificates.generate') && <Link className="btn" href="/dashboard/new">+ New Entry</Link>}
        <Link className="btn ghost" href="/dashboard/cards">View Cards</Link>
        <Link className="btn ghost" href="/dashboard/certificates">View Certificates</Link>
        {hasPermission(session, 'team.view') && (<Link className="btn ghost todo-btn" href="/dashboard/todos"><span className="nav-todo-check">✓</span> Todo List {openTodos > 0 && <span className="todo-badge">{openTodos} open</span>}</Link>)}
      </div>
      {loadError && <p className="login-error" style={{ marginBottom: 16 }}>Could not reach the saved data — showing an empty dashboard. Check your connection and refresh.</p>}

      <div className="panel dash-top">
          <h2>Certificates Valid</h2>
          <div className="gauge-wrap">
            <svg className="gauge" viewBox="0 0 180 100" width="180" height="100" aria-label={validPct + '% of certificates valid'}>
              <path d="M 20 95 A 70 70 0 0 1 160 95" fill="none" stroke="#232f3b" strokeWidth="16" strokeLinecap="round" />
              <path d="M 20 95 A 70 70 0 0 1 160 95" fill="none" stroke="#c6a15b" strokeWidth="16" strokeLinecap="round" strokeDasharray={gaugeFill + ' ' + arcLen} />
            </svg>
            <div className="gauge-centre"><b>{validPct}%</b><span>valid</span></div>
          </div>
          <div className="gauge-legend">
            <div><b>{valid}</b><span>Valid</span></div>
            <div><b>{expiringSoon.length}</b><span>Expiring in 30 days</span></div>
            <div><b>{expired.length}</b><span>Expired</span></div>
          </div>
        </div>

      <div className="panel dash-recent">
        <h2>Your result — CEO portal certificates</h2>
        <p className="panel-note">How many cards and certificates each person created. Cards = records saved. Certificates = records with a certificate file uploaded. Names come from “Created by” on new entries — records saved before this change show as “Not named”.</p>
        <div className="period-tabs" role="tablist" aria-label="Period">
          <button type="button" role="tab" aria-selected={period === 'today'} className={period === 'today' ? 'active' : ''} onClick={() => setPeriod('today')}>Today</button>
          <button type="button" role="tab" aria-selected={period === 'week'} className={period === 'week' ? 'active' : ''} onClick={() => setPeriod('week')}>This week</button>
          <button type="button" role="tab" aria-selected={period === 'month'} className={period === 'month' ? 'active' : ''} onClick={() => setPeriod('month')}>This month</button>
        </div>
        <p className="panel-note"><strong>{periodLabel}</strong></p>
        <div className="tiles-row period-tiles">
          <div className="tile tile-cyan">
            <span className="tile-body"><b>{periodTotals.cards}</b><span className="tile-label">Certificates created &mdash; {period === 'today' ? 'today' : period === 'week' ? 'this week' : 'this month'}</span><span className="tile-icon">{ICON_CARD}</span></span>
          </div>
          <div className="tile tile-red">
            <span className="tile-body"><b>{periodTotals.certs}</b><span className="tile-label">Certificates created &mdash; {period === 'today' ? 'today' : period === 'week' ? 'this week' : 'this month'}</span><span className="tile-icon">{ICON_DOC}</span></span>
          </div>
        </div>
        {periodRows.length === 0 && <p>No records yet.</p>}
        {periodRows.length > 0 && (
          <table className="list result-table">
            <thead>
              <tr><th>Employee</th><th>Certificates created</th><th>Certificates created</th></tr>
            </thead>
            <tbody>
              {periodRows.map((pp) => (
                <tr key={pp.name}>
                  <td>{pp.name}</td>
                  <td>{pp.cards}</td>
                  <td>{pp.certs}</td>
                </tr>
              ))}
              <tr className="total-row">
                <td><strong>Total</strong></td>
                <td><strong>{periodTotals.cards}</strong></td>
                <td><strong>{periodTotals.certs}</strong></td>
              </tr>
            </tbody>
          </table>
        )}
      </div>
      <div className="grid2">
        <div className="panel">
          <h2>Expiring in next 30 days</h2>
          <p className="panel-note"><strong>{expiringSoon.length}</strong> of {total} card{total === 1 ? '' : 's'} expire soon.</p>
          <div className="expiry-bar">
            <span className="expiry-bar-fill" style={{ width: total ? (expiringSoon.length / total) * 100 + '%' : '0%' }} />
          </div>
          <p className="panel-note">Expiring soon vs {valid} still valid.</p>
          {soonest.length === 0 && <p>Nothing expires in the next 30 days.</p>}
          {soonest.map((r) => (
            <div className="row" key={r.id}>
              <span><Link href={'/dashboard/records/' + r.id}>{r.name}</Link> — {r.trade}</span>
              <span>{fmtDate(r.expiryDate)} ({daysToExpiry(r)} days)</span>
            </div>
          ))}
          <p className="panel-note"><Link href="/dashboard/expired">See all expired inspections →</Link></p>
        </div>
        {hasPermission(session, 'team.view') && (
        <div className="panel">
          <h2>Todo List</h2>
          <p className="panel-note">
            {openTodos === 0
              ? 'No open todos — everything is done.'
              : `${openTodos} open todo${openTodos === 1 ? '' : 's'} waiting.`}
          </p>
          {todos.filter((t) => !t.done).slice(0, 4).map((t) => (
            <div className="row" key={t.id}>
              <span>{t.title}</span>
              <span>{t.dueDate ? fmtDate(t.dueDate) : 'No due date'}</span>
            </div>
          ))}
          <p className="panel-note"><Link href="/dashboard/todos">Open Todo List →</Link></p>
        </div>
        )}
      </div>

      <div className="panel dash-recent">
        <h2>Recent activity</h2>
        {recent.length === 0 && <p>No records yet. <Link href="/dashboard/new">Add your first entry →</Link></p>}
        {recent.length > 0 && (
          <table className="list">
            <thead>
              <tr><th>Name</th><th>Trade</th><th>City</th><th>Issue date</th><th>Status</th></tr>
            </thead>
            <tbody>
              {recent.map((r) => {
                const s = statusOf(r);
                return (
                  <tr key={r.id}>
                    <td><Link href={'/dashboard/records/' + r.id}>{r.name}</Link></td>
                    <td>{r.trade}</td>
                    <td>{r.city}</td>
                    <td>{fmtDate(r.issueDate)}</td>
                    <td><span className={'pill ' + (s === 'Valid' ? 'pill-valid' : s === 'Expired' ? 'pill-expired' : 'pill-expiring')}>{s}</span></td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        )}
      </div>
    </div>
  );
}
