// Reusable CEO list page: load / search / filter / add / edit /
// delete / CSV-export for one CEO-data kind (see
// lib/dashboard/ceo-data-schema.js). All data is real portal data via
// /dashboard/api/ceo-data/<kind> (CEO-only kinds included) — nothing
// is seeded or invented, and an empty list says so.
//
// Props:
//   kind          CEO-data kind, e.g. 'firReports'
//   title         page heading
//   note          one-line explanation under the heading
//   fields        [{ key, label, type, options, required, wide,
//                    defaultValue (string or () => string),
//                    onChange(value, form) -> partial form update }]
//                 type: text (default) | textarea | select | date |
//                 email | tel | number. The first field is the
//                 primary (required) field and sorts the list.
//   filters       [{ key, label, options }] exact-match selects
//   extraActions  (item) => node, extra per-row buttons/links
//   printItem     (item) => void, adds a Print button per row
//   summary       (items, filtered) => node, shown above the table
//   searchPlaceholder, addLabel, emptyText: wording overrides
'use client';
import { useEffect, useMemo, useState } from 'react';
import { deleteCeoData, loadCeoData, saveCeoData } from '../../lib/dashboard/ceo-data';
import { ceoItemsToCsv, filterCeoItems, whatsappHref } from '../../lib/dashboard/ceo-crud-helpers';
import { ProgressButton, HoldConfirmSheet } from './motion';

export { whatsappHref };

const PAGE_SIZE = 200;

// Copy-to-clipboard button for message/notice rows. Falls back to a
// hidden textarea when the Clipboard API is unavailable.
export function CopyButton({ text, label = 'Copy' }) {
  const [copied, setCopied] = useState(false);
  async function onCopy() {
    const value = String(text || '');
    try {
      await navigator.clipboard.writeText(value);
    } catch {
      const ta = document.createElement('textarea');
      ta.value = value;
      ta.style.position = 'fixed';
      ta.style.opacity = '0';
      document.body.appendChild(ta);
      ta.select();
      try { document.execCommand('copy'); } catch { /* user can copy by hand */ }
      document.body.removeChild(ta);
    }
    setCopied(true);
    window.setTimeout(() => setCopied(false), 2000);
  }
  return (
    <button type="button" className="ceo-btn ghost small" onClick={onCopy} disabled={!text}>
      {copied ? 'Copied ✓' : label}
    </button>
  );
}

// Manual WhatsApp send link (wa.me). Renders nothing without a usable
// number. The CEO clicks it and sends the message themselves — this
// never sends anything on its own.
export function WhatsAppLink({ phone, message, label = 'WhatsApp' }) {
  const href = whatsappHref(phone, message);
  if (!href) return null;
  return (
    <a className="ceo-btn ghost small" href={href} target="_blank" rel="noreferrer">
      {label}
    </a>
  );
}

