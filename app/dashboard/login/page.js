'use client';
import { useState } from 'react';
import { useRouter } from 'next/navigation';
import PasswordInput from '../../../components/dashboard/PasswordInput';
import { InstallAppButton } from '../../../components/dashboard/PwaClient';

export default function LoginPage() {
  const router = useRouter();
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);

  async function submit(e) {
    e.preventDefault();
    setError('');
    setBusy(true);
    try {
      const r = await fetch('/dashboard/api/login', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ email, password }),
      });
      const data = await r.json().catch(() => ({}));
      if (!r.ok) {
        setError(data.error || 'Wrong email or password. Try again.');
        setBusy(false);
        return;
      }
      // CEO lands on the CEO dashboard by default; employees keep
      // their own employee dashboard.
      router.push(data.role === 'ceo' ? '/dashboard/ceo' : '/dashboard');
      router.refresh();
    } catch {
      setError('Something went wrong. Try again.');
      setBusy(false);
    }
  }

  return (
    <div className="login-wrap">
      <div className="login-card">
        <div className="login-logo"><img src="/card-logos/gti-shield.png" alt="GTI shield" className="login-logo-shield" /></div>
        <h1 className="login-title">Gulf Technical Inspection</h1>
        <p className="login-sub">Dashboard sign in</p>
        <div className="cf-head" style={{ justifyContent: 'center', marginBottom: 18 }}><span className="cf-live">● GTI dashboard</span></div>
        <p className="login-note">Only the GTI team can sign in. There is no sign-up — accounts are created inside the dashboard.</p>
        <form onSubmit={submit} className="login-form">
          <label>Professional email
            <input type="email" value={email} onChange={(e) => setEmail(e.target.value)} placeholder="info@gulftechnicalinspection.com" autoComplete="username" required />
          </label>
          <label>Password
            <PasswordInput value={password} onChange={(e) => setPassword(e.target.value)} placeholder="Enter your password" autoComplete="current-password" required />
          </label>
          {error && <div className="login-error">{error}</div>}
          <button className="btn login-btn" type="submit" disabled={busy}>{busy ? 'Signing in…' : 'Sign in'}</button>
        </form>
        <div style={{ marginTop: 18 }}><InstallAppButton /></div>
        <div className="login-foot">+966 50 962 4697 · info@gulftechnicalinspection.com<br />Dammam · Riyadh · Jeddah · Jubail</div>
      </div>
    </div>
  );
}
