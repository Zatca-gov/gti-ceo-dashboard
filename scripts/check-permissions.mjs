import assert from 'node:assert';
import {
  DEFAULT_PERMISSIONS, MANAGER_PERMISSIONS, PERMISSION_KEYS,
  normalizePermissions, hasPermission, canAccessPath,
} from '../lib/dashboard/permissions.js';

const ceo = { role: 'ceo' };
const fresh = { role: 'employee', empRole: 'employee', permissions: normalizePermissions('employee', null) };
const manager = { role: 'employee', empRole: 'manager', permissions: normalizePermissions('manager', { 'quotes.view': false }) };
const granted = { role: 'employee', empRole: 'employee', permissions: normalizePermissions('employee', { 'quotes.view': true, 'team.accounts': true, bogus: true }) };

// Defaults: generate + checklists only
assert.equal(DEFAULT_PERMISSIONS['certificates.generate'], true);
assert.equal(DEFAULT_PERMISSIONS['certificates.checklists'], true);
for (const k of ['quotes.view','invoices.view','payments.view','reports.view','settings.view','team.view','dashboard.full','certificates.viewAll']) {
  assert.equal(DEFAULT_PERMISSIONS[k], false, k);
  assert.equal(hasPermission(fresh, k), false, k);
}
// Manager full preset, but never CEO-only
for (const k of PERMISSION_KEYS) assert.equal(MANAGER_PERMISSIONS[k], true, k);
assert.equal(hasPermission(manager, 'team.accounts'), false);
assert.equal(hasPermission(manager, 'settings.system'), false);
assert.equal(hasPermission(ceo, 'team.accounts'), true);
// Unknown / CEO-only keys in stored map are dropped
assert.equal('bogus' in granted.permissions, false);
assert.equal(hasPermission(granted, 'team.accounts'), false);
assert.equal(hasPermission(granted, 'quotes.view'), true);

// Path guard matrix
assert.equal(canAccessPath(fresh, '/dashboard'), true);
assert.equal(canAccessPath(fresh, '/dashboard/ceo/generate'), true);
assert.equal(canAccessPath(fresh, '/dashboard/checklists'), true);
assert.equal(canAccessPath(fresh, '/dashboard/records/abc'), true); // own, API isolation
for (const p of ['/dashboard/ceo','/dashboard/ceo/quotes','/dashboard/ceo/invoices','/dashboard/ceo/payments','/dashboard/ceo/reports','/dashboard/ceo/settings','/dashboard/ceo/team','/dashboard/ceo/clients','/dashboard/ceo/orders','/dashboard/ceo/stickers','/dashboard/todos','/dashboard/import']) {
  assert.equal(canAccessPath(fresh, p), false, p);
}
assert.equal(canAccessPath(granted, '/dashboard/ceo/quotes'), true);
assert.equal(canAccessPath(granted, '/dashboard/ceo/invoices'), false);
assert.equal(canAccessPath(manager, '/dashboard/ceo'), true);
assert.equal(canAccessPath(manager, '/dashboard/ceo/settings'), true);
assert.equal(canAccessPath(manager, '/dashboard/ceo/team'), false);
assert.equal(canAccessPath(ceo, '/dashboard/ceo/team'), true);
console.log('check-permissions: all passed');
