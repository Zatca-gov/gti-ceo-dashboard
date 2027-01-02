'use client';
import { useEffect, useId, useState } from 'react';
import QRCode from 'qrcode';
import { fmtDate, verificationCode, verificationUrl, isWelder, isEquipment } from '../../lib/dashboard/store';
import { typeById, typeByName, checklistFor } from '../../lib/dashboard/certificate-types';
import { loadExtendedSettings } from '../../lib/dashboard/settings-extended';

// Settings signatures (Settings → Signatures), loaded once per page
// session and shared by every card/certificate signature block.
// Fail soft to {} — Mehtab/Ziad fallback images still apply.
let signaturesPromise = null;
function useSettingsSignatures() {
  const [signatures, setSignatures] = useState({});
  useEffect(() => {
    let live = true;
    if (!signaturesPromise) {
      signaturesPromise = loadExtendedSettings()
        .then((s) => s.signatures || {})
        .catch(() => ({}));
    }
    signaturesPromise.then((s) => { if (live) setSignatures(s); });
    return () => { live = false; };
  }, []);
  return signatures;
}

const plainName = (name) => String(name || '').trim().toLowerCase().replace(/^engr\.?\s*/, '').trim();

// Signature image for a name: per-record upload first, then the
// Settings entry matching the name (case-insensitive; inspector role
// preferred for inspectors), then — for the Verified By block only —
// any verifier-role Settings entry, then the Mehtab/Ziad images.
function signatureSrc(signatures, name, uploaded, role) {
  const up = String(uploaded || '').trim();
  if (up) return up;
  const plain = plainName(name);
  const entries = Object.entries(signatures || {})
    .map(([key, v]) => ({ key, ...(v || {}) }))
    .filter((e) => e.dataUrl);
  const matches = entries.filter((e) => plain
    && (plainName(e.name) === plain || plainName(e.key) === plain));
  const byName = matches.find((e) => e.role !== 'verifier') || matches[0];
  if (byName) return byName.dataUrl;
  if (role === 'verifier') {
    const verifier = entries.find((e) => e.role === 'verifier');
    if (verifier) return verifier.dataUrl;
  }
  if (plain === 'mehtab ur rahman') return '/card-logos/examiner-signature-mehtab.png';
  if (plain === 'ziad') return '/card-logos/examiner-signature-ziad.png';
  return '';
}

export function Qr({ text, size = 120 }) {
  const [src, setSrc] = useState('');
  useEffect(() => {
    QRCode.toDataURL(text, { width: size, margin: 1 }).then(setSrc).catch(() => setSrc(''));
  }, [text, size]);
  if (!src) return <div style={{ width: size, height: size, background: '#eee', display: 'grid', placeItems: 'center', fontSize: 11, color: '#666' }}>QR</div>;
  return <img src={src} alt={'QR code for ' + text} width={size} height={size} />;
}

function QrWithLogo({ text, size = 200 }) {
  // QR with the GTI shield in the centre, like the card in the photo
  // Sameer sent. The shield sits on a small white patch so the code
  // stays readable. Encodes the plain verification URL (no code in the
  // link) — scanning just opens the verification page.
  const [qrSrc, setQrSrc] = useState('');
  useEffect(() => {
    QRCode.toDataURL(text, { width: size, margin: 1 }).then(setQrSrc).catch(() => setQrSrc(''));
  }, [text, size]);
  if (!qrSrc) return <div className="ih-qr-wrap ih-qr-missing">QR</div>;
  return (
    <div className="ih-qr-wrap">
      <img src={qrSrc} alt={'QR code for ' + text} />
      <span className="ih-qr-centre"><img src="/card-logos/gti-shield.png" alt="" aria-hidden="true" /></span>
    </div>
  );
}

function Silhouette() {
  // Suited-person placeholder, like the reference card: grey face, dark
  // navy hair and suit, white shirt and tie. No external image.
  return (
    <svg viewBox="0 0 200 250" width="100%" height="100%" role="img" aria-label="No photo uploaded" preserveAspectRatio="xMidYMid slice">
      <rect width="200" height="250" fill="#dbe9f5" />
      <ellipse cx="100" cy="96" rx="44" ry="54" fill="#b9c4cf" />
      <ellipse cx="56" cy="98" rx="8" ry="14" fill="#b9c4cf" />
      <ellipse cx="144" cy="98" rx="8" ry="14" fill="#b9c4cf" />
      <path d="M52 92 Q50 34 100 32 Q150 34 148 92 Q146 66 128 58 Q140 78 132 84 Q128 56 100 54 Q72 56 68 84 Q60 78 72 58 Q54 66 52 92 Z" fill="#2b3a4a" />
      <path d="M100 150 L100 250 L20 250 Q22 196 58 176 Q82 164 100 150 Z" fill="#1f3350" />
      <path d="M100 150 L100 250 L180 250 Q178 196 142 176 Q118 164 100 150 Z" fill="#1f3350" />
      <path d="M82 158 L100 250 L118 158 L108 150 L92 150 Z" fill="#ffffff" />
      <path d="M94 160 L106 160 L110 176 L100 214 L90 176 Z" fill="#16233a" />
      <rect x="78" y="150" width="44" height="10" fill="#c3d2e0" />
    </svg>
  );
}

// Examiner signature in the bottom row of the card front (Haris design).
// The name comes from the record's examiner field; the signature comes
// from the record's examinerSignature field (an uploaded image).
// Priority: an uploaded signature for this record wins; then a Settings
// signature matching the examiner name; otherwise Mehtab
// Ur Rahman gets his saved signature image, and Engr. Ziad gets his
// (cropped from the card photo Sameer sent, public/card-logos/
// examiner-signature-ziad.png); any other examiner without an uploaded
// signature is shown in script text instead.
function ExaminerSignature({ rec }) {
  const signatures = useSettingsSignatures();
  const name = (rec.examiner || '').trim();
  const sigSrc = signatureSrc(signatures, name, rec.examinerSignature, 'inspector');
  return (
    <>
      {sigSrc
        ? <img src={sigSrc} alt={'Signature of ' + name} className="ih-examiner-signature" />
        : <div className="ih-examiner-script">{name || '\u2014'}</div>}
      <div className="ih-examiner-label"><span>Examiner:</span> {name || '\u2014'}</div>
    </>
  );
}

/**
 * Front of the GTI card — the design from the photo Sameer sent
 * (Muhammad Haris, Rigger Level II): blue/white, GTI shield header,
 * fields on the left with the photo on the right, QR + certificate
 * dates + examiner signature in the bottom row, trade banner at the
 * bottom. Every value comes from the record — nothing is hard-coded
 * to the sample. Card size is exactly 85.6 x 54 mm (CR80), on screen
 * and in print, so printing looks the same as the website.
 */

/* --- Wave artwork traced from the original card photos (2026-12-06, exact-match pass) ---
   Colours sampled with PIL from image-f9c3910a.png / image-b6471ecd.png:
   bright sky #22aafe / #0096f0, royal #0f5ce8, mid #0177d9 / #01479f,
   deep navy #003a77 / #00378d / #002f65, pale header #eaf3fc.
   Bottom wave top edge: measured per column (two troughs, deepest 3.4 mm
   below the banner, rising to 0.5 mm at the right edge) and smoothed with
   Catmull-Rom. Top-right wave: lower edge sampled per column, sweeping
   from ~0.9mm down at 68mm to 8.0mm at the right edge; no navy corner
   wedge — the reference corner has no #002f65 pixels (2026-12-07 re-measure).
   Inline SVG (not clip-path) so WeasyPrint renders it the same as a browser. --- */
