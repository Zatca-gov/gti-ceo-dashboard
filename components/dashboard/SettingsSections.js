'use client';
import Link from 'next/link';
import { useEffect, useMemo, useState } from 'react';
import {
  CERTIFICATE_TYPES, IES_CHECKLIST_GROUPS, OPERATOR_CATEGORIES,
  checklistCategoryFor, checklistOrderedTypes, displayNameFor,
} from '../../lib/dashboard/certificate-types';
import {
  effectiveService, parseServicesCsv, servicesToCsv,
} from '../../lib/dashboard/settings-extended-schema';
import { loadCeoData } from '../../lib/dashboard/ceo-data';
import { EMPLOYEES_RULES_SNIPPET } from '../../lib/dashboard/employee-setup';

// GTI Settings hub sections (like IES Settings). The page owns loading
// the extended settings + numbering facts and provides:
//   saveSection(partial)  -> POST /dashboard/api/settings, returns the
//                            merged settings (throws with server message)
//   refreshSettings()     -> GET the same API, returns { settings, facts }
// Every section keeps its own draft, busy state and success/error line,
// and resyncs its draft from the saved settings the server returns.

export const SETTINGS_NAV = [
  { group: 'Business', items: [
    ['Company details', 'company'],
    ['Services & prices', 'services'],
    ['Bank accounts', 'bank-accounts'],
    ['Quotation wording', 'quotation-wording'],
    ['Scope & exclusions', 'scope-exclusions'],
  ] },
  { group: 'Certificates', items: [
    ['Inspectors & signatures', 'inspectors-signatures'],
    ['Certificate numbering', 'numbering'],
  ] },
  { group: 'Team', items: [
    ['Employees', 'employees'],
    ['Permissions', 'permissions'],
  ] },
  { group: 'Communication', items: [
    ['WhatsApp templates', 'whatsapp-templates'],
    ['Notifications', 'notifications'],
    ['Card website sync', 'card-sync'],
  ] },
  { group: 'Tools', items: [
    ['Price list tools', 'price-list-tools'],
    ['Import from Excel', 'import-excel'],
    ['Regenerate certificates', 'regenerate'],
    ['System health & backup', 'system-health'],
  ] },
];

function Panel({ id, title, note, children }) {
  return (
    <section className="ceo-panel set-panel" id={id}>
      <h2>{title}</h2>
      {note && <p className="ceo-note">{note}</p>}
      {children}
    </section>
  );
}

function Msg({ msg, error }) {
  return (
    <>
      {error && <p className="ceo-form-error set-msg" role="alert">{error}</p>}
      {msg && <p className="ceo-form-ok set-msg" role="status">{msg}</p>}
    </>
  );
}

function useSave(saveSection) {
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState('');
  const [error, setError] = useState('');
  async function run(partial, success) {
    setBusy(true); setMsg(''); setError('');
    try {
      const saved = await saveSection(partial);
      setMsg(success);
      return saved;
    } catch (e) {
      setError((e && e.message) || 'Could not save. Try again.');
      return null;
    } finally {
      setBusy(false);
    }
  }
  return { busy, msg, error, run, setMsg, setError };
}

