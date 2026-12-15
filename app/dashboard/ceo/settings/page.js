// CEO — Settings. What the dashboard is set to, and the one setup step
// still open (the Firestore rule for employee accounts). Nothing here
// changes the live site on its own, and no secret is ever shown.
'use client';
import { useEffect, useState } from 'react';
import { EMPLOYEES_RULES_SNIPPET } from '../../../../lib/dashboard/employee-setup';
import { FormHeader, FormTabs } from '../../../../components/dashboard/FormChrome';

export default function CeoSettings() {
  const [session, setSession] = useState(null);
  const [teamStatus, setTeamStatus] = useState(null);

  useEffect(() => {
    fetch('/dashboard/api/session', { credentials: 'same-origin' })
      .then((r) => (r.ok ? r.json().catch(() => null) : null))
      .then((j) => setSession(j))
      .catch(() => setSession(null));
    fetch('/dashboard/api/employees', { credentials: 'same-origin' })
      .then((r) => r.json().then((j) => ({ ok: r.ok, ...j })).catch(() => ({ ok: false })))
      .then((j) => setTeamStatus(j))
      .catch(() => setTeamStatus({ ok: false }));
  }, []);

  const projectId = process.env.NEXT_PUBLIC_FIREBASE_PROJECT_ID || 'Not set';

  return (
    <div className="ceo-page">
      <FormHeader title="Settings" backHref="/dashboard/ceo" right="GTI · CEO dashboard" />
      <p className="ceo-note" style={{ marginTop: 14 }}>How this dashboard is set up. Nothing on this page spends money or changes the live site.</p>
      <FormTabs items={[
        { label: 'Signed in', href: '#signed-in', active: true },
        { label: 'Dashboard', href: '#dashboard' },
        { label: 'Employee accounts', href: '#employees' },
        { label: 'Billing', href: '#billing' },
      ]} />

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