function TopWave({ uid = 'a' }) {
  // Header wave, re-traced 2026-12-07 from the reference photo
  // (image-f9c3910a.png, card outer edge x=13..1266, y=16..834 in the
  // 1280x853 photo; x-scale 14.65 px/mm, y-scale 15.17 px/mm).
  // Bright ribbon: top edge from (66.5, 0) to the corner; lower edge
  // (66.8,0.5), (69.3,1.3), (71.9,2.1), (74.7,2.9), (78.0,3.3),
  // (80.2,4.5), (82.2,5.7), (83.4,6.5), (84.4,7.2), (84.8,7.7),
  // right edge at 8.0mm. 2026-12-07: the 76-78mm stretch was 0.7-1.2mm
  // too deep (render 3.47/3.89 vs ref ~2.9/3.2mm), so the (287,29) and
  // (320,37) points move up to (287,27) and (320,33); the rest of the
  // edge already matched within 0.3mm. Gradient deep #0144ac at the
  // corner (sampled (1,68,172) from the photo) to bright #0196f2 at
  // the lower edge. There is NO navy corner wedge in the reference:
  // a strict #002f65 mask finds no such pixels in the photo corner —
  // the dark tones there are the ribbon gradient itself — so the
  // wedge path is REMOVED (it was a visible dark triangle the ref
  // does not have).
  // Pale band: blunt left end at x=68.6mm, y 4.5-7.1mm; top edge
  // (73,5.0), (77.6,5.5), (81,5.5), (83.8,7.2), right edge 8.0mm;
  // bottom edge (71.2,10.2), (72.5,11.5), (73.4,12.5), right edge
  // 12.9mm. Gradient LIGHT at the tip #d9eafe to DEEP at the right
  // edge #9ed4f7. White swoosh follows the pale band's top edge. viewBox is
  // 0 0 396 132, positioned left:46mm width:39.6mm, so 1 unit = 0.1mm
  // and svg x = (card_x - 46) * 10, svg y = card_y * 10. Gradient IDs
  // stay unique per copy via uid (screen -a, print -p) — the Chrome
  // print bug from the last fix must NOT come back.
  return (<svg className="ih-topwave" viewBox="0 0 396 132" preserveAspectRatio="none" aria-hidden="true">
          <defs><linearGradient id={'ihTopWave-' + uid} gradientUnits="userSpaceOnUse" x1="396" y1="0" x2="205" y2="80"><stop offset="0" stopColor="#0144ac" /><stop offset="1" stopColor="#0196f2" /></linearGradient>
          <linearGradient id={'ihBand-' + uid} gradientUnits="userSpaceOnUse" x1="226" y1="59" x2="396" y2="95"><stop offset="0" stopColor="#d9eafe" /><stop offset="1" stopColor="#9ed4f7" /></linearGradient></defs>
          <path d="M226,45 L270,50 L316,55 L350,55 L378,72 L396,80 L396,129 L340,128 L274,125 L265,115 L252,102 L226,71 Z" fill={'url(#ihBand-' + uid + ')'} />
          <path d="M205,0 L396,0 L396,80 L388,77 L384,72 L374,65 L362,57 L342,45 L320,33 L287,27 L259,21 L233,13 L208,5 Z" fill={'url(#ihTopWave-' + uid + ')'} />
          <path d="M230,50 C280,56 340,60 396,82" fill="none" stroke="#ffffff" strokeWidth="6" strokeLinecap="round" opacity=".9" />
        </svg>
  );
}

function TradeBannerSvg({ uid = 'a' }) {
  // 2026-12-07: left wedge re-measured from the photo — solid bright
  // #1db1fb ends at 11.1mm at the top (pale rim to ~13.1mm), 10.2mm at
  // mid-height, 8.5mm at the bottom; the old top 14.9mm was ~1.5-2.7mm
  // too wide. Right wedge unchanged (solid bright 79.1/75.2mm matches
  // the ref 78.8/75.5mm within 0.3mm). Banner text RIGGER LEVEL II
  // renders 32.14mm wide, cap 2.37mm in the print render (ref 32.11mm)
  // and is centred in Chrome; the render's apparent right shift is a
  // WeasyPrint flex+absolute-SVG artefact, not the live site.
  return (<svg className="ih-trade-svg" viewBox="0 0 856 42" preserveAspectRatio="none" aria-hidden="true">
          <defs><linearGradient id={'ihBannerGrad-' + uid} gradientUnits="userSpaceOnUse" x1="0" y1="0" x2="856" y2="0"><stop offset="0" stopColor="#00489e" /><stop offset=".5" stopColor="#03417b" /><stop offset="1" stopColor="#0157b4" /></linearGradient></defs>
          <path d="M0,0 L128,0 L85,42 L0,42 Z" fill="#1db1fb" />
          <path d="M128,0 L791,0 L752,42 L85,42 Z" fill={'url(#ihBannerGrad-' + uid + ')'} />
          <path d="M791,0 L856,0 L856,42 L752,42 Z" fill="#1db1fb" />
        </svg>
  );
}

// Bottom waves are cropped DIRECTLY from the reference photos
// (wave-front.png: front strip y787-839, 3.4mm; wave-back.png: back
// strip y755-839, 5.5mm) — the traced SVG waves were never as close as
// the photo itself. Decorative only; no text sits on them.
function BottomWave({ back }) {
  return (<img className={'ih-wave' + (back ? ' ih-wave-back' : '')} src={back ? '/card-logos/wave-back.png' : '/card-logos/wave-front.png'} alt="" aria-hidden="true" />);
}

export function CardView({ rec, uid = 'a' }) {
  const trade = (rec.trade || '').toUpperCase();
  return (
    <div className="idcard-haris idcard-haris-front">
      <div className="ih-head">
        <img src="/card-logos/gti-shield-ref.png" alt="GTI shield" className="ih-shield" />
        <div className="ih-head-div" />
        <div className="ih-head-text">
          <div className="ih-title">GULF TECHNICAL INSPECTION (GTI)</div>
          <div className="ih-sub">INSPECTION <span>|</span> TRAINING <span>|</span> CERTIFICATION</div>
        </div>
        <TopWave uid={uid} />
      </div>
      <div className="ih-body">
        <img src="/card-logos/gti-shield-ref.png" alt="" aria-hidden="true" className="ih-watermark" />
        <div className="ih-fields">
          <div className="ih-field"><span className="ih-label">Name:</span><span className="ih-value ih-value-name">{rec.name}</span></div>
          <div className="ih-field"><span className="ih-label">Iqama / Passport / ID No.:</span><span className="ih-value">{rec.iqama}</span></div>
          <div className="ih-field"><span className="ih-label">Employee No.:</span><span className="ih-value">{rec.employeeNo || 'NA'}</span></div>
          <div className="ih-field"><span className="ih-label">Co. Name:</span><span className="ih-value">{rec.company}</span></div>
        </div>
        <div className="ih-photo">
          {rec.photo
            ? <img src={rec.photo} alt={'Photo of ' + rec.name} />
            : <Silhouette />}
        </div>
      </div>
      <div className="ih-bottom">
        <div className="ih-qr"><QrWithLogo text={verificationUrl(rec)} size={200} /></div>
        <div className="ih-cert">
          <div className="ih-field"><span className="ih-label">Certificate No.:</span><span className="ih-value">{rec.certNo}</span></div>
          <div className="ih-field"><span className="ih-label">Date of Issue:</span><span className="ih-value ih-value-date">{fmtDate(rec.issueDate).replaceAll('/', '-')}</span></div>
          <div className="ih-field"><span className="ih-label">Expiry Date:</span><span className="ih-value ih-value-date">{fmtDate(rec.expiryDate).replaceAll('/', '-')}</span></div>
        </div>
        <div className="ih-examiner"><ExaminerSignature rec={rec} /></div>
      </div>
      <div className="ih-trade"><TradeBannerSvg uid={uid} /><span className="ih-trade-text">{trade}</span></div>
      <BottomWave />
    </div>
  );
}