function downloadText(filename, text, type) {
  const blob = new Blob([text], { type: type || 'text/plain;charset=utf-8' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  a.click();
  URL.revokeObjectURL(url);
}

function Toggle({ label, note, checked, disabled, onChange }) {
  return (
    <div className="set-toggle-row">
      <div>
        <div className="set-toggle-label">{label}</div>
        {note && <div className="set-toggle-note">{note}</div>}
      </div>
      <label className="set-toggle">
        <input
          type="checkbox"
          aria-label={label}
          checked={!!checked}
          disabled={disabled}
          onChange={(e) => onChange(e.target.checked)}
        />
        <span aria-hidden="true" />
      </label>
    </div>
  );
}

// --- Services & prices -----------------------------------------------------

function buildDraft(type, services) {
  const e = effectiveService(type, services);
  return {
    name: e.name,
    arabic: e.arabic,
    price: e.price == null ? '' : String(e.price),
    hidden: e.hidden,
  };
}

function draftPayload(type, draft) {
  const priceText = String(draft.price).trim();
  return {
    // Blank name = use the catalogue name, so only real renames are stored.
    name: draft.name.trim() === displayNameFor(type) ? '' : draft.name.trim(),
    arabic: draft.arabic.trim(),
    price: priceText === '' ? null : Number(priceText),
    hidden: !!draft.hidden,
  };
}

function priceValid(draft) {
  const t = String(draft.price).trim();
  return t === '' || (/^\d+(\.\d{1,2})?$/.test(t) && Number(t) >= 0);
}

const PAGE_SIZE = 50;

function ServicesSection({ ext, saveSection }) {
  const [drafts, setDrafts] = useState(() => {
    const out = {};
    for (const t of CERTIFICATE_TYPES) out[t.id] = buildDraft(t, ext.services);
    return out;
  });
  const [dirty, setDirty] = useState(() => new Set());
  const [query, setQuery] = useState('');
  const [category, setCategory] = useState('');
  const [hiddenOnly, setHiddenOnly] = useState(false);
  const [visible, setVisible] = useState(PAGE_SIZE);
  const [busyId, setBusyId] = useState('');
  const { busy, msg, error, run, setError } = useSave(saveSection);

  // Resync rows the user is not editing when saved settings change
  // (e.g. after a price-list import). Dirty rows keep their edits.
  // Adjust-state-during-render pattern (React docs) instead of an effect.
  const [prevExt, setPrevExt] = useState(ext);
  if (ext !== prevExt) {
    setPrevExt(ext);
    setDrafts((prev) => {
      let changed = false;
      const next = { ...prev };
      for (const t of CERTIFICATE_TYPES) {
        if (dirty.has(t.id)) continue;
        const d = buildDraft(t, ext.services);
        const p = prev[t.id];
        if (!p || p.name !== d.name || p.arabic !== d.arabic || p.price !== d.price || p.hidden !== d.hidden) {
          next[t.id] = d;
          changed = true;
        }
      }
      return changed ? next : prev;
    });
  }

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    return checklistOrderedTypes(CERTIFICATE_TYPES).filter((t) => {
      const group = t.kind === 'equipment' ? checklistCategoryFor(t) : t.category;
      if (category && group !== category) return false;
      const d = drafts[t.id];
      if (hiddenOnly && !(d && d.hidden)) return false;
      if (!q) return true;
      return t.name.toLowerCase().includes(q)
        || displayNameFor(t).toLowerCase().includes(q)
        || t.id.toLowerCase().includes(q)
        || group.toLowerCase().includes(q)
        || t.category.toLowerCase().includes(q)
        || (d && (d.name.toLowerCase().includes(q) || d.arabic.includes(query.trim())));
    });
  }, [query, category, hiddenOnly, drafts]);

  function edit(id, patch) {
    setDrafts((prev) => ({ ...prev, [id]: { ...prev[id], ...patch } }));
    setDirty((prev) => new Set(prev).add(id));
  }

  function clearDirty(ids) {
    setDirty((prev) => {
      const next = new Set(prev);
      ids.forEach((id) => next.delete(id));
      return next;
    });
  }

  async function saveRow(type, override) {
    const draft = { ...drafts[type.id], ...(override || {}) };
    if (!priceValid(draft)) {
      setError('Price for ' + type.name + ' must be a number in SAR (or blank for no price).');
      return;
    }
    setBusyId(type.id);
    const saved = await run(
      { services: { [type.id]: draftPayload(type, draft) } },
      type.name + ' saved.',
    );
    setBusyId('');
    if (saved) clearDirty([type.id]);
  }

  async function saveAllChanged() {
    const ids = [...dirty];
    if (!ids.length) return;
    const services = {};
    for (const id of ids) {
      const type = CERTIFICATE_TYPES.find((t) => t.id === id);
      if (!priceValid(drafts[id])) {
        setError('Price for ' + type.name + ' must be a number in SAR (or blank). Fix it, then save again.');
        return;
      }
      services[id] = draftPayload(type, drafts[id]);
    }
    const saved = await run(
      { services },
      ids.length + ' service' + (ids.length === 1 ? '' : 's') + ' saved.',
    );
    if (saved) clearDirty(ids);
  }

  const shown = filtered.slice(0, visible);

  return (
    <Panel
      id="services"
      title="Services & prices"
      note={'All ' + CERTIFICATE_TYPES.length + ' certificate types. Rename a service, add its Arabic name, set the price in SAR, or hide it. Blank price = no fixed price. Changes save per row, or use Save all changed.'}
    >
      <div className="set-toolbar">
        <input
          className="set-search"
          type="search"
          value={query}
          placeholder="Search name, Arabic or category…"
          aria-label="Search services"
          onChange={(e) => { setQuery(e.target.value); setVisible(PAGE_SIZE); }}
        />
        <select
          className="set-select"
          value={category}
          aria-label="Filter by category"
          onChange={(e) => { setCategory(e.target.value); setVisible(PAGE_SIZE); }}
        >
          <option value="">All categories</option>
          <optgroup label="Equipment">
            {IES_CHECKLIST_GROUPS.map((c) => <option key={c} value={c}>{c}</option>)}
          </optgroup>
          <optgroup label="Operator & welder">
            {OPERATOR_CATEGORIES.map((c) => <option key={c} value={c}>{c}</option>)}
          </optgroup>
        </select>
        <label className="set-check">
          <input
            type="checkbox"
            checked={hiddenOnly}
            onChange={(e) => { setHiddenOnly(e.target.checked); setVisible(PAGE_SIZE); }}
          />
          Hidden only
        </label>
        <button
          type="button"
          className="ceo-btn small"
          disabled={busy || dirty.size === 0}
          onClick={saveAllChanged}
        >
          {busy ? 'Saving…' : 'Save all changed (' + dirty.size + ')'}
        </button>
      </div>
      <p className="ceo-note">
        Showing {shown.length} of {filtered.length} matching services
        {dirty.size > 0 ? ' · ' + dirty.size + ' unsaved change' + (dirty.size === 1 ? '' : 's') : ''}
      </p>
      <Msg msg={msg} error={error} />
      <div className="set-service-head" aria-hidden="true">
        <span>Service name</span><span>Arabic name</span><span>Price (SAR)</span><span />
      </div>
      <div className="set-service-list">
        {shown.map((type) => {
          const d = drafts[type.id];
          const isDirty = dirty.has(type.id);
          const rowBusy = busyId === type.id;
          return (
            <div key={type.id} className={'set-service-row' + (d.hidden ? ' is-hidden' : '')}>
              <div className="set-service-name">
                <input
                  className="set-input"
                  value={d.name}
                  aria-label={'Name for ' + type.name}
                  onChange={(e) => edit(type.id, { name: e.target.value })}
                />
                <span className="set-service-meta">
                  {type.kind === 'equipment' ? checklistCategoryFor(type) : type.category} · {type.kind}{type.gtiOnly ? ' · GTI' : ''}
                  {d.hidden && <span className="set-badge">Hidden</span>}
                  {isDirty && <span className="set-badge warn">Unsaved</span>}
                </span>
              </div>
              <input
                className="set-input"
                value={d.arabic}
                dir="auto"
                placeholder="Arabic name"
                aria-label={'Arabic name for ' + type.name}
                onChange={(e) => edit(type.id, { arabic: e.target.value })}
              />
              <input
                className="set-input set-price"
                value={d.price}
                inputMode="decimal"
                placeholder="—"
                aria-label={'Price in SAR for ' + type.name}
                onChange={(e) => edit(type.id, { price: e.target.value })}
              />
              <div className="set-row-actions">
                <button
                  type="button"
                  className="ceo-btn small ghost"
                  disabled={rowBusy || busy}
                  onClick={() => {
                    edit(type.id, { hidden: !d.hidden });
                    saveRow(type, { hidden: !d.hidden });
                  }}
                >
                  {d.hidden ? 'Show' : 'Hide'}
                </button>
                <button
                  type="button"
                  className="ceo-btn small"
                  disabled={rowBusy || busy || !isDirty}
                  onClick={() => saveRow(type)}
                >
                  {rowBusy ? 'Saving…' : 'Save'}
                </button>
              </div>
            </div>
          );
        })}
        {filtered.length === 0 && <p className="ceo-note">No service matches this search.</p>}
      </div>
      {visible < filtered.length && (
        <div className="ceo-btn-row">
          <button type="button" className="ceo-btn ghost" onClick={() => setVisible(visible + PAGE_SIZE)}>
            Show more ({filtered.length - visible} remaining)
          </button>
        </div>
      )}
    </Panel>
  );
}

// --- Bank accounts ---------------------------------------------------------

const BANK_FIELDS = [
  ['bankName', 'Bank name'],
  ['accountTitle', 'Account title'],
  ['accountNumber', 'Account number'],
  ['iban', 'IBAN'],
];

