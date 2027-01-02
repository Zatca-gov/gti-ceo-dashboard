'use client';
import { useEffect, useMemo, useRef, useState } from 'react';
import Link from 'next/link';
import { loadCompanies, loadInspectors, loadRecords, loadCertNumbers, addCompany, addInspector, loadNextSticker } from '../../lib/dashboard/store';
import { getSession } from '../../lib/dashboard/session';
import { EQUIPMENT_TYPE_LIST, VALIDITY_OPTIONS, typeById, typeByName, specLabelsFor, checklistFor, formDataFor, conclusionFor, checklistCategoryFor, checklistOrderedTypes } from '../../lib/dashboard/certificate-types';
import { FormHeader, FormTabs, FormSection, FormFooter } from './FormChrome';
import { loadExtendedSettings } from '../../lib/dashboard/settings-extended';
import { effectiveService, safeNextNumber } from '../../lib/dashboard/settings-extended-schema';
import VehiclePhotoFill from './VehiclePhotoFill';
import { VEHICLE_TYPE_IDS } from '../../lib/dashboard/vehicle-ocr';

const CITIES = ['Dammam', 'Riyadh', 'Jeddah', 'Jubail', 'Neom', 'Jizan', 'RedSea'];
const DOC_DEFAULTS = {
  manufacturersDocumentation: 'Operational Manual',
  operationsManualInCab: 'Available',
  liftChartInCab: 'Available',
  accessoriesCertificates: 'Available',
  dailyCheckReport: 'To be maintained',
};
const DOC_LABELS = [
  ['manufacturersDocumentation', "Manufacturer's documentation"],
  ['operationsManualInCab', 'Operations manual in cab'],
  ['liftChartInCab', 'Lift chart in cab'],
  ['accessoriesCertificates', 'Accessories certificates'],
  ['dailyCheckReport', 'Daily check report'],
];
const CHAIN_WLL = { 6: '1.12 T', 7: '1.5 T', 8: '2 T', 10: '3.15 T', 13: '5.3 T', 16: '8 T', 18: '10 T', 20: '12.5 T', 22: '15 T', 26: '21.2 T', 32: '31.5 T' };

function today() {
  // Inspection date default is never a Friday (IES parity): on Friday
  // default to the previous Thursday. Local date, not UTC.
  const d = new Date();
  if (d.getDay() === 5) d.setDate(d.getDate() - 1);
  return d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0') + '-' + String(d.getDate()).padStart(2, '0');
}
function expiryFor(issue, validity) {
  if (!issue) return '';
  const [y, m, d] = issue.split('-').map(Number);
  const date = new Date(y, m - 1, d);
  if (validity === '7 days') date.setDate(date.getDate() + 6);
  else {
    const months = parseInt(validity, 10) || 12;
    const day = date.getDate();
    date.setMonth(date.getMonth() + months);
    if (date.getDate() < day) date.setDate(0);
    date.setDate(date.getDate() - 1);
  }
  return date.getFullYear() + '-' + String(date.getMonth() + 1).padStart(2, '0') + '-' + String(date.getDate()).padStart(2, '0');
}
function nextCertNo(records) {
  let best = null;
  (records || []).forEach((r) => {
    const match = String(r.certNo || '').match(/^(.*?)(\d+)$/);
    if (!match) return;
    const n = parseInt(match[2], 10);
    if (!best || n > best.n) best = { prefix: match[1], n, width: match[2].length };
  });
  if (!best) return 'GTI-EQ-1001';
  return best.prefix + String(best.n + 1).padStart(best.width, '0');
}
function bumpCert(cert, by) {
  const match = String(cert || '').match(/^(.*?)(\d+)$/);
  if (!match) return cert + '-' + (by + 1);
  return match[1] + String(parseInt(match[2], 10) + by).padStart(match[2].length, '0');
}
async function downscale(file, maxPx, maxChars) {
  const dataUrl = await new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result));
    reader.onerror = reject;
    reader.readAsDataURL(file);
  });
  const img = await new Promise((resolve, reject) => {
    const i = new Image(); i.onload = () => resolve(i); i.onerror = reject; i.src = dataUrl;
  });
  let scale = Math.min(1, maxPx / Math.max(img.width, img.height));
  for (let attempt = 0; attempt < 6; attempt++) {
    const canvas = document.createElement('canvas');
    canvas.width = Math.max(1, Math.round(img.width * scale));
    canvas.height = Math.max(1, Math.round(img.height * scale));
    canvas.getContext('2d').drawImage(img, 0, 0, canvas.width, canvas.height);
    const out = canvas.toDataURL('image/jpeg', 0.82 - attempt * 0.08);
    if (out.length <= maxChars || attempt === 5) return out;
    scale *= 0.75;
  }
  return dataUrl;
}
const emptyVariant = () => ({ description: '', serial: '', idNumber: '', length: '', manufacturer: '', condition: '', type: '', capacity: '', location: '', year: '', hydrostaticDue: '', result: '' });
const emptyMeasure = () => ({ point: '', reference: '', measured: '', error: '', result: 'Satisfactory' });
const emptyBulk = () => ({ serial: '', idNumber: '', capacity: '', location: '', certNo: '' });
const emptyLoadTest = () => ({ radius: '', boomLength: '', testLoad: '', swl: '', result: 'Satisfactory' });

