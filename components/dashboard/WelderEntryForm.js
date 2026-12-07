'use client';
import { useEffect, useState } from 'react';
import { loadCompanies, loadInspectors, addCompany, addInspector } from '../../lib/dashboard/store';
import { getSession } from '../../lib/dashboard/session';

/**
 * Welder-only entry form — separate from the operator EntryForm, modelled
 * on Inspectify's 'Add New Welder Card' modal. Almost every field is
 * required and most come prefilled with the standard welding values.
 * The Card No. is read-only and auto — it is GTI-<Symbol / I.D No.>,
 * the same GTI-<certNo> numbering the operator cards already use
 * (verificationCode in lib/dashboard/store). No new numbering scheme.
 */
function todayStr() {
  const d = new Date();
  const m = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return d.getFullYear() + '-' + m + '-' + day;
}

function addMonthsStr(iso, months) {
  if (!iso) return '';
  const parts = iso.split('-').map(Number);
  const d = new Date(parts[0], parts[1] - 1, parts[2]);
  const day = d.getDate();
  d.setMonth(d.getMonth() + months);
  // Clamp month-end overflow (e.g. 31 Aug + 6 months -> 28 Feb, not 3 Mar).
  if (d.getDate() < day) d.setDate(0);
  const m = String(d.getMonth() + 1).padStart(2, '0');
  const dd = String(d.getDate()).padStart(2, '0');
  return d.getFullYear() + '-' + m + '-' + dd;
}

