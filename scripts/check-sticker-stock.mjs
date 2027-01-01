// Logic tests for sticker stock: range generation, leading zeros,
// duplicate skipping, next-up ordering, claim decisions, reconciliation.
// Run: node scripts/check-sticker-stock.mjs
import assert from 'node:assert';
import {
  generateRange, parseStickerList, splitDuplicates, nextUpSticker,
  claimDecision, reconcileStickers, stickerDocId, stickerKey,
} from '../lib/dashboard/sticker-stock.js';

// Range with leading zeros kept, prefix + suffix.
let r = generateRange({ prefix: 'GTI-', first: '001501', last: '001503', suffix: '' });
assert.equal(r.ok, true);
assert.deepEqual(r.values, ['GTI-001501', 'GTI-001502', 'GTI-001503']);

// Width grows when the last number is wider.
r = generateRange({ first: '098', last: '100' });
assert.deepEqual(r.values, ['098', '099', '100']);

// Single sticker range.
r = generateRange({ prefix: 'IES-', first: '7', last: '7' });
assert.deepEqual(r.values, ['IES-7']);

// Invalid ranges.
assert.equal(generateRange({ first: 'abc', last: '10' }).ok, false);
assert.equal(generateRange({ first: '10', last: '9' }).ok, false);
assert.equal(generateRange({ first: '1', last: '5001' }).ok, false);
assert.equal(generateRange({ first: '1', last: '5000' }).values.length, 5000);

// Paste a list: lines + commas, blanks dropped.
r = parseStickerList('A-1\nA-2, A-3\r\n\nA-4;');
assert.deepEqual(r.values, ['A-1', 'A-2', 'A-3', 'A-4']);
assert.equal(parseStickerList('  \n ').ok, false);
assert.equal(parseStickerList('bad/value').ok, false);

// Duplicate skipping: in stock, used on records, repeated in batch, case.
const split = splitDuplicates(
  ['GTI-001', 'gti-002', 'GTI-003', 'GTI-003', 'GTI-004'],
  new Set([stickerKey('GTI-001'), stickerKey('GTI-002')]),
);
assert.deepEqual(split.fresh, ['GTI-003', 'GTI-004']);
assert.deepEqual(split.duplicates, ['GTI-001', 'gti-002', 'GTI-003']);

// Deterministic doc ids, case-insensitive identity.
assert.equal(stickerDocId('GTI-001'), stickerDocId('gti-001'));
assert.notEqual(stickerDocId('GTI-001'), stickerDocId('GTI-002'));
assert.equal(stickerDocId('A/B'), stickerDocId('a/b'));

// Next Up = earliest added available; used/void skipped.
const rows = [
  { value: 'S-3', status: 'available', seq: 30, addedAt: '2027-01-03' },
  { value: 'S-1', status: 'used', seq: 10, addedAt: '2027-01-01' },
  { value: 'S-2', status: 'available', seq: 20, addedAt: '2027-01-02' },
  { value: 'S-0', status: 'void', seq: 5, addedAt: '2026-12-31' },
];
assert.equal(nextUpSticker(rows).value, 'S-2');
assert.equal(nextUpSticker([{ value: 'S-1', status: 'used', seq: 1 }]), null);

// Claim decisions.
assert.equal(claimDecision(null).action, 'create-typed');
assert.equal(claimDecision({ value: 'S-1', status: 'available' }).action, 'claim');
assert.equal(claimDecision({ value: 'S-1', status: 'void' }).action, 'reject');
const used = claimDecision({ value: 'S-1', status: 'used', certNo: 'IRC1' });
assert.equal(used.action, 'reject');
assert.match(used.error, /IRC1/);

// Reconciliation: record-only sticker = Used typed, once.
let out = reconcileStickers([], [
  { id: 'r1', stickerNo: 'STK-1', certNo: 'IRC1', createdAt: '2026-12-01' },
  { id: 'r2', stickerNo: '', certNo: 'IRC2' },
]);
assert.equal(out.rows.length, 1);
assert.equal(out.rows[0].status, 'used');
assert.equal(out.rows[0].typed, true);
assert.equal(out.counts.used, 1);
assert.equal(out.nextUp, '');

// Inventory + record same sticker: one row, used, not double-counted.
out = reconcileStickers(
  [{ id: 'x', value: 'GTI-001', status: 'available', seq: 1, addedAt: '2027-01-01' },
   { id: 'y', value: 'GTI-002', status: 'available', seq: 2, addedAt: '2027-01-01' }],
  [{ id: 'r1', stickerNo: 'gti-001', certNo: 'IRC9', createdAt: '2026-12-20' }],
);
assert.equal(out.rows.length, 2);
assert.equal(out.counts.available, 1);
assert.equal(out.counts.used, 1);
assert.equal(out.nextUp, 'GTI-002');
assert.equal(out.rows.find((x) => x.value === 'GTI-001').certNo, 'IRC9');

// Duplicate sticker on two records: one row, flagged, both certificates.
out = reconcileStickers([], [
  { id: 'r1', stickerNo: 'STK-5', certNo: 'IRC1' },
  { id: 'r2', stickerNo: 'STK-5', certNo: 'IRC2' },
]);
assert.equal(out.rows.length, 1);
assert.equal(out.rows[0].duplicate, true);
assert.equal(out.rows[0].certificates.length, 2);
assert.equal(out.counts.used, 1);

console.log('sticker-stock logic checks passed');
