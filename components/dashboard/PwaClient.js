'use client';
import { useEffect, useRef, useState } from 'react';

// PWA plumbing: service-worker registration, "update ready" prompt and
// the Install app button (Android/Chrome prompt, iOS instructions).
// The service worker only caches the shell/static assets — never API
// or record data (see public/sw.js).

export function PwaRegister() {
  const [updateReady, setUpdateReady] = useState(false);
  const waitingRef = useRef(null);

  useEffect(() => {
    if (!('serviceWorker' in navigator)) return;
    let reg = null;
    const onControllerChange = () => window.location.reload();
    navigator.serviceWorker.addEventListener('controllerchange', onControllerChange);
    navigator.serviceWorker.register('/sw.js', { scope: '/dashboard' })
      .then((r) => {
        reg = r;
        if (r.waiting && navigator.serviceWorker.controller) {
          waitingRef.current = r.waiting;
          setUpdateReady(true);
        }
        r.addEventListener('updatefound', () => {
          const sw = r.installing;
          if (!sw) return;
          sw.addEventListener('statechange', () => {
            if (sw.state === 'installed' && navigator.serviceWorker.controller) {
              waitingRef.current = sw;
              setUpdateReady(true);
            }
          });
        });
      })
      .catch(() => {});
    return () => {
      navigator.serviceWorker.removeEventListener('controllerchange', onControllerChange);
      void reg;
    };
  }, []);

  if (!updateReady) return null;
  return (
    <div className="pwa-update" role="status">
      <span>New version ready</span>
      <button type="button" onClick={() => waitingRef.current?.postMessage({ type: 'SKIP_WAITING' })}>
        Update
      </button>
      <button type="button" className="pwa-update-x" aria-label="Dismiss update" onClick={() => setUpdateReady(false)}>×</button>
    </div>
  );
}

export function InstallAppButton({ className = '' }) {
  const [promptEvent, setPromptEvent] = useState(null);
  const [showIos, setShowIos] = useState(false);
  const [installed, setInstalled] = useState(false);
  const [mounted, setMounted] = useState(false);

  useEffect(() => {
    const raf = requestAnimationFrame(() => setMounted(true));
    const standalone = window.matchMedia('(display-mode: standalone)').matches
      || window.navigator.standalone === true;
    if (standalone) {
      const raf2 = requestAnimationFrame(() => setInstalled(true));
      return () => { cancelAnimationFrame(raf); cancelAnimationFrame(raf2); };
    }
    const onPrompt = (e) => { e.preventDefault(); setPromptEvent(e); };
    const onInstalled = () => { setInstalled(true); setPromptEvent(null); };
    window.addEventListener('beforeinstallprompt', onPrompt);
    window.addEventListener('appinstalled', onInstalled);
    return () => {
      cancelAnimationFrame(raf);
      window.removeEventListener('beforeinstallprompt', onPrompt);
      window.removeEventListener('appinstalled', onInstalled);
    };
  }, []);

  if (!mounted || installed) return null;
  const isIos = typeof navigator !== 'undefined'
    && /iphone|ipad|ipod/i.test(navigator.userAgent)
    && !/crios|fxios/i.test(navigator.userAgent);
  if (!promptEvent && !isIos) return null;

  async function install() {
    if (promptEvent) {
      promptEvent.prompt();
      const choice = await promptEvent.userChoice.catch(() => null);
      if (choice?.outcome === 'accepted') setInstalled(true);
      setPromptEvent(null);
    } else {
      setShowIos(!showIos);
    }
  }

  return (
    <span className={'pwa-install-wrap ' + className}>
      <button type="button" className="pwa-install-btn" onClick={install}>
        <svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
          <path d="M12 3v12m0 0 4-4m-4 4-4-4" /><path d="M4 17v2a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2v-2" />
        </svg>
        Install app
      </button>
      {showIos && (
        <span className="pwa-ios-tip" role="note">
          On iPhone: tap <b>Share</b> in Safari, then <b>Add to Home Screen</b>.
        </span>
      )}
    </span>
  );
}
