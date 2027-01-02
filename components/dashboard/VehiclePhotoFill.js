'use client';
import { useRef, useState } from 'react';
import { parseVehicleText, VEHICLE_FIELD_LABELS } from '../../lib/dashboard/vehicle-ocr';

// Car / vehicle photo auto-fill. Upload or photograph the registration
// card (Istimara), plate or vehicle; text is read on the device and the
// extracted values are handed to the form, which fills only empty
// fields. Nothing is generated or submitted from here.
//
// OCR: the browser's built-in TextDetector first (Chrome on Android,
// zero download). Otherwise Tesseract.js (self-hosted in /public/ocr,
// English+Arabic fast data) is lazy-loaded only when a photo is
// uploaded — it is not in the app bundle, no photo leaves the device,
// and the browser caches the reader after first use.

let tesseractPromise = null;
function loadTesseract() {
  if (!tesseractPromise) {
    tesseractPromise = new Promise((resolve, reject) => {
      if (window.Tesseract) { resolve(window.Tesseract); return; }
      const s = document.createElement('script');
      s.src = '/ocr/tesseract.min.js';
      s.onload = () => (window.Tesseract ? resolve(window.Tesseract) : reject(new Error('OCR failed to load')));
      s.onerror = () => { tesseractPromise = null; reject(new Error('Could not download the text reader — check the internet connection and try again.')); };
      document.head.appendChild(s);
    });
  }
  return tesseractPromise;
}

async function readText(file, onProgress) {
  // Built-in detector (fast, no download) where the browser has one.
  try {
    if ('TextDetector' in window) {
      const bitmap = await createImageBitmap(file);
      const blocks = await new window.TextDetector().detect(bitmap);
      const text = blocks.map((b) => b.rawValue).filter(Boolean).join('\n');
      if (text.trim().length >= 8) return text;
    }
  } catch { /* fall through to Tesseract */ }
  const Tesseract = await loadTesseract();
  const { data } = await Tesseract.recognize(file, 'eng+ara', {
    workerPath: '/ocr/worker.min.js',
    corePath: '/ocr',
    langPath: '/ocr/lang',
    logger: (m) => { if (m.status === 'recognizing text' && onProgress) onProgress(Math.round((m.progress || 0) * 100)); },
  });
  return data.text || '';
}

export default function VehiclePhotoFill({ onExtracted }) {
  const [state, setState] = useState('idle'); // idle | reading | done | error
  const [progress, setProgress] = useState(0);
  const [preview, setPreview] = useState('');
  const [result, setResult] = useState(null); // { fields, filled, skipped }
  const [message, setMessage] = useState('');
  const [drag, setDrag] = useState(false);
  const fileRef = useRef(null);
  const cameraRef = useRef(null);

  async function handle(file) {
    if (!file) return;
    if (!file.type.startsWith('image/')) { setState('error'); setMessage('Please choose a photo (image file).'); return; }
    setState('reading'); setProgress(0); setResult(null); setMessage('');
    try {
      const dataUrl = await new Promise((resolve, reject) => {
        const r = new FileReader(); r.onload = () => resolve(String(r.result)); r.onerror = reject; r.readAsDataURL(file);
      });
      setPreview(dataUrl);
      const text = await readText(file, setProgress);
      const fields = parseVehicleText(text);
      if (!Object.keys(fields).length) {
        setState('error');
        setMessage('No vehicle details could be read from this photo. Try a clear, straight photo of the registration card (Istimara) filling the frame, with no glare.');
        return;
      }
      const outcome = (await onExtracted(fields, file)) || { filled: [], skipped: [] };
      setResult({ fields, ...outcome });
      setState('done');
    } catch (err) {
      setState('error');
      setMessage((err && err.message) || 'Could not read this photo. Try again with a clearer photo.');
    }
  }

  const box = {
    border: '2px dashed ' + (drag ? '#FF7A29' : 'rgba(62,79,126,.45)'),
    borderRadius: 16, padding: 16, textAlign: 'center',
    background: drag ? 'rgba(255,122,41,.08)' : 'rgba(255,255,255,.45)',
    transition: 'border-color .2s, background .2s',
  };

  return (
    <div className="full">
      <div
        style={box}
        onDragOver={(e) => { e.preventDefault(); setDrag(true); }}
        onDragLeave={() => setDrag(false)}
        onDrop={(e) => { e.preventDefault(); setDrag(false); handle(e.dataTransfer.files && e.dataTransfer.files[0]); }}
      >
        <div style={{ fontWeight: 800, fontSize: 15, marginBottom: 4 }}>Car photo — auto-fill</div>
        <p className="cf-hint" style={{ margin: '0 0 12px' }}>
          Upload or photograph the registration card (Istimara), plate or vehicle.
          Owner, plate, chassis, make, model, year and colour fill automatically — check every field before generating.
        </p>
        {preview && <img src={preview} alt="Uploaded vehicle" style={{ maxWidth: 220, maxHeight: 160, borderRadius: 12, objectFit: 'cover', marginBottom: 12 }} />}
        <div className="cf-actions" style={{ justifyContent: 'center' }}>
          <button type="button" className="cf-action" disabled={state === 'reading'}
            onClick={() => cameraRef.current && cameraRef.current.click()}>Take photo</button>
          <button type="button" className="cf-action" disabled={state === 'reading'}
            onClick={() => fileRef.current && fileRef.current.click()}>Upload photo</button>
        </div>
        <span className="cf-hint" style={{ display: 'block', marginTop: 8 }}>or drag &amp; drop the photo here · text is read on this device, the photo is not sent anywhere</span>
        <input ref={cameraRef} type="file" accept="image/*" capture="environment" style={{ display: 'none' }}
          onChange={(e) => { handle(e.target.files && e.target.files[0]); e.target.value = ''; }} />
        <input ref={fileRef} type="file" accept="image/*" style={{ display: 'none' }}
          onChange={(e) => { handle(e.target.files && e.target.files[0]); e.target.value = ''; }} />
        {state === 'reading' && (
          <p className="cf-hint" style={{ marginTop: 12, fontWeight: 700 }} aria-live="polite">
            Reading photo…{progress > 0 ? ' ' + progress + '%' : ' first time takes a little longer'}
          </p>
        )}
        {state === 'error' && <p style={{ marginTop: 12, color: '#b3261e', fontWeight: 700 }} aria-live="polite">{message}</p>}
        {state === 'done' && result && (
          <div style={{ marginTop: 12, textAlign: 'left' }} aria-live="polite">
            <p className="cf-ok" style={{ marginBottom: 6 }}>
              {result.filled.length ? 'Filled automatically — please check:' : 'Read from photo (fields already had values, nothing overwritten):'}
            </p>
            <ul style={{ margin: 0, paddingLeft: 18, fontSize: 13.5, lineHeight: 1.7 }}>
              {Object.entries(result.fields).map(([key, value]) => (
                <li key={key}>
                  <strong>{VEHICLE_FIELD_LABELS[key] || key}:</strong> {value}
                  {result.skipped.includes(key) ? <span className="cf-hint"> (already filled — kept your value)</span> : null}
                </li>
              ))}
            </ul>
          </div>
        )}
      </div>
    </div>
  );
}
