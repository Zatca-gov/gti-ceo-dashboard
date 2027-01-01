// CEO — Settings hub (like IES Settings). Company details (existing
// form, /dashboard/api/ceo-data/settings) plus the extended settings
// sections in components/dashboard/SettingsSections.js, saved via
// /dashboard/api/settings. The page loads extended settings + numbering
// facts directly from that API (the client helper drops the facts) and
// hands sections saveSection/refreshSettings. CEO-only; no secret is
// ever shown.
'use client';
import { useCallback, useEffect, useState, useSyncExternalStore } from 'react';
import { DEFAULT_SETTINGS, loadSettings, saveSettings } from '../../../../lib/dashboard/ceo-data';
import { mergeExtended } from '../../../../lib/dashboard/settings-extended-schema';
import { FormHeader } from '../../../../components/dashboard/FormChrome';
import SettingsSections, { SETTINGS_NAV } from '../../../../components/dashboard/SettingsSections';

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

async function settingsApi(options) {
  const r = await fetch('/dashboard/api/settings', {
    credentials: 'same-origin',
    headers: { 'Content-Type': 'application/json' },
    ...options,
  });
  const j = await r.json().catch(() => null);
  if (!r.ok) {
    const e = new Error((j && j.error) || 'Request failed (' + r.status + ')');
    e.status = r.status;
    throw e;
  }
  return j;
}

