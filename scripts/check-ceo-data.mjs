// Logic tests for CEO data: validation/allowlists, settings defaults,
// name dedupe/merge. Pure schema only — no server, no Firestore.
// Run: node scripts/check-ceo-data.mjs
import assert from 'node:assert';
import {
  DEFAULT_SETTINGS,
  dedupeNames,
  isCeoDataKind,
  mergeNameLists,
  mergeSettings,
  newCeoDataId,
  normalizeNameKey,
  publicCeoItem,
  sortCeoItems,
  validateCeoDataInput,
  validateSettingsInput,
} from '../lib/dashboard/ceo-data-schema.js';

// Defaults: only known GTI values prefilled; VAT/bank blank.
assert.equal(DEFAULT_SETTINGS.companyName, 'Gulf Technical Inspection');
assert.equal(DEFAULT_SETTINGS.phone, '+966 50 962 4697');
assert.equal(DEFAULT_SETTINGS.email, 'info@gulftechnicalinspection.com');
assert.equal(DEFAULT_SETTINGS.website, 'gulftechnicalinspection.com');
assert.equal(DEFAULT_SETTINGS.offices, 'Dammam | Riyadh | Jeddah | Jubail');
assert.equal(DEFAULT_SETTINGS.address, 'Kingdom of Saudi Arabia');
for (const k of ['vat', 'bankName', 'bankAccountTitle', 'bankAccountNumber', 'bankIban']) {
  assert.equal(DEFAULT_SETTINGS[k], '', k + ' must start blank');
}

// Kinds.
assert.equal(isCeoDataKind('clients'), true);
assert.equal(isCeoDataKind('settings'), false); // singleton, not a list kind
assert.equal(isCeoDataKind('__proto__'), false);
assert.equal(isCeoDataKind('records'), false);

// Client validation: allowlist drops unknown fields, trims, keeps id.
let r = validateCeoDataInput('clients', {
  id: 'client-abc',
  company: '  Acme Ltd ',
  contactPerson: 'Sara',
  email: 'sara@acme.example',
  role: 'ceo',
  createdBy: 'attacker@example.com',
});
assert.equal(r.ok, true);
assert.equal(r.id, 'client-abc');
assert.equal(r.data.company, 'Acme Ltd');
assert.equal(r.data.phone, '');
assert.equal('role' in r.data, false);
assert.equal('createdBy' in r.data, false);
assert.ok(r.data.createdAt && r.data.updatedAt);

// Required primary field, bad email, over-length, non-string, bad id.
assert.equal(validateCeoDataInput('clients', { company: '  ' }).ok, false);
assert.equal(validateCeoDataInput('companies', {}).ok, false);
assert.equal(validateCeoDataInput('inspectors', { name: 'A', email: 'not-an-email' }).ok, false);
assert.equal(validateCeoDataInput('companies', { name: 'x'.repeat(201) }).ok, false);
assert.equal(validateCeoDataInput('companies', { name: 'A', phone: 12345 }).ok, false);
assert.equal(validateCeoDataInput('companies', { id: '../evil', name: 'A' }).ok, false);
assert.equal(validateCeoDataInput('nope', { name: 'A' }).ok, false);
assert.equal(validateCeoDataInput('companies', null).ok, false);
assert.equal(validateCeoDataInput('companies', ['A']).ok, false);

// Name-only mode (employee entry-form add): details dropped, id refused.
r = validateCeoDataInput(
  'companies',
  { name: 'New Co', phone: '+966 5', vat: '123', note: 'x' },
  { nameOnly: true },
);
assert.equal(r.ok, true);
assert.equal(r.id, null);
assert.deepEqual(Object.keys(r.data).sort(), ['createdAt', 'name', 'updatedAt']);
assert.equal(
  validateCeoDataInput('companies', { id: 'company-1', name: 'New Co' }, { nameOnly: true }).ok,
  false,
);

// IDs are valid and distinct.
assert.match(newCeoDataId('companies'), /^company-/);
assert.match(newCeoDataId('inspectors'), /^inspector-/);
assert.notEqual(newCeoDataId('clients'), newCeoDataId('clients'));

// Public projection strips internal fields, fills missing with ''.
const pub = publicCeoItem('inspectors', 'inspector-1', {
  name: 'Omar',
  createdBy: 'emp@example.com',
  createdAt: '2027-01-01T00:00:00.000Z',
});
assert.equal(pub.name, 'Omar');
assert.equal(pub.phone, '');
assert.equal('createdBy' in pub, false);

// Sorting by primary field.
assert.deepEqual(
  sortCeoItems('clients', [{ company: 'Beta' }, { company: 'Alpha' }]).map((x) => x.company),
  ['Alpha', 'Beta'],
);

// Name identity + dedupe: case/spacing-insensitive, first spelling wins.
assert.equal(normalizeNameKey('  Acme   Ltd '), 'acme ltd');
assert.deepEqual(dedupeNames(['Acme Ltd', 'acme  ltd', ' Beta ', '', null, 'beta']), [
  'Acme Ltd',
  'Beta',
]);
assert.deepEqual(mergeNameLists(['Shared Co'], ['record co', 'Shared  Co'], undefined, ['Legacy Co']), [
  'Legacy Co',
  'record co',
  'Shared Co',
]);

// Settings merge: stored wins (even empty), missing falls back.
let s = mergeSettings({ phone: '', vat: '300000000000003', bogus: 'x' });
assert.equal(s.phone, '');
assert.equal(s.vat, '300000000000003');
assert.equal(s.companyName, DEFAULT_SETTINGS.companyName);
assert.equal('bogus' in s, false);
assert.deepEqual(mergeSettings(null), DEFAULT_SETTINGS);

// Settings validation: partial update keeps base, unknown dropped,
// company name cannot be cleared, caps + email enforced.
r = validateSettingsInput({ bankName: ' Test Bank ', hacker: true }, mergeSettings(null));
assert.equal(r.ok, true);
assert.equal(r.data.bankName, 'Test Bank');
assert.equal(r.data.companyName, DEFAULT_SETTINGS.companyName);
assert.equal('hacker' in r.data, false);
assert.equal(validateSettingsInput({ companyName: ' ' }, null).ok, false);
assert.equal(validateSettingsInput({ email: 'nope' }, null).ok, false);
assert.equal(validateSettingsInput({ bankIban: 'x'.repeat(81) }, null).ok, false);
assert.equal(validateSettingsInput(null, null).ok, false);

console.log('ceo-data logic checks passed');