/**
 * Front of the welder card — same GTI card shell and same field layout
 * as the operator card above (one design for every card), with the
 * welder's own values. The welder qualification fields (Welding
 * Process, Test Position, WPS No, Electrode Class, AWS Standard, etc.)
 * are on the Certificate and on the record page, not on the card front.
 */
export function WelderCardView({ rec, uid = 'a' }) {
  return <CardView rec={rec} uid={uid} />;
}

function LogoImg({ src, alt, label, className }) {
  const [failed, setFailed] = useState(false);
  if (failed) return <span className={'cardback-logo-fallback ' + (className || '')}>{label}</span>;
  return <img src={src} alt={alt} className={className || ''} onError={() => setFailed(true)} />;
}

function ContactIcon({ kind }) {
  const common = { width: 20, height: 20, viewBox: '0 0 24 24', fill: 'none', stroke: 'currentColor', strokeWidth: 2, strokeLinecap: 'round', strokeLinejoin: 'round', 'aria-hidden': true };
  if (kind === 'web') return (<svg {...common}><circle cx="12" cy="12" r="9" /><path d="M3 12h18" /><path d="M12 3c3 3.6 3 14.4 0 18" /><path d="M12 3c-3 3.6-3 14.4 0 18" /></svg>);
  if (kind === 'mail') return (<svg {...common}><rect x="2" y="4" width="20" height="16" rx="2" /><path d="M2 7l10 6L22 7" /></svg>);
  return (<svg {...common} fill="currentColor" stroke="none"><path d="M22 16.92v3a2 2 0 0 1-2.18 2 19.79 19.79 0 0 1-8.63-3.07 19.5 19.5 0 0 1-6-6 19.79 19.79 0 0 1-3.07-8.67A2 2 0 0 1 4.11 2h3a2 2 0 0 1 2 1.72 12.84 12.84 0 0 0 .7 2.81 2 2 0 0 1-.45 2.11L8.09 9.91a16 16 0 0 0 6 6l1.27-1.27a2 2 0 0 1 2.11-.45 12.84 12.84 0 0 0 2.81.7A2 2 0 0 1 22 16.92z" /></svg>);
}

/**
 * Back of the operator card — exactly the approved v11 design:
 * white GTI shield top left in the navy header, the approved statement
 * verbatim, contacts + Vision 2030, bottom strip with IADC, IAF, IAS,
 * LEEA and the enhanced multi-colour star, navy footer
 * "Compliant with Saudi Regulation". No QR on the back — the QR lives
 * only on the front. Logos come from /card-logos/; a missing file falls
 * back to a clean text label, never a broken image.
 */

function StatementTab({ uid = 'a' }) {
  // 3D ribbon tab, measured from the reference back photo 2026-12-07:
  // 25.0mm wide x 3.05mm tall; top edge widest, both ends slant inward
  // going down (~31 deg from vertical, left cut 1.75mm, right cut 2.0mm),
  // corners softly rounded (~0.4mm). Gradient is 3D, not flat: bright
  // cyan #00c0f7 on the left deepening to #0447d3 on the right, with a
  // glossy white highlight across the top and a darker deep-blue bottom
  // edge, plus a soft drop shadow below. Text is white bold with a
  // faint dark-blue shadow, giving the raised 3D feel. Inline SVG (not
  // clip-path): WeasyPrint 70 ignores clip-path, so the SVG keeps the
  // angled sides in the browser AND in print. Gradients use
  // userSpaceOnUse (see the wave comment above).
  const tabPath = 'M 5,0 L 245,0 Q 250,0 248.8,4 L 233.5,26 Q 232,30 228,30 L 21.5,30 Q 17.5,30 16.2,26 L 1.2,4 Q 0,0 5,0 Z';
  return (<svg className="ihb-statement-tab" viewBox="0 0 250 30" aria-hidden="true">
          <defs>
            <linearGradient id={'ihbTabGrad-' + uid} gradientUnits="userSpaceOnUse" x1="0" y1="0" x2="250" y2="0"><stop offset="0" stopColor="#00c0f7" /><stop offset="0.35" stopColor="#0089ec" /><stop offset="0.62" stopColor="#0067dd" /><stop offset="0.85" stopColor="#0053d8" /><stop offset="1" stopColor="#0447d3" /></linearGradient>
            <linearGradient id={'ihbTabGloss-' + uid} gradientUnits="userSpaceOnUse" x1="0" y1="0" x2="0" y2="30"><stop offset="0" stopColor="#ffffff" stopOpacity="0.55" /><stop offset="0.22" stopColor="#ffffff" stopOpacity="0.18" /><stop offset="0.45" stopColor="#ffffff" stopOpacity="0.02" /><stop offset="0.7" stopColor="#001a4d" stopOpacity="0" /><stop offset="1" stopColor="#001a4d" stopOpacity="0.32" /></linearGradient>
            <clipPath id={'ihbTabClip-' + uid}><path d={tabPath} /></clipPath>
            <filter id={'ihbTabBlur-' + uid} x="-20%" y="-20%" width="140%" height="140%"><feGaussianBlur stdDeviation="1.5" /></filter>
          </defs>
          <g transform="translate(0.6,1.6)" filter={'url(#ihbTabBlur-' + uid + ')'}><path d={tabPath} fill="#001133" opacity="0.08" /></g>
          <path d={tabPath} fill={'url(#ihbTabGrad-' + uid + ')'} />
          <g clipPath={'url(#ihbTabClip-' + uid + ')'}>
            <path d={tabPath} fill={'url(#ihbTabGloss-' + uid + ')'} />
            <rect x="0" y="0" width="250" height="2.5" fill="#ffffff" opacity="0.45" />
            <rect x="0" y="27.5" width="250" height="2.5" fill="#002a6e" opacity="0.25" />
          </g>
          <text x="125" y="25.4" textAnchor="middle" fill="#002f6e" opacity="0.45" fontSize="25" fontWeight="900" letterSpacing="1" fontFamily="Arial, Helvetica, sans-serif">Statement</text>
          <text x="125" y="24" textAnchor="middle" fill="#ffffff" fontSize="25" fontWeight="900" letterSpacing="1" fontFamily="Arial, Helvetica, sans-serif">Statement</text>
        </svg>
  );
}
/**
 * Back of the GTI card — the design from the photo Sameer sent:
 * training line on top, LEEA / IAS / IAF / IADC / Vision 2030 logos,
 * navy contact bar, "Statement" tab with the statement box and the
 * "not a Government Issued license" pill. No QR on the back, no
 * "Inspected by" line, no card number / name, no "Compliant with
 * Saudi Regulation" footer — this back replaces the old v11 back.
 * The trade in the top line comes from the record.
 */