function BankSection({ ext, saveSection }) {
  const [accounts, setAccounts] = useState(() => ext.bankAccounts.map((a) => ({ ...a })));
  const { busy, msg, error, run, setError } = useSave(saveSection);

  function edit(index, patch) {
    setAccounts((prev) => prev.map((a, i) => (i === index ? { ...a, ...patch } : a)));
  }

  function addAccount() {
    setAccounts((prev) => [...prev, {
      id: 'bank-' + Date.now().toString(36),
      bankName: '', accountTitle: '', accountNumber: '', iban: '',
      isDefault: prev.length === 0,
    }]);
  }

  function removeAccount(index) {
    const a = accounts[index];
    if (!window.confirm('Delete this bank account' + (a.bankName ? ' (' + a.bankName + ')' : '') + '? This only removes it from Settings.')) return;
    setAccounts((prev) => {
      const next = prev.filter((_, i) => i !== index);
      if (next.length && !next.some((x) => x.isDefault)) next[0] = { ...next[0], isDefault: true };
      return next;
    });
  }

  async function save() {
    for (const a of accounts) {
      if (!a.bankName.trim()) { setError('Every bank account needs a bank name.'); return; }
      if (!a.accountNumber.trim() && !a.iban.trim()) {
        setError('Account "' + a.bankName.trim() + '" needs an account number or an IBAN.');
        return;
      }
    }
    const list = accounts.map((a) => ({ ...a }));
    if (list.length && !list.some((a) => a.isDefault)) list[0].isDefault = true;
    const saved = await run({ bankAccounts: list }, 'Bank accounts saved.');
    if (saved) setAccounts(saved.bankAccounts.map((a) => ({ ...a })));
  }

  return (
    <Panel
      id="bank-accounts"
      title="Bank accounts"
      note="Company bank accounts for quotations and invoices. Mark one account as the default. Only the CEO can see or change these."
    >
      {accounts.length === 0 && <p className="ceo-note">No bank account added yet.</p>}
      {accounts.map((a, i) => (
        <div key={a.id} className="set-bank-card">
          <div className="set-bank-head">
            <b>{a.bankName.trim() || 'New bank account'}</b>
            {a.isDefault && <span className="set-badge ok">Default</span>}
            <span className="set-spacer" />
            {!a.isDefault && (
              <button
                type="button"
                className="ceo-btn small ghost"
                disabled={busy}
                onClick={() => setAccounts((prev) => prev.map((x, j) => ({ ...x, isDefault: j === i })))}
              >
                Set as default
              </button>
            )}
            <button type="button" className="ceo-btn small danger" disabled={busy} onClick={() => removeAccount(i)}>
              Delete
            </button>
          </div>
          <div className="set-grid2">
            {BANK_FIELDS.map(([key, label]) => (
              <label key={key} className="set-field">
                {label}
                <input
                  className="set-input"
                  value={a[key]}
                  onChange={(e) => edit(i, { [key]: e.target.value })}
                />
              </label>
            ))}
          </div>
        </div>
      ))}
      <Msg msg={msg} error={error} />
      <div className="ceo-btn-row">
        <button type="button" className="ceo-btn ghost" disabled={busy} onClick={addAccount}>
          Add bank account
        </button>
        <button type="button" className="ceo-btn" disabled={busy} onClick={save}>
          {busy ? 'Saving…' : 'Save bank accounts'}
        </button>
      </div>
    </Panel>
  );
}

// --- Quotation wording & scope ---------------------------------------------

function WordingSection({ ext, saveSection }) {
  const [wording, setWording] = useState(() => ({ ...ext.quotationWording }));
  const { busy, msg, error, run } = useSave(saveSection);
  const fields = [
    ['basis', 'Basis of quotation'],
    ['paymentTerms', 'Payment terms'],
    ['generalConditions', 'General conditions'],
  ];
  async function save() {
    const saved = await run({ quotationWording: wording }, 'Quotation wording saved.');
    if (saved) setWording({ ...saved.quotationWording });
  }
  return (
    <Panel
      id="quotation-wording"
      title="Quotation wording"
      note="The standard text printed on quotations. Edit it here once; new quotations use this wording."
    >
      {fields.map(([key, label]) => (
        <label key={key} className="set-field set-field-wide">
          {label}
          <textarea
            className="set-textarea"
            rows={3}
            value={wording[key]}
            onChange={(e) => setWording({ ...wording, [key]: e.target.value })}
          />
        </label>
      ))}
      <Msg msg={msg} error={error} />
      <div className="ceo-btn-row">
        <button type="button" className="ceo-btn" disabled={busy} onClick={save}>
          {busy ? 'Saving…' : 'Save wording'}
        </button>
      </div>
    </Panel>
  );
}

function ScopeSection({ ext, saveSection }) {
  const [text, setText] = useState(() => ext.scopeExclusions);
  const { busy, msg, error, run } = useSave(saveSection);
  async function save() {
    const saved = await run({ scopeExclusions: text }, 'Scope & exclusions saved.');
    if (saved) setText(saved.scopeExclusions);
  }
  return (
    <Panel
      id="scope-exclusions"
      title="Scope & exclusions"
      note="What GTI inspection work includes and excludes. Shown with quotations so the customer knows the limits before accepting."
    >
      <label className="set-field set-field-wide">
        Scope &amp; exclusions
        <textarea
          className="set-textarea"
          rows={6}
          value={text}
          placeholder={'Example:\nIncluded: visual inspection, function test and certificate.\nExcluded: repair work, spare parts, crane hire and transport.'}
          onChange={(e) => setText(e.target.value)}
        />
      </label>
      <Msg msg={msg} error={error} />
      <div className="ceo-btn-row">
        <button type="button" className="ceo-btn" disabled={busy} onClick={save}>
          {busy ? 'Saving…' : 'Save scope & exclusions'}
        </button>
      </div>
    </Panel>
  );
}

// --- Inspectors & signatures -----------------------------------------------

function loadImage(url) {
  return new Promise((resolve, reject) => {
    const img = new Image();
    img.onload = () => resolve(img);
    img.onerror = () => reject(new Error('That file is not a readable image.'));
    img.src = url;
  });
}

// Downscale in the browser: max 600px wide (and 300px tall, signatures
// are wide and short), PNG, kept under the server's 300KB dataUrl limit.
async function fileToSignatureDataUrl(file) {
  if (!file || !String(file.type || '').startsWith('image/')) {
    throw new Error('Choose an image file (PNG or JPG) for the signature.');
  }
  const url = URL.createObjectURL(file);
  try {
    const img = await loadImage(url);
    for (const maxWidth of [600, 450, 320]) {
      const scale = Math.min(1, maxWidth / img.naturalWidth, 300 / img.naturalHeight);
      const w = Math.max(1, Math.round(img.naturalWidth * scale));
      const h = Math.max(1, Math.round(img.naturalHeight * scale));
      const canvas = document.createElement('canvas');
      canvas.width = w;
      canvas.height = h;
      canvas.getContext('2d').drawImage(img, 0, 0, w, h);
      const dataUrl = canvas.toDataURL('image/png');
      if (dataUrl.length < 300000) return dataUrl;
    }
    throw new Error('Signature image is still too large after resizing. Crop it tightly and try again.');
  } finally {
    URL.revokeObjectURL(url);
  }
}

