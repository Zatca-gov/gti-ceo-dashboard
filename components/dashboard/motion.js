'use client';
import { useEffect, useRef, useState } from 'react';

/* One feel for the whole dashboard (2027-01-02).
   Springs, not fixed timings, for anything a finger can touch:
   small things settle ~300ms, big things ~500ms, little/no bounce.
   Every movement is interruptible: a new tap starts from where the
   thing is now (WAAPI cancel + current computed transform), never
   waits for the old movement. Transform/opacity only.
   Reduced motion: short fades replace slides/tilts/bounces/scaling. */
export const MOTION = {
  springSmall: 'cubic-bezier(.22,1.2,.36,1)', // ~300ms settle, tiny overshoot
  springBig: 'cubic-bezier(.22,1.05,.36,1)', // ~500ms settle, no bounce
  easeOut: 'cubic-bezier(.22,1,.36,1)',
  small: 300,
  big: 500,
  fade: 160,
};

export function prefersReducedMotion() {
  return typeof window !== 'undefined'
    && window.matchMedia('(prefers-reduced-motion: reduce)').matches;
}

const running = new WeakMap();
/** Interruptible spring: cancels the element's current animation and
    starts the new one from its current computed transform/opacity. */
export function springTo(el, keyframes, { duration = MOTION.small, easing = MOTION.springSmall } = {}) {
  if (!el || typeof el.animate !== 'function') return null;
  const prev = running.get(el);
  let from = null;
  if (prev) {
    const cs = getComputedStyle(el);
    from = { transform: cs.transform === 'none' ? 'none' : cs.transform, opacity: cs.opacity };
    prev.cancel();
  }
  const frames = from ? [from, ...keyframes.slice(1)] : keyframes;
  const anim = el.animate(frames, {
    duration: prefersReducedMotion() ? MOTION.fade : duration,
    easing: prefersReducedMotion() ? 'ease-out' : easing,
    fill: 'none',
  });
  running.set(el, anim);
  anim.onfinish = anim.oncancel = () => { if (running.get(el) === anim) running.delete(el); };
  return anim;
}

/** Number roll: only changed digits roll, tabular width so neighbours
    never move. Screen reader hears the new value once (aria-live on
    the wrapper, rolling digits aria-hidden). */
export function NumberRoll({ value, className }) {
  const text = String(value ?? '');
  const prevRef = useRef(text);
  const [rollKey, setRollKey] = useState(0);
  useEffect(() => {
    if (prevRef.current !== text) { prevRef.current = text; setRollKey((k) => k + 1); }
  }, [text]);
  return (
    <span className={'num-roll' + (className ? ' ' + className : '')} aria-live="polite" aria-atomic="true" aria-label={text}>
      <span aria-hidden="true" className="num-roll-inner" key={rollKey}>
        {text.split('').map((ch, i) => (
          <span key={i} className="num-roll-digit" style={{ animationDelay: (i * 24) + 'ms' }}>{ch}</span>
        ))}
      </span>
    </span>
  );
}

/** Tab pill glide: one pill slides behind the chosen tab on a spring.
    Rapid taps retarget the same pill (CSS transition on transform is
    interruptible by nature) — it never jumps. */
export function TabPill({ items, value, onChange, label }) {
  const wrapRef = useRef(null);
  const [pill, setPill] = useState(null);
  useEffect(() => {
    const wrap = wrapRef.current;
    if (!wrap) return undefined;
    const measure = () => {
      const btn = wrap.querySelector('[data-tab="' + CSS.escape(String(value)) + '"]');
      if (btn) setPill({ x: btn.offsetLeft, w: btn.offsetWidth });
    };
    measure();
    const ro = typeof ResizeObserver !== 'undefined' ? new ResizeObserver(measure) : null;
    if (ro) ro.observe(wrap);
    window.addEventListener('resize', measure);
    return () => { if (ro) ro.disconnect(); window.removeEventListener('resize', measure); };
  }, [value, items]);
  return (
    <div className="tab-pill-wrap" role="tablist" aria-label={label} ref={wrapRef}>
      {pill && <span className="tab-pill" aria-hidden="true"
        style={{ transform: 'translateX(' + pill.x + 'px)', width: pill.w }} />}
      {items.map((it) => (
        <button key={it.value} type="button" role="tab" data-tab={it.value}
          aria-selected={value === it.value}
          className={'tab-pill-btn' + (value === it.value ? ' on' : '')}
          onClick={() => onChange(it.value)}>{it.label}</button>
      ))}
    </div>
  );
}

