'use client';
import Link from 'next/link';
import { ProgressButton } from './motion';

/**
 * Shared certificate-form chrome (Sameer's reference screenshots):
 * back button, teal header bar with Live preview pill, tab/pill row,
 * teal-outlined section panels, checklist rows, validity pills and the
 * Check entries + big teal submit row. Used by every dashboard form so
 * they all look the same.
 */
export function FormHeader({ title, backHref, right }) {
  return (
    <div className="cf-head-wrap">
      <Link className="cf-back" href={backHref || '/dashboard/ceo/generate'}>← Back</Link>
      <div className="cf-head">
        <span className="cf-head-title">{title}</span>
        <span className="cf-live">● Live preview</span>
        <span className="cf-head-right">{right || 'GTI · Inspectors'}</span>
      </div>
    </div>
  );
}

export function FormTabs({ items }) {
  return (
    <nav className="cf-tabs" aria-label="Form sections">
      {items.map((t) => (
        <a key={t.label} href={t.href} className={'cf-tab' + (t.active ? ' active' : '')}>{t.label}</a>
      ))}
    </nav>
  );
}

export function FormSection({ id, title, note, children }) {
  return (
    <section className="cf-section" id={id}>
      <h2 className="cf-section-title">{title}</h2>
      {note && <p className="cf-note">{note}</p>}
      <div className="cf-grid">{children}</div>
    </section>
  );
}

export function Checklist({ items, value, onChange }) {
  const v = value || {};
  return (
    <div className="cf-checklist">
      {items.map((item, i) => (
        <div className="cf-check-row" key={item}>
          <span>{i + 1}. {item}</span>
          <select
            aria-label={item}
            value={v[item] || 'Satisfactory'}
            onChange={(e) => onChange({ ...v, [item]: e.target.value })}
          >
            <option>Satisfactory</option>
            <option>Not satisfactory</option>
            <option>Not applicable</option>
          </select>
        </div>
      ))}
    </div>
  );
}

export function ValidityPills({ months }) {
  const opts = [12, 6, 3, 1];
  return (
    <div className="cf-validity" aria-label={'Validity ' + months + ' months (automatic)'}>
      {opts.map((m) => (
        <span key={m} className={'cf-validity-pill' + (m === months ? ' on' : '')}>
          {m} month{m === 1 ? '' : 's'}
        </span>
      ))}
    </div>
  );
}

export function FormFooter({ errors, checked, onCheck, submitLabel, saving, saved, cancelHref, summary }) {
  return (
    <div className="cf-footer">
      {errors && errors.length > 0 && (
        <div className="cf-errors" role="alert">
          <b>Check these entries:</b>
          <ul>{errors.map((e) => <li key={e}>{e}</li>)}</ul>
        </div>
      )}
      {checked && (!errors || errors.length === 0) && (
        <p className="cf-ok">✓ Entries checked — everything required is filled in.</p>
      )}
      <div className="cf-footer-row">
        {summary && <span className="cf-footer-summary">{summary}</span>}
        <button type="button" className="btn ghost cf-check-btn" onClick={onCheck}>◎ Check entries</button>
        {cancelHref && <Link className="btn ghost" href={cancelHref}>Cancel</Link>}
        <ProgressButton className="btn cf-submit" type="submit"
          state={saved ? 'done' : saving ? 'busy' : 'idle'}>{submitLabel}</ProgressButton>
      </div>
    </div>
  );
}

/** Required-field check shared by the entry forms. */
export function missingFields(form, required) {
  return required
    .filter(([key]) => !String(form[key] == null ? '' : form[key]).trim())
    .map(([, label]) => label + ' is required');
}
