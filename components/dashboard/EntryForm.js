'use client';
import { useEffect, useRef, useState } from 'react';
import { loadCompanies, loadInspectors, addCompany, addInspector } from '../../lib/dashboard/store';
import { getSession } from '../../lib/dashboard/session';
import { FormHeader, FormTabs, FormSection, Checklist, ValidityPills, FormFooter, missingFields } from './FormChrome';

const CITIES = ['Dammam', 'Riyadh', 'Jeddah', 'Jubail', 'Neom', 'Jizan', 'RedSea'];

// Trade / operator options researched from the reference system's
// Neom employee records (40 distinct types) plus its training headings.
// 'Welding' is included because Sameer asked to change Bulldozer to Welding.
const TRADES = [
  'Asphalt Paver Operator', 'Backhoe Loader Operator', 'Boom Truck Operator',
  'Bulldozer Operator', 'Confined Space Attendant', 'Confined Space Blaster',
  'Confined Space Fire Watcher', 'Confined Space Gas Tester',
  'Confined Space Rescue and SCBA', 'Cutting Machine Operator',
  'Defensive Driving', 'Drilling Rig Machine Operator', 'Dump Truck Operator',
  'Excavator Operator', 'Fire Watcher', 'First Aider', 'Flagman',
  'Grader Operator', 'GRC Spray Applicator', 'Health & Safety Courses',
  'Lifting Training', 'Liquid Spraying Operator', 'Manlift Operator',
  'MEWP Operator', 'Mixer Operator', 'Mobile Crane Operator',
  'NDT Training', 'Operator Training & Certification', 'Personal Certifications',
  'Pneumatic Tyre Roller Operator', 'QHSE Training', 'Rigger Level III',
  'Rigging Training', 'Roller Compactor Operator',
  'Scaffolding Erector and Dismantler', 'Scaffolding Supervisor',
  'Ship Crane and Mobile Crane Operator', 'Skid Loader Operator',
  'Thread Machine Operator', 'Trailer Driver', 'Train the Trainer',
  'Truck Operator', 'Water Tanker Operator', 'Welder', 'Welding',
  'Welding Qualifications', 'Wheel Loader Operator', 'Work at Height',
  'Work Permit Coordinator', 'Work Permit Receiver',
];

/**
 * Shared entry form for New Entry and Edit.
 * Company and Examiner are dropdowns with an inline "add new" option,
 * exactly like the reference system's Company dropdown (+ Add Company).
 */
