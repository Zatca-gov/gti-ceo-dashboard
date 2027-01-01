// Catalogue + schema checks: 258 equipment types, category counts,
// unique ids, templates resolve, equipment payload accepted, spoofed
// type rejected, operator payload unchanged, lite has no photos/specs.
import assert from 'node:assert';
import { CERTIFICATE_TYPES, EQUIPMENT_TYPE_LIST, OPERATOR_TYPE_LIST, EQUIPMENT_CATEGORIES, checklistFor, specLabelsFor, typeById } from '../lib/dashboard/certificate-types.js';
import { validateRecordInput, liteRecord } from '../lib/dashboard/record-schema.js';

const expected = { 'Earth-moving': 8, 'Road & compaction': 15, 'Haulage & handling': 14, 'Concrete & plant': 9, 'Cranes': 12, 'Access': 12, 'Lifting accessories': 31, 'Fire & emergency': 2, 'Safety & rescue': 13, 'Calibration': 70, 'Electromechanical': 62, 'Testing & NDT': 10 };
assert.equal(EQUIPMENT_TYPE_LIST.length, 258, 'equipment count');
assert.equal(OPERATOR_TYPE_LIST.length, 52, 'operator count');
for (const c of EQUIPMENT_CATEGORIES) assert.equal(EQUIPMENT_TYPE_LIST.filter((t) => t.category === c).length, expected[c], c);
assert.equal(new Set(CERTIFICATE_TYPES.map((t) => t.id)).size, CERTIFICATE_TYPES.length, 'unique ids');
for (const t of EQUIPMENT_TYPE_LIST) {
  assert.ok(t.name && t.description && t.validity, t.id);
  assert.ok(checklistFor(t).length >= 3 && checklistFor(t).length <= 19, t.id + ' checklist');
  assert.equal(specLabelsFor(t).length, 4, t.id + ' specs');
}

// Checklist mapping: a type shows its own points, never an unrelated
// category's (Rail Lifting Clamp sits in the Earth-moving picker group
// but must not show earth-moving machine points).
const rail = checklistFor(typeById('rail-lifting-clamp'));
assert.equal(rail.length, 9, 'rail clamp 9 points');
assert.ok(rail.some((x) => /jaw opening/i.test(x)) && rail.some((x) => /2 x WLL/.test(x)), 'rail clamp points');
assert.ok(!rail.some((x) => /bucket|tracks|seat belt|operator cab/i.test(x)), 'rail clamp not earth-moving');
assert.equal(checklistFor(typeById('fire-extinguisher')).length, 6, 'fire extinguisher 6 checks');
assert.equal(checklistFor(typeById('gas-cutting-set-oxy-fuel')).length, 12, 'gas cutting set 12 checks');
assert.ok(checklistFor(typeById('excavator')).some((x) => /bucket/i.test(x)), 'excavator keeps machine points');
assert.ok(!checklistFor(null).some((x) => /bucket|tracks/i.test(x)), 'unknown type generic, not earth-moving');

const eq = validateRecordInput({ recordType: 'equipment', certificateTypeId: 'chain-sling', company: 'Test Co', certNo: 'GTI-1', stickerNo: 'STK-1', priceSar: 100, equipmentSerial: 'S1', variantRows: [{ serial: 'S1' }], inspectionPhotos: ['data:image/jpeg;base64,abc'] });
assert.equal(eq.ok, true, JSON.stringify(eq));
assert.equal(eq.data.trade, 'Chain Sling');
assert.equal(eq.data.certificateCategory, 'Lifting accessories');
const spoof = validateRecordInput({ recordType: 'equipment', certificateTypeId: 'not-real', company: 'X', certNo: '1' });
assert.equal(spoof.ok, false, 'spoofed type rejected');
const op = validateRecordInput({ name: 'Test Person', certNo: 'IRC1', trade: 'Forklift Operator' });
assert.equal(op.ok, true, 'operator unchanged');
const lite = liteRecord({ id: 'x', trade: 'Excavator', certificateTypeId: 'excavator', equipmentSerial: 'S9', nameplatePhoto: 'data:image/jpeg;base64,zzz', specifications: [{ label: 'Type', value: 'X' }], inspectionPhotos: ['data:image/jpeg;base64,zzz'] });
assert.equal(lite.equipmentSerial, 'S9');
assert.equal(lite.nameplatePhoto, null);
assert.deepEqual(lite.inspectionPhotos, []);
assert.deepEqual(lite.specifications, []);

// The 9 forms added 2027-01-01 (missing vs IES checklist): full types
// with own checklists, spec tiles, blank price, Arabic name.
for (const id of ['automated-external-defibrillator-aed', 'dc-hipot-tester', 'high-current-generator',
  'laser-plummet', 'transformer-dc-resistance-tester', 'vlf-cable-tester', 'weather-monitoring-station',
  'wire-rope-tower-crane', 'tanker']) {
  const t = typeById(id);
  assert.ok(t, id + ' exists');
  assert.equal(t.priceSar, null, id + ' blank price');
  assert.ok(t.arabic, id + ' arabic name');
  assert.ok(checklistFor(t).length >= 8, id + ' own checklist');
}
assert.equal(typeById('automated-external-defibrillator-aed').family, 'calibration');
assert.equal(typeById('wire-rope-tower-crane').category, 'Cranes');
assert.equal(typeById('tanker').category, 'Haulage & handling');
assert.ok(checklistFor(typeById('tanker')).some((x) => /manholes/i.test(x)), 'tanker tank points');
const aed = validateRecordInput({ recordType: 'equipment', certificateTypeId: 'automated-external-defibrillator-aed', company: 'Test Co', certNo: 'GTI-2' });
assert.equal(aed.ok, true, JSON.stringify(aed));
assert.equal(aed.data.certificateCategory, 'Calibration');
console.log('OK: 258 equipment + 52 operator types, schema checks passed');
