// Logic tests for dashboard search: matching (AND across words), ranking,
// page search, record/billing/client search, table filtering, data-quality
// groups and CSV. Run: node scripts/check-search.mjs
import assert from 'node:assert';
import {
  normalizeText, queryTokens, scoreFields, matchesQuery,
  searchPages, recordTypeOf, recordStatusOf, searchRecords,
  countRecordMatches, filterRecords, searchBilling, billingHref,
  deriveClients, searchClients, isMissingSticker, dataQuality,
  csvCell, recordsToCsv,
} from '../lib/dashboard/search.js';

// Normalising + tokens.
assert.equal(normalizeText('  Ahmed   ALI '), 'ahmed ali');
assert.deepEqual(queryTokens('  riyadh  crane '), ['riyadh', 'crane']);
assert.deepEqual(queryTokens('   '), []);

// AND semantics: every word must match somewhere.
const fields = [{ value: 'Ahmed Ali', weight: 3 }, { value: 'Riyadh', weight: 1 }];
assert.ok(scoreFields(fields, 'ahmed riyadh') > 0);
assert.equal(scoreFields(fields, 'ahmed jeddah'), 0);
assert.equal(scoreFields(fields, ''), 0);
assert.equal(matchesQuery(fields, ''), true);
assert.equal(matchesQuery(fields, 'ali'), true);
assert.equal(matchesQuery(fields, 'omar'), false);

// Ranking: exact > starts-with > word-starts-with > substring; weight wins.
const exact = scoreFields([{ value: 'Crane', weight: 1 }], 'crane');
const starts = scoreFields([{ value: 'Crane Operator', weight: 1 }], 'crane');
const wordStart = scoreFields([{ value: 'Mobile Crane', weight: 1 }], 'crane');
const substr = scoreFields([{ value: 'Cranesville', weight: 1 }], 'rane');
assert.ok(exact > starts && starts > wordStart && wordStart > substr, 'ranking order');
assert.ok(
  scoreFields([{ value: 'Ahmed', weight: 3 }], 'ahmed') >
  scoreFields([{ value: 'Ahmed', weight: 1 }], 'ahmed'),
  'field weight matters',
);
// Phrase bonus.
assert.ok(
  scoreFields([{ value: 'Mobile Crane Operator', weight: 2 }], 'mobile crane') >
  scoreFields([{ value: 'Crane Mobile Operator', weight: 2 }], 'mobile crane'),
  'phrase bonus',
);

// Page search: label beats keywords, empty query finds nothing, cap works.
assert.equal(searchPages('').length, 0);
assert.equal(searchPages('invoices')[0].page.href, '/dashboard/ceo/invoices');
assert.equal(searchPages('letterhead')[0].page.href, '/dashboard/ceo/tools#letterhead');
assert.equal(searchPages('sticker')[0].page.label, 'Sticker stock');
assert.ok(searchPages('certificate', undefined, 3).length <= 3);
assert.equal(searchPages('zzzznope').length, 0);

// Record type / status.
assert.equal(recordTypeOf({ recordType: 'equipment', trade: 'Welder' }), 'equipment');
assert.equal(recordTypeOf({ recordType: 'welder' }), 'welder');
assert.equal(recordTypeOf({ trade: 'Welder 6G' }), 'welder');
assert.equal(recordTypeOf({ trade: 'Crane Operator' }), 'operator');
const now = new Date('2027-01-01T00:00:00');
assert.equal(recordStatusOf({ expiryDate: '2026-12-31' }, now), 'Expired');
assert.equal(recordStatusOf({ expiryDate: '2027-06-01' }, now), 'Valid');
assert.equal(recordStatusOf({}, now), 'No expiry');

const records = [
  { id: '1', name: 'Ahmed Ali', certNo: 'IRC100', stickerNo: 'GTI-001', company: 'Acme', trade: 'Crane Operator', city: 'Riyadh', expiryDate: '2027-06-01', createdAt: '2026-12-01' },
  { id: '2', name: 'Bilal Ahmed', certNo: 'IRC200', stickerNo: 'GTI-002', company: 'Acme', trade: 'Welder', city: 'Jeddah', expiryDate: '2026-01-01', createdAt: '2026-12-02' },
  { id: '3', name: 'Mobile Crane 50T', certNo: 'IRC300', stickerNo: 'GTI-003', company: 'Beta Co', trade: 'Lifting', city: 'Riyadh', recordType: 'equipment', equipmentSerial: 'SN-99', expiryDate: '2027-01-01', createdAt: '2026-12-03' },
  { id: '4', name: 'Ahmed', certNo: 'IRC400', stickerNo: 'STK-000000', company: '', trade: 'Rigger', city: '', expiryDate: '', createdAt: '2026-12-04' },
];