function SignaturesSection({ ext, saveSection }) {
  const [inspectors, setInspectors] = useState(null); // null = loading
  const [loadError, setLoadError] = useState('');
  const [extraNames, setExtraNames] = useState([]);
  const [newName, setNewName] = useState('');
  const [roles, setRoles] = useState({});
  const [pending, setPending] = useState({}); // key -> dataUrl (not saved yet)
  const [busyKey, setBusyKey] = useState('');
  const { msg, error, run, setMsg, setError } = useSave(saveSection);

  useEffect(() => {
    let alive = true;
    loadCeoData('inspectors')
      .then((items) => { if (alive) setInspectors(items); })
      .catch((e) => {
        if (!alive) return;
        setInspectors([]);
        setLoadError('Could not load the inspector list (' + e.message + '). Saved signatures are still shown below.');
      });
    return () => { alive = false; };
  }, []);

  // One row per inspector, plus anyone who already has a signature or was
  // added by name here (e.g. a verifier who is not an inspector).
  const rows = useMemo(() => {
    const byKey = new Map();
    for (const item of inspectors || []) {
      const name = String(item.name || '').trim();
      if (name) byKey.set(name.toLowerCase(), { key: name.toLowerCase(), name, inspector: true });
    }
    for (const [key, sig] of Object.entries(ext.signatures)) {
      if (!byKey.has(key)) byKey.set(key, { key, name: sig.name || key, inspector: false });
    }
    for (const name of extraNames) {
      const key = name.toLowerCase();
      if (!byKey.has(key)) byKey.set(key, { key, name, inspector: false });
    }
    return [...byKey.values()].sort((a, b) => a.name.localeCompare(b.name));
  }, [inspectors, ext.signatures, extraNames]);

  async function onFile(key, file) {
    setMsg(''); setError('');
    try {
      const dataUrl = await fileToSignatureDataUrl(file);
      setPending((prev) => ({ ...prev, [key]: dataUrl }));
      setMsg('Signature image ready — press Save signature to store it.');
    } catch (e) {
      setError(e.message || 'Could not read that image.');
    }
  }

  async function saveSignature(row) {
    const existing = ext.signatures[row.key];
    const dataUrl = pending[row.key] || (existing && existing.dataUrl) || '';
    if (!dataUrl) {
      setError('Choose a signature image for ' + row.name + ' first.');
      return;
    }
    const role = roles[row.key] || (existing && existing.role) || 'inspector';
    setBusyKey(row.key);
    const saved = await run(
      { signatures: { [row.key]: { name: row.name, role, dataUrl } } },
      'Signature saved for ' + row.name + '.',
    );
    setBusyKey('');
    if (saved) {
      setPending((prev) => { const next = { ...prev }; delete next[row.key]; return next; });
    }
  }

  async function removeSignature(row) {
    if (!window.confirm('Remove the saved signature for ' + row.name + '?')) return;
    setBusyKey(row.key);
    const saved = await run(
      { signatures: { [row.key]: null } },
      'Signature removed for ' + row.name + '.',
    );
    setBusyKey('');
    if (saved) {
      setPending((prev) => { const next = { ...prev }; delete next[row.key]; return next; });
      setExtraNames((prev) => prev.filter((n) => n.toLowerCase() !== row.key));
    }
  }

  function addName() {
    const name = newName.trim();
    if (!name) { setError('Type a name first.'); return; }
    if (rows.some((r) => r.key === name.toLowerCase())) {
      setError(name + ' is already in the list below.');
      return;
    }
    setError('');
    setExtraNames((prev) => [...prev, name]);
    setNewName('');
  }

  return (
    <Panel
      id="inspectors-signatures"
      title="Inspectors & signatures"
      note="Upload each inspector's signature image. It is resized in your browser (max 600px wide) before saving. Choose whether the person signs as inspector or verifier."
    >
      {inspectors === null && <p className="ceo-note">Loading inspectors…</p>}
      {loadError && <p className="ceo-form-error set-msg" role="alert">{loadError}</p>}
      {inspectors !== null && rows.length === 0 && (
        <p className="ceo-note">No inspectors yet. Add inspectors first, or add a name below.</p>
      )}
      <div className="set-sig-list">
        {rows.map((row) => {
          const existing = ext.signatures[row.key];
          const preview = pending[row.key] || (existing && existing.dataUrl) || '';
          const role = roles[row.key] || (existing && existing.role) || 'inspector';
          const rowBusy = busyKey === row.key;
          return (
            <div key={row.key} className="set-sig-row">
              <div className="set-sig-who">
                <b>{row.name}</b>
                <span className="set-service-meta">
                  {row.inspector ? 'Inspector' : 'Signature only'}
                  {existing && existing.dataUrl
                    ? <span className="set-badge ok">Signature saved</span>
                    : <span className="set-badge warn">No signature</span>}
                  {pending[row.key] && <span className="set-badge warn">Not saved yet</span>}
                </span>
              </div>
              <div className="set-sig-preview">
                {preview
                  ? <img src={preview} alt={'Signature of ' + row.name} />
                  : <span>No image</span>}
              </div>
              <div className="set-sig-controls">
                <select
                  className="set-select"
                  value={role}
                  aria-label={'Role for ' + row.name}
                  onChange={(e) => setRoles((prev) => ({ ...prev, [row.key]: e.target.value }))}
                >
                  <option value="inspector">Inspector</option>
                  <option value="verifier">Verifier</option>
                </select>
                <label className="ceo-btn small ghost set-file-btn">
                  {preview ? 'Replace image' : 'Upload image'}
                  <input
                    type="file"
                    accept="image/*"
                    hidden
                    aria-label={'Signature image for ' + row.name}
                    onChange={(e) => {
                      const file = e.target.files && e.target.files[0];
                      e.target.value = '';
                      if (file) onFile(row.key, file);
                    }}
                  />
                </label>
                <button
                  type="button"
                  className="ceo-btn small"
                  disabled={rowBusy || (!pending[row.key] && !(existing && roles[row.key] && roles[row.key] !== existing.role))}
                  onClick={() => saveSignature(row)}
                >
                  {rowBusy ? 'Saving…' : 'Save signature'}
                </button>
                {existing && (
                  <button
                    type="button"
                    className="ceo-btn small danger"
                    disabled={rowBusy}
                    onClick={() => removeSignature(row)}
                  >
                    Remove
                  </button>
                )}
              </div>
            </div>
          );
        })}
      </div>
      <div className="set-toolbar" style={{ marginTop: 14 }}>
        <input
          className="set-search"
          value={newName}
          placeholder="Add a signature for another name (e.g. verifier)…"
          aria-label="Name for a new signature"
          onChange={(e) => setNewName(e.target.value)}
          onKeyDown={(e) => { if (e.key === 'Enter') { e.preventDefault(); addName(); } }}
        />
        <button type="button" className="ceo-btn ghost" onClick={addName}>Add name</button>
      </div>
      <Msg msg={msg} error={error} />
    </Panel>
  );
}

