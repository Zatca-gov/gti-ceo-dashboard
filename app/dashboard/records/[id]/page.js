'use client';
import { useEffect, useState, useRef } from 'react';
import { useSearchParams, useRouter, useParams } from 'next/navigation';
import Link from 'next/link';
import { getRecord, updateRecord, deleteRecord, fmtDate, verificationCode, verificationUrl, isWelder, isEquipment } from '../../../../lib/dashboard/store';
import { CardView, CardBackView, CardPrint, CertificateView, WelderCardView, WelderCertificateView, StickerView, EquipmentCertificateView } from '../../../../components/dashboard/Outputs';

export default function RecordPage() {
  const params = useParams();
  const search = useSearchParams();
  const router = useRouter();
  const [rec, setRec] = useState(undefined); // undefined = loading, null = not found
  const [view, setView] = useState('card');
  const equipment = rec ? isEquipment(rec) : false;
  const [msg, setMsg] = useState('');
  const [copied, setCopied] = useState(false);
  const [printTarget, setPrintTarget] = useState(null);
  const [printOpts, setPrintOpts] = useState({ card: true, certificate: false, sticker: false });
  const [stickerDraft, setStickerDraft] = useState(null);
  const autoPrinted = useRef(false);
  const isNew = search.get('new') === '1';
  useEffect(() => {
    getRecord(params.id).then((r) => { setRec(r || null); if (r && isEquipment(r) && search.get('view') !== 'sticker') setView('certificate'); }).catch(() => setRec(null));
    if (search.get('view') === 'certificate') setView('certificate');
  }, [params.id, search]);
  if (rec === undefined) return <div><h1>Loading…</h1><p>Looking up this record.</p></div>;
  if (!rec) return <div><h1>Not found</h1><p>No saved record with this ID in the system.</p><Link href="/dashboard/cards">Back to Cards</Link></div>;

  function refresh() { getRecord(params.id).then((r) => setRec(r || null)).catch(() => setRec(null)); }

  function onDelete() {
    if (!window.confirm('Delete this record — ' + rec.name + ' (' + rec.certNo + ')? The Card and Certificate will be removed too.')) return;
    deleteRecord(rec.id).then(() => router.push('/dashboard/cards'));
  }

  function onPdf(e) {
    const file = e.target.files && e.target.files[0];
    if (!file) return;
    if (file.type !== 'application/pdf') { setMsg('Please choose a PDF file.'); return; }
    if (file.size > 5 * 1024 * 1024) { setMsg('PDF is too large — please use a file under 5 MB.'); return; }
    const reader = new FileReader();
    reader.onload = () => {
      updateRecord(rec.id, { certificatePdf: { name: file.name, dataUrl: String(reader.result) } }).then(() => {
        setMsg('PDF certificate uploaded: ' + file.name);
        refresh();
      });
    };
    reader.readAsDataURL(file);
  }

  // Print Card = front + back together. Print Certificate = certificate only.
  // The print-only block below is what actually goes to the printer; the
  // on-screen view is hidden while printing.
  function doPrint(which) {
    setPrintTarget(which === 'selected' ? { ...printOpts } : which);
    // Wait until the print-only card images (logos, photo, QR) have
    // finished loading before opening the print dialog, so nothing
    // prints blank. Falls back to printing after 4s at most.
    const started = Date.now();
    const tick = () => {
      const imgs = Array.from(document.querySelectorAll('.print-only img'));
      const ready = imgs.every((img) => img.complete);
      if (ready || Date.now() - started > 4000) {
        window.print();
        setTimeout(() => setPrintTarget(null), 2000);
      } else {
        setTimeout(tick, 100);
      }
    };
    setTimeout(tick, 200);
  }

  function copyLink() {
    if (navigator.clipboard) navigator.clipboard.writeText(verificationUrl(rec));
    setCopied(true);
    setMsg('Verification link copied.');
    setTimeout(() => setCopied(false), 2500);
  }

  // From the Cards page: /records/<id>?print=card prints front + back at once.
  if (search.get('print') === 'card' && !autoPrinted.current && rec) {
    autoPrinted.current = true;
    setTimeout(() => doPrint('card'), 600);
  }

  const pdf = rec.certificatePdf;
  return (
    <div>
      <div className="screen-view">
        <h1 style={{ viewTransitionName: 'gti-shared-record' }}>{equipment ? rec.trade : rec.name}</h1>
        <p className="lead">{rec.trade} · {rec.company} · {rec.certNo} · Sticker {rec.stickerNo || '—'} · Reference {rec.referenceId || '—'} · Issued {fmtDate(rec.issueDate)} · Expiry {fmtDate(rec.expiryDate)} · Examiner {rec.examiner} · Verification {verificationCode(rec)}</p>

        {isNew && (
          <div className="success-panel no-print">
            <h2>✓ {equipment ? 'Certificate created — ' + rec.trade : 'Card created for ' + rec.name}</h2>
            <p style={{ margin: '0 0 12px' }}>Your Card and Certificate are saved. Here is the verification link for this card — share it or scan the QR on the card.</p>
            <p style={{ margin: '0 0 14px' }}>
              <a className="verify-link" href={verificationUrl(rec)} target="_blank" rel="noreferrer">{verificationUrl(rec)}</a>
              {' '}<button className="btn ghost" type="button" onClick={copyLink}>{copied ? 'Copied ✓' : 'Copy link'}</button>
            </p>
            <div className="btn-row" style={{ marginBottom: 0 }}>
              {!equipment && <button className="btn" type="button" onClick={() => setView('card')}>View Card</button>}
              <button className="btn ghost" type="button" onClick={() => setView('certificate')}>View Certificate</button>
              {!equipment && <button className="btn ghost" type="button" onClick={() => doPrint('card')}>Print Card — front &amp; back</button>}
              <Link className="btn ghost" href="/dashboard/cards">All Cards</Link>
            </div>
          </div>
        )}

        <div className="btn-row no-print">
          {!equipment && <button className={view === 'card' ? 'btn' : 'btn ghost'} onClick={() => setView('card')}>Card</button>}
          <button className={view === 'certificate' ? 'btn' : 'btn ghost'} onClick={() => setView('certificate')}>Certificate</button>
          <button className={view === 'sticker' ? 'btn' : 'btn ghost'} onClick={() => setView('sticker')}>Sticker</button>
          {!equipment && <button className="btn ghost" onClick={() => doPrint('card')}>Print Card — front &amp; back</button>}
          <button className="btn ghost" onClick={() => doPrint('certificate')}>Download / Print Certificate</button>
          <button className="btn ghost" onClick={() => doPrint('sticker')}>Print Sticker</button>
          <Link className="btn ghost" href={'/dashboard/records/' + rec.id + '/edit'}>Edit</Link>
          <button className="btn danger" onClick={onDelete}>Delete</button>
          <Link className="btn ghost" href="/dashboard/cards">All Cards</Link>
          <Link className="btn ghost" href="/dashboard/certificates">All Certificates</Link>
        </div>

        <div className="panel no-print" style={{ marginBottom: 20 }}>
          <h2>Print</h2>
          <div style={{ display: 'flex', gap: 18, flexWrap: 'wrap', alignItems: 'center' }}>
            {(equipment ? ['certificate', 'sticker'] : ['card', 'certificate', 'sticker']).map((k) => (
              <label key={k} style={{ display: 'flex', gap: 7, alignItems: 'center', fontWeight: 600, textTransform: 'capitalize' }}>
                <input type="checkbox" checked={printOpts[k]} onChange={(e) => setPrintOpts({ ...printOpts, [k]: e.target.checked })} />
                Print {k}
              </label>
            ))}
            <button className="btn" type="button" disabled={!printOpts.card && !printOpts.certificate && !printOpts.sticker} onClick={() => doPrint('selected')}>Print selected</button>
          </div>
          <h2 style={{ marginTop: 18 }}>Sticker number</h2>
          <div style={{ display: 'flex', gap: 10, flexWrap: 'wrap', alignItems: 'center' }}>
            <input aria-label="Sticker number" value={stickerDraft === null ? (rec.stickerNo || '') : stickerDraft}
              onChange={(e) => setStickerDraft(e.target.value)} placeholder="e.g. STK-2000000"
              style={{ padding: '10px 12px', borderRadius: 8, minWidth: 220 }} />
            <button className="btn ghost" type="button" onClick={() => {
              const v = (stickerDraft === null ? rec.stickerNo : stickerDraft || '').trim();
              updateRecord(rec.id, { stickerNo: v }).then(() => { setMsg('Sticker number saved: ' + (v || '—')); setStickerDraft(null); refresh(); });
            }}>Save sticker number</button>
          </div>
          <p className="lead" style={{ marginTop: 8 }}>Sticker number is a verification lookup key only — it never shows in the verification result.</p>
        </div>

        <div className="panel no-print" style={{ marginBottom: 20 }}>
          <h2>Certificate PDF &amp; verification</h2>
          <p>Verification link: <a href={verificationUrl(rec)} target="_blank" rel="noreferrer">{verificationUrl(rec)}</a>
            {' '}<button className="btn ghost" type="button" onClick={copyLink}>{copied ? 'Copied ✓' : 'Copy link'}</button>
          </p>
          {pdf ? (
            <p>Uploaded PDF: <a href={pdf.dataUrl} download={pdf.name}>{pdf.name}</a>
              {' '}<button className="btn ghost" type="button" onClick={() => { updateRecord(rec.id, { certificatePdf: null }).then(() => { setMsg('PDF removed.'); refresh(); }); }}>Remove PDF</button>
            </p>
          ) : (
            <p>No PDF certificate uploaded yet.</p>
          )}
          <label>Upload PDF Certificate
            <input type="file" accept="application/pdf" onChange={onPdf} style={{ display: 'block', marginTop: 8 }} />
          </label>
          {msg && <p style={{ marginTop: 10 }}>{msg}</p>}
        </div>

        {view === 'sticker' ? <StickerView rec={rec} /> : equipment
          ? <EquipmentCertificateView rec={rec} />
          : view === 'card'
            ? (isWelder(rec) ? <WelderCardView rec={rec} /> : <CardView rec={rec} />)
            : (isWelder(rec) ? <WelderCertificateView rec={rec} /> : <CertificateView rec={rec} />)}
        {!equipment && view === 'card' && (
          <div style={{ marginTop: 16 }}>
            <h2 style={{ fontSize: 17, margin: '0 0 8px' }}>Back of the card</h2>
            <CardBackView rec={rec} />
          </div>
        )}
        <p className="lead no-print" style={{ marginTop: 16 }}>
          {view === 'card'
            ? 'This is the Card — front above, back below. It has no signature. Print Card gives you both sides.'
            : 'This is the Certificate. The examiner\u2019s signature stays permanently on it.'}
        </p>
      </div>

      {printTarget && (
        <div className="print-only">
          {printTarget === 'card' ? <CardPrint rec={rec} />
            : printTarget === 'certificate' ? (equipment ? <EquipmentCertificateView rec={rec} /> : isWelder(rec) ? <WelderCertificateView rec={rec} /> : <CertificateView rec={rec} />)
            : printTarget === 'sticker' ? <StickerView rec={rec} />
            : (<>
                {printTarget.card && !equipment && <CardPrint rec={rec} />}
                {printTarget.certificate && (equipment ? <EquipmentCertificateView rec={rec} /> : isWelder(rec) ? <WelderCertificateView rec={rec} /> : <CertificateView rec={rec} />)}
                {printTarget.sticker && <StickerView rec={rec} />}
              </>)}
        </div>
      )}
    </div>
  );
}
