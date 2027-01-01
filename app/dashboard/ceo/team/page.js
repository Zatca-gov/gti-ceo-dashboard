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
        body: JSON.stringify({ name, email, password }),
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

  const activeCount = (employees || []).filter((e) => e.active).length;
  const inactiveCount = (employees || []).length - activeCount;
  const shownEmployees = (employees || []).filter((emp) => {
    if (view === 'active' && !emp.active) return false;
    if (view === 'inactive' && emp.active) return false;
    const needle = search.trim().toLowerCase();
    if (!needle) return true;
    return [emp.name, emp.email, emp.active ? 'active' : 'deactivated']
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
          </FormSection>
          <FormSection id="cf-signin" title="Sign-in">
            <label>Password
              <input type="password" value={password} onChange={(e) => setPassword(e.target.value)} placeholder="At least 8 characters" autoComplete="new-password" required />
            </label>
            <label>Repeat password
              <input type="password" value={confirm} onChange={(e) => setConfirm(e.target.value)} placeholder="Repeat the password" autoComplete="new-password" required />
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
            <thead><tr><th>Name</th><th>Email</th><th>Created</th><th>Status</th><th></th></tr></thead>
            <tbody>
              {shownEmployees.map((emp) => (
                <tr key={emp.email}>
                  <td>{emp.name}</td>
                  <td>{emp.email}</td>
                  <td>{emp.createdAt ? emp.createdAt.slice(0, 10) : '—'}</td>
                  <td>{emp.active ? 'Active' : 'Deactivated'}</td>
                  <td><button type="button" className={'ceo-btn small ' + (emp.active ? 'danger' : 'ghost')} onClick={() => toggle(emp)}>{emp.active ? 'Deactivate' : 'Reactivate'}</button></td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
        <p className="ceo-note">
          How isolation works: an employee signs in at <Link href="/dashboard/login">/dashboard/login</Link> and
          sees only their own cards and certificates, starting from zero. They cannot open this CEO
          dashboard, and they cannot see another employee’s work. Older records with no “Created by”
          stay visible to the CEO only. The CEO sees every employee’s work in the CEO dashboard —
          counts, Recent records, By employee and the charts.
        </p>
      </div>
    </div>
  );
}
