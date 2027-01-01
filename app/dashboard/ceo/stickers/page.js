'use client';
// CEO — Sticker stock. Printed stickers on rolls: add a range or a list,
// certificates take the next unused sticker in the order they were added,
// and each used sticker shows the certificate it went on. A sticker typed
// by hand that is not on this list is recorded here too.
import { useCallback, useEffect, useMemo, useState } from 'react';
import Link from 'next/link';
import {
  loadStickerStock, addStickerRange, addStickerList, updateStickerStock,
} from '../../../../lib/dashboard/store';

const FILTERS = [
  ['all', 'All'], ['available', 'Available'], ['used', 'Used'], ['void', 'Void'],
];
const PAGE_SIZE = 200;

function fmtDay(iso) {
  if (!iso) return '—';
  const d = new Date(iso.length === 10 ? iso + 'T00:00:00' : iso);
  return Number.isNaN(d.getTime()) ? iso : d.toLocaleDateString('en-GB');
}

export default function CeoStickers() {
  const [stock, setStock] = useState(null);
  const [error, setError] = useState('');
  const [msg, setMsg] = useState('');
  const [busy, setBusy] = useState(false);
  const [mode, setMode] = useState('range');
  const [range, setRange] = useState({ prefix: '', first: '', last: '', suffix: '' });
  const [listText, setListText] = useState('');
  const [filter, setFilter] = useState('all');
  const [q, setQ] = useState('');
  const [selected, setSelected] = useState(() => new Set());
  const [shown, setShown] = useState(PAGE_SIZE);

  const refresh = useCallback(() => {
    loadStickerStock()
      .then((j) => { setStock(j); setError(''); })
      .catch((e) => setError((e && e.message) || 'Could not load sticker stock.'));
  }, []);
  useEffect(refresh, [refresh]);

  async function run(fn, done) {
    if (busy) return;
    setBusy(true); setMsg(''); setError('');
    try {
      const result = await fn();
      setMsg(done(result));
      setSelected(new Set());
      refresh();
    } catch (e) {
      setError((e && e.message) || 'Something went wrong. Try again.');
    } finally { setBusy(false); }
  }

  const submitAdd = (e) => {
    e.preventDefault();
    const fn = mode === 'range' ? () => addStickerRange(range) : () => addStickerList(listText);
    run(fn, (r) => {
      if (mode === 'list') setListText('');
      return 'Added ' + r.added + ' sticker(s) to stock.' +
        (r.skipped ? ' Skipped ' + r.skipped + ' already in stock or used' +
          (r.duplicates && r.duplicates.length ? ' (' + r.duplicates.join(', ') + (r.skipped > r.duplicates.length ? ', …' : '') + ')' : '') + '.' : '');
    });
  };

  const act = (action, values) => {
    if (!values.length) return;
    const label = action === 'void' ? 'Void' : 'Remove';
    if (!window.confirm(label + ' ' + values.length + ' sticker(s)?' +
      (action === 'remove' ? ' Removed stickers leave the stock list.' : ' Void stickers can never be used.'))) return;
    run(() => updateStickerStock(action, values), (r) =>
      label === 'Void' ? 'Voided ' + r.done + ' sticker(s).' : 'Removed ' + r.done + ' sticker(s).' +
      (r.refused && r.refused.length
        ? ' Refused: ' + r.refused.map((x) => x.value + ' (' + x.reason + ')').join(', ') + '.'
        : ''));
  };

  const rows = useMemo(() => {
    if (!stock) return [];
    const query = q.trim().toLowerCase();
    return stock.rows.filter((r) =>
      (filter === 'all' || r.status === filter) &&
      (!query || [r.value, r.certNo, ...r.certificates.map((c) => c.certNo)]
        .join(' ').toLowerCase().includes(query)));
  }, [stock, filter, q]);

  if (!stock) {
    return (
      <div className="ceo-page">
        <h1>Sticker stock</h1>
        <p className="ceo-note">{error || 'Loading sticker stock…'}</p>
      </div>
    );
  }

  const { counts, nextUp } = stock;
  const visible = rows.slice(0, shown);
  const selectableVisible = visible.filter((r) => r.status === 'available');
  const allSelected = selectableVisible.length > 0 &&
    selectableVisible.every((r) => selected.has(r.value));

  function toggle(value) {
    setSelected((prev) => {
      const next = new Set(prev);
      if (next.has(value)) next.delete(value); else next.add(value);
      return next;
    });
  }
  function toggleAll() {
    setSelected((prev) => {
      const next = new Set(prev);
      selectableVisible.forEach((r) => (allSelected ? next.delete(r.value) : next.add(r.value)));
      return next;
    });
  }

  return (
    <div className="ceo-page" id="stock">
      <h1>Sticker stock</h1>
      <p className="ceo-note">
        The printed stickers your branch has on its rolls. Certificates take the next
        unused sticker in the order they were added, and each used sticker shows the
        certificate it went on. A sticker typed by hand that is not on this list is
        recorded here too.
      </p>
      {msg && <p className="ceo-note stk-msg">{msg}</p>}
      {error && <p className="ceo-note stk-error">{error}</p>}

      <div className="ceo-cards">
        <div className={'ceo-card' + (counts.available ? ' hero' : '')}>
          <span>Available</span><b>{counts.available}</b>
          <span>{counts.available ? 'ready to use' : 'none left — add more'}</span>
        </div>
        <div className="ceo-card"><span>Used</span><b>{counts.used}</b><span>on certificates</span></div>
        <div className="ceo-card"><span>Void</span><b>{counts.void}</b><span>spoiled / cancelled</span></div>
        <div className="ceo-card"><span>Next up</span><b>{nextUp || '—'}</b><span>{nextUp ? 'goes on the next certificate' : 'no sticker ready'}</span></div>
      </div>

      <div className="ceo-panel">
        <h2>+ Add stickers</h2>
        <div className="stk-tabs">
          <button type="button" className={'stk-tab' + (mode === 'range' ? ' on' : '')} onClick={() => setMode('range')}>A range</button>
          <button type="button" className={'stk-tab' + (mode === 'list' ? ' on' : '')} onClick={() => setMode('list')}>Paste a list</button>
        </div>
        <form onSubmit={submitAdd}>
          {mode === 'range' ? (
            <>
              <div className="stk-range">
                <label>Prefix
                  <input value={range.prefix} placeholder="e.g. GTI-" maxLength={20}
                    onChange={(e) => setRange({ ...range, prefix: e.target.value })} />
                </label>
                <label>First number
                  <input value={range.first} placeholder="001501" inputMode="numeric" required
                    onChange={(e) => setRange({ ...range, first: e.target.value })} />
                </label>
                <label>Last number
                  <input value={range.last} placeholder="002000" inputMode="numeric" required
                    onChange={(e) => setRange({ ...range, last: e.target.value })} />
                </label>
                <label>Suffix
                  <input value={range.suffix} placeholder="optional" maxLength={20}
                    onChange={(e) => setRange({ ...range, suffix: e.target.value })} />
                </label>
                <button type="submit" className="stk-add" disabled={busy}>Add range</button>
              </div>
              <p className="ceo-note">Leading zeros are kept as typed in the first number. Up to 5000 at a time. Stickers already in stock or used are skipped.</p>
            </>
          ) : (
            <>
              <label className="stk-list-label">Sticker numbers — one per line
                <textarea value={listText} rows={5} placeholder={'GTI-001501\nGTI-001502'}
                  onChange={(e) => setListText(e.target.value)} />
              </label>
              <button type="submit" className="stk-add" disabled={busy}>Add list</button>
              <p className="ceo-note">Up to 5000 at a time. Stickers already in stock or used are skipped.</p>
            </>
          )}
        </form>
      </div>

      <div className="ceo-panel">
        <div className="stk-toolbar">
          <div className="stk-tabs">
            {FILTERS.map(([key, label]) => (
              <button key={key} type="button"
                className={'stk-tab' + (filter === key ? ' on' : '')}
                onClick={() => { setFilter(key); setShown(PAGE_SIZE); }}>
                {label}
              </button>
            ))}
          </div>
          <input type="search" className="stk-search" value={q}
            placeholder="Sticker or certificate number"
            onChange={(e) => { setQ(e.target.value); setShown(PAGE_SIZE); }} />
        </div>

        {selected.size > 0 && (
          <div className="stk-bulk">
            <span>{selected.size} selected</span>
            <button type="button" disabled={busy} onClick={() => act('void', [...selected])}>Void selected</button>
            <button type="button" disabled={busy} onClick={() => act('remove', [...selected])}>Remove selected</button>
            <button type="button" onClick={() => setSelected(new Set())}>Clear</button>
          </div>
        )}

        {rows.length === 0 && <p className="ceo-note">No stickers here yet. Add a range above.</p>}
        {rows.length > 0 && (
          <table className="ceo-table">
            <thead>
              <tr>
                <th><input type="checkbox" aria-label="Select all available shown"
                  checked={allSelected} onChange={toggleAll} /></th>
                <th>Sticker</th><th>Status</th><th>Certificate</th>
                <th>Used / voided</th><th>Added</th><th></th>
              </tr>
            </thead>
            <tbody>
              {visible.map((r) => (
                <tr key={r.id + r.value}>
                  <td>
                    {r.status === 'available' && (
                      <input type="checkbox" aria-label={'Select ' + r.value}
                        checked={selected.has(r.value)} onChange={() => toggle(r.value)} />
                    )}
                  </td>
                  <td>
                    <b>{r.value}</b>
                    {r.typed && <span className="stk-typed"> · typed</span>}
                    {r.duplicate && <span className="ceo-badge">Duplicate</span>}
                  </td>
                  <td><span className={'stk-status ' + r.status}>{r.status}</span></td>
                  <td>
                    {r.certificates.length
                      ? r.certificates.map((c, i) => (
                        <span key={c.recordId || i}>
                          {i > 0 && ', '}
                          {c.recordId
                            ? <Link href={'/dashboard/records/' + c.recordId}>{c.certNo || 'record'}</Link>
                            : (c.certNo || '—')}
                        </span>
                      ))
                      : '—'}
                  </td>
                  <td>{fmtDay(r.status === 'void' ? r.voidedAt : r.usedAt)}</td>
                  <td>{fmtDay(r.addedAt)}</td>
                  <td className="stk-actions">
                    {r.status === 'available' && (
                      <>
                        <button type="button" disabled={busy} onClick={() => act('void', [r.value])}>Void</button>
                        <button type="button" disabled={busy} onClick={() => act('remove', [r.value])}>Remove</button>
                      </>
                    )}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
        {rows.length > shown && (
          <button type="button" className="stk-more" onClick={() => setShown(shown + PAGE_SIZE)}>
            Show more ({rows.length - shown} remaining)
          </button>
        )}
      </div>
    </div>
  );
}