// --- Certificate numbering ---------------------------------------------------

const NUMBERING_ROWS = [
  ['equipmentPrefix', 'equipmentNext', 'equipmentNextSafe', 'Equipment certificates'],
  ['operatorPrefix', 'operatorNext', 'operatorNextSafe', 'Operator cards'],
  ['welderPrefix', 'welderNext', 'welderNextSafe', 'Welder cards'],
  ['invoicePrefix', 'invoiceNext', 'invoiceNextSafe', 'Invoices'],
  ['quotePrefix', 'quoteNext', 'quoteNextSafe', 'Quotations'],
];

function numberingDraft(numbering) {
  const out = {};
  for (const [prefixKey, nextKey] of NUMBERING_ROWS) {
    out[prefixKey] = numbering[prefixKey] || '';
    out[nextKey] = numbering[nextKey] == null ? '' : String(numbering[nextKey]);
  }
  return out;
}

function NumberingSection({ ext, facts, saveSection }) {
  const [draft, setDraft] = useState(() => numberingDraft(ext.numbering));
  const { busy, msg, error, run, setError } = useSave(saveSection);

  async function save() {
    const numbering = {};
    for (const [prefixKey, nextKey, , label] of NUMBERING_ROWS) {
      numbering[prefixKey] = draft[prefixKey].trim();
      const text = draft[nextKey].trim();
      if (text === '') {
        numbering[nextKey] = null;
      } else if (!/^\d+$/.test(text) || Number(text) <= 0) {
        setError('Next number for ' + label + ' must be a whole number above 0, or blank.');
        return;
      } else {
        numbering[nextKey] = Number(text);
      }
    }
    const saved = await run({ numbering }, 'Numbering saved.');
    if (saved) setDraft(numberingDraft(saved.numbering));
  }

  return (
    <Panel
      id="numbering"
      title="Certificate numbering"
      note="Prefix and next number for each document type. Blank next number = automatic. The safe next number is worked out from existing records, so a number is never reused — if you enter a lower number, it is raised to the safe value when saving."
    >
      <div className="set-num-head" aria-hidden="true">
        <span>Document</span><span>Prefix</span><span>Next number</span><span>Safe next</span>
      </div>
      {NUMBERING_ROWS.map(([prefixKey, nextKey, safeKey, label]) => {
        const safe = facts && typeof facts[safeKey] === 'number' ? facts[safeKey] : null;
        const entered = draft[nextKey].trim();
        const belowSafe = safe !== null && /^\d+$/.test(entered) && Number(entered) < safe;
        return (
          <div key={nextKey} className="set-num-row">
            <span className="set-num-label">{label}</span>
            <input
              className="set-input"
              value={draft[prefixKey]}
              aria-label={'Prefix for ' + label}
              onChange={(e) => setDraft({ ...draft, [prefixKey]: e.target.value })}
            />
            <input
              className="set-input"
              value={draft[nextKey]}
              inputMode="numeric"
              placeholder="Automatic"
              aria-label={'Next number for ' + label}
              onChange={(e) => setDraft({ ...draft, [nextKey]: e.target.value })}
            />
            <span className="set-num-safe">
              {safe === null ? 'Not available' : draft[prefixKey].trim() + safe}
            </span>
            {belowSafe && (
              <p className="set-warning">
                Warning: {entered} is below the safe next number {safe}. Numbers already used
                cannot be reused, so saving will raise it to {safe}.
              </p>
            )}
          </div>
        );
      })}
      {!facts && (
        <p className="ceo-note">Safe next numbers could not be loaded right now. You can still save prefixes; the server checks numbers again when saving.</p>
      )}
      <Msg msg={msg} error={error} />
      <div className="ceo-btn-row">
        <button type="button" className="ceo-btn" disabled={busy} onClick={save}>
          {busy ? 'Saving…' : 'Save numbering'}
        </button>
      </div>
    </Panel>
  );
}

// --- Team: employees & permissions -------------------------------------------

function EmployeesSection({ teamStatus }) {
  return (
    <Panel
      id="employees"
      title="Employees"
      note="Employee logins are created and managed in Team & accounts. Employees see only their own cards unless you allow more below."
    >
      {teamStatus === null && <p className="ceo-note">Checking employee accounts…</p>}
      {teamStatus && teamStatus.rulesNeeded && (
        <>
          <p className="ceo-note">
            Not set up yet: the Firestore rule for employee logins is missing. Add this block in
            Firebase console → Firestore Database → Rules, inside
            match /databases/{'{database}'}/documents, then publish:
          </p>
          <pre className="ceo-pre">{EMPLOYEES_RULES_SNIPPET}</pre>
        </>
      )}
      {teamStatus && teamStatus.ok && Array.isArray(teamStatus.employees) && (
        <p className="ceo-note">
          {teamStatus.employees.length} employee login(s) exist
          ({teamStatus.employees.filter((e) => e.active).length} active).
        </p>
      )}
      {teamStatus && !teamStatus.ok && !teamStatus.rulesNeeded && (
        <p className="ceo-note">Could not check the employee setup. Open Team &amp; accounts to try again.</p>
      )}
      <div className="ceo-btn-row">
        <Link className="ceo-btn" href="/dashboard/ceo/team">Open Team &amp; accounts</Link>
      </div>
    </Panel>
  );
}

const PERMISSION_ROWS = [
  ['employeeQuotes', 'Employees can work on quotations', 'Off = quotations stay CEO-only.'],
  ['employeeInvoices', 'Employees can work on invoices', 'Off = invoices stay CEO-only.'],
  ['employeePayments', 'Employees can work on payments', 'Off = payments stay CEO-only.'],
  ['employeeSettings', 'Employees can open Settings', 'Off = Settings stays CEO-only. Bank accounts are never shown to employees.'],
];

