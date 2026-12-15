'use client';
import { Suspense, useEffect, useState } from 'react';
import { useRouter, useParams } from 'next/navigation';
import { fmtDate, isExpired } from '../../../lib/dashboard/store';
import { VerificationCertificate } from '../../../components/VerificationCertificate';

function VerifyInner() {
  const params = useParams();
  const router = useRouter();
  const [rec, setRec] = useState(undefined); // undefined = loading, null = not found
  const [code, setCode] = useState('');
  useEffect(() => {
    const wanted = decodeURIComponent(params.code || '').trim().toUpperCase();
    // Server lookup (/api/verify) — only the displayed fields come back.
    fetch('/api/verify', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ code: wanted }),
    })
      .then((r) => (r.ok ? r.json().catch(() => null) : null))
      .then((j) => setRec(j && j.record ? { stickerNo: '', city: '', certificatePdf: null, ...j.record } : null))
      .catch(() => setRec(null));
  }, [params.code]);

  if (rec === undefined) return <div><h1>Verifying…</h1><p>Looking up this certificate.</p></div>;

  return (
    <div>
      <h1>Certificate Verification</h1>
      <p className="lead">Gulf Technical Inspection — scan the QR code on a Card or Certificate, or open its verification link, to see the result here. No login needed.</p>
      <form className="form" style={{ display: 'block', maxWidth: 760, marginBottom: 20 }} onSubmit={(e) => { e.preventDefault(); if (code.trim()) router.push('/verify/' + encodeURIComponent(code.trim().toUpperCase())); }}>
        <label>Check a verification code
          <input type="text" value={code} placeholder="e.g. GTI-IRC2000000" onChange={(e) => setCode(e.target.value)} />
        </label>
        <div style={{ marginTop: 12 }}><button className="btn" type="submit">Verify</button></div>
      </form>

      {!rec && (
        <div className="panel" style={{ borderLeft: '4px solid #b42318' }}>
          <h2>Not found</h2>
          <p>No card or certificate was found for code <strong>{decodeURIComponent(params.code || '')}</strong> in this system. Please check the code and try again, or contact Gulf Technical Inspection at +966 50 962 4697 / info@gulftechnicalinspection.com.</p>
        </div>
      )}

      {rec && (
        <div>
          {isExpired(rec) && <p><strong>Note: this certificate has expired</strong> (expiry {fmtDate(rec.expiryDate)}).</p>}
          <VerificationCertificate record={rec} />
          <p style={{ marginTop: 16 }}><button className="btn" type="button" onClick={() => window.print()}>Print</button></p>
        </div>
      )}
    </div>
  );
}

export default function VerifyPage() {
  return (
    <Suspense fallback={<div><h1>Verifying…</h1><p>Looking up this certificate.</p></div>}>
      <VerifyInner />
    </Suspense>
  );
}