export default function EntryForm({ initial, submitLabel, onSubmit }) {
  const defaults = {
    name: '', iqama: '', employeeNo: 'NA', company: '', trade: '',
    certNo: '', stickerNo: '', referenceId: '',
    issueDate: '', expiryDate: '', examiner: 'Mehtab Ur Rahman', city: 'Dammam',
    modelLevel: '', description: '', checklist: {}, photo: null, createdBy: '',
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
  // Double-click guard: while a save is in flight the button is disabled,
  // so one entry can never be saved twice (that made a duplicate card).
  const [saving, setSaving] = useState(false);
  // An employee is signed in under their own login name: "Created by" is
  // locked to that name, so their cards always land under them in the CEO
  // dashboard. The CEO still types the name by hand.
  const [lockedBy, setLockedBy] = useState(null);
  const [errors, setErrors] = useState([]);
  const [checked, setChecked] = useState(false);
  const photoRef = useRef(null);
  const cameraRef = useRef(null);

  useEffect(() => {
    getSession().then((s) => {
      if (s && s.role === 'employee') {
        setLockedBy(s.name);
        setForm((f) => ({ ...f, createdBy: s.name }));
      }
    });
  }, []);
  // A trade that is not in the list (e.g. typed before the dropdown
  // existed) opens with the custom-trade box shown, so it is never lost.
  const [showTrade, setShowTrade] = useState(() => {
    const t = (initial || {}).trade || '';
    return t !== '' && !TRADES.includes(t);
  });

  useEffect(() => {
    loadCompanies().then(setCompanies);
    loadInspectors().then(setInspectors);
  }, []);

  function set(key, v) { setForm((f) => ({ ...f, [key]: v })); }

  // Operator photo: small files are stored as-is; larger ones are
  // downscaled in the browser to max 300px wide (JPEG) so the data URL
  // stays small enough to fit in the Firestore record.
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

  // Expiry is automatic: issue date + 12 months - 1 day (operator rule).
  function expiryFor(issue) {
    if (!issue) return '';
    const parts = issue.split('-').map(Number);
    const d = new Date(parts[0], parts[1] - 1, parts[2]);
    const day = d.getDate();
    d.setMonth(d.getMonth() + 12);
    if (d.getDate() < day) d.setDate(0);
    d.setDate(d.getDate() - 1);
    const m = String(d.getMonth() + 1).padStart(2, '0');
    const dd = String(d.getDate()).padStart(2, '0');
    return d.getFullYear() + '-' + m + '-' + dd;
  }
  function checkEntries() {
    const errs = missingFields(form, [
      ['name', 'Full Name'], ['iqama', 'Iqama / Passport / ID No.'],
      ['trade', 'Operator / Trade'], ['certNo', 'Certificate / IRC No.'],
      ['stickerNo', 'Sticker Number'], ['referenceId', 'Reference ID'],
      ['issueDate', 'Date of Issue'], ['company', 'Company Name'],
      ['examiner', 'Examiner / Inspector Name'],
    ]);
    setErrors(errs); setChecked(true);
    return errs;
  }

  function submit(e) {
    e.preventDefault();
    if (saving) return;
    if (checkEntries().length) return;
    setSaving(true);
    const payload = lockedBy ? { ...form, createdBy: lockedBy } : form;
    try { window.localStorage.setItem('gti-created-by', (payload.createdBy || '').trim()); } catch { /* ignore */ }
    try {
      const r = onSubmit(payload);
      if (r && typeof r.then === 'function') r.catch(() => setSaving(false));
    } catch { setSaving(false); }
  }

  const title = (form.trade || 'Operator') + ' Certificate';
  return (
    <form className="form cf-form" onSubmit={submit} noValidate>
      <FormHeader title={title} backHref="/dashboard/ceo/generate" />
      <FormTabs items={[
        { label: 'Client', href: '#cf-client', active: true },
        { label: title, href: '#cf-particulars' },
        { label: 'Bulk generate', href: '/dashboard/import' },
        { label: 'Checklist', href: '#cf-checklist' },
        { label: 'Owner & Examination', href: '#cf-owner' },
        { label: 'Dates & Sign-off', href: '#cf-dates' },
      ]} />

      <FormSection id="cf-client" title="Client">
        <label>Client / Company Name *
          <select required value={form.company} onChange={(e) => {
            if (e.target.value === '__add__') { setShowCompany(true); return; }
            setShowCompany(false); set('company', e.target.value);
          }}>
            <option value="">Select client…</option>
            {companies.map((c) => <option key={c} value={c}>{c}</option>)}
            <option value="__add__">+ Add new company…</option>
          </select>
        </label>
        <label>City / Project location
          <select value={form.city} onChange={(e) => set('city', e.target.value)}>
            {CITIES.map((c) => <option key={c}>{c}</option>)}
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
      </FormSection>

      <FormSection id="cf-particulars" title={(form.trade || 'Operator') + ' particulars'}>
        <label>Certificate / IRC No. *
          <input type="text" required value={form.certNo} onChange={(e) => set('certNo', e.target.value)} />
        </label>
        <label>Reference ID / Card No. *
          <input type="text" required value={form.referenceId} placeholder="e.g. IRC2633456" onChange={(e) => set('referenceId', e.target.value)} />
        </label>
        <label>Full Name *
          <input type="text" required value={form.name} onChange={(e) => set('name', e.target.value)} />
        </label>
        <label>Iqama / Passport / ID No. *
          <input type="text" required value={form.iqama} onChange={(e) => set('iqama', e.target.value)} />
        </label>
        <label>Employee No.
          <input type="text" value={form.employeeNo} onChange={(e) => set('employeeNo', e.target.value)} />
        </label>
        <label>Operator / Trade *
          <select required value={TRADES.includes(form.trade) ? form.trade : (form.trade ? '__custom__' : '')} onChange={(e) => {
            if (e.target.value === '__add__' || e.target.value === '__custom__') { setShowTrade(true); return; }
            setShowTrade(false); set('trade', e.target.value);
          }}>
            <option value="">— Select trade —</option>
            {TRADES.map((t) => <option key={t} value={t}>{t}</option>)}
            <option value="__custom__">Other (typed below)…</option>
            <option value="__add__">+ Add new trade…</option>
          </select>
        </label>
        {(showTrade || (form.trade !== '' && !TRADES.includes(form.trade))) && (
          <label>Trade (custom)
            <input type="text" required value={form.trade} placeholder="Type trade, e.g. Welding" onChange={(e) => set('trade', e.target.value)} />
          </label>
        )}
        <label>Sticker Number *
          <input type="text" required value={form.stickerNo} placeholder="e.g. STK-2633456" onChange={(e) => set('stickerNo', e.target.value)} />
        </label>
        <label>Equipment model / level
          <input type="text" value={form.modelLevel || ''} onChange={(e) => set('modelLevel', e.target.value)} />
        </label>
        <label className="full">Description of the activity
          <textarea rows={3} value={form.description || ''} placeholder="Work carried out / activity assessed" onChange={(e) => set('description', e.target.value)} />
        </label>
        <div className="full">
          <div className="cf-actions">
            <button type="button" className="cf-action" onClick={() => cameraRef.current && cameraRef.current.click()}>📷 Take photo</button>
            <button type="button" className="cf-action" onClick={() => photoRef.current && photoRef.current.click()}>⬆ Upload photos</button>
            <a className="cf-action" href="/dashboard/certificates">▤ Previous certificate</a>
            <a className="cf-action" href="/dashboard/search">⌕ Look up specs</a>
            {form.photo && <button type="button" className="cf-action" onClick={() => { set('photo', null); setPhotoMsg(''); }}>Remove photo</button>}
          </div>
          <input ref={cameraRef} type="file" accept="image/*" capture="environment" onChange={onPhoto} style={{ display: 'none' }} />
          <input ref={photoRef} type="file" accept="image/*" onChange={onPhoto} style={{ display: 'none' }} />
          <div className="cf-photo-row" style={{ marginTop: 12 }}>
            {form.photo && <img src={form.photo} alt="Operator photo preview" className="cf-photo-preview" />}
            <span className="cf-hint">{photoMsg || (form.photo ? 'Holder photo added.' : 'Holder photo (optional). If no photo is added, the card shows the silhouette placeholder.')}</span>
          </div>
        </div>
      </FormSection>

      <FormSection id="cf-checklist" title="Checklist" note="Every item is checked before the certificate is generated.">
        <Checklist
          items={[
            'Identity document checked against the holder (name and ID number)',
            'Holder photo matches the person named on the certificate',
            'Trade / equipment type confirmed for this certificate',
            'Training or assessment completed for the trade',
            'Certificate, sticker and reference numbers checked digit by digit',
            'Company and city confirmed with the client',
            'Issue date correct and expiry calculated (12 months)',
          ]}
          value={form.checklist}
          onChange={(v) => set('checklist', v)}
        />
      </FormSection>

      <FormSection id="cf-owner" title="Owner & Examination">
        <label>Owner business name
          <input type="text" readOnly value="Gulf Technical Inspection" />
        </label>
        <label>Business address
          <input type="text" readOnly value={(form.city || 'Dammam') + ', Saudi Arabia'} />
        </label>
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
        <label>Verified / created by (your name)
          <input type="text" value={form.createdBy} placeholder="e.g. Mehtab" disabled={!!lockedBy} onChange={(e) => set('createdBy', e.target.value)} />
          <span className="cf-hint">{lockedBy
            ? 'Signed in as ' + lockedBy + ' — new cards are saved under your name.'
            : 'So the dashboard can show how many cards and certificates you created.'}</span>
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
      </FormSection>

      <FormSection id="cf-dates" title="Dates & Sign-off">
        <label>Date of Issue *
          <input type="date" required value={form.issueDate} onChange={(e) => {
            const issue = e.target.value;
            setForm((f) => ({ ...f, issueDate: issue, expiryDate: expiryFor(issue) }));
          }} />
        </label>
        <label>Date of expiry (automatic)
          <input type="date" readOnly value={form.expiryDate} />
          <span className="cf-hint">Auto — issue date + 12 months − 1 day. Never typed by hand.</span>
        </label>
        <div className="full">
          <span className="cf-hint" style={{ display: 'block', marginBottom: 8 }}>Validity</span>
          <ValidityPills months={12} />
        </div>
      </FormSection>

      <FormSection id="cf-file" title="File generate — optional" note="The Card and the Certificate are generated from this saved record. For many people at once, use Bulk generate (CSV import).">
        <div className="full cf-actions">
          <a className="cf-action" href="/dashboard/import">Bulk generate (CSV import)</a>
          <a className="cf-action" href="/dashboard/certificates">Previous certificates</a>
        </div>
      </FormSection>

      <FormFooter
        errors={errors}
        checked={checked}
        onCheck={checkEntries}
        submitLabel={submitLabel || 'Generate certificate'}
        saving={saving}
      />
    </form>
  );
}