function PermissionsSection({ ext, saveSection }) {
  const [values, setValues] = useState(() => ({ ...ext.permissions }));
  const { busy, msg, error, run } = useSave(saveSection);
  async function save() {
    const saved = await run({ permissions: values }, 'Permissions saved.');
    if (saved) setValues({ ...saved.permissions });
  }
  return (
    <Panel
      id="permissions"
      title="Permissions"
      note="What employee logins are allowed to do. Everything off is the safest setting and matches how the dashboard works today."
    >
      {PERMISSION_ROWS.map(([key, label, note]) => (
        <Toggle
          key={key}
          label={label}
          note={note}
          checked={values[key]}
          disabled={busy}
          onChange={(v) => setValues({ ...values, [key]: v })}
        />
      ))}
      <Msg msg={msg} error={error} />
      <div className="ceo-btn-row">
        <button type="button" className="ceo-btn" disabled={busy} onClick={save}>
          {busy ? 'Saving…' : 'Save permissions'}
        </button>
      </div>
    </Panel>
  );
}

// --- Communication -----------------------------------------------------------

const TEMPLATE_ROWS = [
  ['reminder', 'Certificate expiry reminder'],
  ['statement', 'Payment / statement reminder'],
  ['welcome', 'Welcome message'],
];

function fillTemplate(text, companyPhone) {
  const sample = {
    name: 'Customer',
    certNo: 'IRC1234567',
    expiryDate: '2027-12-31',
    amount: '1,000',
    phone: companyPhone || '+966 50 962 4697',
  };
  return String(text || '').replace(/\{(\w+)\}/g, (m, key) => (key in sample ? sample[key] : m));
}

function WhatsappSection({ ext, saveSection, companyPhone }) {
  const [templates, setTemplates] = useState(() => ({ ...ext.whatsappTemplates }));
  const { busy, msg, error, run, setMsg, setError } = useSave(saveSection);

  async function save() {
    const saved = await run({ whatsappTemplates: templates }, 'WhatsApp templates saved.');
    if (saved) setTemplates({ ...saved.whatsappTemplates });
  }

  async function copyPreview(key, label) {
    const text = fillTemplate(templates[key], companyPhone);
    setMsg(''); setError('');
    try {
      if (navigator.clipboard && navigator.clipboard.writeText) {
        await navigator.clipboard.writeText(text);
      } else {
        const ta = document.createElement('textarea');
        ta.value = text;
        document.body.appendChild(ta);
        ta.select();
        document.execCommand('copy');
        ta.remove();
      }
      setMsg(label + ' preview copied. Paste it into WhatsApp and change the sample details.');
    } catch {
      setError('Copy failed in this browser. Select the preview text and copy it manually.');
    }
  }

  return (
    <Panel
      id="whatsapp-templates"
      title="WhatsApp templates"
      note="Ready messages for WhatsApp. Use placeholders {name}, {certNo}, {expiryDate}, {amount} and {phone} — they are filled with sample details in the preview. Copy copies the preview text."
    >
      {TEMPLATE_ROWS.map(([key, label]) => (
        <div key={key} className="set-template">
          <label className="set-field set-field-wide">
            {label}
            <textarea
              className="set-textarea"
              rows={3}
              value={templates[key]}
              onChange={(e) => setTemplates({ ...templates, [key]: e.target.value })}
            />
          </label>
          <div className="set-preview">
            <span className="set-preview-label">Preview with sample details</span>
            <p>{fillTemplate(templates[key], companyPhone)}</p>
          </div>
          <div className="ceo-btn-row" style={{ marginTop: 8 }}>
            <button type="button" className="ceo-btn small ghost" onClick={() => copyPreview(key, label)}>
              Copy preview
            </button>
          </div>
        </div>
      ))}
      <Msg msg={msg} error={error} />
      <div className="ceo-btn-row">
        <button type="button" className="ceo-btn" disabled={busy} onClick={save}>
          {busy ? 'Saving…' : 'Save templates'}
        </button>
      </div>
    </Panel>
  );
}

const NOTIFICATION_ROWS = [
  ['expiry', 'Certificate expiry alerts', 'Warn before certificates expire.'],
  ['payment', 'Payment alerts', 'Warn about unpaid or overdue invoices.'],
  ['job', 'Job / order alerts', 'Warn about new or delayed jobs.'],
  ['stickerLow', 'Low sticker stock alert', 'Warn when available stickers run low.'],
  ['summary', 'Daily summary', 'One summary of the day instead of many alerts.'],
];

function NotificationsSection({ ext, saveSection }) {
  const [values, setValues] = useState(() => ({ ...ext.notifications }));
  const { busy, msg, error, run } = useSave(saveSection);
  async function save() {
    const saved = await run({ notifications: values }, 'Notification settings saved.');
    if (saved) setValues({ ...saved.notifications });
  }
  return (
    <Panel
      id="notifications"
      title="Notifications"
      note="Choose which alerts the dashboard should show. Turning an alert off only hides that alert; it does not change any record."
    >
      {NOTIFICATION_ROWS.map(([key, label, note]) => (
        <Toggle
          key={key}
          label={label}
          note={note}
          checked={values[key]}
          disabled={busy}
          onChange={(v) => setValues({ ...values, [key]: v })}
        />
      ))}
      <Msg msg={msg} error={error} />
      <div className="ceo-btn-row">
        <button type="button" className="ceo-btn" disabled={busy} onClick={save}>
          {busy ? 'Saving…' : 'Save notifications'}
        </button>
      </div>
    </Panel>
  );
}

function CardSyncSection({ ext, facts, saveSection, refreshSettings }) {
  const [checking, setChecking] = useState(false);
  const { busy, msg, error, run, setError } = useSave(saveSection);
  const sync = ext.cardSync || {};
  const lastDate = sync.lastSyncAt ? new Date(sync.lastSyncAt) : null;
  const lastText = lastDate && !Number.isNaN(lastDate.getTime())
    ? lastDate.toLocaleString()
    : '';

  async function markChecked() {
    setChecking(true);
    setError('');
    let count = facts && typeof facts.recordCount === 'number' ? facts.recordCount : null;
    try {
      const fresh = await refreshSettings();
      if (fresh && fresh.facts && typeof fresh.facts.recordCount === 'number') {
        count = fresh.facts.recordCount;
      }
    } catch (e) {
      setChecking(false);
      setError('Could not check the records just now (' + e.message + '). Nothing was marked.');
      return;
    }
    if (count === null) {
      setChecking(false);
      setError('Record count is not available right now, so the check was not marked.');
      return;
    }
    await run(
      {
        cardSync: {
          lastSyncAt: new Date().toISOString(),
          lastSyncBy: 'CEO',
          lastSyncCount: count,
        },
      },
      'Sync check marked: ' + count + ' CEO portal record(s).',
    );
    setChecking(false);
  }

  return (
    <Panel
      id="card-sync"
      title="Card website sync"
      note="Cards and certificates verify live by QR code at gulftechnicalinspection.com/verification — the website reads the same records as this dashboard, so there is nothing to push or upload. This button only records that you checked the record count."
    >
      <p className="ceo-note">
        {lastText
          ? 'Last checked ' + lastText + ' by ' + (sync.lastSyncBy || 'CEO')
            + ' — ' + (sync.lastSyncCount || 0) + ' record(s) at that time.'
          : 'No sync check marked yet.'}
        {facts && typeof facts.recordCount === 'number'
          ? ' CEO portal records now: ' + facts.recordCount + '.'
          : ''}
      </p>
      <Msg msg={msg} error={error} />
      <div className="ceo-btn-row">
        <button type="button" className="ceo-btn" disabled={busy || checking} onClick={markChecked}>
          {busy || checking ? 'Checking…' : 'Mark sync checked'}
        </button>
        <a
          className="ceo-btn ghost"
          href="https://gulftechnicalinspection.com/verification"
          target="_blank"
          rel="noreferrer"
        >
          Open verification page
        </a>
      </div>
    </Panel>
  );
}