export default function EquipmentEntryForm({ initial, typeId, submitLabel, onSubmit, editing }) {
  const startType = typeById((initial || {}).certificateTypeId) || typeById(typeId) || EQUIPMENT_TYPE_LIST[2];
  const [type, setType] = useState(startType);
  const [form, setForm] = useState(() => {
    const issue = (initial || {}).issueDate || today();
    const validity = (initial || {}).validity || startType.validity || '12 months';
    return {
      company: '', city: 'Dammam', priceSar: startType.priceSar, paymentStatus: 'Pending',
      certNo: '', stickerNo: '', referenceId: '', issueDate: issue, expiryDate: expiryFor(issue, validity),
      validity, savedModel: '', equipmentManufacturer: '', equipmentModel: '', equipmentPlateId: '',
      equipmentSerial: '', equipmentYear: '', equipmentLocation: '', referenceStandard: startType.standard || '',
      owner: '', ageExceeding15: 'No', previousInspection: 'N/A', capacity: '',
      specifications: specLabelsFor(startType).map((label, i) => ({ label, value: startType.id === 'chain-sling' && i === 0 ? '2' : '' })),
      documentation: { ...DOC_DEFAULTS }, conclusion: conclusionFor(startType),
      equipmentDescription: '', equipmentSize: '', ownerAddress: '',
      businessName: 'Gulf Technical Inspection',
      businessAddress: 'Dammam | Riyadh | Jeddah | Jubail, Kingdom of Saudi Arabia',
      defects: startType.id === 'pressure-gauge' ? 'NONE' : 'None',
      inspectionNote: 'Visual and functional examination carried out at the time of inspection.',
      craneType: '', particulars: {},
      gaugeType: 'Single', gaugeRange: '', gaugeRangeUnit: 'psi', gaugeAccuracy: '1',
      equipmentId: '', stickerKind: 'calibration', calibrationCustomer: '',
      calibrationAddress: '', calibrationTemperature: '25 ± 2 °C', calibrationHumidity: '45 ± 5 %',
      loadTestRows: [emptyLoadTest()],
      examiner: 'Mehtab Ur Rahman', verifiedBy: '', createdBy: '', checklist: {}, checklistRemarks: {},
      variantRows: [emptyVariant()], measurementRows: [emptyMeasure(), emptyMeasure(), emptyMeasure()],
      nameplatePhoto: null, inspectionPhotos: [], description: startType.description,
      ...(initial || {}),
    };
  });
  const [bulk, setBulk] = useState([emptyBulk(), emptyBulk()]);
  const [companies, setCompanies] = useState([]);
  const [inspectors, setInspectors] = useState([]);
  const [records, setRecords] = useState([]);
  const [newCompany, setNewCompany] = useState('');
  const [newInspector, setNewInspector] = useState('');
  const [showInspector, setShowInspector] = useState(false);
  const [lockedBy, setLockedBy] = useState(null);
  const [errors, setErrors] = useState([]);
  const [checked, setChecked] = useState(false);
  const [saving, setSaving] = useState(false);
  const [saved, setSaved] = useState(false);
  const [photoMsg, setPhotoMsg] = useState('');
  const [draftMsg, setDraftMsg] = useState('');
  const [stickerHint, setStickerHint] = useState('');
  // Settings > Services & prices / Numbering. Null until loaded; on any
  // failure loadExtendedSettings returns defaults, so the form keeps
  // today's catalogue price + next-from-records behaviour.
  const [services, setServices] = useState(null);
  const [certHint, setCertHint] = useState('');
  const priceTouchedRef = useRef(false);
  const typeRef = useRef(startType);
  const eff = effectiveService(type, services);
  const displayName = eff.name;
  const nameplateRef = useRef(null);
  const cameraRef = useRef(null);
  const photosRef = useRef(null);

  useEffect(() => {
    loadCompanies().then(setCompanies).catch(() => {});
    loadInspectors().then(setInspectors).catch(() => {});
    loadRecords({ lite: true }).then((r) => setRecords(r || [])).catch(() => {});
    // Certificate number prefill must not wait for the records list
    // (screenshots showed it blank): numbering + settings only.
    if (!editing) setCertHint('Loading next certificate number…');
    Promise.all([
      loadExtendedSettings().catch(() => null),
      // All cert numbers incl. hidden main-dashboard cards (collision check).
      loadCertNumbers().catch(() => []),
    ]).then(([ext, allCertNos]) => {
      if (ext) {
        setServices(ext.services || {});
        // Price default from Settings for the current type, unless the
        // price was already typed by hand or this is a saved record.
        if (!editing && !priceTouchedRef.current) {
          const price = effectiveService(typeRef.current, ext.services || {}).price;
          setForm((f) => ({ ...f, priceSar: price }));
        }
      }
      if (editing) return;
      const numbering = (ext && ext.numbering) || {};
      let cert = '';
      if (numbering.equipmentNext != null) {
        // Configured numbering wins, but safeNextNumber never reuses a
        // number already on a record with this prefix.
        const prefix = numbering.equipmentPrefix || '';
        cert = prefix + safeNextNumber(prefix, numbering.equipmentNext, allCertNos);
        setCertHint('Next number from Settings numbering — editable.');
      } else {
        cert = nextCertNo((allCertNos || []).map((certNo) => ({ certNo })));
      }
      setForm((f) => (f.certNo ? f : { ...f, certNo: cert, referenceId: f.referenceId || cert }));
    }).catch(() => {});
    getSession().then((s) => {
      if (s && s.role === 'employee') { setLockedBy(s.name); setForm((f) => ({ ...f, createdBy: s.name })); }
    }).catch(() => {});
    if (!editing) {
      loadNextSticker().then((j) => {
        if (j && j.nextUp) {
          setForm((f) => (f.stickerNo ? f : { ...f, stickerNo: j.nextUp }));
          setStickerHint('Next sticker from stock (' + j.available + ' available) — editable.');
        } else setStickerHint('No stickers in stock — type the sticker number by hand.');
      }).catch(() => {});
    }
  }, [editing]);

  const savedModels = useMemo(() => {
    const seen = new Map();
    records.filter((r) => r.certificateTypeId === type.id && (r.equipmentManufacturer || r.equipmentModel))
      .forEach((r) => seen.set((r.equipmentManufacturer + ' ' + r.equipmentModel).trim(), r));
    return [...seen.entries()];
  }, [records, type.id]);

  function set(key, v) { setForm((f) => ({ ...f, [key]: v })); }
  function changeType(name) {
    const wanted = String(name || '').trim().toLowerCase();
    const next = typeByName(name) || EQUIPMENT_TYPE_LIST.find((t) => effectiveService(t, services).name.toLowerCase() === wanted);
    if (!next || next.kind !== 'equipment' || editing) return;
    setType(next);
    typeRef.current = next;
    priceTouchedRef.current = false;
    setForm((f) => ({
      ...f, priceSar: effectiveService(next, services).price, validity: next.validity,
      expiryDate: expiryFor(f.issueDate, next.validity), referenceStandard: next.standard || '',
      specifications: specLabelsFor(next).map((label, i) => ({ label, value: next.id === 'chain-sling' && i === 0 ? '2' : '' })),
      checklist: {}, checklistRemarks: {}, description: next.description, savedModel: '',
      conclusion: conclusionFor(next), particulars: {}, craneType: '',
      defects: next.id === 'pressure-gauge' ? 'NONE' : 'None',
      loadTestRows: [emptyLoadTest()],
    }));
  }
  function setSpec(i, key, v) {
    setForm((f) => ({ ...f, specifications: f.specifications.map((s, j) => (j === i ? { ...s, [key]: v } : s)) }));
  }
  function setRow(list, i, key, v) {
    setForm((f) => ({ ...f, [list]: f[list].map((r, j) => (j === i ? { ...r, [key]: v } : r)) }));
  }
  async function onNameplate(e) {
    const file = e.target.files && e.target.files[0];
    e.target.value = '';
    if (!file) return;
    if (!file.type.startsWith('image/')) { setPhotoMsg('Please choose an image file for the nameplate.'); return; }
    try { set('nameplatePhoto', await downscale(file, 800, 240000)); setPhotoMsg('Nameplate photo added — check the fields below before saving.'); }
    catch { setPhotoMsg('Could not read that image.'); }
  }
  async function onPhotos(e) {
    const files = Array.from(e.target.files || []);
    e.target.value = '';
    if (!files.length) return;
    const room = 12 - (form.inspectionPhotos || []).length;
    if (room <= 0) { setPhotoMsg('Maximum 12 inspection photos. Remove one to add another.'); return; }
    try {
      const added = [];
      for (const file of files.slice(0, room)) {
        if (file.type.startsWith('image/')) added.push(await downscale(file, 650, 55000));
      }
      setForm((f) => ({ ...f, inspectionPhotos: [...(f.inspectionPhotos || []), ...added].slice(0, 12) }));
      setPhotoMsg(added.length + ' inspection photo(s) added. Ticked photos print at the end of the certificate.');
    } catch { setPhotoMsg('Could not read one of those images.'); }
  }
  // Car / vehicle photo auto-fill: extracted values merge into EMPTY
  // fields only — anything already typed is kept. The photo itself is
  // attached as an inspection photo. Never submits the form.
  async function onVehicleExtracted(fields, file) {
    const filled = [];
    const skipped = [];
    let photo = null;
    try { photo = await downscale(file, 650, 55000); } catch { photo = null; }
    {
      const next = { ...form };
      const put = (key, formKey, value) => {
        if (!value) return;
        if (String(next[formKey] || '').trim()) { if (!skipped.includes(key)) skipped.push(key); return; }
        next[formKey] = value;
        if (!filled.includes(key)) filled.push(key);
      };
      put('owner', 'owner', fields.owner);
      put('owner', 'company', fields.owner);
      put('make', 'equipmentManufacturer', fields.make);
      put('model', 'equipmentModel', fields.model);
      put('plate', 'equipmentPlateId', fields.plate);
      put('chassis', 'equipmentSerial', fields.chassis);
      put('serial', 'equipmentSerial', fields.serial);
      put('year', 'equipmentYear', fields.year);
      put('location', 'equipmentLocation', fields.location);
      if (fields.location && CITIES.includes(fields.location)) next.city = fields.location;
      // Specification tiles + particulars by label (Plate Number, Color…).
      const specValue = (label) => {
        const l = label.toLowerCase();
        if (/plate/.test(l)) return ['plate', fields.plate];
        if (/colou?r/.test(l)) return ['colour', fields.colour];
        if (/odometer|hour meter/.test(l)) return ['odometer', fields.odometer];
        return [null, null];
      };
      next.specifications = (next.specifications || []).map((s) => {
        const [key, value] = specValue(s.label || '');
        if (!key || !value) return s;
        if (String(s.value || '').trim()) { if (!skipped.includes(key)) skipped.push(key); return s; }
        if (!filled.includes(key)) filled.push(key);
        return { ...s, value };
      });
      const particulars = { ...(next.particulars || {}) };
      Object.keys(particulars).forEach((label) => {
        const [key, value] = specValue(label);
        if (key && value && !String(particulars[label] || '').trim()) {
          particulars[label] = value;
          if (!filled.includes(key)) filled.push(key);
        }
      });
      // Colour has no core field on most vehicle types — keep it in
      // particulars so it is not lost, unless a tile already took it.
      if (fields.colour && !filled.includes('colour') && !particulars.Colour) {
        particulars.Colour = fields.colour;
        filled.push('colour');
      }
      next.particulars = particulars;
      if (photo && (next.inspectionPhotos || []).length < 12) {
        next.inspectionPhotos = [...(next.inspectionPhotos || []), photo];
      }
      setForm(next);
    }
    return { filled, skipped };
  }
  function checkEntries() {
    const errs = [];
    const need = [['company', 'Client'], ['certNo', 'Certificate number'],
      ['issueDate', 'Date of inspection'], ['equipmentLocation', 'Location of inspection'], ['examiner', 'Inspected by']];
    if (['standard', 'crane'].includes(type.family)) {
      need.push(['equipmentManufacturer', 'Manufacturer'], ['equipmentModel', 'Model number'],
        ['equipmentPlateId', 'ID number'], ['equipmentSerial', 'Serial number'],
        ['equipmentYear', 'Manufacturing year'], ['referenceStandard', 'Reference standard'], ['owner', 'Owner']);
    }
    if (type.family === 'crane') need.push(['craneType', type.id === 'builders-hoist' ? 'Type of Hoist' : 'Type of Crane']);
    need.forEach(([k, label]) => { if (!String(form[k] == null ? '' : form[k]).trim()) errs.push(label + ' is required'); });
    if (form.priceSar === '' || form.priceSar == null || Number.isNaN(Number(form.priceSar)) || Number(form.priceSar) < 0) errs.push('Price (SAR) is required — enter 0 if no price is set');
    if (form.issueDate && new Date(form.issueDate + 'T00:00:00').getDay() === 5) errs.push('Date of inspection is a Friday — inspections are never on a Friday, check the date');
    const filledVariant = (form.variantRows || []).some((r) => Object.values(r).some((v) => String(v || '').trim()));
    if (['chain-sling', 'fire-extinguisher', 'register'].includes(type.family) && !filledVariant && !form.equipmentSerial) errs.push('Add at least one item row (serial / ID) for this certificate');
    const filledMeasure = (form.measurementRows || []).some((r) => r.point || r.reference || r.measured);
    if (type.family === 'calibration' && !filledMeasure) errs.push('Add at least one calibration measurement row');
    const imageBytes = (form.nameplatePhoto || '').length + (form.inspectionPhotos || []).reduce((n, v) => n + v.length, 0);
    if (imageBytes > 800000) errs.push('Photos are too large together — remove a photo');
    setErrors(errs); setChecked(true);
    return errs;
  }
  function payloadFor(overrides) {
    const f = { ...form, ...(overrides || {}) };
    return {
      ...f,
      recordType: 'equipment', certificateTypeId: type.id, certificateCategory: type.category,
      // Stored trade/name stay the catalogue name even when Settings
      // renames the service: typeByName/checklist/cert lookup key on it.
      // The renamed name is display-only in this form and the picker.
      trade: type.name, name: (type.name + ' ' + (f.equipmentSerial || f.equipmentPlateId || '')).trim(),
      iqama: '', employeeNo: 'NA', referenceId: f.referenceId || f.certNo,
      modelLevel: f.equipmentModel || '', priceSar: Number(f.priceSar),
      variantRows: (f.variantRows || []).filter((r) => Object.values(r).some((v) => String(v || '').trim())),
      measurementRows: (f.measurementRows || []).filter((r) => r.point || r.reference || r.measured),
      loadTestRows: (f.loadTestRows || []).filter((r) => r.radius || r.boomLength || r.testLoad || r.swl),
      particulars: Object.fromEntries(Object.entries(f.particulars || {}).filter(([, v]) => String(v || '').trim())),
      equipmentId: f.equipmentId || f.equipmentSerial || '',
      calibrationCustomer: f.calibrationCustomer || f.company || '',
      createdBy: lockedBy || f.createdBy,
    };
  }
  function submit(e) {
    e.preventDefault();
    if (saving || checkEntries().length) return;
    setSaving(true);
    const filledBulk = editing ? [] : bulk.filter((r) => r.serial || r.idNumber);
    let payload;
    if (filledBulk.length) {
      payload = filledBulk.map((row, i) => payloadFor({
        equipmentSerial: row.serial || form.equipmentSerial,
        equipmentPlateId: row.idNumber || form.equipmentPlateId,
        capacity: row.capacity || form.capacity,
        equipmentLocation: row.location || form.equipmentLocation,
        certNo: row.certNo || bumpCert(form.certNo, i),
        referenceId: row.certNo || bumpCert(form.certNo, i),
        stickerNo: !form.stickerNo ? '' : i === 0 ? form.stickerNo : form.stickerNo + '-' + (i + 1),
      }));
    } else payload = payloadFor();
    try {
      const r = onSubmit(payload);
      if (r && typeof r.then === 'function') r.then(() => { setSaved(true); }).catch((err) => { setSaving(false); setSaved(false); setErrors([(err && err.message) || 'Save failed. Try again.']); });
    } catch { setSaving(false); }
  }
  function saveDraft() {
    try {
      window.localStorage.setItem('gti-equipment-draft-' + type.id, JSON.stringify({ form, bulk }));
      setDraftMsg('View saved on this browser.');
    } catch { setDraftMsg('Could not save this view (photos too large for browser storage).'); }
  }
  function blankChecklist() {
    const text = displayName + ' — blank checklist\n\n' + checklistFor(type).map((item, i) => (i + 1) + '. ' + item + '  [ ] Satisfactory  [ ] Unsatisfactory  [ ] N/A   Remarks: ______').join('\n');
    const a = document.createElement('a');
    a.href = URL.createObjectURL(new Blob([text], { type: 'text/plain' }));
    a.download = type.id + '-blank-checklist.txt'; a.click();
    URL.revokeObjectURL(a.href);
  }
  const checklist = checklistFor(type);
  const variantCols = type.family === 'fire-extinguisher'
    ? [['serial', 'Serial no.'], ['type', 'Type'], ['capacity', 'Capacity (kg/L)'], ['manufacturer', 'Manufacturer'], ['location', 'Location'], ['year', 'Year'], ['hydrostaticDue', 'Next hydrostatic test']]
    : type.family === 'chain-sling'
      ? [['description', 'Description'], ['serial', 'ID / serial'], ['length', 'Length'], ['manufacturer', 'Manufacturer'], ['condition', 'Condition / defects']]
      : [['description', 'Description'], ['serial', 'Serial'], ['idNumber', 'ID number'], ['capacity', 'Capacity'], ['location', 'Location'], ['condition', 'Condition'], ['result', 'Result']];
  const showVariant = ['chain-sling', 'fire-extinguisher', 'register', 'ndt'].includes(type.family);
  // IES inner-form parity: particulars/sections for this exact type.
  const fdata = formDataFor(type) || {};
  const sections = fdata.sections || [];
  const hasLoadTest = sections.some((x) => /LOAD TEST/i.test(x));
  const measurementTitle = sections.find((x) => /CALIBRATION RESULTS/i.test(x)) || 'Calibration measurements';
  const coreCovered = /^(client|location \/ site|date of inspection|next inspection|report date|make|manufacturer|model|serial.*|plate \/ fleet no\.|year of manufacture|type|crane type|type of hoist|size.*|capacity.*|swl|id (number|no\.)|identification no\.)$/i;
  const particularFields = (fdata.particulars || []).filter((f) => !coreCovered.test(f.trim()));

  return (
    <form className="form cf-form" onSubmit={submit} noValidate>
      <FormHeader title="Generate Certificate" right={<>
        <button type="button" className="cf-action" onClick={saveDraft}>☆ Save this view</button>{' '}
        <button type="button" className="cf-action" onClick={blankChecklist}>Blank checklist</button>{' '}
        <Link className="cf-action" href="/dashboard/ceo/settings">Settings</Link>{' '}
        <Link className="cf-action" href="/dashboard/inspectors">Inspectors</Link>
      </>} />
      {draftMsg && <p className="cf-ok">{draftMsg}</p>}
      <FormTabs items={[
        { label: 'Client', href: '#eq-client', active: true }, { label: 'Equipment & price', href: '#eq-equipment' },
        { label: 'Certificate', href: '#eq-certificate' }, { label: 'Equipment details', href: '#eq-details' },
        { label: 'Bulk generate', href: '#eq-bulk' }, { label: 'Specifications (tiles)', href: '#eq-specs' },
        { label: 'Documentation & conclusion', href: '#eq-docs' }, { label: 'Signatures', href: '#eq-signatures' },
        { label: 'Checklist', href: '#eq-checklist' },
      ]} />

      <FormSection id="eq-client" title="Client">
        <label>Client *
          <input list="eq-clients" required value={form.company} placeholder="Select client… type to search"
            onChange={(e) => set('company', e.target.value)} />
          <datalist id="eq-clients">{companies.map((c) => <option key={c} value={c} />)}</datalist>
          <span className="cf-hint">{companies.length} clients to choose from, or type a new client name and press Add.</span>
        </label>
        <label>City / Project location
          <select value={form.city} onChange={(e) => set('city', e.target.value)}>
            {CITIES.map((c) => <option key={c}>{c}</option>)}
          </select>
        </label>
        <div className="full cf-actions">
          <button type="button" className="cf-action" onClick={() => {
            const name = (form.company || '').trim(); if (!name) return;
            addCompany(name).then(setCompanies); setNewCompany(name);
          }}>+ Add new client</button>
          {newCompany && <span className="cf-hint">Client “{newCompany}” added to the list.</span>}
        </div>
      </FormSection>

      <FormSection id="eq-equipment" title="Equipment & price">
        <label>Equipment type *
          <input list="eq-types" required value={displayName} disabled={editing}
            onChange={(e) => changeType(e.target.value)} aria-label="Equipment type" />
          <datalist id="eq-types">{checklistOrderedTypes(EQUIPMENT_TYPE_LIST)
            .map((t) => ({ t, e: effectiveService(t, services) }))
            .filter(({ t, e }) => !e.hidden || t.id === type.id)
            .map(({ t, e }) => <option key={t.id} value={e.name}>{checklistCategoryFor(t)}{t.name !== e.name ? ' · ' + t.name : ''}</option>)}</datalist>
          <span className="cf-hint">{checklistCategoryFor(type)} · {EQUIPMENT_TYPE_LIST.filter((t) => !effectiveService(t, services).hidden).length} equipment types{editing ? ' · type cannot change on a saved record' : ''}{displayName !== type.name ? ' · saved as ' + type.name : ''}</span>
        </label>
        <label>Price (SAR) *
          <input type="number" min="0" step="0.01" required value={form.priceSar == null ? '' : form.priceSar}
            onChange={(e) => { priceTouchedRef.current = true; set('priceSar', e.target.value); }} />
          <span className="cf-hint">{eff.price == null ? 'No price set for ' + displayName + ' — enter the price (0 if none).' : 'Default price for ' + displayName + ' from Settings, editable.'}</span>
        </label>
        <div className="full">
          <span className="cf-hint" style={{ display: 'block', marginBottom: 8 }}>Payment status</span>
          <div className="cf-status-pills">
            {['Pending', 'Paid'].map((s) => (
              <button key={s} type="button" className={'cf-status-pill' + (form.paymentStatus === s ? ' on' : '')}
                onClick={() => set('paymentStatus', s)}>{s}</button>
            ))}
          </div>
        </div>
      </FormSection>

      {VEHICLE_TYPE_IDS.includes(type.id) && (
        <FormSection id="eq-vehicle-photo" title="Car photo — auto-fill">
          <VehiclePhotoFill onExtracted={onVehicleExtracted} />
        </FormSection>
      )}

      <FormSection id="eq-certificate" title="Certificate">
        <label>Certificate number *
          <input type="text" required value={form.certNo} onChange={(e) => setForm((f) => ({ ...f, certNo: e.target.value, referenceId: e.target.value }))} />
          {certHint && <span className="cf-hint">{certHint}</span>}
        </label>
        <label>Sticker number
          <input type="text" value={form.stickerNo} placeholder="Optional — e.g. STK-2000000" onChange={(e) => set('stickerNo', e.target.value)} />
          <span className="cf-hint">{stickerHint || 'Lookup key only — never shown in the verification result.'}</span>
        </label>
        <label>Date of inspection * (never a Friday)
          <input type="date" required value={form.issueDate} onChange={(e) => {
            const issue = e.target.value;
            setForm((f) => ({ ...f, issueDate: issue, expiryDate: expiryFor(issue, f.validity) }));
          }} />
        </label>
        <label>Next inspection (auto — editable)
          <input type="date" value={form.expiryDate} onChange={(e) => set('expiryDate', e.target.value)} />
        </label>
        <div className="full">
          <span className="cf-hint" style={{ display: 'block', marginBottom: 8 }}>Validity</span>
          <div className="cf-status-pills">
            {VALIDITY_OPTIONS.map((v) => (
              <button key={v} type="button" className={'cf-status-pill' + (form.validity === v ? ' on' : '')}
                onClick={() => setForm((f) => ({ ...f, validity: v, expiryDate: expiryFor(f.issueDate, v) }))}>{v}</button>
            ))}
          </div>
        </div>
      </FormSection>

      <FormSection id="eq-details" title="Equipment details">
        <label>Saved model — pick to auto-fill specs
          <select value={form.savedModel || ''} onChange={(e) => {
            const rec = savedModels.find(([label]) => label === e.target.value);
            setForm((f) => ({
              ...f, savedModel: e.target.value,
              equipmentManufacturer: rec ? rec[1].equipmentManufacturer : f.equipmentManufacturer,
              equipmentModel: rec ? rec[1].equipmentModel : f.equipmentModel,
            }));
          }}>
            <option value="">— new / not listed —</option>
            {savedModels.map(([label]) => <option key={label} value={label}>{label}</option>)}
          </select>
        </label>
        <div>
          <span className="cf-hint" style={{ display: 'block', marginBottom: 8 }}>Nameplate — photograph the plate or upload photos; check fields before saving.</span>
          <div className="cf-actions">
            <button type="button" className="cf-action" onClick={() => cameraRef.current && cameraRef.current.click()}>📷 Take photo</button>
            <button type="button" className="cf-action" onClick={() => nameplateRef.current && nameplateRef.current.click()}>⬆ Upload photos</button>
            <Link className="cf-action" href="/dashboard/certificates">▤ Previous certificate</Link>
            {form.nameplatePhoto && <button type="button" className="cf-action" onClick={() => set('nameplatePhoto', null)}>Remove nameplate</button>}
          </div>
          <input ref={cameraRef} type="file" accept="image/*" capture="environment" onChange={onNameplate} style={{ display: 'none' }} />
          <input ref={nameplateRef} type="file" accept="image/*" onChange={onNameplate} style={{ display: 'none' }} />
          {form.nameplatePhoto && <img src={form.nameplatePhoto} alt="Nameplate preview" className="cf-photo-preview" style={{ marginTop: 10 }} />}
        </div>
        <label>Manufacturer *<input type="text" value={form.equipmentManufacturer} onChange={(e) => set('equipmentManufacturer', e.target.value)} /></label>
        <label>Model number *<input type="text" value={form.equipmentModel} onChange={(e) => set('equipmentModel', e.target.value)} /></label>
        <label>ID number *<input type="text" value={form.equipmentPlateId} onChange={(e) => set('equipmentPlateId', e.target.value)} /></label>
        <label>Serial number *<input type="text" value={form.equipmentSerial} onChange={(e) => set('equipmentSerial', e.target.value)} /></label>
        <label>Manufacturing year *<input type="text" value={form.equipmentYear} placeholder="e.g. 2024" onChange={(e) => set('equipmentYear', e.target.value)} /></label>
        <label>Location of inspection *<input type="text" value={form.equipmentLocation} onChange={(e) => set('equipmentLocation', e.target.value)} /></label>
        <label>Reference standard *<input type="text" value={form.referenceStandard} onChange={(e) => set('referenceStandard', e.target.value)} /></label>
        <label>Owner (company, or “Private”) *<input type="text" value={form.owner} onChange={(e) => set('owner', e.target.value)} /></label>
        {type.category === 'Earth-moving' && (
          <label>Age exceeding 15 years
            <select value={form.ageExceeding15 || 'No'} onChange={(e) => set('ageExceeding15', e.target.value)}>
              <option>No</option><option>N/A</option>
            </select>
          </label>
        )}
        <label>Previous inspection / cert.<input type="text" value={form.previousInspection} onChange={(e) => set('previousInspection', e.target.value)} /></label>
        <label>Description<input type="text" value={form.equipmentDescription || ''} placeholder={displayName} onChange={(e) => set('equipmentDescription', e.target.value)} /></label>
        <label>Size<input type="text" value={form.equipmentSize || ''} onChange={(e) => set('equipmentSize', e.target.value)} /></label>
        {type.family !== 'crane' && <label>Capacity / WLL<input type="text" value={form.capacity} placeholder="e.g. 3 T" onChange={(e) => set('capacity', e.target.value)} /></label>}
        <label>Owner&apos;s business address<input type="text" value={form.ownerAddress || ''} placeholder="Saudi Arabia" onChange={(e) => set('ownerAddress', e.target.value)} /></label>
        <label>Business name<input type="text" value={form.businessName || ''} onChange={(e) => set('businessName', e.target.value)} /></label>
        <label>Business address<input type="text" value={form.businessAddress || ''} onChange={(e) => set('businessAddress', e.target.value)} /></label>
        {particularFields.map((label) => (
          <label key={label}>{label}
            <input type="text" value={(form.particulars || {})[label] || ''}
              onChange={(e) => set('particulars', { ...(form.particulars || {}), [label]: e.target.value })} />
          </label>
        ))}
        {type.family === 'crane' && (<>
          <label>{type.id === 'builders-hoist' ? 'Type of Hoist *' : 'Type of Crane *'}
            <input type="text" required value={form.craneType || ''} placeholder={displayName} onChange={(e) => set('craneType', e.target.value)} /></label>
          <label>Owner name and address<input type="text" value={form.ownerAddress || ''} placeholder="Owner business address" onChange={(e) => set('ownerAddress', e.target.value)} /></label>
          <label>Rated capacity *<input type="text" value={form.capacity} placeholder="e.g. 50 T" onChange={(e) => set('capacity', e.target.value)} /></label>
          <label>Load test — test load<input type="text" value={form.documentation.loadTestLoad || ''} onChange={(e) => set('documentation', { ...form.documentation, loadTestLoad: e.target.value })} /></label>
          <label>Load test — radius<input type="text" value={form.documentation.loadTestRadius || ''} onChange={(e) => set('documentation', { ...form.documentation, loadTestRadius: e.target.value })} /></label>
          <label>Load test — result
            <select value={form.documentation.loadTestResult || 'Satisfactory'} onChange={(e) => set('documentation', { ...form.documentation, loadTestResult: e.target.value })}>
              <option>Satisfactory</option><option>Unsatisfactory</option><option>N/A</option>
            </select>
          </label>
        </>)}
        {type.id === 'pressure-gauge' && (<>
          <label>Gauge Type
            <select value={form.gaugeType || 'Single'} onChange={(e) => set('gaugeType', e.target.value)}>
              <option>Single</option><option>Manifold</option>
            </select>
          </label>
          <label>Range (full scale)<input type="text" value={form.gaugeRange || ''} placeholder="e.g. 0–250" onChange={(e) => set('gaugeRange', e.target.value)} /></label>
          <label>Range unit
            <select value={form.gaugeRangeUnit || 'psi'} onChange={(e) => set('gaugeRangeUnit', e.target.value)}>
              {['psi', 'bar', 'kPa', 'MPa', 'kg/cm2'].map((u) => <option key={u}>{u}</option>)}
            </select>
          </label>
          <label>Accuracy (±%FS)<input type="text" value={form.gaugeAccuracy || ''} placeholder="1" onChange={(e) => set('gaugeAccuracy', e.target.value)} /></label>
          <label>Equipment ID<input type="text" value={form.equipmentId || form.equipmentSerial || ''} placeholder="Auto — same as serial number" onChange={(e) => set('equipmentId', e.target.value)} /></label>
          <label>Sticker kind
            <select value={form.stickerKind || 'calibration'} onChange={(e) => set('stickerKind', e.target.value)}>
              <option value="calibration">Calibration sticker</option>
              <option value="equipment">Equipment sticker</option>
            </select>
          </label>
          <label>Calibration Info — Customer<input type="text" value={form.calibrationCustomer || form.company || ''} onChange={(e) => set('calibrationCustomer', e.target.value)} /></label>
          <label>Calibration Info — Address<input type="text" value={form.calibrationAddress || ''} onChange={(e) => set('calibrationAddress', e.target.value)} /></label>
          <label>Temperature<input type="text" value={form.calibrationTemperature || ''} onChange={(e) => set('calibrationTemperature', e.target.value)} /></label>
          <label>Humidity<input type="text" value={form.calibrationHumidity || ''} onChange={(e) => set('calibrationHumidity', e.target.value)} /></label>
        </>)}
        {type.family === 'chain-sling' && (<>
          <label>Number of legs
            <select value={form.specifications[0] && form.specifications[0].value ? form.specifications[0].value : '2'} onChange={(e) => setSpec(0, 'value', e.target.value)}>
              <option>1</option><option>2</option><option>4</option>
            </select>
          </label>
          <label>Chain size (mm)
            <select value={form.specifications[1] ? form.specifications[1].value : ''} onChange={(e) => {
              setSpec(1, 'value', e.target.value);
              setForm((f) => ({ ...f, specifications: f.specifications.map((s, j) => j === 1 ? { ...s, value: e.target.value } : j === 2 ? { ...s, value: 'Grade 80 (8)' } : j === 3 ? { ...s, value: CHAIN_WLL[e.target.value] || '' } : s) }));
            }}>
              <option value="">Select size…</option>
              {Object.keys(CHAIN_WLL).map((s) => <option key={s} value={s}>{s} mm</option>)}
            </select>
            <span className="cf-hint">Grade 80 (8) · BS EN 818-4 · single-leg WLL fills automatically.</span>
          </label>
        </>)}
      </FormSection>

      {hasLoadTest && (
        <FormSection id="eq-loadtest" title="Load / drop test table" note="One row per test: working radius, boom length, test load and SWL at that radius.">
          <div className="full eq-table-wrap">
            <table className="eq-table"><thead><tr><th>Working radius</th><th>Boom length</th><th>Test load</th><th>SWL</th><th>Result</th><th /></tr></thead>
              <tbody>{(form.loadTestRows || []).map((row, i) => (
                <tr key={i}>
                  {['radius', 'boomLength', 'testLoad', 'swl'].map((key) => (
                    <td key={key}><input type="text" value={row[key]} onChange={(e) => setRow('loadTestRows', i, key, e.target.value)} /></td>
                  ))}
                  <td><select value={row.result} onChange={(e) => setRow('loadTestRows', i, 'result', e.target.value)}>
                    <option>Satisfactory</option><option>Unsatisfactory</option><option>N/A</option></select></td>
                  <td><button type="button" className="cf-action" aria-label="Remove row"
                    onClick={() => set('loadTestRows', form.loadTestRows.filter((_, j) => j !== i))}>✕</button></td>
                </tr>
              ))}</tbody></table>
            <button type="button" className="cf-action" style={{ marginTop: 10 }}
              onClick={() => set('loadTestRows', [...(form.loadTestRows || []), emptyLoadTest()])}>＋ Add test row</button>
          </div>
        </FormSection>
      )}

      {showVariant && (
        <FormSection id="eq-items" title={type.family === 'fire-extinguisher' ? 'Extinguishers' : type.family === 'chain-sling' ? 'Slings' : type.family === 'ndt' ? 'Components inspected' : 'Items examined'}
          note="One row per item. Add or remove rows as needed.">
          <div className="full eq-table-wrap">
            <table className="eq-table"><thead><tr>{variantCols.map(([, label]) => <th key={label}>{label}</th>)}<th /></tr></thead>
              <tbody>{(form.variantRows || []).map((row, i) => (
                <tr key={i}>{variantCols.map(([key]) => (
                  <td key={key}>{key === 'type' && type.family === 'fire-extinguisher' ? (
                    <select value={row.type} onChange={(e) => setRow('variantRows', i, key, e.target.value)}>
                      <option value="">Select…</option>{['DCP', 'CO2', 'Foam', 'Wet chemical', 'Water', 'Clean agent'].map((t) => <option key={t}>{t}</option>)}
                    </select>
                  ) : key === 'hydrostaticDue' ? (
                    <input type="date" value={row[key]} onChange={(e) => setRow('variantRows', i, key, e.target.value)} />
                  ) : (
                    <input type="text" value={row[key]} onChange={(e) => setRow('variantRows', i, key, e.target.value)} />
                  )}</td>
                ))}<td><button type="button" className="cf-action" aria-label="Remove row"
                  onClick={() => set('variantRows', form.variantRows.filter((_, j) => j !== i))}>✕</button></td></tr>
              ))}</tbody></table>
            <button type="button" className="cf-action" style={{ marginTop: 10 }}
              onClick={() => set('variantRows', [...(form.variantRows || []), emptyVariant()])}>＋ Add item</button>
          </div>
        </FormSection>
      )}

      {type.family === 'calibration' && (
        <FormSection id="eq-measurements" title={measurementTitle.charAt(0) + measurementTitle.slice(1).toLowerCase()} note="One row per measurement point. Error calculates from reference and measured where both are numbers.">
          <div className="full eq-table-wrap">
            <table className="eq-table"><thead><tr><th>Point</th><th>Reference</th><th>Measured</th><th>Error</th><th>Result</th><th /></tr></thead>
              <tbody>{(form.measurementRows || []).map((row, i) => (
                <tr key={i}>
                  {['point', 'reference', 'measured'].map((key) => (
                    <td key={key}><input type="text" value={row[key]} onChange={(e) => {
                      const next = { ...row, [key]: e.target.value };
                      const ref = parseFloat(next.reference); const mea = parseFloat(next.measured);
                      next.error = Number.isFinite(ref) && Number.isFinite(mea) ? String(Math.round((mea - ref) * 10000) / 10000) : row.error;
                      set('measurementRows', form.measurementRows.map((r, j) => (j === i ? next : r)));
                    }} /></td>
                  ))}
                  <td><input type="text" value={row.error} onChange={(e) => setRow('measurementRows', i, 'error', e.target.value)} /></td>
                  <td><select value={row.result} onChange={(e) => setRow('measurementRows', i, 'result', e.target.value)}>
                    <option>Satisfactory</option><option>Unsatisfactory</option><option>N/A</option></select></td>
                  <td><button type="button" className="cf-action" aria-label="Remove row"
                    onClick={() => set('measurementRows', form.measurementRows.filter((_, j) => j !== i))}>✕</button></td>
                </tr>
              ))}</tbody></table>
            <button type="button" className="cf-action" style={{ marginTop: 10 }}
              onClick={() => set('measurementRows', [...(form.measurementRows || []), emptyMeasure()])}>＋ Add point</button>
          </div>
        </FormSection>
      )}

      {!editing && (
        <FormSection id="eq-bulk" title="Bulk generate — optional, several of the same type"
          note="Add one row per item. Everything else on this form (client, type, dates, standard, inspector, checklist…) is shared. Leave rows empty for a single certificate.">
          <div className="full eq-table-wrap">
            <table className="eq-table"><thead><tr><th>Serial</th><th>ID number</th><th>Capacity</th><th>Location</th><th>Certificate no.</th><th /></tr></thead>
              <tbody>{bulk.map((row, i) => (
                <tr key={i}>{['serial', 'idNumber', 'capacity', 'location', 'certNo'].map((key) => (
                  <td key={key}><input type="text" value={row[key]} placeholder={key === 'capacity' ? 'e.g. 3 T' : key === 'certNo' ? 'auto' : ''}
                    onChange={(e) => setBulk(bulk.map((r, j) => (j === i ? { ...r, [key]: e.target.value } : r)))} /></td>
                ))}<td><button type="button" className="cf-action" aria-label="Remove row"
                  onClick={() => setBulk(bulk.filter((_, j) => j !== i))}>✕</button></td></tr>
              ))}</tbody></table>
            <button type="button" className="cf-action" style={{ marginTop: 10 }} onClick={() => setBulk([...bulk, emptyBulk()])}>＋ Add item</button>
          </div>
        </FormSection>
      )}

      <FormSection id="eq-specs" title="Specifications (tiles)" note="Labels are pre-filled for this type and editable. Only filled specifications print.">
        {(form.specifications || []).map((spec, i) => (
          <label key={i}>{spec.label || 'Specification ' + (i + 1)}
            <span className="eq-spec-row">
              <input type="text" aria-label="Specification label" value={spec.label} onChange={(e) => setSpec(i, 'label', e.target.value)} />
              <input type="text" aria-label={spec.label + ' value'} value={spec.value} placeholder="Value" onChange={(e) => setSpec(i, 'value', e.target.value)} />
            </span>
          </label>
        ))}
      </FormSection>

      <FormSection id="eq-docs" title="Documentation & conclusion">
        {DOC_LABELS.map(([key, label]) => (
          <label key={key}>{label}
            <input type="text" value={form.documentation[key] || ''}
              onChange={(e) => set('documentation', { ...form.documentation, [key]: e.target.value })} />
          </label>
        ))}
        <label className="full">Defects found / remarks
          <textarea rows={2} value={form.defects || ''} placeholder="None — or detail every defect found"
            onChange={(e) => set('defects', e.target.value)} />
        </label>
        <label className="full">Inspection note
          <textarea rows={2} value={form.inspectionNote || ''} placeholder="Notes from the inspection (technique, conditions, limitations)"
            onChange={(e) => set('inspectionNote', e.target.value)} />
        </label>
        <label className="full">Conclusion
          <textarea rows={3} value={form.conclusion} onChange={(e) => set('conclusion', e.target.value)} />
        </label>
      </FormSection>

      <FormSection id="eq-signatures" title="Signatures">
        <label>Inspected by *
          <select required value={form.examiner} onChange={(e) => {
            if (e.target.value === '__add__') { setShowInspector(true); return; }
            setShowInspector(false); set('examiner', e.target.value);
          }}>
            <option value="">— Select inspector —</option>
            {inspectors.map((n) => <option key={n} value={n}>{n}</option>)}
            {form.examiner && !inspectors.includes(form.examiner) && <option value={form.examiner}>{form.examiner}</option>}
            <option value="__add__">+ Add new inspector…</option>
          </select>
        </label>
        <label>Verified by
          <select value={form.verifiedBy} onChange={(e) => set('verifiedBy', e.target.value)}>
            <option value="">— Select verifier —</option>
            {inspectors.map((n) => <option key={n} value={n}>{n}</option>)}
            {form.verifiedBy && !inspectors.includes(form.verifiedBy) && <option value={form.verifiedBy}>{form.verifiedBy}</option>}
          </select>
        </label>
        <label>Created by (your name)
          <input type="text" value={form.createdBy} disabled={!!lockedBy} onChange={(e) => set('createdBy', e.target.value)} />
          <span className="cf-hint">{lockedBy ? 'Signed in as ' + lockedBy + ' — records save under your name.' : 'So the dashboard can show who created this certificate.'}</span>
        </label>
        {showInspector && (
          <label>Add new inspector
            <span className="inline-add">
              <input type="text" value={newInspector} placeholder="Inspector name" onChange={(e) => setNewInspector(e.target.value)} />
              <button type="button" className="btn ghost" onClick={() => {
                if (!newInspector.trim()) return;
                addInspector(newInspector).then(setInspectors); set('examiner', newInspector.trim());
                setNewInspector(''); setShowInspector(false);
              }}>Add</button>
            </span>
          </label>
        )}
      </FormSection>

      <FormSection id="eq-checklist" title={'Checklist — default satisfactory (' + checklist.length + ' items)'}
        note="Result and remarks for every item. Inspection photos print at the end of the certificate.">
        <div className="full eq-table-wrap">
          <table className="eq-table eq-check-table"><thead><tr><th>#</th><th>Description</th><th>Result</th><th>Remarks</th></tr></thead>
            <tbody>{checklist.map((item, i) => (
              <tr key={item}><td>{i + 1}</td><td>{item}</td>
                <td><select aria-label={item} value={form.checklist[item] || 'Satisfactory'}
                  onChange={(e) => set('checklist', { ...form.checklist, [item]: e.target.value })}>
                  <option>Satisfactory</option><option>Unsatisfactory</option><option>N/A</option>
                </select></td>
                <td><input type="text" placeholder="—" value={form.checklistRemarks[item] || ''}
                  onChange={(e) => set('checklistRemarks', { ...form.checklistRemarks, [item]: e.target.value })} /></td>
              </tr>
            ))}</tbody></table>
        </div>
        <div className="full">
          <span className="cf-hint" style={{ display: 'block', marginBottom: 8 }}>
            Inspection photos — up to 12, downscaled automatically. Photos print at the end of the certificate.
          </span>
          <div className="cf-actions">
            <button type="button" className="cf-action" onClick={() => photosRef.current && photosRef.current.click()}>⬆ Add photos</button>
          </div>
          <input ref={photosRef} type="file" accept="image/*" multiple onChange={onPhotos} style={{ display: 'none' }} />
          <div className="cf-photo-row" style={{ marginTop: 10 }}>
            {(form.inspectionPhotos || []).map((src, i) => (
              <span key={i} style={{ display: 'inline-flex', flexDirection: 'column', gap: 4 }}>
                <img src={src} alt={'Inspection photo ' + (i + 1)} className="cf-photo-preview" />
                <button type="button" className="cf-action" onClick={() => set('inspectionPhotos', form.inspectionPhotos.filter((_, j) => j !== i))}>Remove</button>
              </span>
            ))}
            {photoMsg && <span className="cf-hint">{photoMsg}</span>}
          </div>
        </div>
      </FormSection>

      <FormFooter errors={errors} checked={checked} onCheck={checkEntries}
        summary={displayName + ' · ' + (form.priceSar == null || form.priceSar === '' ? '—' : Number(form.priceSar).toFixed(2)) + ' SAR · ' + (form.issueDate || '—')}
        submitLabel={submitLabel || 'Generate Certificate'} saving={saving} saved={saved} />
    </form>
  );
}
