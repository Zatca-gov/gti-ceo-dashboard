// Logic tests for the CEO missing-pages work (part A): the new
// CEO-only data kinds, the CeoCrud pure helpers, and the
// certificate-review record fields. Pure modules only — no server,
// no Firestore.
// Run: node scripts/check-missing-pages.mjs
import assert from 'node:assert';
import {
  CEO_DATA_KINDS,
  isCeoDataKind,
  isSharedCeoDataKind,
  isValidCeoDataId,
  newCeoDataId,
  publicCeoItem,
  validateCeoDataInput,
} from '../lib/dashboard/ceo-data-schema.js';
import {
  averageRating,
  ceoItemsToCsv,
  csvCell,
  daysUntil,
  expiryBucket,
  filterCeoItems,
  reviewStatusOf,
  rowsToCsv,
  whatsappHref,
} from '../lib/dashboard/ceo-crud-helpers.js';
import { liteRecord, validateRecordInput } from '../lib/dashboard/record-schema.js';

// --- New kinds: shape -------------------------------------------------
const NEW_KINDS = {
  firReports: ['ceoFirReports', 'title',
    ['title', 'recordRef', 'client', 'site', 'date', 'inspector', 'status', 'findings', 'note']],
  gasCylinders: ['ceoGasCylinders', 'serial',
    ['serial', 'gasType', 'size', 'client', 'location', 'lastTestDate', 'expiryDate', 'status', 'note']],
  clientMessages: ['ceoClientMessages', 'client',
    ['client', 'phone', 'channel', 'template', 'message', 'date', 'status', 'note']],
  clientFeedback: ['ceoClientFeedback', 'client',
    ['client', 'contact', 'rating', 'comment', 'date', 'status', 'note']],
  clientNotices: ['ceoClientNotices', 'title',
    ['title', 'audience', 'phone', 'message', 'date', 'status', 'note']],
  targets: ['ceoTargets', 'name',
    ['name', 'metric', 'period', 'targetAmount', 'startDate', 'endDate', 'note']],
  incentiveRules: ['ceoIncentiveRules', 'name',
    ['name', 'basis', 'rate', 'threshold', 'period', 'note']],
};

for (const [kind, [collection, primary, fields]] of Object.entries(NEW_KINDS)) {
  const meta = CEO_DATA_KINDS[kind];
  assert.ok(meta, kind + ' exists');
  assert.equal(isCeoDataKind(kind), true, kind);
  assert.equal(meta.collection, collection, kind + ' collection');
  assert.equal(meta.primaryField, primary, kind + ' primary');
  // Primary field first, exact field list, every cap a positive number.
  assert.deepEqual(Object.keys(meta.fields), fields, kind + ' fields');
  for (const cap of Object.values(meta.fields)) {
    assert.equal(typeof cap, 'number', kind + ' cap type');
    assert.ok(cap > 0, kind + ' cap positive');
  }
  // CEO-only: not one of the shared name-list kinds.
  assert.equal(isSharedCeoDataKind(kind), false, kind + ' is CEO-only');
  // Generated ids are valid and carry a readable prefix.
  const id = newCeoDataId(kind);
  assert.equal(isValidCeoDataId(id), true, kind + ' id valid: ' + id);
  assert.notEqual(newCeoDataId(kind), newCeoDataId(kind), kind + ' ids distinct');
}
assert.equal(isSharedCeoDataKind('companies'), true);
assert.equal(isSharedCeoDataKind('inspectors'), true);
assert.equal(isSharedCeoDataKind('clients'), false);
assert.match(newCeoDataId('firReports'), /^fir-report-/);
assert.match(newCeoDataId('clientFeedback'), /^client-feedback-/);
assert.match(newCeoDataId('companies'), /^company-/); // unchanged
assert.match(newCeoDataId('inspectors'), /^inspector-/); // unchanged

