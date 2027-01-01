// IES inner-form parity: exact points for 188 types, standards for all
// 256 mapped types, conclusions, spec/particular labels, validity and
// price defaults, schema caps covering the longest checklist + photos.
import assert from 'node:assert';
import { EQUIPMENT_TYPE_LIST, checklistFor, specLabelsFor, typeById, formDataFor, conclusionFor, VALIDITY_OPTIONS } from '../lib/dashboard/certificate-types.js';
import { IES_FORM_DATA } from '../lib/dashboard/ies-form-data.js';
import { validateRecordInput } from '../lib/dashboard/record-schema.js';

const mapped = Object.keys(IES_FORM_DATA);
assert.equal(mapped.length, 256, '256 IES types mapped');
assert.equal(mapped.filter((id) => IES_FORM_DATA[id].points).length, 188, '188 exact-point types');
assert.equal(mapped.filter((id) => IES_FORM_DATA[id].standard).length, 256, '256 standards');
assert.equal(mapped.filter((id) => IES_FORM_DATA[id].conclusion).length, 181, '181 conclusions');
for (const id of mapped) {
  const t = typeById(id);
  assert.ok(t, id + ' exists in GTI');
  assert.equal(t.standard, IES_FORM_DATA[id].standard, id + ' standard prefilled');
  if (IES_FORM_DATA[id].points) {
    assert.deepEqual(checklistFor(t), IES_FORM_DATA[id].points, id + ' exact points');
  } else {
    assert.ok(checklistFor(t).length >= 3, id + ' keeps GTI points (calibration/NDT)');
  }
  if (IES_FORM_DATA[id].conclusion) assert.equal(conclusionFor(t), IES_FORM_DATA[id].conclusion, id + ' conclusion');
  if (IES_FORM_DATA[id].specs && id !== 'chain-sling') {
    for (const label of IES_FORM_DATA[id].specs) assert.ok(specLabelsFor(t).includes(label), id + ' spec ' + label);
  }
}
assert.equal(checklistFor(typeById('drilling-rig')).length, 117, 'drilling rig 117 unique points');
assert.equal(new Set(checklistFor(typeById('drilling-rig'))).size, 117, 'drilling rig no exact repeats');
assert.equal(checklistFor(typeById('mobile-crane')).length, 23, 'mobile crane 23 points');
assert.deepEqual(specLabelsFor(typeById('mobile-crane')).slice(0, 4),
  ['Maximum Rated Capacity', 'Main Boom Length', 'Jib Length', 'SWL'], 'crane spec tiles');
assert.ok(VALIDITY_OPTIONS.includes('2 months'), '2-month validity option');
assert.equal(typeById('mobile-crane').validity, '3 months');
assert.equal(typeById('builders-hoist').validity, '6 months');
assert.equal(typeById('manlift').validity, '6 months');
assert.equal(typeById('chain-sling').validity, '6 months');
assert.equal(typeById('mobile-crane').priceSar, 250);
assert.equal(typeById('builders-hoist').priceSar, 529);
assert.equal(typeById('fire-extinguisher').priceSar, 11.5);
assert.equal(typeById('conductor-gripper').priceSar, 28.75);
// Only GTI-only types have no IES standard.
assert.deepEqual(EQUIPMENT_TYPE_LIST.filter((t) => !t.standard).map((t) => t.id).sort(),
  ['ring-clutch', 'stack-emission-report'], 'standards complete');
// Schema: 117-point checklist + remarks + 12 photos + load-test rows survive.
const pts = checklistFor(typeById('drilling-rig'));
const big = validateRecordInput({
  recordType: 'equipment', certificateTypeId: 'drilling-rig', company: 'Test Co', certNo: 'GTI-9',
  checklist: Object.fromEntries(pts.map((p) => [p, 'Satisfactory'])),
  checklistRemarks: Object.fromEntries(pts.map((p) => [p, 'ok'])),
  inspectionPhotos: Array.from({ length: 12 }, () => 'data:image/jpeg;base64,abc'),
  loadTestRows: [{ radius: '10m', boomLength: '30m', testLoad: '5T', swl: '6T', result: 'Satisfactory' }],
  particulars: { Project: 'P1' }, craneType: 'Truck crane', defects: 'None', inspectionNote: 'Note',
  equipmentDescription: 'Desc', equipmentSize: 'L', ownerAddress: 'Addr',
  businessName: 'Gulf Technical Inspection', businessAddress: 'Dammam',
});
assert.equal(big.ok, true, JSON.stringify(big));
assert.equal(Object.keys(big.data.checklist).length, 117, 'checklist not truncated');
assert.equal(Object.keys(big.data.checklistRemarks).length, 117, 'remarks not truncated');
assert.equal(big.data.inspectionPhotos.length, 12, '12 photos kept');
assert.equal(big.data.loadTestRows.length, 1, 'load test row kept');
assert.equal(big.data.particulars.Project, 'P1', 'particulars kept');
// Sticker optional: no sticker still validates.
const noSticker = validateRecordInput({ recordType: 'equipment', certificateTypeId: 'excavator', company: 'X', certNo: 'GTI-10' });
assert.equal(noSticker.ok, true, 'sticker optional');
console.log('OK: IES parity 188/188 exact points, 256/256 standards, 181 conclusions');
