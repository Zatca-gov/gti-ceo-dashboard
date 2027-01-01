// CEO — Team & accounts. This is the ONLY place employee logins are
// created. The CEO (Sameer) creates each login here with the employee's
// name, email and password — nothing is created by the system itself, and
// no account exists until the CEO makes it.
//
// What an employee login does:
// - The employee signs in at /dashboard/login with their own email and
//   password and lands on the employee dashboard.
// - They start from zero: they see ONLY the cards/certificates they
//   created themselves ("Created by" = their name). Another employee's
//   records never show, and older records with no "Created by" stay
//   visible to the CEO only.
// - The CEO still sees everything, including every employee's work, in
//   the CEO dashboard (counts, Recent records, By employee, charts).
'use client';
import { useEffect, useState } from 'react';
import Link from 'next/link';
import { FormHeader, FormTabs, FormSection, FormFooter } from '../../../../components/dashboard/FormChrome';
import PasswordInput from '../../../../components/dashboard/PasswordInput';
import {
  PERMISSION_GROUPS, PERMISSION_KEYS, DEFAULT_PERMISSIONS, MANAGER_PERMISSIONS,
  normalizePermissions,
} from '../../../../lib/dashboard/permissions';

const PERMISSION_DESCRIPTIONS = {
  'dashboard.full': 'Money totals, charts and who owes us',
  'orders.view': 'Orders, job board, visits and inspector calendar',
  'certificates.generate': 'Create cards and equipment certificates',
  'certificates.viewAll': 'See every employee’s certificates — off means own only',
  'certificates.review': 'Approve or reject certificates',
  'certificates.stickers': 'Add, void and track sticker numbers',
  'certificates.checklists': 'View, download and print site checklists',
  'certificates.fieldReports': 'Create and print field inspection reports',
  'certificates.gasCylinders': 'Track calibration gas cylinders and expiry',
  'certificates.welder': 'Welder qualification records and expiry',
  'certificates.portalCheck': 'Search whether a record or client is in the portal',
  'clients.view': 'Clients, messages, feedback and notices',
  'quotes.view': 'Create and manage quotations',
  'invoices.view': 'Create and manage invoices',
  'payments.view': 'Record and view payments received',
  'team.view': 'Inspectors, companies and todo list — not accounts',
  'registers.view': 'Equipment and sticker registers',
  'reports.view': 'Reports, targets and staff incentives',
  'tools.view': 'Load calculator, standards reference and import',
  'settings.view': 'Company settings, services and prices',
};
const GROUP_ICONS = {
  Dashboard: 'M4 4h7v7H4zM13 4h7v7h-7zM4 13h7v7H4zM13 13h7v7h-7z',
  'Orders & Jobs': 'M6 3h12v18H6zM9 8h6M9 12h6M9 16h4',
  Certificates: 'M12 3l2.5 2 3.2-.3 1 3 3 1.2-1.4 2.9 1.4 2.9-3 1.2-1 3-3.2-.3L12 21l-2.5-2-3.2.3-1-3-3-1.2L3.7 12 2.3 9.1l3-1.2 1-3 3.2.3zM9 12l2 2 4-4',
  Clients: 'M8 11a3.5 3.5 0 1 0 0-7 3.5 3.5 0 0 0 0 7zM2.5 20c.8-3 2.8-4.5 5.5-4.5S12.7 17 13.5 20M16 4.6a3.5 3.5 0 0 1 0 6.8M17.5 15.7c2 .4 3.4 1.8 4 4.3',
  Quotes: 'M7 3h7l4 4v14H7zM14 3v4h4M10 12h5M10 16h5',
  Invoices: 'M6 3h12v18l-2-1.5L14 21l-2-1.5L10 21l-2-1.5L6 21zM9.5 8h5M9.5 12h5',
  Payments: 'M3 6h18v12H3zM3 10h18M7 15h4',
  Team: 'M8 11a3.5 3.5 0 1 0 0-7 3.5 3.5 0 0 0 0 7zM2.5 20c.8-3 2.8-4.5 5.5-4.5S12.7 17 13.5 20M16 4.6a3.5 3.5 0 0 1 0 6.8M17.5 15.7c2 .4 3.4 1.8 4 4.3',
  Registers: 'M5 3h14v18H5zM5 7h14M9 12h6M9 16h6',
  Reports: 'M4 20V10M10 20V4M16 20v-8M22 20H2',
  Tools: 'M14.5 6.5a4 4 0 0 1 5.6-3.6l-3 3 1.4 2.6 3-1A4 4 0 0 1 17.8 12L8 21.8a2.1 2.1 0 0 1-3-3L14.5 9z',
  Settings: 'M12 9a3 3 0 1 0 0 6 3 3 0 0 0 0-6zM12 2.5v3M12 18.5v3M2.5 12h3M18.5 12h3M5 5l2 2M17 17l2 2M19 5l-2 2M7 17l-2 2',
};
function presetPermissions(name) {
  const on = (keys) => Object.fromEntries(PERMISSION_KEYS.map((k) => [k, keys.includes(k)]));
  if (name === 'inspector') return on(['orders.view', 'certificates.generate', 'certificates.checklists',
    'certificates.fieldReports', 'certificates.gasCylinders', 'certificates.welder',
    'certificates.portalCheck', 'registers.view']);
  if (name === 'office') return on(['orders.view', 'certificates.viewAll', 'certificates.checklists',
    'certificates.portalCheck', 'clients.view', 'quotes.view', 'invoices.view', 'payments.view',
    'registers.view', 'reports.view']);
  return { ...DEFAULT_PERMISSIONS };
}
const PRESETS = [
  ['restricted', 'Restricted', 'Own work only'],
  ['inspector', 'Inspector', 'Field + certificates'],
  ['office', 'Office', 'Clients + billing'],
  ['manager', 'Manager', 'Full portal'],
];
function GroupIcon({ group }) {
  return (
    <span className="perm-group-icon" aria-hidden="true">
      <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8"
        strokeLinecap="round" strokeLinejoin="round"><path d={GROUP_ICONS[group] || GROUP_ICONS.Settings} /></svg>
    </span>
  );
}
function RoleCards({ value, onChange, name }) {
  const roles = [
    ['employee', 'Employee / Admin', 'Restricted — only the permissions you switch on below. Best for new employees.', 'Own work only by default'],
    ['manager', 'Manager', 'Full portal access to every section, except creating accounts, editing permissions and system backup.', 'All sections ON'],
  ];
  return (
    <div className="perm-role-cards" role="radiogroup" aria-label="Role">
      {roles.map(([role, title, desc, tag]) => (
        <button key={role} type="button" role="radio" aria-checked={value === role}
          name={name} className={'perm-role-card' + (value === role ? ' selected' : '')}
          onClick={() => onChange(role)}>
          <span className="perm-role-top"><b>{title}</b>
            <span className="perm-role-check" aria-hidden="true">{value === role ? '✓' : ''}</span></span>
          <span className="perm-role-desc">{desc}</span>
          <span className="perm-role-tag">{tag}</span>
        </button>
      ))}
    </div>
  );
}
function PermissionToggle({ label, checked, disabled, onChange }) {
  return (
    <span className="perm-toggle-wrap">
      <span className={'perm-state ' + (checked ? 'on' : 'off')}>{checked ? 'ON' : 'OFF'}</span>
      <button type="button" role="switch" aria-checked={checked} aria-label={label}
        disabled={disabled} className={'perm-switch' + (checked ? ' on' : '')}
        onClick={() => onChange(!checked)}><span className="perm-knob" /></button>
    </span>
  );
}