// --- Tools -------------------------------------------------------------------

function PriceListSection({ ext, saveSection }) {
  const [preview, setPreview] = useState(null); // { services, count, errors, fileName }
  const { busy, msg, error, run, setMsg, setError } = useSave(saveSection);

  function exportCsv() {
    // BOM so Excel opens Arabic names correctly.
    downloadText('gti-price-list.csv', '\uFEFF' + servicesToCsv(ext.services), 'text/csv;charset=utf-8');
    setMsg('Price list downloaded (saved prices only — save changed rows above first).');
    setError('');
  }

  async function onFile(file) {
    setMsg(''); setError(''); setPreview(null);
    try {
      const text = await file.text();
      const parsed = parseServicesCsv(text);
      if (!parsed.ok) {
        setError(parsed.error || 'That file could not be read as a price list.');
        return;
      }
      setPreview({ ...parsed, fileName: file.name });
    } catch {
      setError('Could not read that file. Choose the CSV exported from here.');
    }
  }

  async function confirmImport() {
    if (!preview) return;
    const saved = await run(
      { services: preview.services },
      'Price list imported: ' + preview.count + ' service(s) updated.',
    );
    if (saved) setPreview(null);
  }

  return (
    <Panel
      id="price-list-tools"
      title="Price list tools"
      note="Export all services and prices to a CSV file (opens in Excel), edit it there, then import it back. Import updates the services in the file; services not in the file stay as they are."
    >
      <div className="ceo-btn-row" style={{ marginTop: 0 }}>
        <button type="button" className="ceo-btn" onClick={exportCsv}>
          Export price list (CSV)
        </button>
        <label className="ceo-btn ghost set-file-btn">
          Import price list (CSV)…
          <input
            type="file"
            accept=".csv,text/csv"
            hidden
            aria-label="Import price list CSV file"
            onChange={(e) => {
              const file = e.target.files && e.target.files[0];
              e.target.value = '';
              if (file) onFile(file);
            }}
          />
        </label>
      </div>
      {preview && (
        <div className="set-preview" style={{ marginTop: 14 }}>
          <span className="set-preview-label">Import preview — {preview.fileName}</span>
          <p>
            {preview.count} service(s) ready to update.
            {preview.errors.length > 0
              ? ' ' + preview.errors.length + ' row(s) will be skipped:'
              : ' No errors.'}
          </p>
          {preview.errors.length > 0 && (
            <ul className="set-error-list">
              {preview.errors.slice(0, 20).map((e, i) => <li key={i + '-' + e}>{e}</li>)}
              {preview.errors.length > 20 && <li>…and {preview.errors.length - 20} more</li>}
            </ul>
          )}
          <div className="ceo-btn-row">
            <button type="button" className="ceo-btn" disabled={busy || preview.count === 0} onClick={confirmImport}>
              {busy ? 'Importing…' : 'Confirm import'}
            </button>
            <button type="button" className="ceo-btn ghost" disabled={busy} onClick={() => setPreview(null)}>
              Cancel
            </button>
          </div>
        </div>
      )}
      <Msg msg={msg} error={error} />
    </Panel>
  );
}

// Same template the Import page accepts (app/dashboard/import/page.js).
const CARDS_TEMPLATE = 'name,iqama,employeeNo,company,trade,certNo,stickerNo,referenceId,issueDate,expiryDate,examiner,city\nAhmed Ali,2000000000,NA,Example Company,Bulldozer Operator,IRC2000000,STK-2000000,IRC2000000,2026-12-01,2027-11-30,Mehtab Ur Rahman,Dammam';

function ImportExcelSection() {
  const [msg, setMsg] = useState('');
  return (
    <Panel
      id="import-excel"
      title="Import from Excel"
      note="Add many cards at once from a spreadsheet. In Excel, fill the template, then Save As CSV and upload that CSV on the import page. Each row becomes one saved card and certificate."
    >
      <Msg msg={msg} error="" />
      <div className="ceo-btn-row" style={{ marginTop: 0 }}>
        <button
          type="button"
          className="ceo-btn ghost"
          onClick={() => {
            downloadText('gti-cards-template.csv', CARDS_TEMPLATE, 'text/csv;charset=utf-8');
            setMsg('Template downloaded. Open it in Excel, fill your rows, save as CSV, then import.');
          }}
        >
          Download template (CSV)
        </button>
        <Link className="ceo-btn" href="/dashboard/import">Open import page</Link>
      </div>
    </Panel>
  );
}

function RegenerateSection({ refreshSettings }) {
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState('');
  const [error, setError] = useState('');

  async function recheck() {
    if (!window.confirm(
      'Cards and certificates are printed live from each saved record, so there is nothing to regenerate and nothing will be changed or deleted. Re-check the record count now?',
    )) return;
    setBusy(true); setMsg(''); setError('');
    try {
      const fresh = await refreshSettings();
      const count = fresh && fresh.facts && typeof fresh.facts.recordCount === 'number'
        ? fresh.facts.recordCount
        : null;
      setMsg(count === null
        ? 'Records re-checked. Open a certificate below to print it with the latest details.'
        : 'Records re-checked: ' + count + ' record(s). Every card/certificate prints live from its record, so latest company details, signatures and wording apply automatically.');
    } catch (e) {
      setError('Could not re-check records (' + e.message + '). Nothing was changed.');
    } finally {
      setBusy(false);
    }
  }

  return (
    <Panel
      id="regenerate"
      title="Regenerate certificates"
      note="There is no stored certificate file to rebuild: each card and certificate is rendered live from its saved record when you open or print it. After changing company details, signatures or wording, just open the certificate again — it already shows the new details. Nothing here deletes or rewrites records."
    >
      <Msg msg={msg} error={error} />
      <div className="ceo-btn-row" style={{ marginTop: 0 }}>
        <button type="button" className="ceo-btn" disabled={busy} onClick={recheck}>
          {busy ? 'Checking…' : 'Re-check records'}
        </button>
        <Link className="ceo-btn ghost" href="/dashboard/ceo/certificates">
          Open cards &amp; certificates
        </Link>
      </div>
    </Panel>
  );
}