export function downloadCsvText(csv, filename) {
  const blob = new Blob(['\uFEFF' + csv], { type: 'text/csv;charset=utf-8' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  a.click();
  URL.revokeObjectURL(url);
}

function blankForm(fields) {
  const form = {};
  for (const f of fields) {
    form[f.key] =
      typeof f.defaultValue === 'function'
        ? f.defaultValue()
        : f.defaultValue != null
          ? f.defaultValue
          : '';
  }
  return form;
}

export default function CeoCrud({
  kind,
  title,
  note,
  fields,
  filters = [],
  extraActions,
  printItem,
  summary,
  searchPlaceholder,
  addLabel,
  emptyText,
}) {
  const [items, setItems] = useState(null); // null = loading
  const [form, setForm] = useState(null); // null = closed
  const [search, setSearch] = useState('');
  const [filterValues, setFilterValues] = useState({});
  const [shown, setShown] = useState(PAGE_SIZE);
  const [busy, setBusy] = useState(false);
  const [saveState, setSaveState] = useState('idle');
  const [deleteTarget, setDeleteTarget] = useState(null);
  const [msg, setMsg] = useState('');
  const [error, setError] = useState('');

  const primary = fields[0];

  async function reload() {
    try {
      setItems(await loadCeoData(kind));
      setError('');
    } catch (e) {
      setItems([]);
      setError('Could not load ' + title.toLowerCase() + ': ' + e.message);
    }
  }

  useEffect(() => {
    try {
      const q = new URLSearchParams(window.location.search).get('q');
      if (q) setSearch(q);
    } catch { /* ignore */ }
    let live = true;
    loadCeoData(kind)
      .then((list) => { if (live) setItems(list); })
      .catch((e) => {
        if (!live) return;
        setItems([]);
        setError('Could not load ' + title.toLowerCase() + ': ' + e.message);
      });
    return () => { live = false; };
    // kind/title are fixed per page.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [kind]);

  const filtered = useMemo(
    () => filterCeoItems(items || [], fields, search, filterValues),
    [items, fields, search, filterValues],
  );

  function openAdd() {
    setForm(blankForm(fields));
    setMsg('');
    setError('');
  }

  function openEdit(item) {
    const next = blankForm(fields);
    for (const f of fields) next[f.key] = item[f.key] || '';
    next.id = item.id;
    next.createdAt = item.createdAt || '';
    setForm(next);
    setMsg('');
    setError('');
  }

  function onField(field, value) {
    setForm((prev) => {
      const next = { ...prev, [field.key]: value };
      if (field.onChange) Object.assign(next, field.onChange(value, next) || {});
      return next;
    });
  }

  async function onSave(e) {
    e.preventDefault();
    if (!form || busy) return;
    for (const f of fields) {
      if ((f.required || f === primary) && !String(form[f.key] || '').trim()) {
        setError('Enter ' + f.label.replace(/\s*\*$/, '').toLowerCase() + '.');
        return;
      }
    }
    setBusy(true); setSaveState('busy');
    setMsg('');
    setError('');
    try {
      const payload = {};
      for (const f of fields) payload[f.key] = String(form[f.key] || '').trim();
      if (form.id) payload.id = form.id;
      if (form.createdAt) payload.createdAt = form.createdAt;
      const saved = await saveCeoData(kind, payload);
      setItems((prev) => {
        const list = (prev || []).filter((x) => x.id !== saved.id);
        list.push(saved);
        return list.sort((a, b) =>
          String(a[primary.key] || '').localeCompare(String(b[primary.key] || '')));
      });
      setMsg((form.id ? 'Updated: ' : 'Added: ') + (saved[primary.key] || title));
      setSaveState('done'); // check only after server said yes
      setTimeout(() => { setForm(null); setSaveState('idle'); }, 650);
    } catch (err) {
      setSaveState('idle');
      setError(err.message || 'Could not save. Try again.');
    } finally {
      setBusy(false);
    }
  }

  async function onDelete(item) {
    setBusy(true);
    setMsg('');
    setError('');
    try {
      await deleteCeoData(kind, item.id);
      setItems((prev) => (prev || []).filter((x) => x.id !== item.id));
      if (form && form.id === item.id) setForm(null);
      setMsg('Deleted: ' + (item[primary.key] || item.id));
    } catch (err) {
      setError(err.message || 'Could not delete. Try again.');
    } finally {
      setBusy(false);
    }
  }

  if (items === null) {
    return (
      <div className="ceo-page">
        <h1>{title}</h1>
        <p className="ceo-note">Loading {title.toLowerCase()}…</p>
      </div>
    );
  }

  const visible = filtered.slice(0, shown);
  const hasFilters = search.trim() !== '' || Object.values(filterValues).some((v) => v && v !== 'all');

  return (
    <div className="ceo-page">
      <h1>{title}</h1>
      {note && <p className="ceo-note">{note}</p>}

      <div className="ceo-controls" style={{ marginBottom: 16 }}>
        <label style={{ flex: '1 1 260px' }}>
          <input
            type="search"
            value={search}
            placeholder={searchPlaceholder || 'Search…'}
            aria-label={'Search ' + title.toLowerCase()}
            onChange={(e) => { setSearch(e.target.value); setShown(PAGE_SIZE); }}
          />
        </label>
        {filters.map((f) => (
          <select
            key={f.key}
            value={filterValues[f.key] || 'all'}
            aria-label={f.label}
            onChange={(e) => {
              setFilterValues((prev) => ({ ...prev, [f.key]: e.target.value }));
              setShown(PAGE_SIZE);
            }}
          >
            <option value="all">{f.label}: all</option>
            {(f.options || []).map((o) => (
              <option key={o} value={o}>{o}</option>
            ))}
          </select>
        ))}
        <button type="button" className="ceo-btn" onClick={openAdd}>
          {addLabel || 'Add'}
        </button>
        <button
          type="button"
          className="ceo-btn ghost"
          disabled={filtered.length === 0}
          onClick={() => downloadCsvText(ceoItemsToCsv(filtered, fields), 'gti-' + kind + '.csv')}
        >
          Export CSV ({filtered.length})
        </button>
        {hasFilters && (
          <button
            type="button"
            className="ceo-btn ghost"
            onClick={() => { setSearch(''); setFilterValues({}); setShown(PAGE_SIZE); }}
          >
            Clear filters
          </button>
        )}
      </div>

      {msg && <p className="ceo-form-ok">{msg}</p>}
      {error && (
        <p className="ceo-form-error">
          {error}{' '}
          <button type="button" className="ceo-btn ghost small" onClick={reload}>Retry</button>
        </p>
      )}

      {form && (
        <div className="ceo-panel">
          <h2>{form.id ? 'Edit' : addLabel || 'Add'}</h2>
          <form className="ceo-form" onSubmit={onSave}>
            {fields.map((f) => (
              <label key={f.key} style={f.wide ? { gridColumn: '1 / -1' } : undefined}>
                {f.label}{(f.required || f === primary) && !f.label.includes('*') ? ' *' : ''}
                {f.type === 'textarea' ? (
                  <textarea
                    value={form[f.key] || ''}
                    disabled={busy}
                    rows={f.rows || 4}
                    required={!!(f.required || f === primary)}
                    style={{ width: '100%', resize: 'vertical', fontFamily: 'inherit' }}
                    onChange={(e) => onField(f, e.target.value)}
                  />
                ) : f.type === 'select' ? (
                  <select
                    value={form[f.key] || ''}
                    disabled={busy}
                    required={!!(f.required || f === primary)}
                    onChange={(e) => onField(f, e.target.value)}
                  >
                    <option value="">— Select —</option>
                    {(f.options || []).map((o) => (
                      <option key={o} value={o}>{o}</option>
                    ))}
                    {form[f.key] && !(f.options || []).includes(form[f.key]) && (
                      <option value={form[f.key]}>{form[f.key]}</option>
                    )}
                  </select>
                ) : (
                  <input
                    type={f.type || 'text'}
                    value={form[f.key] || ''}
                    disabled={busy}
                    required={!!(f.required || f === primary)}
                    onChange={(e) => onField(f, e.target.value)}
                  />
                )}
              </label>
            ))}
            <div className="ceo-btn-row" style={{ gridColumn: '1 / -1' }}>
              <ProgressButton type="submit" className="ceo-btn" state={saveState}>
                {form.id ? 'Save changes' : addLabel || 'Add'}
              </ProgressButton>
              <button type="button" className="ceo-btn ghost" disabled={busy} onClick={() => setForm(null)}>
                Cancel
              </button>
            </div>
          </form>
        </div>
      )}

      {summary && summary(items, filtered)}

      <div className="ceo-panel">
        <div className="ceo-panel-head">
          <h2>{title}</h2>
          <span className="ceo-note" style={{ margin: 0 }}>
            Showing {visible.length} of {filtered.length}
            {filtered.length !== items.length ? ' (filtered from ' + items.length + ')' : ''}
          </span>
        </div>
        {filtered.length === 0 && (
          <p className="ceo-note">
            {items.length === 0
              ? emptyText || 'Nothing here yet. Add the first one above.'
              : 'Nothing matches the search / filters.'}
          </p>
        )}
        {visible.length > 0 && (
          <table className="ceo-table">
            <thead>
              <tr>
                {fields.map((f) => <th key={f.key}>{f.label.replace(/\s*\*$/, '')}</th>)}
                <th></th>
              </tr>
            </thead>
            <tbody>
              {visible.map((item) => (
                <tr key={item.id}>
                  {fields.map((f, i) => {
                    const value = String(item[f.key] || '');
                    const shownValue = f.wide && value.length > 140 ? value.slice(0, 140) + '…' : value;
                    return (
                      <td key={f.key} title={shownValue !== value ? value : undefined}
                        style={f.wide ? { minWidth: 220, whiteSpace: 'pre-wrap' } : undefined}>
                        {i === 0 ? <b>{shownValue || '—'}</b> : shownValue || '—'}
                      </td>
                    );
                  })}
                  <td style={{ whiteSpace: 'nowrap' }}>
                    {extraActions && extraActions(item)}{' '}
                    {printItem && (
                      <>
                        <button type="button" className="ceo-btn ghost small" disabled={busy}
                          onClick={() => printItem(item)}>
                          Print
                        </button>{' '}
                      </>
                    )}
                    <button type="button" className="ceo-btn ghost small" disabled={busy}
                      onClick={() => openEdit(item)}>
                      Edit
                    </button>{' '}
                    <button type="button" className="ceo-btn danger small" disabled={busy}
                      onClick={() => setDeleteTarget(item)}>
                      Delete
                    </button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
        {filtered.length > shown && (
          <p className="ceo-note" style={{ marginTop: 12 }}>
            Showing {shown} of {filtered.length} (CSV exports all {filtered.length}).{' '}
            <button type="button" className="ceo-btn small ghost"
              onClick={() => setShown((n) => n + PAGE_SIZE)}>
              Show {Math.min(PAGE_SIZE, filtered.length - shown)} more
            </button>
          </p>
        )}
      </div>
      <HoldConfirmSheet open={!!deleteTarget} title="Delete this item?"
        body={deleteTarget ? '“' + (deleteTarget[primary.key] || deleteTarget.id) + '” will be deleted. This cannot be undone.' : ''}
        confirmLabel="Delete"
        onClose={() => setDeleteTarget(null)}
        onConfirm={() => { const it = deleteTarget; setDeleteTarget(null); if (it) onDelete(it); }} />
    </div>
  );
}