export function CardBackView({ rec, uid = 'a' }) {
  const trade = (rec.trade || '').toUpperCase();
  return (
    <div className="idcard-haris idcard-haris-back">
      <p className="ihb-top">The holder of this card has successfully completed the training session in <strong>{trade}</strong>.</p>
      <div className="ihb-logos">
        <div className="ihb-logo-cell"><LogoImg src="/card-logos/leea-trans.png" alt="LEEA" label="LEEA" /></div>
        <div className="ihb-logo-cell"><LogoImg src="/card-logos/ias-trans.png" alt="IAS Accredited Training Agency" label="IAS" /></div>
        <div className="ihb-logo-cell"><LogoImg src="/card-logos/iaf-trans.png" alt="IAF — International Accreditation Forum" label="IAF" /></div>
        <div className="ihb-logo-cell"><LogoImg src="/card-logos/iadc-trans.png" alt="IADC" label="IADC" /></div>
        <div className="ihb-logo-cell ihb-logo-vision"><LogoImg src="/card-logos/vision-2030-trans.png" alt="Vision 2030 — Kingdom of Saudi Arabia" label="VISION 2030" /></div>
      </div>
      <div className="ihb-contacts">
        <div className="ihb-contact"><ContactIcon kind="web" /><span className="ihb-contact-text"><strong>Website:</strong><span>gulftechnicalinspection.com</span></span></div>
        <div className="ihb-contact"><ContactIcon kind="phone" /><span className="ihb-contact-text"><strong>Phone:</strong><span className="ihb-contact-value-phone">+966 50 962 4697</span></span></div>
        <div className="ihb-contact"><ContactIcon kind="mail" /><span className="ihb-contact-text"><strong>Email:</strong><span>info@gulftechnicalinspection.com</span></span></div>
      </div>
      <StatementTab uid={uid} />
      <div className="ihb-statement-box">
        {/* Background as an inline SVG rect (not just a CSS gradient):
            Sameer's print/download showed the box fill missing — a CSS
            gradient is a *background*, and Chrome/Safari print drops
            backgrounds unless print-color-adjust is honoured. An SVG
            <rect> fill is painted as a graphic, like the Statement tab
            and the wave/banner SVGs, so it survives print even with
            "background graphics" off. Radial gradient (light centre #eef5fd, deeper edges #d3e9f8),
            measured from the reference photo; the CSS gradient stays
            on top for the screen look. Text/pill sit above it (z-index 1). */}
        <svg className="ihb-statement-bg" viewBox="0 0 827 141" preserveAspectRatio="none" aria-hidden="true"><defs><radialGradient id={'ihbStmtBg-' + uid} cx="50%" cy="45%" r="75%"><stop offset="0%" stopColor="#f8fbfc" /><stop offset="55%" stopColor="#e6f1fb" /><stop offset="100%" stopColor="#d3e9f8" /></radialGradient></defs><rect x="0" y="0" width="827" height="141" rx="20" fill={'url(#ihbStmtBg-' + uid + ')'} /></svg>
        <p>This card confirms that the named individual has completed the competency assessment and/or training specified on the front of this card, as recorded by Gulf Technical Inspection (GTI).</p>
        <div className="ihb-notgov">This is not a Government Issued license.</div>
      </div>
      <BottomWave back />
    </div>
  );
}

/** Front + back together, for printing the whole card. */
export function CardPrint({ rec }) {
  return (
    <div className="card-print">
      {isWelder(rec) ? <WelderCardView rec={rec} uid="p" /> : <CardView rec={rec} uid="p" />}
      <CardBackView rec={rec} uid="p" />
    </div>
  );
}

/* --- GTI certificate, rebuilt 2026-12-07 to the layout Sameer sent
   (Ahmed Ali, Bulldozer Operator certificate): landscape
   220 x 154 mm, gold double frame, teal corner ribbons, serif
   CERTIFICATE title, awarded-to line, underlined name, trade, trainer
   signature bottom-left, gold rosette seal centre, ID / CERT NO /
   ISSUE DATE / EXPIRY DATE block bottom-right, QR top-right.
   GTI branding only — GTI shield, LEEA accreditation logo, GTI email.
   NOTHING from the other company's certificate is copied: no
   Inspectify name/logo, no OSHAS logo, no inspectify-sa.com email.
   Every value comes from the record; nothing is hard-coded. --- */
function CertCorner({ flip }) {
  return (
    <svg className={'cert-corner' + (flip ? ' cert-corner-br' : '')} viewBox="0 0 240 160" preserveAspectRatio="none" aria-hidden="true">
      <polygon points="0,0 240,0 0,160" fill="#dfe3e6" />
      <polygon points="0,0 218,0 0,146" fill="#0fd3a8" />
      <polygon points="0,0 196,0 0,132" fill="#12b5a0" />
      <polygon points="0,0 178,0 0,120" fill="#0a2a5e" />
      <polygon points="0,0 168,0 0,113" fill="#0fd3a8" />
    </svg>
  );
}

function CertRosette() {
  const pts = [];
  for (let i = 0; i < 24; i++) {
    const a = (i / 24) * Math.PI * 2;
    const r = i % 2 === 0 ? 48 : 40;
    pts.push((50 + r * Math.cos(a)).toFixed(1) + ',' + (50 + r * Math.sin(a)).toFixed(1));
  }
  return (
    <svg className="cert-seal-svg" viewBox="0 0 100 118" aria-hidden="true">
      <polygon points={pts.join(' ')} fill="#c9a227" />
      <circle cx="50" cy="50" r="34" fill="#d9b45b" />
      <circle cx="50" cy="50" r="30" fill="none" stroke="#a8842a" strokeWidth="1" />
      <path d="M50 34 L54.5 45.5 L66.5 46 L57 53.5 L60 65 L50 58.5 L40 65 L43 53.5 L33.5 46 L45.5 45.5 Z" fill="#fdf3c4" />
      <path d="M38 84 L50 108 L62 84 L56 92 L50 84 L44 92 Z" fill="#c9a227" />
      <path d="M38 84 L50 108 L62 84 L56 92 L50 84 L44 92 Z" fill="none" stroke="#a8842a" strokeWidth="0.7" />
    </svg>
  );
}

function CertSignature({ rec }) {
  const signatures = useSettingsSignatures();
  const name = (rec.examiner || '').trim();
  const sigSrc = signatureSrc(signatures, name, rec.examinerSignature, 'inspector');
  return (
    <>
      {sigSrc
        ? <img src={sigSrc} alt={'Signature of ' + name} className="cert-sign-img" />
        : <div className="cert-sign-script">{name || '\u2014'}</div>}
      <div className="cert-sign-line" />
      <div className="cert-sign-name">{name || '\u2014'}</div>
      <div className="cert-sign-role">Trainer</div>
    </>
  );
}