/** Button -> progress -> check. The button itself is the loader, takes
    no second tap while working, check only after the server said yes
    (state 'done' is set by the caller after its await resolves).
    Failure returns it to a button and the caller shows the message. */
export function ProgressButton({ state, children, className, ...rest }) {
  const busy = state === 'busy';
  const done = state === 'done';
  return (
    <button {...rest} className={'progress-btn' + (busy ? ' is-busy' : '') + (done ? ' is-done' : '') + (className ? ' ' + className : '')}
      disabled={busy || done || rest.disabled} aria-busy={busy || undefined}>
      <span className="progress-btn-label">
        {busy ? <><span className="btn-spinner" aria-hidden="true" />Working…</>
          : done ? <><svg className="btn-check" viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" strokeWidth="3" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="M4 12.5 9.5 18 20 6.5" /></svg>Done</>
          : children}
      </span>
    </button>
  );
}

/** Hold-to-confirm sheet (stack recede): screen behind scales to .92,
    rounds and dims; drag down follows the finger and settles open or
    closed by velocity; Esc / back / backdrop closes. Hold 1s to
    confirm — a quick tap never confirms. Keyboard / screen-reader
    users get a normal confirm button instead. */
export function HoldConfirmSheet({ open, title, body, confirmLabel, onConfirm, onClose }) {
  const [hold, setHold] = useState(0); // 0..1
  const [dragY, setDragY] = useState(0);
  const [dragging, setDragging] = useState(false);
  const holdRef = useRef(null);
  const dragRef = useRef(null);
  const sheetRef = useRef(null);

  useEffect(() => {
    if (!open) return undefined;
    document.body.classList.add('sheet-open');
    const onKey = (e) => { if (e.key === 'Escape') onClose(); };
    window.addEventListener('keydown', onKey);
    // Back button closes the sheet instead of leaving the page.
    window.history.pushState({ gtiSheet: true }, '');
    const onPop = () => onClose();
    window.addEventListener('popstate', onPop);
    const t = setTimeout(() => { if (sheetRef.current) sheetRef.current.focus(); }, 60);
    return () => {
      document.body.classList.remove('sheet-open');
      window.removeEventListener('keydown', onKey);
      window.removeEventListener('popstate', onPop);
      clearTimeout(t);
    };
  }, [open, onClose]);

  if (!open) return null;

  function startHold(e) {
    if (e.pointerType === 'mouse' && e.button !== 0) return;
    const t0 = performance.now();
    const tick = (t) => {
      const p = Math.min(1, (t - t0) / 1000);
      setHold(p);
      if (p >= 1) { holdRef.current = null; setHold(0); onConfirm(); return; }
      holdRef.current = requestAnimationFrame(tick);
    };
    holdRef.current = requestAnimationFrame(tick);
  }
  function endHold() {
    if (holdRef.current) cancelAnimationFrame(holdRef.current);
    holdRef.current = null;
    setHold(0); // letting go early empties it, nothing happens
  }
  function onDragStart(e) {
    setDragging(true);
    dragRef.current = { y: e.clientY, t: performance.now(), lastY: e.clientY, lastT: performance.now(), v: 0 };
  }
  function onDragMove(e) {
    const d = dragRef.current;
    if (!d) return;
    const now = performance.now();
    d.v = (e.clientY - d.lastY) / Math.max(1, now - d.lastT);
    d.lastY = e.clientY; d.lastT = now;
    setDragY(Math.max(0, e.clientY - d.y));
  }
  function onDragEnd() {
    const d = dragRef.current;
    dragRef.current = null; setDragging(false);
    // Settle by speed first, then distance.
    if (d && (d.v > 0.45 || dragY > 120)) { setDragY(0); onClose(); }
    else setDragY(0);
  }

  return (
    <div className="sheet-backdrop" role="presentation" onClick={onClose}>
      <div className="sheet" role="alertdialog" aria-modal="true" aria-label={title}
        ref={sheetRef} tabIndex={-1}
        style={{ transform: 'translateY(' + dragY + 'px)', transition: dragging ? 'none' : undefined }}
        onClick={(e) => e.stopPropagation()}>
        <div className="sheet-grab" aria-hidden="true"
          onPointerDown={onDragStart} onPointerMove={onDragMove}
          onPointerUp={onDragEnd} onPointerCancel={onDragEnd} />
        <h2>{title}</h2>
        <p>{body}</p>
        <button type="button" className="btn danger hold-btn"
          onPointerDown={startHold} onPointerUp={endHold} onPointerLeave={endHold} onPointerCancel={endHold}
          onContextMenu={(e) => e.preventDefault()}>
          <span className="hold-fill" style={{ transform: 'scaleX(' + hold + ')' }} aria-hidden="true" />
          <span className="hold-label">Hold to {confirmLabel.toLowerCase()}</span>
        </button>
        <div className="sheet-row">
          <button type="button" className="btn ghost" onClick={onClose}>Cancel</button>
          {/* Normal confirm step for keyboard / screen-reader users. */}
          <button type="button" className="btn ghost sheet-kb-confirm" onClick={onConfirm}>
            {confirmLabel} (keyboard)
          </button>
        </div>
      </div>
    </div>
  );
}