// --- New kinds: validation ---------------------------------------------
for (const [kind, [, primary, fields]] of Object.entries(NEW_KINDS)) {
  // Valid minimal input: primary only, blanks filled, trimmed.
  let r = validateCeoDataInput(kind, { [primary]: '  Test value  ' });
  assert.equal(r.ok, true, kind + ' minimal valid');
  assert.equal(r.id, null, kind + ' new id is server-made');
  assert.equal(r.data[primary], 'Test value', kind + ' trims primary');
  for (const f of fields) assert.equal(typeof r.data[f], 'string', kind + '.' + f + ' string');
  assert.ok(r.data.createdAt && r.data.updatedAt, kind + ' timestamps');

  // Missing / blank primary is refused.
  assert.equal(validateCeoDataInput(kind, {}).ok, false, kind + ' missing primary');
  assert.equal(validateCeoDataInput(kind, { [primary]: '   ' }).ok, false, kind + ' blank primary');

  // Mass assignment: unknown/internal fields are dropped, never stored.
  r = validateCeoDataInput(kind, {
    [primary]: 'X',
    role: 'ceo',
    createdBy: 'attacker@example.com',
    isAdmin: true,
    source: 'ceo-portal',
    collection: 'records',
  });
  assert.equal(r.ok, true, kind + ' mass-assignment input still valid');
  for (const bad of ['role', 'createdBy', 'isAdmin', 'source', 'collection']) {
    assert.equal(bad in r.data, false, kind + ' drops ' + bad);
  }

  // Non-string and over-length values are refused.
  assert.equal(
    validateCeoDataInput(kind, { [primary]: 'X', [fields[1]]: 42 }).ok, false,
    kind + ' non-string refused',
  );
  const cap = CEO_DATA_KINDS[kind].fields[primary];
  assert.equal(
    validateCeoDataInput(kind, { [primary]: 'x'.repeat(cap + 1) }).ok, false,
    kind + ' over-length refused',
  );
  // Bad id refused; good id kept for edits.
  assert.equal(
    validateCeoDataInput(kind, { id: '../evil', [primary]: 'X' }).ok, false,
    kind + ' bad id refused',
  );
  r = validateCeoDataInput(kind, { id: newCeoDataId(kind), [primary]: 'X' });
  assert.equal(r.ok, true, kind + ' edit id kept');

  // Public projection: schema fields + id + timestamps only.
  const pub = publicCeoItem(kind, 'some-id', {
    [primary]: 'Shown', createdBy: 'emp@example.com', secret: 'no',
    createdAt: '2027-01-01T00:00:00.000Z',
  });
  assert.equal(pub[primary], 'Shown', kind + ' public primary');
  assert.equal('createdBy' in pub, false, kind + ' public hides createdBy');
  assert.equal('secret' in pub, false, kind + ' public hides unknown');
}

// A full FIR report round-trips every field.
let r = validateCeoDataInput('firReports', {
  title: 'Crane load test', recordRef: 'IRC123', client: 'Acme', site: 'Dammam yard',
  date: '2027-01-01', inspector: 'Omar', status: 'Submitted',
  findings: 'All points satisfactory.', note: 'Photos on file.',
});
assert.equal(r.ok, true);
assert.equal(r.data.findings, 'All points satisfactory.');
assert.equal(r.data.status, 'Submitted');

// --- CeoCrud helpers: filter -------------------------------------------
const FIELDS = [
  { key: 'title', label: 'Title' },
  { key: 'client', label: 'Client' },
  { key: 'status', label: 'Status' },
];
const ITEMS = [
  { id: 'a', title: 'Crane test', client: 'Acme Ltd', status: 'Draft' },
  { id: 'b', title: 'Forklift check', client: 'Acme Ltd', status: 'Completed' },
  { id: 'c', title: 'Crane re-test', client: 'Beta Co', status: 'Draft' },
];
assert.equal(filterCeoItems(ITEMS, FIELDS, '', {}).length, 3);
assert.deepEqual(filterCeoItems(ITEMS, FIELDS, 'crane', {}).map((x) => x.id), ['a', 'c']);
assert.deepEqual(filterCeoItems(ITEMS, FIELDS, 'crane acme', {}).map((x) => x.id), ['a']);
assert.deepEqual(filterCeoItems(ITEMS, FIELDS, 'CRANE', { status: 'Draft' }).map((x) => x.id), ['a', 'c']);
assert.deepEqual(filterCeoItems(ITEMS, FIELDS, '', { status: 'Completed' }).map((x) => x.id), ['b']);
assert.equal(filterCeoItems(ITEMS, FIELDS, '', { status: 'all' }).length, 3);
assert.equal(filterCeoItems(ITEMS, FIELDS, 'missing', {}).length, 0);
assert.equal(filterCeoItems(null, FIELDS, 'x', {}).length, 0);