export default function WelderEntryForm({ initial, submitLabel, onSubmit }) {
  const defaults = {
    name: '', iqama: '', company: '', examiner: 'Mehtab Ur Rahman',
    awsStandard: 'AWS D1.1', testingWoNo: '', symbolId: '',
    weldingProcess: 'SMAW', welderType: 'Manual', wpsNo: 'W/PR-01',
    pNo: 'Unlisted', diaThickness: '20mm Thk Plate X 8"0 x 8.18mm Pipe',
    rangeQualified: '3mm to unlimited thick max', testPosition: '4F-OVER HEAD',
    positionsQualified: 'F.H OH - FILLET', electrodeClass: 'E7018 R',
    fNo: '4', jointType: 'T (Plate To Pipe)', testMethod: 'Mechanical',
    placeOfIssue: '', issueDate: todayStr(), expiryDate: addMonthsStr(todayStr(), 6),
    status: 'Enabled', photo: null, createdBy: '',
  };
  const [form, setForm] = useState(() => {
    const remembered = typeof window !== 'undefined' ? (window.localStorage.getItem('gti-created-by') || '') : '';
    return { ...defaults, ...(initial || {}), createdBy: ((initial || {}).createdBy || remembered) };
  });
  const [companies, setCompanies] = useState([]);
  const [inspectors, setInspectors] = useState([]);
  const [newCompany, setNewCompany] = useState('');
  const [newInspector, setNewInspector] = useState('');
  const [showCompany, setShowCompany] = useState(false);
  const [showInspector, setShowInspector] = useState(false);
  const [photoMsg, setPhotoMsg] = useState('');
  const [expiryTouched, setExpiryTouched] = useState(false);
  // Double-click guard: while a save is in flight the button is disabled,
  // so one entry can never be saved twice (that made a duplicate card).
  const [saving, setSaving] = useState(false);
  // An employee is signed in under their own login name: "Created by" is
  // locked to that name, so their cards always land under them in the CEO
  // dashboard. The CEO still types the name by hand.
  const [lockedBy, setLockedBy] = useState(null);

  useEffect(() => {
    getSession().then((s) => {
      if (s && s.role === 'employee') {
        setLockedBy(s.name);
        setForm((f) => ({ ...f, createdBy: s.name }));
      }
    });
  }, []);

  useEffect(() => {
    loadCompanies().then(setCompanies);
    loadInspectors().then(setInspectors);
  }, []);

  function set(key, v) { setForm((f) => ({ ...f, [key]: v })); }

  // Expiry auto-follows Issue date (+ 6 months) until the user edits it.
  useEffect(() => {
    if (!expiryTouched && form.issueDate) set('expiryDate', addMonthsStr(form.issueDate, 6));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [form.issueDate]);

  // Welder photo: same handling as the operator form — small files stored
  // as-is, larger ones downscaled to max 300px wide so the data URL fits
  // in the Firestore record.
  function onPhoto(e) {
    const file = e.target.files && e.target.files[0];
    if (!file) return;
    if (!file.type.startsWith('image/')) { setPhotoMsg('Please choose an image file.'); return; }
    const reader = new FileReader();
    reader.onload = () => {
      const dataUrl = String(reader.result);
      if (file.size <= 200 * 1024) { set('photo', dataUrl); setPhotoMsg(''); return; }
      const img = new Image();
      img.onload = () => {
        const scale = Math.min(1, 300 / img.width);
        const canvas = document.createElement('canvas');
        canvas.width = Math.max(1, Math.round(img.width * scale));
        canvas.height = Math.max(1, Math.round(img.height * scale));
        const ctx = canvas.getContext('2d');
        ctx.drawImage(img, 0, 0, canvas.width, canvas.height);
        set('photo', canvas.toDataURL('image/jpeg', 0.85));
        setPhotoMsg('Photo resized to fit the card.');
      };
      img.onerror = () => setPhotoMsg('Could not read that image.');
      img.src = dataUrl;
    };
    reader.onerror = () => setPhotoMsg('Could not read that image.');
    reader.readAsDataURL(file);
  }

  function submit(e) {
    e.preventDefault();
    if (saving) return;
    setSaving(true);
    try { window.localStorage.setItem('gti-created-by', (form.createdBy || '').trim()); } catch { /* ignore */ }
    const symbol = String(form.symbolId || '').trim();
    try {
      const r = onSubmit({
        ...form,
        createdBy: lockedBy || form.createdBy,
        trade: 'Welder',
        recordType: 'welder',
        certNo: symbol,
        referenceId: symbol,
        employeeNo: 'NA',
        city: 'Dammam',
      });
      if (r && typeof r.then === 'function') r.catch(() => setSaving(false));
    } catch { setSaving(false); }
  }

  const cardNo = form.symbolId ? 'GTI-' + String(form.symbolId).trim() : 'GTI-…';

  return (
    <form className="form" onSubmit={submit}>
      <label>Welder Name *
        <input type="text" required value={form.name} onChange={(e) => set('name', e.target.value)} />
      </label>
      <label>Iqama / ID No. *
        <input type="text" required value={form.iqama} onChange={(e) => set('iqama', e.target.value)} />
      </label>

      <label>Company Name *
        <select required value={form.company} onChange={(e) => {
          if (e.target.value === '__add__') { setShowCompany(true); return; }
          setShowCompany(false); set('company', e.target.value);
        }}>
          <option value="">— Select company —</option>
          {companies.map((c) => <option key={c} value={c}>{c}</option>)}
          <option value="__add__">+ Add new company…</option>
        </select>
      </label>
      {showCompany && (
        <label>Add new company
          <span className="inline-add">
            <input type="text" value={newCompany} placeholder="Company name" onChange={(e) => setNewCompany(e.target.value)} />
            <button type="button" className="btn ghost" onClick={() => {
              if (!newCompany.trim()) return;
              addCompany(newCompany).then((list) => { setCompanies(list); }); set('company', newCompany.trim());
              setNewCompany(''); setShowCompany(false);
            }}>Add</button>
          </span>
        </label>
      )}

      <label>Examiner / Inspector Name *
        <select required value={form.examiner} onChange={(e) => {
          if (e.target.value === '__add__') { setShowInspector(true); return; }
          setShowInspector(false); set('examiner', e.target.value);
        }}>
          <option value="">— Select inspector —</option>
          {inspectors.map((n) => <option key={n} value={n}>{n}</option>)}
          <option value="__add__">+ Add new inspector…</option>
        </select>
      </label>
      {showInspector && (
        <label>Add new inspector
          <span className="inline-add">
            <input type="text" value={newInspector} placeholder="Inspector name" onChange={(e) => setNewInspector(e.target.value)} />
            <button type="button" className="btn ghost" onClick={() => {
              if (!newInspector.trim()) return;
              addInspector(newInspector).then((list) => { setInspectors(list); }); set('examiner', newInspector.trim());
              setNewInspector(''); setShowInspector(false);
            }}>Add</button>
          </span>
        </label>
      )}

      <label>Symbol / I.D No. *
        <input type="text" required value={form.symbolId} onChange={(e) => set('symbolId', e.target.value)} />
      </label>
      <label>Card No. (auto)
        <input type="text" readOnly value={cardNo} aria-readonly="true" style={{ background: '#f4f6f8' }} />
        <span style={{ fontWeight: 400, color: '#667085' }}>Auto — taken from the Symbol / I.D No. above.</span>
      </label>

      <label>AWS Standard *
        <input type="text" required value={form.awsStandard} onChange={(e) => set('awsStandard', e.target.value)} />
      </label>
      <label>Testing W.O No. *
        <input type="text" required value={form.testingWoNo} onChange={(e) => set('testingWoNo', e.target.value)} />
      </label>
      <label>Welding Process *
        <input type="text" required value={form.weldingProcess} onChange={(e) => set('weldingProcess', e.target.value)} />
      </label>
      <label>Type *
        <input type="text" required value={form.welderType} onChange={(e) => set('welderType', e.target.value)} />
      </label>
      <label>WPS No. *
        <input type="text" required value={form.wpsNo} onChange={(e) => set('wpsNo', e.target.value)} />
      </label>
      <label>P. No. *
        <input type="text" required value={form.pNo} onChange={(e) => set('pNo', e.target.value)} />
      </label>
      <label>Dia &amp; Thickness *
        <input type="text" required value={form.diaThickness} onChange={(e) => set('diaThickness', e.target.value)} />
      </label>
      <label>Range Qualified *
        <input type="text" required value={form.rangeQualified} onChange={(e) => set('rangeQualified', e.target.value)} />
      </label>
      <label>Test Position *
        <input type="text" required value={form.testPosition} onChange={(e) => set('testPosition', e.target.value)} />
      </label>
      <label>Positions Qualified *
        <input type="text" required value={form.positionsQualified} onChange={(e) => set('positionsQualified', e.target.value)} />
      </label>
      <label>Electrode Class *
        <input type="text" required value={form.electrodeClass} onChange={(e) => set('electrodeClass', e.target.value)} />
      </label>
      <label>F. No. *
        <input type="text" required value={form.fNo} onChange={(e) => set('fNo', e.target.value)} />
      </label>
      <label>Joint Type *
        <input type="text" required value={form.jointType} onChange={(e) => set('jointType', e.target.value)} />
      </label>
      <label>Test Method *
        <input type="text" required value={form.testMethod} onChange={(e) => set('testMethod', e.target.value)} />
      </label>
      <label>Place of Issue *
        <input type="text" required value={form.placeOfIssue} onChange={(e) => set('placeOfIssue', e.target.value)} />
      </label>
      <label>Status *
        <select required value={form.status} onChange={(e) => set('status', e.target.value)}>
          <option>Enabled</option>
          <option>Disabled</option>
        </select>
      </label>
      <label>Date of Issue *
        <input type="date" required value={form.issueDate} onChange={(e) => set('issueDate', e.target.value)} />
      </label>
      <label>Expiry Date *
        <input type="date" required value={form.expiryDate} onChange={(e) => { setExpiryTouched(true); set('expiryDate', e.target.value); }} />
        <span style={{ fontWeight: 400, color: '#667085' }}>Auto — Issue date + 6 months. You can change it.</span>
      </label>

      <label className="full">Welder photo (optional)
        <span style={{ display: 'flex', gap: 12, alignItems: 'center', flexWrap: 'wrap' }}>
          {form.photo && <img src={form.photo} alt="Welder photo preview" style={{ width: 72, height: 90, objectFit: 'cover', borderRadius: 8, border: '1px solid #cbd5e1' }} />}
          <input type="file" accept="image/*" onChange={onPhoto} style={{ border: 0, padding: 0 }} />
          {form.photo && <button type="button" className="btn ghost" onClick={() => { set('photo', null); setPhotoMsg(''); }}>Remove photo</button>}
        </span>
        {photoMsg && <span style={{ fontWeight: 400, color: '#667085' }}>{photoMsg}</span>}
        {!form.photo && <span style={{ fontWeight: 400, color: '#667085' }}>If no photo is added, the card shows the silhouette placeholder.</span>}
      </label>

      <label>Created by (your name)
        <input type="text" value={form.createdBy} placeholder="e.g. Mehtab" disabled={!!lockedBy} onChange={(e) => set('createdBy', e.target.value)} />
        {lockedBy
          ? <span style={{ fontWeight: 400, color: '#667085' }}>Signed in as {lockedBy} — new cards are saved under your name.</span>
          : <span style={{ fontWeight: 400, color: '#667085' }}>So the dashboard can show how many cards and certificates you created.</span>}
      </label>

      <div className="full"><button className="btn" type="submit" disabled={saving}>{saving ? 'Saving\u2026' : (submitLabel || 'Save')}</button></div>
    </form>
  );
}
