// Catalogue + schema checks: 249 equipment types, category counts,
// unique ids, templates resolve, equipment payload accepted, spoofed
// type rejected, operator payload unchanged, lite has no photos/specs.
import assert from 'node:assert';
import { CERTIFICATE_TYPES, EQUIPMENT_TYPE_LIST, OPERATOR_TYPE_LIST, EQUIPMENT_CATEGORIES, checklistFor, specLabelsFor } from '../lib/dashboard/certificate-types.js';
import { validateRecordInput, liteRecord } from '../lib/dashboard/record-schema.js';

const expected = { 'Earth-moving': 8, 'Road & compaction': 15, 'Haulage & handling': 13, 'Concrete & plant': 9, 'Cranes': 11, 'Access': 12, 'Lifting accessories': 31, 'Fire & emergency': 2, 'Safety & rescue': 13, 'Calibration': 63, 'Electromechanical': 62, 'Testing & NDT': 10 };
assert.equal(EQUIPMENT_TYPE_LIST.length, 249, 'equipment count');
assert.equal(OPERATOR_TYPE_LIST.length, 52, 'operator count');
for (const c of EQUIPMENT_CATEGORIES) assert.equal(EQUIPMENT_TYPE_LIST.filter((t) => t.category === c).length, expected[c], c);
assert.equal(new Set(CERTIFICATE_TYPES.map((t) => t.id)).size, CERTIFICATE_TYPES.length, 'unique ids');
for (const t of EQUIPMENT_TYPE_LIST) {
  assert.ok(t.name && t.description && t.validity, t.id);
  assert.ok(checklistFor(t).length >= 3 && checklistFor(t).length <= 19, t.id + ' checklist');
  assert.equal(specLabelsFor(t).length, 4, t.id + ' specs');
}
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
console.log('OK: 249 equipment + 52 operator types, schema checks passed');
