'use client';
import { useEffect, useRef, useState } from 'react';
import { loadCompanies, loadInspectors, addCompany, addInspector, loadNextSticker, loadCertNumbers } from '../../lib/dashboard/store';
import { getSession } from '../../lib/dashboard/session';
import { FormHeader, FormTabs, FormSection, Checklist, ValidityPills, FormFooter, missingFields } from './FormChrome';
import { typeById } from '../../lib/dashboard/certificate-types';
import { loadExtendedSettings } from '../../lib/dashboard/settings-extended';
import { effectiveService, safeNextNumber } from '../../lib/dashboard/settings-extended-schema';

const WELDER_TYPE = typeById('op-welder');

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
    placeOfIssue: '', stickerNo: '', issueDate: todayStr(), expiryDate: addMonthsStr(todayStr(), 6),
    status: 'Enabled', checklist: {}, photo: null, createdBy: '', priceSar: '',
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
  const [saved, setSaved] = useState(false);
  // An employee is signed in under their own login name: "Created by" is
  // locked to that name, so their cards always land under them in the CEO
  // dashboard. The CEO still types the name by hand.
  const [lockedBy, setLockedBy] = useState(null);
  const [errors, setErrors] = useState([]);
  const [checked, setChecked] = useState(false);
  const [stickerHint, setStickerHint] = useState('');
  // Settings > Services & prices / Numbering (null until loaded; failure
  // returns defaults, so the form keeps today's behaviour).
  const [services, setServices] = useState(null);
  const [certHint, setCertHint] = useState('');
  const priceTouchedRef = useRef(false);
  const isNew = !((initial || {}).id || (initial || {}).certNo || (initial || {}).symbolId);
  const displayName = WELDER_TYPE ? effectiveService(WELDER_TYPE, services).name : 'Welder';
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

  useEffect(() => {
    loadCompanies().then(setCompanies);
    loadInspectors().then(setInspectors);
    loadExtendedSettings().then((ext) => {
      setServices(ext.services || {});
      if (!isNew) return;
      // Price default from Settings, unless typed by hand.
      if (WELDER_TYPE && !priceTouchedRef.current) {
        const price = effectiveService(WELDER_TYPE, ext.services || {}).price;
        if (price != null) setForm((f) => ({ ...f, priceSar: price }));
      }
      const numbering = ext.numbering || {};
      const prefix = numbering.welderPrefix || '';
      // All certificate numbers (incl. hidden main-dashboard cards):
      // numbering must never reuse an existing number.
      loadCertNumbers().then((existing) => {
        // Prefill only when a next number is configured or records with
        // this prefix already exist — never invent e.g. GR1 from nothing.
        const prefixSeen = prefix && existing.some((c) => String(c || '').toUpperCase().startsWith(prefix.toUpperCase()));
        if (numbering.welderNext == null && !prefixSeen) return;
        const cert = prefix + safeNextNumber(prefix, numbering.welderNext, existing);
        setForm((f) => (f.symbolId ? f : { ...f, symbolId: cert }));
        setCertHint('Next number from Settings numbering — editable.');
      }).catch(() => {});
    }).catch(() => {});
    if (!(initial || {}).stickerNo) {
      loadNextSticker().then((j) => {
        if (j && j.nextUp) {
          setForm((f) => (f.stickerNo ? f : { ...f, stickerNo: j.nextUp }));
          setStickerHint('Next sticker from stock (' + j.available + ' available) — editable.');
        } else setStickerHint('No stickers in stock — type the sticker number by hand, or leave blank.');
      }).catch(() => {});
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  function set(key, v) { setForm((f) => ({ ...f, [key]: v })); }


  // Expiry auto-follows Issue date (+ 6 months) until the user edits it.
  useEffect(() => {
    if (form.issueDate) set('expiryDate', addMonthsStr(form.issueDate, 6));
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

  function checkEntries() {
    const errs = missingFields(form, [
      ['name', 'Welder Name'], ['iqama', 'Iqama / ID No.'],
      ['company', 'Company Name'], ['examiner', 'Examiner / Inspector Name'],
      ['symbolId', 'Symbol / I.D No.'], ['awsStandard', 'AWS Standard'],
      ['testingWoNo', 'Testing W.O No.'], ['weldingProcess', 'Welding Process'],
      ['welderType', 'Type'], ['wpsNo', 'WPS No.'], ['placeOfIssue', 'Place of Issue'],
      ['issueDate', 'Date of Issue'],
    ]);
    setErrors(errs); setChecked(true);
    return errs;
  }

  function submit(e) {
    e.preventDefault();
    if (saving) return;
    if (checkEntries().length) return;
    setSaving(true);
    try { window.localStorage.setItem('gti-created-by', (form.createdBy || '').trim()); } catch { /* ignore */ }
    const symbol = String(form.symbolId || '').trim();
    try {
      const r = onSubmit({
        ...form,
        createdBy: lockedBy || form.createdBy,
        // Stored trade stays the catalogue name; a Settings rename is
        // display-only (typeByName/checklist lookup key on it).
        trade: 'Welder',
        priceSar: form.priceSar === '' || form.priceSar == null ? null : Number(form.priceSar),
        recordType: 'welder',
        certNo: symbol,
        referenceId: symbol,
        employeeNo: 'NA',
        city: 'Dammam',
      });
      if (r && typeof r.then === 'function') r.then(() => { setSaved(true); }).catch((err) => { setSaving(false); setSaved(false); setErrors([(err && err.message) || 'Save failed. Try again.']); setChecked(true); });
    } catch { setSaving(false); }
  }

  const cardNo = form.symbolId ? 'GTI-' + String(form.symbolId).trim() : 'GTI-…';

  return (
    <form className="form cf-form" onSubmit={submit} noValidate>
      <FormHeader title={displayName + ' Certificate'} backHref="/dashboard/ceo/generate" />
      <FormTabs items={[
        { label: 'Client', href: '#cf-client', active: true },
        { label: displayName + ' Certificate', href: '#cf-particulars' },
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
        <label>Place of Issue *
          <input type="text" required value={form.placeOfIssue} onChange={(e) => set('placeOfIssue', e.target.value)} />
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

      <FormSection id="cf-particulars" title={displayName + ' particulars'}>
        <label>Symbol / I.D No. *
          <input type="text" required value={form.symbolId} onChange={(e) => set('symbolId', e.target.value)} />
          {certHint && <span className="cf-hint">{certHint}</span>}
        </label>
        <label>Card No. (auto)
          <input type="text" readOnly value={cardNo} aria-readonly="true" />
          <span className="cf-hint">Auto — taken from the Symbol / I.D No. above.</span>
        </label>
        <label>Sticker Number
          <input type="text" value={form.stickerNo || ''} placeholder="e.g. STK-2000000" onChange={(e) => set('stickerNo', e.target.value)} />
          {stickerHint && <span className="cf-hint">{stickerHint}</span>}
        </label>
        <label>Price (SAR)
          <input type="number" min="0" step="0.01" value={form.priceSar == null ? '' : form.priceSar}
            onChange={(e) => { priceTouchedRef.current = true; set('priceSar', e.target.value); }} />
          <span className="cf-hint">{WELDER_TYPE && effectiveService(WELDER_TYPE, services).price != null
            ? 'Default price for ' + displayName + ' from Settings, editable.'
            : 'Optional — no price set for ' + displayName + ' in Settings.'}</span>
        </label>
        <label>Welder Name *
          <input type="text" required value={form.name} onChange={(e) => set('name', e.target.value)} />
        </label>
        <label>Iqama / ID No. *
          <input type="text" required value={form.iqama} onChange={(e) => set('iqama', e.target.value)} />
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
        <label>Status *
          <select required value={form.status} onChange={(e) => set('status', e.target.value)}>
            <option>Enabled</option>
            <option>Disabled</option>
          </select>
        </label>
        <div className="full">
          <div className="cf-actions">
            <button type="button" className="cf-action" onClick={() => cameraRef.current && cameraRef.current.click()}>📷 Take photo</button>
            <button type="button" className="cf-action" onClick={() => photoRef.current && photoRef.current.click()}>⬆ Upload photos</button>
            <a className="cf-action" href="/dashboard/welder-cards">▤ Previous certificate</a>
            <a className="cf-action" href="/dashboard/search">⌕ Look up specs</a>
            {form.photo && <button type="button" className="cf-action" onClick={() => { set('photo', null); setPhotoMsg(''); }}>Remove photo</button>}
          </div>
          <input ref={cameraRef} type="file" accept="image/*" capture="environment" onChange={onPhoto} style={{ display: 'none' }} />
          <input ref={photoRef} type="file" accept="image/*" onChange={onPhoto} style={{ display: 'none' }} />
          <div className="cf-photo-row" style={{ marginTop: 12 }}>
            {form.photo && <img src={form.photo} alt="Welder photo preview" className="cf-photo-preview" />}
            <span className="cf-hint">{photoMsg || (form.photo ? 'Holder photo added.' : 'Holder photo (optional). If no photo is added, the card shows the silhouette placeholder.')}</span>
          </div>
        </div>
      </FormSection>

      <FormSection id="cf-checklist" title="Checklist" note="Every item is checked before the certificate is generated.">
        <Checklist
          items={[
            'Identity document checked against the welder (name and ID number)',
            'Holder photo matches the person named on the certificate',
            'Welding process, WPS and test position confirmed',
            'Test piece and range qualified recorded correctly',
            'Symbol / I.D number checked digit by digit',
            'Company and place of issue confirmed with the client',
            'Issue date correct and expiry calculated (6 months)',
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
          <input type="text" readOnly value={(form.placeOfIssue || 'Dammam') + ', Saudi Arabia'} />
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
          <input type="date" required value={form.issueDate} onChange={(e) => set('issueDate', e.target.value)} />
        </label>
        <label>Date of expiry (automatic)
          <input type="date" readOnly value={form.expiryDate} />
          <span className="cf-hint">Auto — issue date + 6 months. Never typed by hand.</span>
        </label>
        <div className="full">
          <span className="cf-hint" style={{ display: 'block', marginBottom: 8 }}>Validity</span>
          <ValidityPills months={6} />
        </div>
      </FormSection>

      <FormSection id="cf-file" title="File generate — optional" note="The Welder Card and the Certificate are generated from this saved record.">
        <div className="full cf-actions">
          <a className="cf-action" href="/dashboard/import">Bulk generate (CSV import)</a>
          <a className="cf-action" href="/dashboard/welder-cards">Previous welder cards</a>
        </div>
      </FormSection>

      <FormFooter
        errors={errors}
        checked={checked}
        onCheck={checkEntries}
        submitLabel={submitLabel || 'Generate certificate'}
        saving={saving} saved={saved}
      />
    </form>
  );
}