export default function CeoSettings() {
  const [session, setSession] = useState(null);
  const [teamStatus, setTeamStatus] = useState(null);
  const [form, setForm] = useState(null); // null = loading company settings
  const [saving, setSaving] = useState(false);
  const [msg, setMsg] = useState('');
  const [error, setError] = useState('');
  const [ext, setExt] = useState(null); // null = loading extended settings
  const [facts, setFacts] = useState(null);
  const [extError, setExtError] = useState('');
  // Active nav item follows the URL hash (sidebar links land on anchors).
  const hashAnchor = useSyncExternalStore(
    (onChange) => {
      window.addEventListener('hashchange', onChange);
      return () => window.removeEventListener('hashchange', onChange);
    },
    () => window.location.hash.slice(1),
    () => '',
  );
  const activeAnchor = hashAnchor || 'company';

  const refreshSettings = useCallback(async () => {
    const j = await settingsApi();
    const settings = mergeExtended(j.settings);
    setExt(settings);
    setFacts(j.numberingFacts || null);
    setExtError('');
    return { settings, facts: j.numberingFacts || null };
  }, []);

  const saveSection = useCallback(async (partial) => {
    const j = await settingsApi({ method: 'POST', body: JSON.stringify(partial || {}) });
    const settings = mergeExtended(j.settings);
    setExt(settings);
    if (j.numberingFacts) setFacts(j.numberingFacts);
    return settings;
  }, []);

  useEffect(() => {
    fetch('/dashboard/api/session', { credentials: 'same-origin' })
      .then((r) => (r.ok ? r.json().catch(() => null) : null))
      .then((j) => setSession(j))
      .catch(() => setSession(null));
    fetch('/dashboard/api/session', { credentials: 'same-origin' })
      .then((r) => (r.ok ? r.json().catch(() => null) : null))
      .then((s) => {
        if (!s || s.role !== 'ceo') { setTeamStatus({ ok: false, ceoOnly: true }); return null; }
        return fetch('/dashboard/api/employees', { credentials: 'same-origin' })
          .then((r) => r.json().then((j) => ({ ok: r.ok, ...j })).catch(() => ({ ok: false })))
          .then((j) => setTeamStatus(j));
      })
      .catch(() => setTeamStatus({ ok: false }));
    loadSettings({ throwOnError: true })
      .then((settings) => setForm(settings))
      .catch((e) => {
        setForm({ ...DEFAULT_SETTINGS });
        setError('Could not load saved settings (' + e.message + '). Showing defaults — saving will overwrite with what is in the form.');
      });
    settingsApi()
      .then((j) => {
        setExt(mergeExtended(j.settings));
        setFacts(j.numberingFacts || null);
      })
      .catch((e) => {
        setExtError('Could not load settings sections (' + e.message + ').');
      });
  }, []);

  async function onSaveCompany(e) {
    e.preventDefault();
    if (!form || saving) return;
    setSaving(true);
    setMsg('');
    setError('');
    try {
      setForm(await saveSettings(form));
      setMsg('Company details saved.');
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

  const companyPanel = (
    <section className="ceo-panel set-panel" id="company">
      <h2>Company details</h2>
      <p className="ceo-note">
        Shown on quotations and CEO documents. VAT and bank details stay blank until you enter
        the real values. The bank fields here are the original single account — use
        Bank accounts below for the full account list.
      </p>
      {form === null && <p className="ceo-note">Loading company details…</p>}
      {form !== null && (
        <form className="ceo-form" onSubmit={onSaveCompany}>
          {COMPANY_FIELDS.map(field)}
          {BANK_FIELDS.map(field)}
          {error && <p className="ceo-form-error" role="alert">{error}</p>}
          {msg && <p className="ceo-form-ok" role="status">{msg}</p>}
          <div className="ceo-btn-row">
            <button type="submit" className="ceo-btn" disabled={saving}>
              {saving ? 'Saving…' : 'Save company details'}
            </button>
          </div>
        </form>
      )}
    </section>
  );

  return (
    <div className="ceo-page">
      <FormHeader title="Settings" backHref="/dashboard/ceo" right="GTI · CEO dashboard" />
      <p className="ceo-note" style={{ marginTop: 14 }}>
        Company, services and prices, certificates, team, messages and tools — all GTI
        settings in one place. Nothing on this page spends money.
      </p>

      <div className="set-layout">
        <nav className="set-nav" aria-label="Settings sections">
          {SETTINGS_NAV.map((group) => (
            <div key={group.group} className="set-nav-group">
              <div className="set-nav-label">{group.group}</div>
              {group.items.map(([label, anchor]) => (
                <a
                  key={anchor}
                  href={'#' + anchor}
                  className={'set-nav-link' + (activeAnchor === anchor ? ' active' : '')}
                >
                  {label}
                </a>
              ))}
            </div>
          ))}
        </nav>

        <div className="set-main">
          {ext === null && !extError && (
            <>
              <h3 className="set-group">Business</h3>
              {companyPanel}
              <div className="ceo-panel set-panel">
                <p className="ceo-note">Loading settings sections…</p>
              </div>
            </>
          )}
          {ext === null && extError && (
            <>
              <h3 className="set-group">Business</h3>
              {companyPanel}
              <div className="ceo-panel set-panel">
                <p className="ceo-form-error" role="alert">{extError}</p>
                <div className="ceo-btn-row">
                  <button
                    type="button"
                    className="ceo-btn"
                    onClick={() => {
                      setExtError('');
                      refreshSettings().catch((e) => setExtError('Could not load settings sections (' + e.message + ').'));
                    }}
                  >
                    Try again
                  </button>
                </div>
              </div>
            </>
          )}
          {ext !== null && (
            <SettingsSections
              ext={ext}
              facts={facts}
              saveSection={saveSection}
              refreshSettings={refreshSettings}
              teamStatus={teamStatus}
              companyPhone={form ? form.phone : ''}
            >
              {companyPanel}
            </SettingsSections>
          )}

          <section className="ceo-panel set-panel" id="signed-in">
            <h2>Signed in</h2>
            <p className="ceo-note">
              {session === null && 'Loading…'}
              {session && session.role === 'ceo' && 'Signed in as the CEO. This portal shows only records generated in the CEO portal.'}
              {session && session.role === 'employee' && 'Signed in as an employee — this page is CEO-only, so you should not be seeing it.'}
            </p>
          </section>

          <section className="ceo-panel set-panel" id="dashboard">
            <h2>Dashboard setup</h2>
            <p className="ceo-note">Website: gulftechnicalinspection.com — the dashboard lives at /dashboard, the CEO dashboard at /dashboard/ceo.</p>
            <p className="ceo-note">Data: Firebase project “{projectId}”, Firestore collection “records”. Records are the only source of numbers in this dashboard.</p>
            <p className="ceo-note">CEO login: set in Vercel as DASHBOARD_EMAIL and DASHBOARD_PASSWORD. The password is never shown here, and it is never sent to the browser.</p>
            <p className="ceo-note">Billing: quotes, invoices, payments and orders are kept in this CEO dashboard — add and edit them from their pages in the sidebar.</p>
          </section>
        </div>
      </div>
    </div>
  );
}