/** Skeleton shapes in the exact size/place of the real cards.
    Caller shows it only after 200ms of loading (see useDelayed). */
export function SkeletonCards({ count = 5, className }) {
  return (
    <div className={'ceo-cards five skeleton-row' + (className ? ' ' + className : '')} aria-hidden="true">
      {Array.from({ length: count }).map((_, i) => (
        <div className="ceo-card skeleton-card" key={i} style={{ animationDelay: (i * 50) + 'ms' }}>
          <span className="sk-line sk-w60" /><span className="sk-line sk-big" /><span className="sk-line sk-w80" />
        </div>
      ))}
    </div>
  );
}

/** True only once `active` has been true for `ms` — data arriving
    faster than that never flashes a skeleton. */
export function useDelayed(active, ms = 200) {
  const [show, setShow] = useState(false);
  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect -- delayed-skeleton gate
    if (!active) { setShow(false); return undefined; }
    const t = setTimeout(() => setShow(true), ms);
    return () => clearTimeout(t);
  }, [active, ms]);
  return show;
}

/** Shared-element navigation: View Transitions where supported,
    plain navigation everywhere else. Saves scroll so Back returns
    to the same place. */
export function sharedNavigate(router, href, nameEl) {
  try { sessionStorage.setItem('gti-scroll:' + window.location.pathname, String(window.scrollY)); } catch { /* ignore */ }
  if (nameEl) nameEl.style.viewTransitionName = 'gti-shared-record';
  if (typeof document !== 'undefined' && document.startViewTransition && !prefersReducedMotion()) {
    document.startViewTransition(() => { router.push(href); });
  } else {
    router.push(href);
  }
}
export function restoreScroll() {
  try {
    const y = sessionStorage.getItem('gti-scroll:' + window.location.pathname);
    if (y) { sessionStorage.removeItem('gti-scroll:' + window.location.pathname); window.scrollTo(0, Number(y) || 0); }
  } catch { /* ignore */ }
}
