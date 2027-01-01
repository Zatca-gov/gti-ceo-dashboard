// Checklist sheet layout similar to IES checklist PDF, compared for
// every type: white A4 model with CHECKLIST FOR <TYPE> title,
// standard, PARTICULARS fields, results/examination sections (all
// IES points shown, none dropped), defects + conclusion present.
import assert from 'node:assert';
import { CERTIFICATE_TYPES, EQUIPMENT_TYPE_LIST } from '../lib/dashboard/certificate-types.js';
import { IES_FORM_DATA } from '../lib/dashboard/ies-form-data.js';
import { sheetModelFor } from '../lib/dashboard/checklist-sheet.js';

let iesChecked = 0;
for (const type of CERTIFICATE_TYPES) {
  const m = sheetModelFor(type);
  assert.ok(m.title.startsWith('CHECKLIST FOR '), type.id + ' title');
  assert.ok(m.particulars.length >= 4, type.id + ' particulars');
  assert.ok(m.sections.length >= 1, type.id + ' sections');
  assert.equal(m.conclusion, '', type.id + ' blank conclusion box like IES sheet');
  for (const s of m.sections) {
    assert.ok(s.title, type.id + ' section title');
    if (s.kind === 'table') assert.ok(s.columns.length >= 3 && s.rows >= 3, type.id + ' table ' + s.title);
    if (s.kind === 'lines') assert.ok(s.fields.length >= 3, type.id + ' lines ' + s.title);
    if (s.kind === 'points') assert.ok(s.points.length >= 3, type.id + ' points ' + s.title);
  }
  const ies = IES_FORM_DATA[type.id];
  if (ies) {
    iesChecked += 1;
    assert.equal(m.standard, ies.standard, type.id + ' standard');
    assert.deepEqual(m.particulars, ies.particulars, type.id + ' particulars exact');
    assert.deepEqual(m.specs, ies.specs || [], type.id + ' specs exact');
    if (ies.points && ies.points.length) {
      assert.equal(m.pointsShown, ies.points.length, type.id + ' all IES points shown');
      const shown = m.sections.find((s) => s.kind === 'points');
      assert.deepEqual(shown.points, ies.points, type.id + ' points exact wording');
    }
  }
}
assert.equal(iesChecked, 256, 'all 256 IES types compared');
assert.equal(EQUIPMENT_TYPE_LIST.length, 258, '258 equipment');
assert.equal(CERTIFICATE_TYPES.length, 310, '310 total');

// Spot checks: Bolt results table, Mobile Crane load test, Pressure
// Gauge calibration results.
const byId = (id) => sheetModelFor(CERTIFICATE_TYPES.find((t) => t.id === id));
const bolt = byId('bolt-tightening-inspection');
assert.equal(bolt.title, 'CHECKLIST FOR BOLT TIGHTENING INSPECTION');
assert.equal(bolt.standard, 'ASTM F3125/F3125M-19');
assert.equal(bolt.particulars.length, 17);
assert.deepEqual(bolt.sections[0].columns,
  ['BRACKET / JOINT REF.', 'BOLT REFERENCE', 'REQUIRED TORQUE (NM)', 'MEASURED TORQUE (NM)', 'FINAL RESULT', 'COMMENTS']);
assert.equal(bolt.sections[0].rows, 10, 'bolt 10 rows');
const crane = byId('mobile-crane');
assert.equal(crane.pointsShown, 23, 'mobile crane 23 points');
assert.ok(crane.sections.some((s) => /LOAD TEST/.test(s.title) && s.kind === 'table'), 'crane load test table');
const gauge = byId('pressure-gauge');
const gaugeCal = gauge.sections.find((s) => s.title === 'CALIBRATION RESULTS');
assert.ok(gaugeCal, 'gauge calibration results');
assert.deepEqual(gaugeCal.columns,
  ['NO.', 'REFERENCE VALUE', 'INSTRUMENT READING', 'TOLERANCE', 'ERROR', 'RESULT']);
assert.equal(gaugeCal.rows, 5, 'gauge 5 rows');
assert.deepEqual(gaugeCal.rowData.map((r) => r[1]), ['0% FS', '25% FS', '50% FS', '75% FS', '100% FS']);
assert.deepEqual(gauge.specs, ['Range', 'Unit', 'Dial Size', 'Accuracy Class']);
const rig = byId('drilling-rig');
assert.equal(rig.pointsShown, 117, 'drilling rig 117 points, none dropped');

console.log('check-checklist-sheet: OK — 256 IES types compared, particulars/specs/points exact, Bolt/Crane/Gauge sections present');