function normalizeChecks(checks) {
  if (Array.isArray(checks)) {
    return checks.map((c, i) => {
      if (c && typeof c === 'object') {
        return {
          name: c.name || c.label || c.check || 'Check ' + (i + 1),
          ok: typeof c.ok === 'boolean' ? c.ok : /^(ok|pass|passed|healthy|true)$/i.test(String(c.status || '')),
          detail: c.detail || c.message || c.value || '',
        };
      }
      return { name: String(c), ok: true, detail: '' };
    });
  }
  if (checks && typeof checks === 'object') {
    return Object.entries(checks).map(([name, v]) => {
      if (v && typeof v === 'object') {
        return {
          name,
          ok: typeof v.ok === 'boolean' ? v.ok : /^(ok|pass|passed|healthy|true)$/i.test(String(v.status || '')),
          detail: v.detail || v.message || '',
        };
      }
      return { name, ok: v === true || /^(ok|pass|passed|healthy)$/i.test(String(v)), detail: typeof v === 'string' ? v : '' };
    });
  }
  return [];
}

function SystemSection() {
  const [health, setHealth] = useState(null);
  const [healthBusy, setHealthBusy] = useState(false);
  const [backupBusy, setBackupBusy] = useState(false);
  const [msg, setMsg] = useState('');
  const [error, setError] = useState('');

  async function runHealth() {
    setHealthBusy(true); setMsg(''); setError(''); setHealth(null);
    try {
      const r = await fetch('/dashboard/api/system/health', { credentials: 'same-origin' });
      const j = await r.json().catch(() => null);
      if (!r.ok || !j) {
        throw new Error((j && j.error) || 'Health check failed (' + r.status + ').');
      }
      setHealth(j);
    } catch (e) {
      setError(e.message || 'Health check failed. Try again.');
    } finally {
      setHealthBusy(false);
    }
  }

  async function downloadBackup() {
    setBackupBusy(true); setMsg(''); setError('');
    try {
      const r = await fetch('/dashboard/api/system/backup', { credentials: 'same-origin' });
      if (!r.ok) {
        const j = await r.json().catch(() => null);
        throw new Error((j && j.error) || 'Backup failed (' + r.status + ').');
      }
      const blob = await r.blob();
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = 'gti-backup-' + new Date().toISOString().slice(0, 10) + '.json';
      a.click();
      URL.revokeObjectURL(url);
      setMsg('Backup downloaded (' + Math.max(1, Math.round(blob.size / 1024)) + ' KB). Keep this file safe — it contains company data.');
    } catch (e) {
      setError(e.message || 'Backup failed. Try again.');
    } finally {
      setBackupBusy(false);
    }
  }

  const checks = health ? normalizeChecks(health.checks) : [];
  const counts = health && health.counts && typeof health.counts === 'object'
    ? Object.entries(health.counts)
    : [];

  return (
    <Panel
      id="system-health"
      title="System health & backup"
      note="Check the dashboard system, and download a backup file of the CEO portal data (only records generated in this portal). CEO only — keep the backup file private."
    >
      <div className="ceo-btn-row" style={{ marginTop: 0 }}>
        <button type="button" className="ceo-btn" disabled={healthBusy} onClick={runHealth}>
          {healthBusy ? 'Checking…' : 'Run health check'}
        </button>
        <button type="button" className="ceo-btn ghost" disabled={backupBusy} onClick={downloadBackup}>
          {backupBusy ? 'Preparing…' : 'Download backup (JSON)'}
        </button>
      </div>
      {health && (
        <div className="set-preview" style={{ marginTop: 14 }}>
          <span className="set-preview-label">Health check result</span>
          <p>
            <span className={'set-badge ' + (health.ok ? 'ok' : 'bad')}>
              {health.ok ? 'System OK' : 'Problems found'}
            </span>
          </p>
          {checks.length > 0 && (
            <ul className="set-health-list">
              {checks.map((c, i) => (
                <li key={i + '-' + c.name}>
                  <span className={'set-badge ' + (c.ok ? 'ok' : 'bad')}>{c.ok ? 'OK' : 'Check'}</span>
                  <span>{c.name}{c.detail ? ' — ' + c.detail : ''}</span>
                </li>
              ))}
            </ul>
          )}
          {counts.length > 0 && (
            <ul className="set-health-list">
              {counts.map(([name, value]) => (
                <li key={name}><span>{name}: <b>{String(value)}</b></span></li>
              ))}
            </ul>
          )}
          {checks.length === 0 && counts.length === 0 && (
            <p className="ceo-note">The health check answered without detail.</p>
          )}
        </div>
      )}
      <Msg msg={msg} error={error} />
    </Panel>
  );
}

// --- Hub ---------------------------------------------------------------------
// children = the Company details panel from the page (Business group).

export default function SettingsSections({
  ext, facts, saveSection, refreshSettings, teamStatus, companyPhone, children,
}) {
  return (
    <>
      <h3 className="set-group">Business</h3>
      {children}
      <ServicesSection ext={ext} saveSection={saveSection} />
      <BankSection ext={ext} saveSection={saveSection} />
      <WordingSection ext={ext} saveSection={saveSection} />
      <ScopeSection ext={ext} saveSection={saveSection} />

      <h3 className="set-group">Certificates</h3>
      <SignaturesSection ext={ext} saveSection={saveSection} />
      <NumberingSection ext={ext} facts={facts} saveSection={saveSection} />

      <h3 className="set-group">Team</h3>
      <EmployeesSection teamStatus={teamStatus} />
      <PermissionsSection ext={ext} saveSection={saveSection} />

      <h3 className="set-group">Communication</h3>
      <WhatsappSection ext={ext} saveSection={saveSection} companyPhone={companyPhone} />
      <NotificationsSection ext={ext} saveSection={saveSection} />
      <CardSyncSection
        ext={ext}
        facts={facts}
        saveSection={saveSection}
        refreshSettings={refreshSettings}
      />

      <h3 className="set-group">Tools</h3>
      <PriceListSection ext={ext} saveSection={saveSection} />
      <ImportExcelSection />
      <RegenerateSection refreshSettings={refreshSettings} />
      <SystemSection />
    </>
  );
}