function CertShell({ rec, title, tradeLine, details }) {
  return (
    <div className="cert">
      <CertCorner />
      <CertCorner flip />
      <div className="cert-frame" />
      <div className="cert-frame2" />
      <div className="cert-top">
        <div className="cert-brand">
          <img src="/card-logos/gti-shield-ref.png" alt="Gulf Technical Inspection" />
          <div className="cert-brand-name">GULF TECHNICAL<br />INSPECTION</div>
        </div>
        <div className="cert-topright">
          <img src="/card-logos/leea-trans.png" alt="LEEA" className="cert-leea" />
          <div className="cert-email">Email: info@gulftechnicalinspection.com</div>
          <div className="cert-qr">
            <QrWithLogo text={verificationUrl(rec)} size={120} />
            <div className="cert-verify">Verify at gulftechnicalinspection.com</div>
          </div>
        </div>
      </div>
      <h2 className="cert-title">{title}</h2>
      <div className="cert-award"><span className="cert-flourish" />This is awarded to<span className="cert-flourish" /></div>
      <p className="cert-name">{(rec.name || '').toUpperCase()}</p>
      <p className="cert-line">has completed the training as</p>
      <p className="cert-trade">{tradeLine}</p>
      <div className="cert-bottom">
        <div className="cert-sign"><CertSignature rec={rec} /></div>
        <div className="cert-seal"><CertRosette /></div>
        <table className="cert-details"><tbody>{details}</tbody></table>
      </div>
    </div>
  );
}

export function CertificateView({ rec }) {
  const details = [
    ['ID No', rec.iqama],
    ['Cert No:', rec.certNo],
    ['Issue Date:', fmtDate(rec.issueDate).replaceAll('/', '-')],
    ['Expiry Date:', fmtDate(rec.expiryDate).replaceAll('/', '-')],
  ];
  return (
    <CertShell
      rec={rec}
      title="CERTIFICATE"
      tradeLine={(rec.trade || '').toUpperCase()}
      details={details.map(([label, value]) => (
        <tr key={label}><td>{label}</td><td>{value || '\u2014'}</td></tr>
      ))}
    />
  );
}

export function WelderCertificateView({ rec }) {
  const details = [
    ['Card No.', verificationCode(rec)],
    ['Symbol / I.D No.', rec.symbolId],
    ['Welding Process', rec.weldingProcess],
    ['WPS No.', rec.wpsNo],
    ['Test Position', rec.testPosition],
    ['Electrode Class', rec.electrodeClass],
    ['Issue Date:', fmtDate(rec.issueDate).replaceAll('/', '-')],
    ['Expiry Date:', fmtDate(rec.expiryDate).replaceAll('/', '-')],
  ];
  return (
    <CertShell
      rec={rec}
      title="CERTIFICATE"
      tradeLine={'Welder \u2014 ' + (rec.weldingProcess || '\u2014')}
      details={details.map(([label, value]) => (
        <tr key={label}><td>{label}</td><td>{value || '\u2014'}</td></tr>
      ))}
    />
  );
}

// GTI sticker — like the IES certificate sticker, GTI navy/gold style.
// Shows cert no, name, trade, expiry and QR to verification. The sticker
// number itself is a lookup key only and is NOT printed in the result.
export function StickerView({ rec }) {
  return (
    <div className="gti-sticker">
      <div className="gti-sticker-head">
        <img src="/card-logos/gti-shield.png" alt="GTI shield" />
        <div>
          <b>GULF TECHNICAL INSPECTION</b>
          <span>{isEquipment(rec) ? 'Equipment Certificate Sticker' : 'Certificate Sticker'}</span>
        </div>
      </div>
      <div className="gti-sticker-body">
        <div className="gti-sticker-fields">
          <div><span>{isEquipment(rec) ? 'Equipment' : 'Name'}</span><b>{isEquipment(rec) ? (rec.trade || '—') : (rec.name || '—')}</b></div>
          <div><span>{isEquipment(rec) ? 'Serial / ID' : 'Trade'}</span><b>{isEquipment(rec) ? (rec.equipmentSerial || rec.equipmentPlateId || '—') : (rec.trade || '—')}</b></div>
          <div><span>Certificate No.</span><b>{rec.certNo || '—'}</b></div>
          <div><span>Expiry Date</span><b>{rec.expiryDate ? fmtDate(rec.expiryDate) : '—'}</b></div>
        </div>
        <div className="gti-sticker-qr">
          <Qr text={verificationUrl(rec)} size={110} />
          <span>Scan to verify</span>
        </div>
      </div>
      <div className="gti-sticker-foot">
        <div>Verify at gulftechnicalinspection.com/verification</div>
        <div className="gti-sticker-contact">+966 50 962 4697&nbsp;&nbsp;|&nbsp;&nbsp;info@gulftechnicalinspection.com</div>
      </div>
    </div>
  );
}

// Equipment inspection certificate — redesigned 2026-12-31 at Sameer's
// request to the same formal layout as the IES certificate he compared
// against (single-page A4, black/grey ruled tables, dashed certificate
// line, thorough-examination heading, description/specifications
// sections, inspection-points table with remarks, declaration,
// inspected/verified signature block, contact footer), but with GTI
// identity throughout: GTI shield, Gulf Technical Inspection name,
// GTI contacts and GTI verification QR. No IES name, logo, stamp or
// contact details. Same component renders the on-screen preview and
// the download/print output, for all 258 equipment types.
function longDate(iso) {
  if (!iso) return '—';
  const d = new Date(iso + (iso.length === 10 ? 'T00:00:00' : ''));
  if (Number.isNaN(d.getTime())) return iso;
  return d.toLocaleDateString('en-GB', { day: 'numeric', month: 'long', year: 'numeric' });
}

function EqSignature({ name, uploaded, role }) {
  const signatures = useSettingsSignatures();
  const clean = (name || '').trim();
  const sigSrc = signatureSrc(signatures, clean, uploaded, role || 'inspector');
  return sigSrc
    ? <img src={sigSrc} alt={'Signature of ' + clean} className="eq-cert-sign-img" />
    : <div className="eq-cert-sign-script">{clean || '—'}</div>;
}