export default function CeoTeam() {
  const [employees, setEmployees] = useState(null);
  const [rulesNeeded, setRulesNeeded] = useState(null);
  const [loadError, setLoadError] = useState('');
  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [confirm, setConfirm] = useState('');
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState('');
  const [err, setErr] = useState('');
  const [errors, setErrors] = useState([]);
  const [checked, setChecked] = useState(false);
  const [search, setSearch] = useState('');
  const [view, setView] = useState('all'); // all | active | inactive
  const [empRole, setEmpRole] = useState('employee');
  const [phone, setPhone] = useState('');
  const [editing, setEditing] = useState(null); // employee being permission-edited
  const [editRole, setEditRole] = useState('employee');
  const [editPhone, setEditPhone] = useState('');
  const [editPerms, setEditPerms] = useState({});
  const [savingPerms, setSavingPerms] = useState(false);
  const [editSnapshot, setEditSnapshot] = useState('');
  const [permMsg, setPermMsg] = useState('');
  const [permErr, setPermErr] = useState('');

  // Sidebar Active/Inactive logins links land with ?view=active|inactive.
  useEffect(() => {
    try {
      const v = new URLSearchParams(window.location.search).get('view');
      // eslint-disable-next-line react-hooks/set-state-in-effect -- one-time read of ?view= on mount
      if (v === 'active' || v === 'inactive') setView(v);
    } catch { /* keep all */ }
  }, []);
  function goView(v) {
    setView(v);
    try {
      const url = new URL(window.location.href);
      if (v === 'all') url.searchParams.delete('view'); else url.searchParams.set('view', v);
      window.history.replaceState(null, '', url);
    } catch { /* view state still applies */ }
  }

  function load() {
    setLoadError('');
    setRulesNeeded(null);
    fetch('/dashboard/api/employees', { credentials: 'same-origin' })
      .then((r) => r.json().then((j) => ({ ok: r.ok, status: r.status, ...j })).catch(() => ({ ok: false })))
      .then((j) => {
        if (j.ok && Array.isArray(j.employees)) {
          setEmployees(j.employees);
        } else if (j.rulesNeeded) {
          setRulesNeeded(j.rulesSnippet || '');
          setEmployees([]);
        } else {
          setLoadError(j.error || 'Could not load employee accounts.');
        }
      })
      .catch(() => setLoadError('Could not load employee accounts. Check your connection and refresh.'));
  }

  useEffect(load, []);

  function checkEntries() {
    const errs = [];
    if (!name.trim()) errs.push('Full name is required');
    if (!email.trim()) errs.push('Email is required');
    if (password.length < 8) errs.push('Password must be at least 8 characters');
    if (password !== confirm) errs.push('The two passwords do not match');
    setErrors(errs); setChecked(true);
    return errs;
  }

  async function create(e) {
    e.preventDefault();
    if (checkEntries().length) return;
    setErr('');
    setMsg('');
    if (password !== confirm) {
      setErr('The two passwords do not match.');
      return;
    }
    setBusy(true);
    try {
      const r = await fetch('/dashboard/api/employees', {
        method: 'POST',
        credentials: 'same-origin',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ name, email, password, empRole, phone }),
      });
      const j = await r.json().catch(() => ({}));
      if (!r.ok) {
        if (j.rulesNeeded) setRulesNeeded(j.rulesSnippet || '');
        setErr(j.error || 'Could not create the login.');
        setBusy(false);
        return;
      }
      setMsg(`Login created for ${j.employee.name} (${j.employee.email}). They sign in at /dashboard/login with this email and the password you set.`);
      setName('');
      setEmail('');
      setPhone('');
      setEmpRole('employee');
      setPassword('');
      setConfirm('');
      load();
    } catch {
      setErr('Something went wrong. Try again.');
    }
    setBusy(false);
  }

  async function toggle(emp) {
    setErr('');
    setMsg('');
    try {
      const r = await fetch('/dashboard/api/employees', {
        method: 'PATCH',
        credentials: 'same-origin',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ email: emp.email, active: !emp.active }),
      });
      const j = await r.json().catch(() => ({}));
      if (!r.ok) {
        if (j.rulesNeeded) setRulesNeeded(j.rulesSnippet || '');
        setErr(j.error || 'Could not update the login.');
        return;
      }
      setMsg(`${emp.name} is now ${j.employee.active ? 'active' : 'deactivated'}.`);
      load();
    } catch {
      setErr('Something went wrong. Try again.');
    }
  }

  function openPermissions(emp) {
    const role = emp.empRole === 'manager' ? 'manager' : 'employee';
    const perms = normalizePermissions('employee', emp.permissions);
    setEditing(emp);
    setEditRole(role);
    setEditPhone(emp.phone || '');
    setEditPerms(perms);
    setEditSnapshot(JSON.stringify({ role, phone: emp.phone || '', perms }));
    setPermMsg(''); setPermErr(''); setErr(''); setMsg('');
    setTimeout(() => {
      const el = document.getElementById('perm-editor');
      if (el) el.scrollIntoView({ behavior: 'smooth', block: 'start' });
    }, 60);
  }
  function applyPreset(name) {
    setPermMsg(''); setPermErr('');
    if (name === 'manager') { setEditRole('manager'); return; }
    setEditRole('employee');
    setEditPerms(presetPermissions(name));
  }
  function setGroup(items, value) {
    setPermMsg('');
    setEditPerms((prev) => {
      const next = { ...prev };
      for (const [key] of items) next[key] = value;
      return next;
    });
  }
  function closePermissions() {
    if (permDirty && !window.confirm('You have unsaved permission changes. Close without saving?')) return;
    setEditing(null); setPermMsg(''); setPermErr('');
  }
  async function savePermissions() {
    if (!editing) return;
    setSavingPerms(true); setPermErr(''); setPermMsg('');
    try {
      const r = await fetch('/dashboard/api/employees', {
        method: 'PATCH', credentials: 'same-origin',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ email: editing.email, empRole: editRole, phone: editPhone, permissions: editPerms }),
      });
      const j = await r.json().catch(() => ({}));
      if (!r.ok) { setPermErr(j.error || 'Could not save permissions.'); setSavingPerms(false); return; }
      setEditSnapshot(JSON.stringify({ role: editRole, phone: editPhone, perms: editPerms }));
      setEditing({ ...editing, empRole: editRole, phone: editPhone, permissions: editPerms });
      setPermMsg('Permissions saved for ' + editing.name + '. They apply on their next page load.');
      load();
    } catch { setPermErr('Something went wrong. Try again.'); }
    setSavingPerms(false);
  }
  const effectivePerms = editRole === 'manager' ? MANAGER_PERMISSIONS : editPerms;
  const grantedCount = PERMISSION_KEYS.filter((k) => effectivePerms[k]).length;
  const permDirty = !!editing
    && JSON.stringify({ role: editRole, phone: editPhone, perms: editPerms }) !== editSnapshot;
  const activePreset = editRole === 'manager' ? 'manager'
    : ['restricted', 'inspector', 'office'].find((name) =>
      JSON.stringify(presetPermissions(name)) === JSON.stringify(
        Object.fromEntries(PERMISSION_KEYS.map((k) => [k, !!editPerms[k]])))) || '';

  const activeCount = (employees || []).filter((e) => e.active).length;
  const inactiveCount = (employees || []).length - activeCount;
  const shownEmployees = (employees || []).filter((emp) => {
    if (view === 'active' && !emp.active) return false;
    if (view === 'inactive' && emp.active) return false;
    const needle = search.trim().toLowerCase();
    if (!needle) return true;
    return [emp.name, emp.email, emp.phone || '', emp.empRole || '', emp.active ? 'active' : 'deactivated']
      .join(' ').toLowerCase().includes(needle);
  });

  return (
    <div className="ceo-page">
      <h1>Team &amp; accounts</h1>
      <p className="ceo-note">CEO only — employee logins are created here, and nowhere else.</p>

      {rulesNeeded !== null && (
        <div className="ceo-panel">
          <h2>One setup step first</h2>
          <p className="ceo-note">
            Employee accounts are not enabled yet: the Firestore database does not have a rule for
            employee logins. Add this block in Firebase console → Firestore Database → Rules,
            inside <code>match /databases/{'{database}'}/documents {'{'}</code>, then publish the rules:
          </p>
          <pre className="ceo-pre">{rulesNeeded}</pre>
          <p className="ceo-note">
            After publishing, come back here and create the first login. Nothing else changes —
            the records and todos rules stay exactly as they are.
          </p>
        </div>
      )}

      <div className="ceo-panel">
        <h2 id="create">Create an employee login</h2>
        <p className="ceo-note">
          Enter the employee’s name, email and password. The password must be at least 8 characters —
          use 12 or more. Only the CEO can create a login; there is no sign-up page anywhere.
        </p>
        <form className="cf-form" onSubmit={create} noValidate>
          <FormHeader title="Employee login" backHref="/dashboard/ceo" right="GTI · Team" />
          <FormTabs items={[
            { label: 'Employee', href: '#cf-employee', active: true },
            { label: 'Sign-in', href: '#cf-signin' },
          ]} />
          <FormSection id="cf-employee" title="Employee">
            <label>Full name
              <input type="text" value={name} onChange={(e) => setName(e.target.value)} placeholder="e.g. Ahmed Khan" required />
            </label>
            <label>Email (this is their login)
              <input type="email" value={email} onChange={(e) => setEmail(e.target.value)} placeholder="e.g. ahmed@gulftechnicalinspection.com" required />
            </label>
            <label>Phone (optional)
              <input type="tel" value={phone} onChange={(e) => setPhone(e.target.value)} placeholder="e.g. +966 5x xxx xxxx" />
            </label>
            <div className="full perm-role-field">
              <span className="perm-field-label">Role</span>
              <RoleCards value={empRole} onChange={setEmpRole} name="create-role" />
              <p className="ceo-note perm-role-note">New Employee/Admin starts restricted: own dashboard, generate certificates, own records and checklists only. Money, reports, settings and team stay hidden until you grant them in Edit Permissions below.</p>
            </div>
          </FormSection>
          <FormSection id="cf-signin" title="Sign-in">
            <label>Password
              <PasswordInput value={password} onChange={(e) => setPassword(e.target.value)} placeholder="At least 8 characters" autoComplete="new-password" required />
            </label>
            <label>Repeat password
              <PasswordInput label="Repeat password" value={confirm} onChange={(e) => setConfirm(e.target.value)} placeholder="Repeat the password" autoComplete="new-password" required />
            </label>
          </FormSection>
          {err && <p className="ceo-form-error">{err}</p>}
          {msg && <p className="ceo-form-ok">{msg}</p>}
          <FormFooter errors={errors} checked={checked} onCheck={checkEntries}
            submitLabel={busy ? 'Creating…' : 'Create employee login'} saving={busy} />
        </form>
      </div>

      <div className="ceo-panel">
        <h2 id="logins">Employee logins{view === 'active' ? ' — active' : view === 'inactive' ? ' — inactive' : ''}</h2>
        <div className="ceo-tabs" role="group" aria-label="Login status" style={{ marginBottom: 14 }}>
          <button type="button" className={view === 'all' ? 'on' : ''} onClick={() => goView('all')}>
            All logins{employees ? ' (' + employees.length + ')' : ''}</button>
          <button type="button" className={view === 'active' ? 'on' : ''} onClick={() => goView('active')}>
            Active logins ({activeCount})</button>
          <button type="button" className={view === 'inactive' ? 'on' : ''} onClick={() => goView('inactive')}>
            Inactive logins ({inactiveCount})</button>
        </div>
        {employees !== null && employees.length > 0 && (
          <input
            type="search"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search employees by name, email or status…"
            aria-label="Search employees"
            style={{ width: '100%', marginBottom: 14 }}
          />
        )}
        {employees === null && !loadError && <p className="ceo-note">Loading…</p>}
        {loadError && <p className="ceo-note">{loadError}</p>}
        {employees !== null && employees.length === 0 && !rulesNeeded && (
          <p className="ceo-note">No employee accounts yet. Nothing has been created here, and no one has been given a sign-in.</p>
        )}
        {employees !== null && employees.length > 0 && shownEmployees.length === 0 && (
          <p className="ceo-note">
            {search
              ? 'No employee matches “' + search + '”' + (view !== 'all' ? ' in ' + view + ' logins.' : '.')
              : 'No ' + view + ' logins.'}
          </p>
        )}
        {employees !== null && shownEmployees.length > 0 && (
          <table className="ceo-table">
            <thead><tr><th>Name</th><th>Email</th><th>Phone</th><th>Role</th><th>Created</th><th>Status</th><th></th></tr></thead>
            <tbody>
              {shownEmployees.map((emp) => (
                <tr key={emp.email}>
                  <td>{emp.name}</td>
                  <td>{emp.email}</td>
                  <td>{emp.phone || '—'}</td>
                  <td><span className={'perm-badge ' + (emp.empRole === 'manager' ? 'manager' : 'employee')}>
                    {emp.empRole === 'manager' ? 'Manager' : 'Employee/Admin'}</span>
                    <span className="perm-count-note">
                      {PERMISSION_KEYS.filter((k) => normalizePermissions(emp.empRole, emp.permissions)[k]).length}
                      {' / '}{PERMISSION_KEYS.length} granted</span></td>
                  <td>{emp.createdAt ? emp.createdAt.slice(0, 10) : '—'}</td>
                  <td><span className={'perm-badge ' + (emp.active ? 'active' : 'inactive')}>
                    {emp.active ? 'Active' : 'Deactivated'}</span></td>
                  <td className="perm-row-actions">
                    <button type="button" className="ceo-btn small ghost" onClick={() => openPermissions(emp)}>Edit Permissions</button>{' '}
                    <button type="button" className={'ceo-btn small ' + (emp.active ? 'danger' : 'ghost')} onClick={() => toggle(emp)}>{emp.active ? 'Deactivate' : 'Reactivate'}</button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
        {editing && (
          <section className="perm-editor" id="perm-editor" aria-label={'Edit permissions for ' + editing.name}>
            <div className="perm-head">
              <span className="perm-avatar" aria-hidden="true">
                {editing.name.split(/\s+/).map((w) => w[0]).slice(0, 2).join('').toUpperCase()}
              </span>
              <div className="perm-head-main">
                <div className="perm-head-title">
                  <h2>Edit Permissions</h2>
                  <span className={'perm-badge ' + (editRole === 'manager' ? 'manager' : 'employee')}>
                    {editRole === 'manager' ? 'Manager' : 'Employee/Admin'}</span>
                  <span className={'perm-badge ' + (editing.active ? 'active' : 'inactive')}>
                    {editing.active ? 'Active' : 'Deactivated'}</span>
                  {permDirty && <span className="perm-unsaved"><i />Unsaved changes</span>}
                </div>
                <p className="perm-head-sub"><b>{editing.name}</b><span>{editing.email}</span></p>
              </div>
              <div className="perm-summary" aria-label={grantedCount + ' of ' + PERMISSION_KEYS.length + ' permissions granted'}>
                <b>{grantedCount}<span> / {PERMISSION_KEYS.length}</span></b>
                <small>permissions granted</small>
                <span className="perm-progress"><i style={{ width: (grantedCount / PERMISSION_KEYS.length * 100) + '%' }} /></span>
              </div>
            </div>

            {permMsg && <p className="perm-banner ok" role="status">✓ {permMsg}</p>}
            {permErr && <p className="perm-banner err" role="alert">{permErr}</p>}

            <div className="perm-presets" role="group" aria-label="Permission presets">
              <span className="perm-presets-label">Preset</span>
              {PRESETS.map(([name, label, desc]) => (
                <button key={name} type="button" onClick={() => applyPreset(name)}
                  className={'perm-preset' + (activePreset === name ? ' selected' : '')}
                  aria-pressed={activePreset === name}>
                  <b>{label}</b><small>{desc}</small>
                </button>
              ))}
            </div>

            <div className="perm-role-row">
              <div className="perm-role-field">
                <span className="perm-field-label">Role</span>
                <RoleCards value={editRole} name="edit-role"
                  onChange={(role) => { setEditRole(role); setPermMsg(''); }} />
              </div>
              <label className="perm-phone">Phone (optional)
                <input type="tel" value={editPhone} placeholder="e.g. +966 5x xxx xxxx"
                  onChange={(e) => { setEditPhone(e.target.value); setPermMsg(''); }} />
                <small>Saved with the permissions. Login email does not change.</small>
              </label>
            </div>

            {editRole === 'manager' && (
              <p className="perm-banner info">Manager preset — every section below is ON. Creating accounts,
                editing permissions and system health/backup stay CEO-only. Switch to Employee/Admin
                to grant only some sections.</p>
            )}

            <div className="perm-groups">
              {PERMISSION_GROUPS.map(([group, items]) => {
                const groupOn = items.filter(([key]) => effectivePerms[key]).length;
                return (
                  <fieldset key={group} className={'perm-group' + (items.length > 3 ? ' wide' : '')}>
                    <legend className="sr-only">{group}</legend>
                    <div className="perm-group-head">
                      <GroupIcon group={group} />
                      <div className="perm-group-title"><b>{group}</b>
                        <small>{groupOn} of {items.length} on</small></div>
                      {editRole !== 'manager' && items.length > 1 && (
                        <span className="perm-group-actions">
                          <button type="button" onClick={() => setGroup(items, true)}>Select all</button>
                          <button type="button" onClick={() => setGroup(items, false)}>Clear</button>
                        </span>
                      )}
                    </div>
                    <div className="perm-rows">
                      {items.map(([key, label]) => (
                        <div key={key} className={'perm-row' + (effectivePerms[key] ? ' on' : '')}>
                          <div className="perm-row-text">
                            <b>{label}</b>
                            <small>{PERMISSION_DESCRIPTIONS[key] || ''}</small>
                          </div>
                          <PermissionToggle label={label} checked={!!effectivePerms[key]}
                            disabled={editRole === 'manager'}
                            onChange={(value) => { setPermMsg(''); setEditPerms({ ...editPerms, [key]: value }); }} />
                        </div>
                      ))}
                    </div>
                  </fieldset>
                );
              })}
            </div>

            <div className="perm-savebar">
              <span className={'perm-save-state' + (permDirty ? ' dirty' : '')}>
                {permDirty ? <><i />Unsaved changes — not applied yet</>
                  : permMsg ? '✓ Saved' : 'No unsaved changes'}
              </span>
              <span className="perm-save-actions">
                <button type="button" className="ceo-btn ghost" disabled={savingPerms}
                  onClick={closePermissions}>Close</button>
                <button type="button" className="ceo-btn" disabled={savingPerms || !permDirty}
                  onClick={savePermissions}>{savingPerms ? 'Saving…' : 'Save permissions'}</button>
              </span>
            </div>
          </section>
        )}
        <p className="ceo-note">
          How isolation works: an employee signs in at <Link href="/dashboard/login">/dashboard/login</Link> and
          sees only their own cards and certificates, starting from zero, plus only the sections
          you grant in Edit Permissions. They cannot see another employee’s work unless you grant
          “View ALL certificates”. Older records with no “Created by”
          stay visible to the CEO only. The CEO sees every employee’s work in the CEO dashboard —
          counts, Recent records, By employee and the charts.
        </p>
      </div>
    </div>
  );
}