// --- CeoCrud helpers: CSV ----------------------------------------------
assert.equal(csvCell('plain'), 'plain');
assert.equal(csvCell('a,b'), '"a,b"');
assert.equal(csvCell('say "hi"'), '"say ""hi"""');
assert.equal(csvCell('line1\nline2'), '"line1\nline2"');
assert.equal(csvCell(null), '');
assert.equal(rowsToCsv(['A', 'B'], [['1', 'x,y'], ['2', 'z']]), 'A,B\n1,"x,y"\n2,z');
const csv = ceoItemsToCsv(
  [{ id: 'a', title: 'Crane, big', client: 'Acme', status: 'Draft', updatedAt: '2027-01-01' }],
  FIELDS,
);
assert.equal(csv.split('\n')[0], 'ID,Title,Client,Status,Updated');
assert.equal(csv.split('\n')[1], 'a,"Crane, big",Acme,Draft,2027-01-01');

// --- CeoCrud helpers: WhatsApp -----------------------------------------
assert.equal(
  whatsappHref('+966 50 962 4697', 'Hello there'),
  'https://wa.me/966509624697?text=Hello%20there',
);
assert.equal(whatsappHref('00966509624697', ''), 'https://wa.me/966509624697');
assert.equal(whatsappHref('', 'hi'), null);
assert.equal(whatsappHref('123', 'hi'), null);
assert.equal(whatsappHref(null, null), null);

// --- CeoCrud helpers: dates / rating / review ---------------------------
const NOW = new Date(2027, 0, 15); // 15 Jan 2027 local
assert.equal(daysUntil('2027-01-15', NOW), 0);
assert.equal(daysUntil('2027-01-16', NOW), 1);
assert.equal(daysUntil('2027-01-14', NOW), -1);
assert.equal(daysUntil('', NOW), null);
assert.equal(daysUntil('not-a-date', NOW), null);
assert.equal(expiryBucket('2027-01-14', NOW), 'expired');
assert.equal(expiryBucket('2027-02-14', NOW), 'expiring'); // exactly 30 days
assert.equal(expiryBucket('2027-02-15', NOW), 'valid');
assert.equal(expiryBucket('', NOW), 'none');

assert.deepEqual(averageRating([{ rating: '5' }, { rating: '4' }, { rating: '' }]),
  { average: 4.5, rated: 2 });
assert.deepEqual(averageRating([]), { average: null, rated: 0 });
assert.deepEqual(averageRating([{ rating: '9' }, { rating: 'x' }]), { average: null, rated: 0 });

assert.equal(reviewStatusOf({}), 'Pending');
assert.equal(reviewStatusOf({ reviewStatus: '' }), 'Pending');
assert.equal(reviewStatusOf({ reviewStatus: 'Approved' }), 'Approved');
assert.equal(reviewStatusOf({ reviewStatus: 'bogus' }), 'Pending');

// --- Certificate-review record fields -----------------------------------
// Partial update keeps reviewStatus/reviewNote, drops anything else.
r = validateRecordInput(
  { reviewStatus: 'Approved', reviewNote: 'Checked against the file.', role: 'ceo' },
  { partial: true },
);
assert.equal(r.ok, true);
assert.equal(r.data.reviewStatus, 'Approved');
assert.equal(r.data.reviewNote, 'Checked against the file.');
assert.equal('role' in r.data, false);
// Unknown review status is coerced to Pending, never stored as-is.
r = validateRecordInput({ reviewStatus: 'Whatever' }, { partial: true });
assert.equal(r.data.reviewStatus, 'Pending');
// Lite records carry the review fields (review queue loads lite).
const lite = liteRecord({
  id: 'rec-1', name: 'A', reviewStatus: 'Rejected', reviewNote: 'Wrong expiry.',
});
assert.equal(lite.reviewStatus, 'Rejected');
assert.equal(lite.reviewNote, 'Wrong expiry.');
const liteOld = liteRecord({ id: 'rec-2', name: 'B' });
assert.equal(liteOld.reviewStatus, '');
assert.equal(liteOld.reviewNote, '');

console.log('missing-pages logic checks passed');