// GTI's own circular company stamp for the equipment certificate
// signature block (2027-01-01, Sameer asked for a stamp like the IES
// one in the same place, then professional, then "same like stamp"
// — a real ink-stamp look). Drawn as SVG with GTI name/shield only
// — the IES stamp image itself is not copied. One stamp-pad blue
// ink throughout, rough displaced edges, speckled gaps and uneven
// fade from a mask, slightly rotated like hand-stamped. Text and
// shield stay clearly readable.
function GtiStamp() {
  const uid = useId().replace(/[^a-zA-Z0-9]/g, '');
  const topId = 'gti-stamp-top-' + uid;
  const bottomId = 'gti-stamp-bottom-' + uid;
  const inkId = 'gti-stamp-ink-' + uid;
  const maskId = 'gti-stamp-mask-' + uid;
  const ink = '#1c3f9e';
  // Deterministic speckles for the mask: small holes in the ink,
  // denser near the ring, like a real rubber-stamp impression.
  let seed = 20270101;
  const rnd = () => { seed = (seed * 1103515245 + 12345) % 2147483648; return seed / 2147483648; };
  const speckles = Array.from({ length: 70 }, (_, i) => {
    const angle = rnd() * Math.PI * 2;
    const radius = 62 + rnd() * 56;
    return {
      key: i,
      cx: 120 + Math.cos(angle) * radius,
      cy: 120 + Math.sin(angle) * radius,
      r: 0.4 + rnd() * 1.2,
      o: 0.15 + rnd() * 0.35,
    };
  });
  const blotches = Array.from({ length: 10 }, (_, i) => {
    const angle = rnd() * Math.PI * 2;
    const radius = 104 + rnd() * 16;
    return {
      key: i,
      cx: 120 + Math.cos(angle) * radius,
      cy: 120 + Math.sin(angle) * radius,
      rx: 1 + rnd() * 3.2,
      ry: 0.7 + rnd() * 1.8,
      o: 0.06 + rnd() * 0.16,
    };
  });
  return (
    <svg className="eq-cert-stamp" viewBox="0 0 240 240" role="img"
      aria-label="Gulf Technical Inspection company stamp">
      <defs>
        <path id={topId} d="M 32,120 A 88,88 0 0 1 208,120" fill="none" />
        <path id={bottomId} d="M 16,120 A 104,104 0 0 0 224,120" fill="none" />
        <filter id={inkId} x="-8%" y="-8%" width="116%" height="116%">
          <feTurbulence type="fractalNoise" baseFrequency="0.35" numOctaves="3"
            seed="7" result="noise" />
          <feDisplacementMap in="SourceGraphic" in2="noise" scale="1.4"
            xChannelSelector="R" yChannelSelector="G" result="rough" />
          <feGaussianBlur in="rough" stdDeviation="0.25" result="bleed" />
          <feMerge>
            <feMergeNode in="bleed" />
            <feMergeNode in="rough" />
          </feMerge>
        </filter>
        <mask id={maskId} maskUnits="userSpaceOnUse" x="0" y="0" width="240" height="240">
          <rect x="0" y="0" width="240" height="240" fill="#ffffff" />
          {/* Uneven pressure: ink fades a little top-left and bottom-right */}
          <ellipse cx="52" cy="40" rx="86" ry="58" fill="#000000" opacity="0.08" />
          <ellipse cx="196" cy="208" rx="78" ry="54" fill="#000000" opacity="0.06" />
          {speckles.map((s) => (
            <circle key={s.key} cx={s.cx} cy={s.cy} r={s.r}
              fill="#000000" opacity={s.o} />
          ))}
          {/* A few thin un-inked streaks across the ring */}
          <path d="M 14,86 A 112,112 0 0 1 66,26" fill="none"
            stroke="#000000" strokeWidth="1.2" opacity="0.22" strokeDasharray="7 11" />
          <path d="M 178,216 A 112,112 0 0 0 228,158" fill="none"
            stroke="#000000" strokeWidth="1.2" opacity="0.2" strokeDasharray="6 13" />
        </mask>
      </defs>
      <g filter={'url(#' + inkId + ')'} mask={'url(#' + maskId + ')'} opacity="0.94">
        <circle cx="120" cy="120" r="112" fill={ink} fillOpacity="0.045"
          stroke={ink} strokeWidth="7" strokeOpacity="0.86" />
        <circle cx="120" cy="120" r="103.5" fill="none" stroke={ink}
          strokeWidth="1.7" strokeOpacity="0.8" />
        <circle cx="120" cy="120" r="79" fill="none" stroke={ink}
          strokeWidth="3.4" strokeOpacity="0.9" />
        <circle cx="120" cy="120" r="73.5" fill="none" stroke={ink}
          strokeWidth="1.3" strokeOpacity="0.75" />
        <text className="eq-cert-stamp-name">
          <textPath href={'#' + topId} startOffset="50%" textAnchor="middle">
            GULF TECHNICAL INSPECTION
          </textPath>
        </text>
        <text className="eq-cert-stamp-sub">
          <textPath href={'#' + bottomId} startOffset="50%" textAnchor="middle">
            KINGDOM OF SAUDI ARABIA
          </textPath>
        </text>
        <text x="27" y="127" textAnchor="middle" className="eq-cert-stamp-star">★</text>
        <text x="213" y="127" textAnchor="middle" className="eq-cert-stamp-star">★</text>
        <image href="/card-logos/gti-shield-ref.png" x="72" y="56" width="96" height="103"
          className="eq-cert-stamp-shield" />
        <line x1="70" y1="166" x2="104" y2="166" stroke={ink} strokeWidth="2.6" strokeOpacity="0.85" />
        <line x1="136" y1="166" x2="170" y2="166" stroke={ink} strokeWidth="2.6" strokeOpacity="0.85" />
        <text x="120" y="172" textAnchor="middle" className="eq-cert-stamp-star">★</text>
        {blotches.map((b) => (
          <ellipse key={b.key} cx={b.cx} cy={b.cy} rx={b.rx} ry={b.ry}
            fill={ink} opacity={b.o} />
        ))}
      </g>
    </svg>
  );
}

