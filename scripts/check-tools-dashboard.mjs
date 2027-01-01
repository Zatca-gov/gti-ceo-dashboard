// Logic tests for Part C: load-test calculator + standards search
// (lib/dashboard/load-calc.js, pure). Run: node scripts/check-tools-dashboard.mjs
import assert from 'node:assert';
import {
  allowableAtRadius, calculateLoadTest, swlTable,
  standardsRows, searchStandards, filterSavedCalculations, toCsv,
} from '../lib/dashboard/load-calc.js';
import { CERTIFICATE_TYPES } from '../lib/dashboard/certificate-types.js';

// --- Allowable load: moment estimate, capped at rated capacity -------
assert.equal(allowableAtRadius(50, 3, 3), 50); // at reference radius
assert.equal(allowableAtRadius(50, 3, 6), 25); // double radius, half load
assert.equal(allowableAtRadius(50, 3, 10), 15);
assert.equal(allowableAtRadius(50, 3, 1.5), 50); // shorter radius never raises rating
assert.equal(allowableAtRadius(0, 3, 6), null);
assert.equal(allowableAtRadius(50, 0, 6), null);
assert.equal(allowableAtRadius(50, 3, 'x'), null);

// --- Full calculation --------------------------------------------------
let c = calculateLoadTest({
  ratedCapacity: 50, referenceRadius: 3, radius: 10, boomLength: 40, testLoadPercent: 110,
});
assert.equal(c.ok, true);
assert.equal(c.swlAtRadius, 15);
assert.equal(c.testLoad, 16.5); // 110% of SWL at radius
assert.equal(c.testMoment, 165);
assert.equal(c.loadMoment, 150);
assert.equal(c.utilisationPercent, 110);
assert.equal(c.warnings.length, 1); // overload warning only
assert.match(c.warnings[0], /overload/);

c = calculateLoadTest({
  ratedCapacity: '20', referenceRadius: '3', radius: '45', boomLength: '40', testLoadPercent: '100',
});
assert.equal(c.ok, true); // string inputs from the form work
assert.equal(c.warnings.length, 1);
assert.match(c.warnings[0], /cannot be reached/);

c = calculateLoadTest({ ratedCapacity: '', referenceRadius: 3, radius: 10, testLoadPercent: 100 });
assert.equal(c.ok, false);
assert.ok(c.errors.some((e) => /Rated capacity/.test(e)));
c = calculateLoadTest({ ratedCapacity: 50, referenceRadius: 3, radius: 10, testLoadPercent: 0 });
assert.equal(c.ok, false);
c = calculateLoadTest({ ratedCapacity: 50, referenceRadius: 3, radius: 10, testLoadPercent: 250 });
assert.equal(c.ok, false);

// --- SWL table: steps out, capped by boom, boom end included ---------
let table = swlTable({ ratedCapacity: 50, referenceRadius: 3, boomLength: 12 });
assert.deepEqual(table.map((r) => r.radius), [1.5, 2.25, 3, 3.75, 4.5, 6, 7.5, 9, 12]);
assert.equal(table.find((r) => r.radius === 6).allowableLoad, 25);
assert.equal(table.find((r) => r.radius === 1.5).allowableLoad, 50); // capped
assert.ok(table.every((r) => r.radius <= 12));
table = swlTable({ ratedCapacity: 50, referenceRadius: 3, radii: [20, 5, 5, 10] });
assert.deepEqual(table.map((r) => r.radius), [5, 10, 20]); // sorted + deduped
assert.deepEqual(swlTable({ ratedCapacity: 0, referenceRadius: 3 }), []);

// --- Standards rows + search over the real catalogue ------------------
const rows = standardsRows(CERTIFICATE_TYPES);
assert.equal(rows.length, CERTIFICATE_TYPES.length);
assert.ok(rows.filter((r) => r.standard).length > 200, 'most types carry a standard');
assert.ok(rows.every((r) => r.type && r.category));

const excavator = searchStandards(rows, { query: 'excavator' });
assert.ok(excavator.some((r) => /Excavator/.test(r.type) && /ISO 20474/.test(r.standard)));
const loler = searchStandards(rows, { query: 'LOLER' });
assert.ok(loler.length > 0 && loler.every((r) => /LOLER/i.test(r.standard)));
assert.equal(searchStandards(rows, { query: 'zzz-no-match' }).length, 0);
const cranes = searchStandards(rows, { category: 'Cranes & Hoists' });
assert.ok(cranes.length > 0 && cranes.every((r) => r.category === 'Cranes & Hoists'));
const equipment = searchStandards(rows, { kind: 'equipment' });
assert.ok(equipment.length > 0 && equipment.every((r) => r.kind === 'equipment'));
assert.equal(searchStandards(rows, {}).length, rows.length);
// Every word must match.
assert.equal(searchStandards(rows, { query: 'excavator zzz' }).length, 0);

// --- Saved calculations search -----------------------------------------
const saved = [
  { label: 'Mobile crane — Jubail', ratedCapacity: 50, radius: 10, testLoad: 16.5, savedAt: '2027-01-01' },
  { label: 'Tower crane — Riyadh', ratedCapacity: 12, radius: 30, testLoad: 1.2, savedAt: '2027-01-02' },
];
assert.equal(filterSavedCalculations(saved, 'jubail').length, 1);
assert.equal(filterSavedCalculations(saved, 'crane').length, 2);
assert.equal(filterSavedCalculations(saved, '').length, 2);
assert.equal(filterSavedCalculations(null, 'x').length, 0);

// --- CSV escaping --------------------------------------------------------
const csv = toCsv(
  [{ a: 'x,y', b: 'say "hi"', c: 'line1\nline2', d: null }],
  [{ key: 'a', label: 'A' }, { key: 'b', label: 'B' }, { key: 'c', label: 'C' }, { key: 'd', label: 'D' }],
);
assert.equal(csv, 'A,B,C,D\r\n"x,y","say ""hi""","line1\nline2",\r\n');

console.log('check-tools-dashboard: all assertions passed');
console.log('  standards rows:', rows.length,
  '| with standard:', rows.filter((r) => r.standard).length,
  '| LOLER matches:', loler.length);