// Record search by name / cert / sticker / serial / company / city / trade.
assert.equal(searchRecords(records, 'IRC200')[0].record.id, '2');
assert.equal(searchRecords(records, 'GTI-003')[0].record.id, '3');
assert.equal(searchRecords(records, 'SN-99')[0].record.id, '3');
assert.equal(searchRecords(records, 'ahmed riyadh')[0].record.id, '1'); // AND across fields
assert.equal(searchRecords(records, 'ahmed jeddah')[0].record.id, '2');
assert.equal(searchRecords(records, 'acme').length, 2);
assert.equal(searchRecords(records, 'welder')[0].record.id, '2');
assert.equal(searchRecords(records, 'equipment')[0].record.id, '3');
// Exact name outranks a longer name containing it.
assert.equal(searchRecords(records, 'ahmed')[0].record.id, '4');
assert.equal(countRecordMatches(records, 'ahmed'), 3);
assert.equal(countRecordMatches(records, ''), 4);
assert.ok(searchRecords(records, 'a', 2).length <= 2);

// Table filtering: type / status / city / search combined.
assert.deepEqual(filterRecords(records, { type: 'welder' }).map((r) => r.id), ['2']);
assert.deepEqual(filterRecords(records, { type: 'equipment' }).map((r) => r.id), ['3']);
assert.deepEqual(filterRecords(records, { type: 'operator' }).map((r) => r.id), ['1', '4']);
assert.deepEqual(filterRecords(records, { status: 'expired' }, now).map((r) => r.id), ['2']);
assert.deepEqual(filterRecords(records, { status: 'valid' }, now).map((r) => r.id), ['1', '3']);
assert.deepEqual(filterRecords(records, { city: 'riyadh' }).map((r) => r.id), ['1', '3']);
assert.deepEqual(filterRecords(records, { city: 'Red Sea' }), []);
assert.deepEqual(
  filterRecords([{ id: '9', city: 'RedSea' }], { city: 'Red Sea' }).map((r) => r.id), ['9'],
  'RedSea matches Red Sea',
);
assert.deepEqual(filterRecords(records, { q: 'acme', status: 'expired' }, now).map((r) => r.id), ['2']);
assert.equal(filterRecords(records, {}).length, 4);

// Billing search + href contract (?q= pre-filter).
const invoices = [
  { id: 'i1', client: 'Acme', title: 'Crane inspection', status: 'Overdue', amount: 100, date: '2026-12-01' },
  { id: 'i2', client: 'Beta Co', title: 'Welder test', status: 'Paid', amount: 50, date: '2026-12-02' },
];
assert.equal(searchBilling(invoices, 'acme')[0].item.id, 'i1');
assert.equal(searchBilling(invoices, 'overdue')[0].item.id, 'i1');
assert.equal(searchBilling(invoices, 'beta paid')[0].item.id, 'i2');
assert.equal(billingHref('invoices', invoices[0]), '/dashboard/ceo/invoices?q=Acme');
assert.equal(billingHref('quotes', {}), '/dashboard/ceo/quotes');

// Clients derived from records + billing, searched by name.
const clients = deriveClients(records, [invoices]);
assert.equal(clients.find((c) => c.name === 'Acme').records, 2);
assert.equal(clients.find((c) => c.name === 'Acme').billing, 1);
assert.equal(clients.find((c) => c.name === 'Beta Co').billing, 1);
assert.equal(searchClients(clients, 'acme')[0].client.name, 'Acme');
assert.equal(searchClients(clients, '').length, 0);

// Data quality: missing sticker (incl. STK-000000 placeholder), duplicates,
// missing expiry / cert / company / city, distinct flagged count.
assert.equal(isMissingSticker({ stickerNo: '' }), true);
assert.equal(isMissingSticker({ stickerNo: 'STK-000000' }), true);
assert.equal(isMissingSticker({ stickerNo: 'GTI-001' }), false);
const messy = [
  ...records,
  { id: '5', name: 'Dup One', certNo: 'IRC100', stickerNo: 'GTI-001', company: 'Acme', city: 'Riyadh', expiryDate: '2027-01-01' },
];
const dq = dataQuality(messy);
assert.deepEqual(dq.missingSticker.map((r) => r.id), ['4']);
assert.deepEqual(dq.duplicateStickers.map((r) => r.id).sort(), ['1', '5']);
assert.deepEqual(dq.duplicateCertNos.map((r) => r.id).sort(), ['1', '5']);
assert.deepEqual(dq.missingExpiry.map((r) => r.id), ['4']);
assert.deepEqual(dq.missingCompany.map((r) => r.id), ['4']);
assert.deepEqual(dq.missingCity.map((r) => r.id), ['4']);
assert.equal(dq.missingCertNo.length, 0);
assert.equal(dq.flaggedCount, 3); // records 1, 4, 5
assert.equal(dataQuality([]).flaggedCount, 0);

// CSV quoting + register export shape.
assert.equal(csvCell('a,b'), '"a,b"');
assert.equal(csvCell('say "hi"'), '"say ""hi"""');
assert.equal(csvCell(null), '');
const csv = recordsToCsv(records, now);
const lines = csv.split('\n');
assert.equal(lines.length, 5);
assert.ok(lines[0].startsWith('Name,Type,Trade'));
assert.ok(csv.includes('Mobile Crane 50T,Equipment'));
assert.ok(csv.includes('Expired'));

console.log('check-search: all assertions passed');
