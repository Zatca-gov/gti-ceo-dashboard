// Tests for extended Settings schema: merge/validate, effective
// service (price/hide/rename), numbering safety, CSV export/import,
// bank default, signature validation, permissions/notifications.
import assert from 'node:assert';
import {
  DEFAULT_EXTENDED, effectiveService, mergeExtended, parseServicesCsv,
  safeNextNumber, servicesToCsv, validateExtendedInput,
} from '../lib/dashboard/settings-extended-schema.js';
import { CERTIFICATE_TYPES, typeById } from '../lib/dashboard/certificate-types.js';

let passed = 0;
const check = (name, fn) => { fn(); passed++; console.log('ok -', name); };

check('defaults: 310 types, wording/templates present, permissions off', () => {
  assert.equal(CERTIFICATE_TYPES.length, 310);
  const d = mergeExtended(null);
  assert.ok(d.quotationWording.basis.length > 10);
  assert.ok(d.whatsappTemplates.reminder.includes('{certNo}'));
  assert.equal(d.permissions.employeeQuotes, false);
  assert.equal(d.notifications.expiry, true);
  assert.deepEqual(d.bankAccounts, []);
});

check('service override: rename/arabic/price/hide wins, captured price fallback', () => {
  const excavator = typeById('excavator');
  assert.equal(effectiveService(excavator, {}).price, excavator.priceSar);
  const e = effectiveService(excavator, { excavator: { name: 'Excavator Pro', arabic: 'حفارة', price: 300, hidden: true } });
  assert.equal(e.name, 'Excavator Pro');
  assert.equal(e.arabic, 'حفارة');
  assert.equal(e.price, 300);
  assert.equal(e.hidden, true);
  const noPrice = CERTIFICATE_TYPES.find((t) => t.priceSar == null);
  assert.equal(effectiveService(noPrice, {}).price, null); // never invented
});

check('validate: partial section save keeps other sections', () => {
  const base = mergeExtended({ scopeExclusions: 'keep me' });
  const r = validateExtendedInput({ notifications: { expiry: false } }, base);
  assert.equal(r.ok, true);
  assert.equal(r.data.notifications.expiry, false);
  assert.equal(r.data.notifications.payment, true);
  assert.equal(r.data.scopeExclusions, 'keep me');
});

check('validate: one-row service save merges, invalid price rejected', () => {
  const base = mergeExtended({ services: { excavator: { name: '', arabic: '', price: 250, hidden: false } } });
  const r = validateExtendedInput({ services: { forklift: { name: '', arabic: '', price: 200, hidden: false } } }, base);
  assert.equal(r.ok, true);
  assert.equal(r.data.services.excavator.price, 250);
  assert.equal(r.data.services.forklift.price, 200);
  assert.equal(validateExtendedInput({ services: { excavator: { price: -5 } } }, base).ok, false);
  assert.equal(validateExtendedInput({ services: { excavator: { price: 'abc' } } }, base).ok, false);
});

check('bank accounts: exactly one default, fields capped', () => {
  const d = mergeExtended({ bankAccounts: [
    { id: 'a', bankName: 'Bank A', accountNumber: '1', isDefault: true },
    { id: 'b', bankName: 'Bank B', accountNumber: '2', isDefault: true },
  ] });
  assert.equal(d.bankAccounts.filter((a) => a.isDefault).length, 1);
  assert.equal(d.bankAccounts[0].isDefault, true);
  const d2 = mergeExtended({ bankAccounts: [{ bankName: 'Only' }] });
  assert.equal(d2.bankAccounts[0].isDefault, true);
});

check('numbering: safe next never reuses existing', () => {
  assert.equal(safeNextNumber('IRC', null, ['IRC2633457', 'IRC2633458']), 2633459);
  assert.equal(safeNextNumber('IRC', 100, ['IRC2633458']), 2633459); // configured too low raised
  assert.equal(safeNextNumber('IRC', 9999999, ['IRC2633458']), 9999999);
  assert.equal(safeNextNumber('GTI-Q-', null, ['GTI-Q-0001', 'GTI-Q-0007']), 8);
  assert.equal(safeNextNumber('GR', null, []), 1);
  assert.equal(validateExtendedInput({ numbering: { equipmentNext: -1 } }, null).ok, false);
  assert.equal(validateExtendedInput({ numbering: { equipmentNext: 500 } }, null).ok, true);
});

check('CSV export/import round-trip with preview errors', () => {
  const services = { excavator: { name: 'Excavator Pro', arabic: 'حفارة', price: 300, hidden: true } };
  const csv = servicesToCsv(services);
  assert.ok(csv.split('\n').length >= 302);
  const parsed = parseServicesCsv(csv);
  assert.equal(parsed.ok, true);
  assert.equal(parsed.services.excavator.price, 300);
  assert.equal(parsed.services.excavator.hidden, true);
  assert.equal(parsed.services.excavator.arabic, 'حفارة');
  const bad = parseServicesCsv('id,name,price\nnot-a-type,X,10\nexcavator,Y,abc');
  assert.equal(bad.errors.length, 2);
  assert.equal(parseServicesCsv('name,price\nX,1').ok, false);
});

check('signatures: valid dataUrl kept, invalid dropped, delete via null', () => {
  const png = 'data:image/png;base64,iVBORw0KGgo=';
  const d = mergeExtended({ signatures: {
    'Mehtab Ur Rahman': { name: 'Mehtab Ur Rahman', role: 'verifier', dataUrl: png },
    bad: { name: 'Bad', role: 'inspector', dataUrl: 'javascript:alert(1)' },
  } });
  assert.equal(d.signatures['mehtab ur rahman'].dataUrl, png);
  assert.equal(d.signatures['mehtab ur rahman'].role, 'verifier');
  assert.equal(d.signatures.bad.dataUrl, '');
  const r = validateExtendedInput({ signatures: { 'mehtab ur rahman': null } }, d);
  assert.equal(r.ok, true);
  assert.equal(r.data.signatures['mehtab ur rahman'], undefined);
});

check('permissions/notifications/templates merge', () => {
  const d = mergeExtended({
    permissions: { employeeQuotes: true },
    notifications: { stickerLow: false },
    whatsappTemplates: { welcome: 'Hi {name}' },
  });
  assert.equal(d.permissions.employeeQuotes, true);
  assert.equal(d.permissions.employeePayments, false);
  assert.equal(d.notifications.stickerLow, false);
  assert.equal(d.notifications.expiry, true);
  assert.equal(d.whatsappTemplates.welcome, 'Hi {name}');
  assert.ok(d.whatsappTemplates.reminder.length > 5);
});

check('unknown fields dropped (mass assignment)', () => {
  const r = validateExtendedInput({ evil: 'x', scopeExclusions: 'ok' }, null);
  assert.equal(r.ok, true);
  assert.equal(r.data.evil, undefined);
  assert.equal(r.data.scopeExclusions, 'ok');
  assert.equal(DEFAULT_EXTENDED.bankAccounts.length, 0);
});

console.log('\nAll ' + passed + ' settings-extended checks passed.');