export function EquipmentCertificateView({ rec }) {
  const type = typeById(rec.certificateTypeId) || typeByName(rec.trade);
  const category = rec.certificateCategory || (type && type.category) || '';
  const equipment = rec.trade || (type && type.name) || 'Equipment';
  const lifting = ['Cranes', 'Lifting accessories', 'Access'].includes(category) || /lifting/i.test(equipment);
  // Headings verified against IES reference certificates generated and
  // cancelled 2026-12-31 (Calibration IR2634106, Fire IR2634107,
  // NDT IR2634108, Electromechanical IR2634109; lifting earlier).
  const ndtHeadings = {
    'MPT Test Report': 'MAGNETIC PARTICLE EXAMINATION REPORT',
    'DPT Test Report': 'DYE PENETRANT EXAMINATION REPORT',
    'UT Test Report': 'ULTRASONIC EXAMINATION REPORT',
    'RT Test Report': 'RADIOGRAPHIC EXAMINATION REPORT',
    'DFT Test Report': 'DRY FILM THICKNESS TEST REPORT',
  };
  const heading = category === 'Calibration'
    ? 'CALIBRATION CERTIFICATE'
    : category === 'Testing & NDT'
      ? (ndtHeadings[equipment] || equipment.toUpperCase())
      : category === 'Fire & emergency' || category === 'Electromechanical'
        ? 'RECORD OF THOROUGH EXAMINATION OF ' + equipment.toUpperCase()
        : category === 'Safety & rescue'
          ? 'RECORD OF THOROUGH EXAMINATION OF SAFETY EQUIPMENT'
          : lifting
            ? 'RECORD OF THOROUGH EXAMINATION OF LIFTING PLANT AND EQUIPMENT'
            : 'RECORD OF THOROUGH EXAMINATION OF PLANT AND EQUIPMENT';
  const isCalibration = category === 'Calibration';
  const isNdt = category === 'Testing & NDT';
  const isElectromechanical = category === 'Electromechanical';
  const specs = (rec.specifications || []).filter((x) => x && x.value);
  const variant = (rec.variantRows || []).filter((r) => r && Object.values(r).some(Boolean));
  const measures = (rec.measurementRows || []).filter((r) => r && (r.point || r.reference || r.measured));
  const loadTests = (rec.loadTestRows || []).filter((r) => r && (r.radius || r.boomLength || r.testLoad || r.swl));
  const particulars = Object.entries(rec.particulars || {}).filter(([, v]) => v);
  const template = checklistFor(type);
  const saved = rec.checklist || {};
  // Only this type's own inspection points print. Saved results/remarks
  // map onto them by item text; stale saved items from an older template
  // (e.g. earth-moving points saved on a lifting clamp) are not shown.
  const points = template;
  const resultFor = (item) => saved[item] || 'Satisfactory';
  const defects = points.filter((item) => /unsatisfactory|fail/i.test(resultFor(item)));
  const specPairs = [
    ['Model', rec.equipmentModel || '—', 'Year of Manufacture', rec.equipmentYear || '—'],
    ...(rec.capacity ? [['Capacity', rec.capacity, 'ID / Plate No.', rec.equipmentPlateId || '—']] : []),
    ...(!rec.capacity && rec.equipmentPlateId ? [['ID / Plate No.', rec.equipmentPlateId, 'Category', category || '—']] : []),
    ...(rec.previousInspection ? [['Previous Inspection', rec.previousInspection, 'Validity', rec.validity || '—']] : []),
  ];
  const specRows = [];
  for (let i = 0; i < specs.length; i += 2) {
    const a = specs[i]; const b = specs[i + 1];
    specRows.push([a.label, a.value, b ? b.label : '', b ? b.value : '']);
  }
  return (
    <div className="eq-cert">
      <div className="eq-cert-head">
        <img src="/card-logos/gti-shield-ref.png" alt="Gulf Technical Inspection" className="eq-cert-logo" />
        <div className="eq-cert-brand">
          <b>GULF TECHNICAL INSPECTION</b>
          <span>Inspection · Testing · Certification</span>
        </div>
        <div className="eq-cert-qr">
          <QrWithLogo text={verificationUrl(rec)} size={110} />
        </div>
      </div>
      <div className="eq-cert-line">
        <span>Certificate No: <b>{rec.certNo || '—'}</b></span>
        {rec.referenceId && rec.referenceId !== rec.certNo
          ? <span>Reference: <b>{rec.referenceId}</b></span> : <span />}
        <span>Sticker No: <b>{rec.stickerNo || '—'}</b></span>
      </div>
      <h2 className="eq-cert-title">{heading}</h2>
      {isCalibration && <p className="eq-cert-subtitle">{equipment.toUpperCase()}</p>}
      <table className="eq-cert-table"><tbody>
        <tr><td className="eq-lbl">Sticker Number</td><td colSpan="3"><b>{rec.stickerNo || '—'}</b></td></tr>
        <tr><td className="eq-lbl">Certificate Number</td><td colSpan="3"><b>{rec.certNo || '—'}</b></td></tr>
        <tr><td className="eq-section" colSpan="4">Description of the Equipment</td></tr>
        <tr><td className="eq-section eq-equip" colSpan="4">{equipment.toUpperCase()}</td></tr>
        <tr>
          <td className="eq-lbl">Make</td><td>{rec.equipmentManufacturer || '—'}</td>
          <td className="eq-lbl">Type</td><td>{equipment}</td>
        </tr>
        <tr>
          <td className="eq-lbl">Serial Number</td><td>{rec.equipmentSerial || rec.equipmentPlateId || '—'}</td>
          <td className="eq-lbl">Location</td><td>{rec.equipmentLocation || rec.city || '—'}</td>
        </tr>
        <tr><td className="eq-lbl">National Standard or Technical Specification used</td><td colSpan="3">{rec.referenceStandard || '—'}</td></tr>
        <tr><td className="eq-lbl">Inspector&apos;s Name</td><td colSpan="3">{rec.examiner || '—'}</td></tr>
        <tr><td className="eq-lbl">Business Name</td><td colSpan="3">{rec.businessName || 'Gulf Technical Inspection'}</td></tr>
        <tr><td className="eq-lbl">Business Address</td><td colSpan="3">{rec.businessAddress || 'Dammam | Riyadh | Jeddah | Jubail, Kingdom of Saudi Arabia'}</td></tr>
        <tr><td className="eq-lbl">Owner&apos;s Business Name</td><td colSpan="3">{rec.owner || rec.company || '—'}</td></tr>
        <tr><td className="eq-lbl">Owner&apos;s Business Address</td><td colSpan="3">{rec.ownerAddress || 'Saudi Arabia'}</td></tr>
        {rec.equipmentDescription ? <tr><td className="eq-lbl">Description</td><td colSpan="3">{rec.equipmentDescription}</td></tr> : null}
        {rec.equipmentSize ? <tr><td className="eq-lbl">Size</td><td colSpan="3">{rec.equipmentSize}</td></tr> : null}
        {rec.craneType ? <tr><td className="eq-lbl">Type of Crane / Hoist</td><td colSpan="3">{rec.craneType}</td></tr> : null}
        {rec.gaugeType ? <tr><td className="eq-lbl">Gauge Type</td><td>{rec.gaugeType}</td><td className="eq-lbl">Range</td><td>{[rec.gaugeRange, rec.gaugeRangeUnit].filter(Boolean).join(' ') || '—'}</td></tr> : null}
        {rec.gaugeAccuracy ? <tr><td className="eq-lbl">Accuracy</td><td>±{rec.gaugeAccuracy}%FS</td><td className="eq-lbl">Equipment ID</td><td>{rec.equipmentId || rec.equipmentSerial || '—'}</td></tr> : null}
        {rec.calibrationCustomer ? <tr><td className="eq-lbl">Customer</td><td colSpan="3">{rec.calibrationCustomer}{rec.calibrationAddress ? ' — ' + rec.calibrationAddress : ''}</td></tr> : null}
        {rec.calibrationTemperature ? <tr><td className="eq-lbl">Temperature</td><td>{rec.calibrationTemperature}</td><td className="eq-lbl">Humidity</td><td>{rec.calibrationHumidity || '—'}</td></tr> : null}
        {particulars.map(([k, v]) => (
          <tr key={k}><td className="eq-lbl">{k}</td><td colSpan="3">{v}</td></tr>
        ))}
        <tr><td className="eq-lbl">Details of any defects</td><td colSpan="3">{rec.defects || (defects.length ? defects.join('; ') : 'None')}</td></tr>
        {rec.inspectionNote ? <tr><td className="eq-lbl">Inspection Note</td><td colSpan="3">{rec.inspectionNote}</td></tr> : null}
        <tr><td className="eq-section" colSpan="4">Specifications</td></tr>
        {specPairs.map((r, i) => (
          <tr key={'sp' + i}><td className="eq-lbl">{r[0]}</td><td>{r[1]}</td><td className="eq-lbl">{r[2]}</td><td>{r[3]}</td></tr>
        ))}
        {specRows.map((r, i) => (
          <tr key={'sx' + i}><td className="eq-lbl">{r[0]}</td><td>{r[1]}</td><td className="eq-lbl">{r[2]}</td><td>{r[3]}</td></tr>
        ))}
        <tr><td className="eq-section" colSpan="4">Details of visual and functional examination:</td></tr>
        <tr><td className="eq-lbl" colSpan="3">Inspection Points</td><td className="eq-lbl eq-remarks-h">Remarks</td></tr>
        {points.map((item, i) => (
          <tr key={item}>
            <td colSpan="3">{isElectromechanical ? (i + 1) + '. ' + item : item}</td>
            <td className="eq-remarks"><b>{resultFor(item)}</b>
              {rec.checklistRemarks && rec.checklistRemarks[item]
                ? <span>{rec.checklistRemarks[item]}</span> : null}
            </td>
          </tr>
        ))}
        <tr><td className="eq-section" colSpan="4">{rec.conclusion || 'Visual inspection and functional tests were satisfactory at the time of inspection.'}</td></tr>
        <tr><td className="eq-lbl">Date of Inspection</td><td colSpan="3"><b>{longDate(rec.issueDate)}</b></td></tr>
        <tr><td className="eq-lbl">Date of next inspection</td><td colSpan="3"><b>{longDate(rec.expiryDate)}</b></td></tr>
        <tr><td colSpan="4" className="eq-declaration">
          <b>Declaration:</b><br />
          I hereby declare that the above information is correct, and that the equipment has been
          tested and thoroughly examined by a competent person in accordance with the applicable
          provisions/standards at the time of inspection and found to be free from any defect
          affecting safety, other than those detailed above.
          {isElectromechanical && (
            <>
              <br /><br /><b>General Comments:</b> {rec.conclusion || 'The equipment was examined and function-tested as detailed above.'}
              <br /><br />This certificate covers the condition of the equipment at the time and place of
              examination only. It does not cover defects arising after that date, damage from misuse,
              unauthorised repair or modification, or operation outside the manufacturer&apos;s limits.
              Gulf Technical Inspection accepts no liability for loss or damage arising from such causes.
            </>
          )}
        </td></tr>
      </tbody></table>
      {variant.length > 0 && (
        <table className="eq-cert-table eq-cert-items"><tbody>
          <tr><td className="eq-section" colSpan="5">Items examined</td></tr>
          <tr><td className="eq-lbl">Description / Type</td><td className="eq-lbl">Serial / ID</td><td className="eq-lbl">Capacity / Length</td><td className="eq-lbl">Location</td><td className="eq-lbl">Condition / Result</td></tr>
          {variant.map((r, i) => <tr key={i}><td>{r.description || r.type || '—'}</td><td>{r.serial || r.idNumber || '—'}</td><td>{r.capacity || r.length || '—'}</td><td>{r.location || '—'}</td><td>{r.condition || r.result || '—'}</td></tr>)}
        </tbody></table>
      )}
      {loadTests.length > 0 && (
        <table className="eq-cert-table eq-cert-items"><tbody>
          <tr><td className="eq-section" colSpan="5">Load Test</td></tr>
          <tr><td className="eq-lbl">Working Radius</td><td className="eq-lbl">Boom Length</td><td className="eq-lbl">Test Load</td><td className="eq-lbl">SWL</td><td className="eq-lbl">Result</td></tr>
          {loadTests.map((r, i) => <tr key={i}><td>{r.radius || '—'}</td><td>{r.boomLength || '—'}</td><td>{r.testLoad || '—'}</td><td>{r.swl || '—'}</td><td>{r.result || '—'}</td></tr>)}
        </tbody></table>
      )}
      {measures.length > 0 && (() => {
        const specVal = (re) => { const s = specs.find((x) => re.test(x.label || '')); return s ? s.value : '—'; };
        const errorPct = (r) => {
          const ref = parseFloat(r.reference); const meas = parseFloat(r.measured);
          return Number.isFinite(ref) && Number.isFinite(meas) && ref !== 0
            ? (((meas - ref) / ref) * 100).toFixed(2) + '%' : '—';
        };
        return (
        <table className={'eq-cert-table eq-cert-items' + (isCalibration ? ' eq-cal-results' : '')}><tbody>
          <tr><td className="eq-section" colSpan="6">{isCalibration ? 'CALIBRATION RESULTS' : 'Measurement results'}</td></tr>
          {isCalibration && (
            <>
              <tr><td className="eq-lbl">Certificate No.</td><td colSpan="2">{rec.certNo || '—'}</td><td className="eq-lbl">Equipment</td><td colSpan="2">{equipment} · {rec.equipmentSerial || rec.equipmentPlateId || '—'}</td></tr>
              <tr><td className="eq-lbl">Temperature</td><td colSpan="2">{specVal(/temperature/i)}</td><td className="eq-lbl">Humidity</td><td colSpan="2">{specVal(/humidity/i)}</td></tr>
            </>
          )}
          <tr><td className="eq-lbl">Test Point</td><td className="eq-lbl">Standard Applied</td><td className="eq-lbl">Measured Reading</td><td className="eq-lbl">Error</td><td className="eq-lbl">Error %</td><td className="eq-lbl">Status</td></tr>
          {measures.map((r, i) => <tr key={i}><td>{r.point || '—'}</td><td>{r.reference || '—'}</td><td>{r.measured || '—'}</td><td>{r.error || '—'}</td><td>{errorPct(r)}</td><td>{r.result || '—'}</td></tr>)}
          {isCalibration && (
            <>
              <tr><td className="eq-lbl">Tolerance</td><td colSpan="5">{specVal(/tolerance/i) !== '—' ? specVal(/tolerance/i) : 'Error within the stated tolerance at every test point, as recorded above.'}</td></tr>
              <tr><td colSpan="6" className="eq-declaration">The reference standards used for this calibration are traceable to national / international measurement standards, and were in date at the time of calibration.</td></tr>
            </>
          )}
        </tbody></table>
        );
      })()}
      <div className="eq-cert-signs">
        <div className="eq-cert-sign">
          <EqSignature name={rec.examiner} uploaded={rec.examinerSignature} />
          <div className="eq-cert-sign-rule" />
          <span className="eq-cert-sign-role">{isNdt ? 'Performed By' : 'Inspected By'}</span>
          <b>{rec.examiner || '—'}</b>
        </div>
        <GtiStamp />
        <div className="eq-cert-sign eq-cert-sign-right">
          <EqSignature name={rec.verifiedBy} uploaded="" role="verifier" />
          <div className="eq-cert-sign-rule" />
          <span className="eq-cert-sign-role">Verified By</span>
          <b>{rec.verifiedBy || '—'}</b>
        </div>
      </div>
      <div className="eq-cert-footbar">
        <div className="eq-cert-foot-logos">
          <img src="/card-logos/leea-trans.png" alt="LEEA" />
          <img src="/card-logos/ias-trans.png" alt="IAS" />
          <img src="/card-logos/iaf-trans.png" alt="IAF" />
          <img src="/card-logos/iadc-trans.png" alt="IADC" />
        </div>
        <div className="eq-cert-foot-contact">
          <span>Phone: +966 50 962 4697</span>
          <span>Email: info@gulftechnicalinspection.com</span>
          <span>Dammam | Riyadh | Jeddah | Jubail, Kingdom of Saudi Arabia</span>
        </div>
      </div>
      <p className="eq-cert-foot">To validate please scan the QR code or visit: gulftechnicalinspection.com/verification · Page 1 of 1</p>
      {(rec.inspectionPhotos || []).length > 0 && (
        <div className="eq-cert-photos">
          <h3>Inspection photos</h3>
          <div>{rec.inspectionPhotos.map((src, i) => <img key={i} src={src} alt={'Inspection photo ' + (i + 1)} />)}</div>
        </div>
      )}
    </div>
  );
}
