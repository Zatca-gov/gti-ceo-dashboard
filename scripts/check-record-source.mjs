// Logic tests for CEO-portal record separation: classification,
// counts filter, numbering collision with hidden main-dashboard
// records, sticker display filter. Run: node scripts/check-record-source.mjs
import assert from 'node:assert';
import {
  CEO_PORTAL_SOURCE, isCeoPortalRecord, recordSource, filterCeoPortalRecords,
} from '../lib/dashboard/record-source.js';
import { safeNextNumber } from '../lib/dashboard/settings-extended-schema.js';
import { reconcileStickers, filterCeoStickerRows } from '../lib/dashboard/sticker-stock.js';

// Classification.
assert.equal(isCeoPortalRecord({ source: 'ceo-portal', recordType: '' }), true);
assert.equal(isCeoPortalRecord({ source: 'ceo-portal', recordType: 'welder' }), true);
// Pre-tag equipment = CEO-generated (types exist only in CEO portal).
assert.equal(isCeoPortalRecord({ recordType: 'equipment' }), true);
assert.equal(isCeoPortalRecord({ certificateTypeId: 'excavator' }), true);
// Untagged operator/welder = main-dashboard data, hidden.
assert.equal(isCeoPortalRecord({ recordType: '' }), false);
assert.equal(isCeoPortalRecord({ recordType: 'welder' }), false);
assert.equal(isCeoPortalRecord({ source: 'main-site', recordType: '' }), false);
assert.equal(isCeoPortalRecord(null), false);
assert.equal(recordSource({ recordType: 'equipment' }), CEO_PORTAL_SOURCE);
assert.equal(recordSource({ recordType: '' }), '');

// Counts filter: 18 main cards + 2 CEO records -> portal shows 2.
const mainCards = Array.from({ length: 18 }, (_, i) => ({
  id: 'main-' + i, recordType: '', certNo: 'GR261' + String(i).padStart(2, '0'),
  city: 'Riyadh', stickerNo: 'STK-MAIN-' + i,
}));
const ceoRecords = [
  { id: 'ceo-eq', recordType: 'equipment', certNo: 'IRC2633458', stickerNo: 'STK-CEO-1' },
  { id: 'ceo-op', source: 'ceo-portal', recordType: '', certNo: 'GR26199', stickerNo: 'STK-CEO-2' },
];
const visible = filterCeoPortalRecords([...mainCards, ...ceoRecords]);
assert.equal(visible.length, 2);
assert.deepEqual(visible.map((r) => r.id), ['ceo-eq', 'ceo-op']);

// Numbering collision: safe next checks ALL cert numbers, including
// hidden main-dashboard ones, so GR26118 is never reused.
const allCertNos = [...mainCards, ...ceoRecords].map((r) => r.certNo);
assert.equal(safeNextNumber('GR', 26101, allCertNos), 26200);
assert.equal(safeNextNumber('GR', null, mainCards.map((r) => r.certNo)), 26118);

// Sticker display: main-card typed stickers hidden, inventory kept,
// sticker used on a main card never offered as available.
const inventory = [
  { id: 's1', value: 'STK-CEO-1', status: 'used', recordId: 'ceo-eq', certNo: 'IRC2633458' },
  { id: 's2', value: 'STK-NEXT', status: 'available', seq: 5 },
  // Added to stock, then used on a main-dashboard card:
  { id: 's3', value: 'STK-MAIN-0', status: 'available', seq: 1 },
];
const all = reconcileStickers(inventory, [...mainCards, ...ceoRecords]);
const view = filterCeoStickerRows(all.rows, ceoRecords.map((r) => r.id));
const values = view.rows.map((r) => r.value);
assert.ok(!values.includes('STK-MAIN-1'), 'main typed sticker hidden');
assert.ok(values.includes('STK-CEO-1') && values.includes('STK-NEXT'));
const mainUsed = view.rows.find((r) => r.value === 'STK-MAIN-0');
assert.equal(mainUsed.status, 'used', 'used on main card -> not available');
assert.equal(mainUsed.certNo, '', 'hidden certificate link stripped');
assert.equal(view.nextUp, 'STK-NEXT');
assert.equal(view.counts.available, 1);

console.log('check-record-source: all passed');
