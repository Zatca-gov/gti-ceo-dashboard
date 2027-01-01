// CEO — Settings. Editable company details (used on quotations and
// other CEO documents; saved via /dashboard/api/ceo-data/settings,
// CEO-only), plus what the dashboard is set to and the employee-account
// setup status. No secret is ever shown.
'use client';
import { useEffect, useState } from 'react';
import { EMPLOYEES_RULES_SNIPPET } from '../../../../lib/dashboard/employee-setup';
import { DEFAULT_SETTINGS, loadSettings, saveSettings } from '../../../../lib/dashboard/ceo-data';
import { FormHeader, FormTabs } from '../../../../components/dashboard/FormChrome';

const COMPANY_FIELDS = [
  { key: 'companyName', label: 'Company name' },
  { key: 'phone', label: 'Phone' },
  { key: 'email', label: 'Email', type: 'email' },
  { key: 'website', label: 'Website' },
  { key: 'offices', label: 'Offices' },
  { key: 'address', label: 'Address' },
  { key: 'vat', label: 'VAT number' },
];
const BANK_FIELDS = [
  { key: 'bankName', label: 'Bank name' },
  { key: 'bankAccountTitle', label: 'Account title' },
  { key: 'bankAccountNumber', label: 'Account number' },
  { key: 'bankIban', label: 'IBAN' },
];

export default function CeoSettings() {
  const [session, setSession] = useState(null);
  const [teamStatus, setTeamStatus] = useState(null);
  const [form, setForm] = useState(null); // null = loading
  const [saving, setSaving] = useState(false);
  const [msg, setMsg] = useState('');
  const [error, setError] = useState('');

  useEffect(() => {
    fetch('/dashboard/api/session', { credentials: 'same-origin' })
      .then((r) => (r.ok ? r.json().catch(() => null) : null))
      .then((j) => setSession(j))
      .catch(() => setSession(null));
    fetch('/dashboard/api/employees', { credentials: 'same-origin' })
      .then((r) => r.json().then((j) => ({ ok: r.ok, ...j })).catch(() => ({ ok: false })))
      .then((j) => setTeamStatus(j))
      .catch(() => setTeamStatus({ ok: false }));
    loadSettings({ throwOnError: true })
      .then((settings) => setForm(settings))
      .catch((e) => {
        setForm({ ...DEFAULT_SETTINGS });
        setError('Could not load saved settings (' + e.message + '). Showing defaults — saving will overwrite with what is in the form.');
      });
  }, []);

  async function onSave(e) {
    e.preventDefault();
    if (!form || saving) return;
    setSaving(true);
    setMsg('');
    setError('');
    try {
      setForm(await saveSettings(form));
      setMsg('Settings saved.');
    } catch (err) {
      setError(err.message || 'Could not save settings. Try again.');
    } finally {
      setSaving(false);
    }
  }

  const field = (f) => (
    <label key={f.key}>
      {f.label}
      <input
        type={f.type || 'text'}
        value={form ? form[f.key] || '' : ''}
        disabled={!form || saving}
        onChange={(e) => setForm({ ...form, [f.key]: e.target.value })}
      />
    </label>
  );

  const projectId = process.env.NEXT_PUBLIC_FIREBASE_PROJECT_ID || 'Not set';

  return (
    <div className="ceo-page">
      <FormHeader title="Settings" backHref="/dashboard/ceo" right="GTI · CEO dashboard" />
      <p className="ceo-note" style={{ marginTop: 14 }}>Company details for quotations and documents, and how this dashboard is set up. Nothing on this page spends money.</p>
      <FormTabs items={[
        { label: 'Company', href: '#company', active: true },
        { label: 'Signed in', href: '#signed-in' },
        { label: 'Dashboard', href: '#dashboard' },
        { label: 'Employee accounts', href: '#employees' },
        { label: 'Billing', href: '#billing' },
      ]} />

      <div className="ceo-panel">
        <h2 id="company">Company details</h2>
        <p className="ceo-note">Shown on quotations and CEO documents. VAT and bank details stay blank until you enter the real values.</p>
        {form === null && <p className="ceo-note">Loading settings…</p>}
        {form !== null && (
          <form className="ceo-form" onSubmit={onSave}>
            {COMPANY_FIELDS.map(field)}
            {BANK_FIELDS.map(field)}
            {error && <p className="ceo-form-error">{error}</p>}
            {msg && <p className="ceo-form-ok">{msg}</p>}
            <div className="ceo-btn-row">
              <button type="submit" className="ceo-btn" disabled={saving}>
                {saving ? 'Saving…' : 'Save settings'}
              </button>
            </div>
          </form>
        )}
      </div>

      <div className="ceo-panel">
        <h2 id="signed-in">Signed in</h2>
        <p className="ceo-note">
          {session === null && 'Loading…'}
          {session && session.role === 'ceo' && 'Signed in as the CEO (the main dashboard login). The CEO sees every record.'}
          {session && session.role === 'employee' && 'Signed in as an employee — this page is CEO-only, so you should not be seeing it.'}
        </p>
      </div>

      <div className="ceo-panel">
        <h2 id="dashboard">Dashboard</h2>
        <p className="ceo-note">Website: gulftechnicalinspection.com — the dashboard lives at /dashboard, the CEO dashboard at /dashboard/ceo.</p>
        <p className="ceo-note">Data: Firebase project “{projectId}”, Firestore collection “records”. Records are the only source of numbers in this dashboard.</p>
        <p className="ceo-note">CEO login: set in Vercel as DASHBOARD_EMAIL and DASHBOARD_PASSWORD. The password is never shown here, and it is never sent to the browser.</p>
      </div>

      <div className="ceo-panel">
        <h2 id="employees">Employee accounts</h2>
        {teamStatus === null && <p className="ceo-note">Checking…</p>}
        {teamStatus && teamStatus.rulesNeeded && (
          <>
            <p className="ceo-note">
              Not set up yet: the Firestore rule for employee logins is missing. Add this block in
              Firebase console → Firestore Database → Rules, inside match /databases/{'{database}'}/documents, then publish:
            </p>
            <pre className="ceo-pre">{EMPLOYEES_RULES_SNIPPET}</pre>
          </>
        )}
        {teamStatus && teamStatus.ok && Array.isArray(teamStatus.employees) && (
          <p className="ceo-note">
            Set up and working. {teamStatus.employees.length} employee login(s) exist
            ({teamStatus.employees.filter((e) => e.active).length} active). New logins are created in Team &amp; accounts.
          </p>
        )}
        {teamStatus && !teamStatus.ok && !teamStatus.rulesNeeded && (
          <p className="ceo-note">Could not check the employee setup. Open Team &amp; accounts to try again.</p>
        )}
        <p className="ceo-note">
          Later hardening (not needed to start): a Firebase service account + Admin SDK on the server,
          so employee records can only be written by the server itself. Until then, use strong
          passwords for employee logins.
        </p>
      </div>

      <div className="ceo-panel">
        <h2 id="billing">Billing</h2>
        <p className="ceo-note">
          Quotes, invoices, payments and orders are kept in this CEO dashboard — add and edit them
          from their pages in the sidebar.
        </p>
      </div>
    </div>
  );
}
