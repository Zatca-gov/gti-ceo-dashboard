// Employee permissions (like IES): CEO full, Manager full portal except
// account creation / permission editing / system health & backup,
// Employee/Admin only what the CEO grants toggle by toggle.
// Client-safe pure data + helpers; server routes enforce the same keys.
export const EMPLOYEE_ROLES = ['employee', 'manager'];
export const ROLE_LABELS = { employee: 'Employee / Admin — only granted permissions', manager: 'Manager — full portal (except accounts & backup)' };

export const PERMISSION_GROUPS = [
  ['Dashboard', [['dashboard.full', 'Full CEO dashboard (money, charts, who owes us)']]],
  ['Orders & Jobs', [['orders.view', 'Orders & Jobs']]],
  ['Certificates', [
    ['certificates.generate', 'Generate certificates / cards'],
    ['certificates.viewAll', 'View ALL certificates (off = own only)'],
    ['certificates.review', 'Certificate review (approve / reject)'],
    ['certificates.stickers', 'Sticker stock'],
    ['certificates.checklists', 'Checklists'],
    ['certificates.fieldReports', 'Field inspection reports'],
    ['certificates.gasCylinders', 'Calibration gas cylinders'],
    ['certificates.welder', 'Welder qualification'],
    ['certificates.portalCheck', 'Is this in the portal?'],
  ]],
  ['Clients', [['clients.view', 'Clients, messages, feedback, notices']]],
  ['Quotes', [['quotes.view', 'Quotes']]],
  ['Invoices', [['invoices.view', 'Invoices']]],
  ['Payments', [['payments.view', 'Payments']]],
  ['Team', [['team.view', 'Team pages (inspectors, companies, todos)']]],
  ['Registers', [['registers.view', 'Registers']]],
  ['Reports', [['reports.view', 'Reports, targets, incentives']]],
  ['Tools', [['tools.view', 'Tools, load calculator, standards, import']]],
  ['Settings', [['settings.view', 'Settings & prices']]],
];
export const PERMISSION_KEYS = PERMISSION_GROUPS.flatMap(([, items]) => items.map(([k]) => k));
// Never grantable to an employee/manager — CEO only.
export const CEO_ONLY_KEYS = ['team.accounts', 'settings.system'];

export const DEFAULT_PERMISSIONS = Object.fromEntries(PERMISSION_KEYS.map((k) => [
  k, k === 'certificates.generate' || k === 'certificates.checklists',
]));
export const MANAGER_PERMISSIONS = Object.fromEntries(PERMISSION_KEYS.map((k) => [k, true]));

export function normalizeRole(role) { return role === 'manager' ? 'manager' : 'employee'; }

// Stored permissions -> complete map. Manager always gets the full preset
// (except CEO-only keys, which are never in the map). Unknown keys dropped,
// missing keys fall back to the restricted default, so existing employees
// (no stored permissions) get own-only access.
export function normalizePermissions(role, stored) {
  if (normalizeRole(role) === 'manager') return { ...MANAGER_PERMISSIONS };
  const out = { ...DEFAULT_PERMISSIONS };
  if (stored && typeof stored === 'object') {
    for (const k of PERMISSION_KEYS) if (typeof stored[k] === 'boolean') out[k] = stored[k];
  }
  return out;
}

// session: { role:'ceo'|'employee', empRole?, permissions? }
export function hasPermission(session, key) {
  if (!session) return false;
  if (session.role === 'ceo') return true;
  if (CEO_ONLY_KEYS.includes(key)) return false;
  const perms = session.permissions || normalizePermissions(session.empRole, null);
  return perms[key] === true;
}
export function hasAnyPermission(session, keys) {
  return (keys || []).some((k) => hasPermission(session, k));
}

// Page path -> permission key(s) needed (any-of), 'ceo-only', or null
// (own dashboard / own records — always allowed for a signed-in employee,
// record isolation is enforced by the records API).
const PATH_RULES = [
  ['/dashboard/ceo/team', 'ceo-only'],
  ['/dashboard/ceo/orders', ['orders.view']],
  ['/dashboard/ceo/clients', ['clients.view']],
  ['/dashboard/ceo/client-messages', ['clients.view']],
  ['/dashboard/ceo/client-feedback', ['clients.view']],
  ['/dashboard/ceo/client-notices', ['clients.view']],
  ['/dashboard/ceo/quotes', ['quotes.view']],
  ['/dashboard/ceo/invoices', ['invoices.view']],
  ['/dashboard/ceo/payments', ['payments.view']],
  ['/dashboard/ceo/registers', ['registers.view']],
  ['/dashboard/ceo/reports', ['reports.view']],
  ['/dashboard/ceo/tools', ['tools.view']],
  ['/dashboard/ceo/settings', ['settings.view']],
  ['/dashboard/ceo/stickers', ['certificates.stickers']],
  ['/dashboard/ceo/generate', ['certificates.generate']],
  ['/dashboard/ceo/certificates', ['certificates.viewAll', 'certificates.generate']],
  ['/dashboard/ceo/field-reports', ['certificates.fieldReports']],
  ['/dashboard/ceo/gas-cylinders', ['certificates.gasCylinders']],
  ['/dashboard/ceo/welder-qualification', ['certificates.welder', 'certificates.viewAll']],
  ['/dashboard/ceo/certificate-review', ['certificates.review']],
  ['/dashboard/ceo/portal-check', ['certificates.portalCheck', 'certificates.viewAll', 'clients.view']],
  ['/dashboard/ceo', ['dashboard.full']],
  ['/dashboard/checklists', ['certificates.checklists']],
  ['/dashboard/new', ['certificates.generate']],
  ['/dashboard/welder/new', ['certificates.generate']],
  ['/dashboard/inspections', ['orders.view', 'certificates.generate']],
  ['/dashboard/inspectors', ['team.view']],
  ['/dashboard/companies', ['team.view', 'clients.view']],
  ['/dashboard/todos', ['team.view']],
  ['/dashboard/import', ['tools.view']],
  ['/dashboard/cities', ['registers.view']],
];
export function permissionForPath(pathname) {
  const p = String(pathname || '').split('?')[0].split('#')[0];
  for (const [prefix, rule] of PATH_RULES) {
    if (p === prefix || p.startsWith(prefix + '/')) return rule;
  }
  return null;
}
export function canAccessPath(session, pathname) {
  if (!session) return false;
  if (session.role === 'ceo') return true;
  const rule = permissionForPath(pathname);
  if (rule === null) return true;
  if (rule === 'ceo-only') return false;
  return hasAnyPermission(session, rule);
}
export function canAccessHref(session, href) {
  const p = String(href || '');
  if (!p.startsWith('/dashboard')) return true;
  return canAccessPath(session, p);
}
