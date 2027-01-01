'use client';
import Link from 'next/link';
import { useEffect, useMemo, useRef, useState } from 'react';
import { loadBilling } from '../../lib/dashboard/billing';
import { loadExtendedSettings } from '../../lib/dashboard/settings-extended';

const STICKER_LOW_AT = 10;

const READ_KEY = 'gti-notifications-read';

function day(offset = 0) {
  const d = new Date();
  d.setDate(d.getDate() + offset);
  return d.toISOString().slice(0, 10);
}
function stamp(iso) {
  if (!iso) return '';
  return String(iso).slice(0, 16).replace('T', ' ');
}

export default function CeoNotifications() {
  const [open, setOpen] = useState(false);
  const [filter, setFilter] = useState('all');
  const [items, setItems] = useState([]);
  const [read, setRead] = useState([]);
  const [pushState, setPushState] = useState('');
  const ref = useRef(null);

  useEffect(() => {
    try { setRead(JSON.parse(localStorage.getItem(READ_KEY) || '[]')); } catch {}
    if (typeof Notification !== 'undefined') setPushState(Notification.permission);
    (async () => {
      // Notification preferences from Settings; fail soft to all-on
      // (loadExtendedSettings returns defaults when the API fails).
      const prefs = await loadExtendedSettings()
        .then((s) => s.notifications)
        .catch(() => ({ expiry: true, payment: true, job: true, stickerLow: true, summary: true }));
      const [recRes, quotes, invoices, payments, orders, sticker] = await Promise.all([
        fetch('/dashboard/api/records?lite=1', { credentials: 'same-origin' }).then((r) => r.json()).catch(() => ({ records: [] })),
        loadBilling('quotes').catch(() => []),
        loadBilling('invoices').catch(() => []),
        loadBilling('payments').catch(() => []),
        prefs.job ? loadBilling('orders').catch(() => []) : Promise.resolve([]),
        prefs.stickerLow
          ? fetch('/dashboard/api/stickers?next=1', { credentials: 'same-origin' })
            .then((r) => (r.ok ? r.json() : null)).catch(() => null)
          : Promise.resolve(null),
      ]);
      const records = recRes.records || [];
      const today = day(0), yesterday = day(-1);
      const in30 = day(30);
      const issued = (d) => records.filter((r) => (r.issueDate || '').slice(0, 10) === d).length;
      const collected = payments
        .filter((p) => p.status === 'Received' && (p.date || '').slice(0, 10) === yesterday)
        .reduce((a, p) => a + (Number(p.amount) || 0), 0);
      const chase = quotes.filter((q) => q.status === 'Sent' || q.status === 'Draft').length;
      const missingStickers = records.filter((r) => !(r.stickerNo || '').trim()).length;
      const list = prefs.summary ? [{
        id: 'summary-' + today, cat: 'other', kind: 'summary', icon: '☀',
        title: "Good morning — today's summary",
        detail: `Yesterday: ${issued(yesterday)} certificates, ${collected.toFixed(2)} SAR collected · Today: ${issued(today)} certificates, ${chase} quotation${chase === 1 ? '' : 's'} to chase${missingStickers ? `, stickers missing on ${missingStickers}` : ''}`,
        time: today + ' 05:07', href: '/dashboard/ceo',
      }] : [];
      if (prefs.expiry) records.filter((r) => r.expiryDate && r.expiryDate.slice(0, 10) < today).slice(0, 10).forEach((r) => list.push({
        id: 'expired-' + r.id, cat: 'other', kind: 'expiry', icon: '!',
        title: `Certificate expired — ${r.name || r.certNo || 'record'}`,
        detail: `${r.certNo || ''} expired ${r.expiryDate.slice(0, 10)}`,
        time: r.expiryDate.slice(0, 10), href: '/dashboard/expired',
      }));
      if (prefs.expiry) records.filter((r) => r.expiryDate && r.expiryDate.slice(0, 10) >= today && r.expiryDate.slice(0, 10) <= in30).slice(0, 10).forEach((r) => list.push({
        id: 'expiring-' + r.id, cat: 'other', kind: 'expiry', icon: '◷',
        title: `Expiring soon — ${r.name || r.certNo || 'record'}`,
        detail: `${r.certNo || ''} expires ${r.expiryDate.slice(0, 10)}`,
        time: r.expiryDate.slice(0, 10), href: '/dashboard/expired',
      }));
      if (prefs.payment) invoices.filter((i) => i.status === 'Overdue' || (i.status === 'Sent' && i.dueDate && i.dueDate < today)).forEach((i) => list.push({
        id: 'invoice-' + i.id, cat: 'payments', kind: 'payment', icon: '◉',
        title: `Invoice overdue — ${i.client || i.title || 'client'}`,
        detail: `SAR ${(Number(i.amount) || 0).toLocaleString()}${i.dueDate ? ' due ' + i.dueDate : ''}`,
        time: stamp(i.dueDate || i.date || i.createdAt), href: '/dashboard/ceo/invoices',
      }));
      if (prefs.payment) payments.filter((p) => p.status === 'Pending').forEach((p) => list.push({
        id: 'payment-' + p.id, cat: 'payments', kind: 'payment', icon: '◉',
        title: `Payment pending — ${p.client || p.title || 'client'}`,
        detail: `SAR ${(Number(p.amount) || 0).toLocaleString()}`,
        time: stamp(p.date || p.createdAt), href: '/dashboard/ceo/payments',
      }));
      // Jobs: open orders due today/overdue, plus brand-new orders.
      if (prefs.job) {
        orders.filter((o) => (o.status === 'New' || o.status === 'In progress')
          && o.dueDate && o.dueDate <= today).slice(0, 10).forEach((o) => list.push({
          id: 'order-due-' + o.id, cat: 'other', kind: 'job', icon: '⚑',
          title: `Job due — ${o.client || o.title || 'order'}`,
          detail: `${[o.service, o.site, o.city].filter(Boolean).join(' · ') || o.title || 'Order'} · ${o.status}${o.dueDate < today ? ' · overdue since ' + o.dueDate : ' · due today'}`,
          time: o.dueDate, href: '/dashboard/ceo/orders',
        }));
        orders.filter((o) => o.status === 'New' && !(o.dueDate && o.dueDate <= today))
          .slice(0, 5).forEach((o) => list.push({
            id: 'order-new-' + o.id, cat: 'other', kind: 'job', icon: '⚑',
            title: `New job — ${o.client || o.title || 'order'}`,
            detail: `${[o.service, o.site, o.city].filter(Boolean).join(' · ') || o.title || 'Order'}${o.dueDate ? ' · target ' + o.dueDate : ''}`,
            time: stamp(o.createdAt || o.date), href: '/dashboard/ceo/orders',
          }));
      }
      // Sticker stock low/zero (summary from /dashboard/api/stickers?next=1).
      if (prefs.stickerLow && sticker && typeof sticker.available === 'number'
        && sticker.available <= STICKER_LOW_AT) {
        list.push({
          id: 'sticker-low-' + today, cat: 'other', kind: 'sticker', icon: '▣',
          title: sticker.available === 0 ? 'Sticker stock empty' : 'Sticker stock low',
          detail: sticker.available === 0
            ? 'No available stickers — add stock before generating certificates'
            : `${sticker.available} available sticker${sticker.available === 1 ? '' : 's'} left${sticker.nextUp ? ' · next up ' + sticker.nextUp : ''}`,
          time: today, href: '/dashboard/ceo/stickers',
        });
      }
      [...records].sort((a, b) => String(b.createdAt || b.issueDate || '').localeCompare(String(a.createdAt || a.issueDate || '')))
        .slice(0, 5).forEach((r) => list.push({
          id: 'recent-' + r.id, cat: 'other', kind: 'record', icon: '✓',
          title: `New certificate — ${r.name || 'record'}`,
          detail: `${r.certNo || ''}${r.trade ? ' · ' + r.trade : ''}`,
          time: stamp(r.createdAt || r.issueDate), href: '/dashboard/cards',
        }));
      setItems(list);
    })();
  }, []);

  useEffect(() => {
    const close = (e) => { if (ref.current && !ref.current.contains(e.target)) setOpen(false); };
    document.addEventListener('mousedown', close);
    return () => document.removeEventListener('mousedown', close);
  }, []);

  const unread = items.filter((i) => !read.includes(i.id)).length;
  const counts = useMemo(() => ({
    all: items.length,
    payments: items.filter((i) => i.cat === 'payments').length,
    other: items.filter((i) => i.cat === 'other').length,
  }), [items]);
  const shown = items.filter((i) => filter === 'all' || i.cat === filter);

  const markRead = () => {
    const ids = items.map((i) => i.id);
    setRead(ids);
    try { localStorage.setItem(READ_KEY, JSON.stringify(ids)); } catch {}
  };
  const enablePush = async () => {
    if (typeof Notification === 'undefined') { setPushState('unsupported'); return; }
    try { setPushState(await Notification.requestPermission()); } catch { setPushState('denied'); }
  };

  return (
    <span className="ceo-notif-wrap" ref={ref}>
      <button type="button" className="ceo-topbar-icon ceo-notif-bell" aria-label="Notifications" title="Notifications" onClick={() => setOpen(!open)}>
        <svg viewBox="0 0 24 24" width="17" height="17" fill="none" stroke="currentColor" strokeWidth="1.9" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="M6 9a6 6 0 0 1 12 0c0 5 2 6 2 6H4s2-1 2-6M10 20a2 2 0 0 0 4 0" /></svg>
        {unread > 0 && <span className="ceo-notif-badge">{unread}</span>}
      </button>
      {open && (
        <span className="ceo-notif-panel">
          <span className="ceo-notif-head">
            <span className="ceo-notif-title"><strong>Notifications</strong><small>{unread > 0 ? unread + ' unread' : 'All caught up'}</small></span>
            <span>
              <button type="button" onClick={enablePush}>{pushState === 'granted' ? 'Push on' : 'Enable push'}</button>
              <button type="button" onClick={markRead}>Mark read</button>
            </span>
          </span>
          <span className="ceo-notif-pills">
            {[['all', 'All'], ['payments', 'Payments'], ['other', 'Other']].map(([k, label]) => (
              <button key={k} type="button" className={filter === k ? 'active' : ''} onClick={() => setFilter(k)}>
                {label} <em>{counts[k]}</em>
              </button>
            ))}
          </span>
          <span className="ceo-notif-list">
            {shown.length === 0 && <span className="ceo-notif-empty"><span className="ceo-notif-empty-icon">✓</span><strong>All caught up</strong><small>No notifications here right now.</small></span>}
            {shown.map((i) => (
              <Link key={i.id} href={i.href} className={'ceo-notif-item' + (read.includes(i.id) ? ' read' : '')} onClick={() => setOpen(false)}>
                <span className={'ceo-notif-icon ' + (i.kind || 'record')}>{i.icon}</span>
                <span className="ceo-notif-body">
                  <strong>{i.title}</strong>
                  <small>{i.detail}</small>
                  <small className="ceo-notif-time">{i.time}</small>
                </span>
                {!read.includes(i.id) && <span className="ceo-notif-dot" aria-label="Unread" />}
              </Link>
            ))}
          </span>
        </span>
      )}
    </span>
  );
}
