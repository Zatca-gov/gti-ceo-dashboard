// IES checklists-page content alignment: group names/counts/order and
// exact display names match IES (256), GTI-only types marked, operator
// types after equipment, search resolves old + IES names, stored
// catalogue name/id unchanged.
import assert from 'node:assert';
import {
  CERTIFICATE_TYPES, EQUIPMENT_TYPE_LIST, OPERATOR_TYPE_LIST,
  IES_CHECKLIST_GROUPS, checklistOrderedTypes, checklistCategoryFor,
  displayNameFor, typeById, typeByName, checklistFor,
} from '../lib/dashboard/certificate-types.js';
import { IES_FORM_DATA } from '../lib/dashboard/ies-form-data.js';
import { effectiveService } from '../lib/dashboard/settings-extended-schema.js';

const expected = {
  'Access Equipment': 6, 'Calibration': 73, 'Cranes & Hoists': 5,
  'Electromechanical Equipment': 73, 'Fire & Emergency Equipment': 2,
  'Heavy Equipment': 37, 'Lifting Accessories': 38,
  'Safety & Rescue Equipment': 13, 'Testing & NDT Reports': 9,
};
assert.deepEqual(IES_CHECKLIST_GROUPS, Object.keys(expected), 'group order');
let iesTotal = 0;
for (const [group, count] of Object.entries(expected)) {
  const inGroup = EQUIPMENT_TYPE_LIST.filter((t) => checklistCategoryFor(t) === group);
  assert.equal(inGroup.filter((t) => !t.gtiOnly).length, count, group + ' IES count');
  iesTotal += count;
}
assert.equal(iesTotal, 256, '256 IES equipment');
assert.equal(EQUIPMENT_TYPE_LIST.length, 258, '258 GTI equipment');
assert.equal(OPERATOR_TYPE_LIST.length, 52, '52 operator/welder');
assert.deepEqual(EQUIPMENT_TYPE_LIST.filter((t) => t.gtiOnly).map((t) => t.id).sort(),
  ['ring-clutch', 'stack-emission-report'], 'only GTI-only equipment');
assert.equal(checklistCategoryFor(typeById('ring-clutch')), 'Lifting Accessories');
assert.equal(checklistCategoryFor(typeById('stack-emission-report')), 'Testing & NDT Reports');
// Tanker + Wire Rope are inside the IES 256 checklist, not GTI-only.
assert.equal(typeById('tanker').gtiOnly, false);
assert.equal(checklistCategoryFor(typeById('tanker')), 'Heavy Equipment');
assert.equal(typeById('wire-rope-tower-crane').gtiOnly, false);
assert.equal(checklistCategoryFor(typeById('wire-rope-tower-crane')), 'Cranes & Hoists');

// Order: first/last of page, group sequence, operator after equipment.
const ordered = checklistOrderedTypes(CERTIFICATE_TYPES);
assert.equal(ordered.length, 310);
assert.deepEqual(ordered.slice(0, 6).map(displayNameFor), [
  'Building Maintenance Unit (BMU)', 'Mast Climbing Work Platform',
  'Mobile Scaffold Tower (Aluminium)', 'Scaffolding',
  'Steel Walkway Platform', 'Trench Shoring Box',
], 'Access order');
assert.equal(displayNameFor(ordered[6]), 'Air Blower', 'Calibration follows Access');
const equipment = ordered.filter((t) => t.kind === 'equipment');
assert.equal(equipment.length, 258);
assert.ok(ordered.slice(258).every((t) => t.kind !== 'equipment'), 'operator after equipment');
// GTI-only last in their group.
const lifting = equipment.filter((t) => checklistCategoryFor(t) === 'Lifting Accessories');
assert.equal(lifting[lifting.length - 1].id, 'ring-clutch');
const testing = equipment.filter((t) => checklistCategoryFor(t) === 'Testing & NDT Reports');
assert.equal(testing[testing.length - 1].id, 'stack-emission-report');

// Exact IES display names where GTI catalogue name differed (31).
const renamed = EQUIPMENT_TYPE_LIST.filter((t) => displayNameFor(t) !== t.name);
assert.equal(renamed.length, 31, '31 display-name differences aligned');
assert.equal(displayNameFor(typeById('concrete-mixer-truck')), 'Concrete Mixer');
assert.equal(displayNameFor(typeById('portable-gas-detector')), 'Gas Detector');
assert.equal(displayNameFor(typeById('mpt-test-report')), 'Magnetic Particle Examination Report');
assert.equal(displayNameFor(typeById('web-sling')), 'Webbing / Round Sling');
assert.equal(displayNameFor(typeById('cable-laying-machine-iec-60204-1')), 'Cable Laying Machine');
// Generate picker / form display default = IES name; Settings rename wins.
assert.equal(effectiveService(typeById('concrete-mixer-truck'), {}).name, 'Concrete Mixer');
assert.equal(effectiveService(typeById('concrete-mixer-truck'),
  { 'concrete-mixer-truck': { name: 'Mixer Truck' } }).name, 'Mixer Truck');
// Search/lookup resolves both old GTI name and IES name; id unchanged.
assert.equal(typeByName('Concrete Mixer (Truck)').id, 'concrete-mixer-truck');
assert.equal(typeByName('Concrete Mixer').id, 'concrete-mixer-truck');
assert.equal(typeByName('Portable Gas Detector').id, 'portable-gas-detector');
assert.equal(typeByName('Gas Detector').id, 'portable-gas-detector');
assert.equal(typeByName('MPT Test Report').id, 'mpt-test-report');
assert.equal(typeByName('Magnetic Particle Examination Report').id, 'mpt-test-report');
assert.equal(typeById('concrete-mixer-truck').name, 'Concrete Mixer (Truck)', 'stored name unchanged');

// Content re-verify: 188/188 exact points, 256/256 standards.
const mapped = Object.keys(IES_FORM_DATA);
assert.equal(mapped.length, 256);
assert.equal(mapped.filter((id) => IES_FORM_DATA[id].points).length, 188);
for (const id of mapped) {
  const t = typeById(id);
  assert.ok(t && !t.gtiOnly, id + ' mapped IES type');
  assert.equal(t.standard, IES_FORM_DATA[id].standard, id + ' standard');
  if (IES_FORM_DATA[id].points) assert.deepEqual(checklistFor(t), IES_FORM_DATA[id].points, id + ' points');
}
console.log('OK: checklist groups/names/order 256 IES + 2 GTI + 52 operator, 188/188 points, 256/256 standards');
