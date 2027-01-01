// CEO — Generate Certificate picker: 258 equipment + 52 operator/welder
// types from lib/dashboard/certificate-types.js. IES untouched.
'use client';
import { useEffect, useMemo, useState } from 'react';
import Link from 'next/link';
import { loadRecords, isWelder } from '../../../../lib/dashboard/store';
import { CERTIFICATE_TYPES, IES_CHECKLIST_GROUPS, OPERATOR_CATEGORIES, checklistCategoryFor, checklistOrderedTypes } from '../../../../lib/dashboard/certificate-types';
import { loadExtendedSettings } from '../../../../lib/dashboard/settings-extended';
import { effectiveService } from '../../../../lib/dashboard/settings-extended-schema';

// Equipment groups/order/names match IES checklist content; operator
// categories follow. GTI design unchanged.
const CATEGORIES = [...IES_CHECKLIST_GROUPS, ...OPERATOR_CATEGORIES];
const categoryOf = (t) => (t.kind === 'equipment' ? checklistCategoryFor(t) : t.category);
function hrefFor(type) {
  if (type.kind === 'equipment') return '/dashboard/new?type=' + encodeURIComponent(type.id);
  if (type.kind === 'welder') return '/dashboard/welder/new';
  return '/dashboard/new?trade=' + encodeURIComponent(type.name);
}
function TypeCard({ type, count }) {
  return (
    <Link href={hrefFor(type)} className="gen-card">
      <span className="gen-card-icon" aria-hidden="true">
        <svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round"><path d="M7 3h7l4 4v14H7zM14 3v4h4M10 12h5M10 16h5" /></svg>
      </span>
      <b>{type.displayName || type.name}</b>
      <span>{type.description}</span>
      <span>{categoryOf(type)}{type.gtiOnly ? ' · GTI' : ''} · {type.validity}{type.effPrice != null ? ' · ' + type.effPrice + ' SAR' : ''}{type.arabic ? ' · ' + type.arabic : ''}{count > 0 ? ' · ' + count + ' saved' : ''}</span>
    </Link>
  );
}
function typeIdOf(r) {
  if (r.certificateTypeId) return r.certificateTypeId;
  if (isWelder(r)) return 'welder';
  const t = CERTIFICATE_TYPES.find((x) => x.name === (r.trade || '').trim());
  return t ? t.id : '';
}

export default function GenerateCertificate() {
  const [records, setRecords] = useState(null);
  // Services settings (rename / price / hide). Null until loaded and on
  // any failure: the picker then shows the plain catalogue, never breaks.
  const [services, setServices] = useState(null);
  useEffect(() => { loadExtendedSettings().then((x) => setServices(x.services || {})).catch(() => setServices(null)); }, []);
  const visibleTypes = useMemo(() => checklistOrderedTypes(CERTIFICATE_TYPES)
    .map((t) => { const e = effectiveService(t, services); return { ...t, displayName: e.name, effPrice: e.price, arabic: e.arabic, hidden: e.hidden }; })
    .filter((t) => !t.hidden), [services]);
  const visibleById = useMemo(() => new Map(visibleTypes.map((t) => [t.id, t])), [visibleTypes]);
  const [q, setQ] = useState('');
  const [cat, setCat] = useState('All types');
  useEffect(() => { loadRecords({ lite: true }).then((r) => setRecords(r || [])).catch(() => setRecords([])); }, []);
  const counts = useMemo(() => {
    const m = {};
    (records || []).forEach((r) => { const id = typeIdOf(r); if (id) m[id] = (m[id] || 0) + 1; });
    return m;
  }, [records]);
  const recent = useMemo(() => {
    const seen = [];
    (records || []).forEach((r) => { const id = typeIdOf(r); if (id && !seen.includes(id)) seen.push(id); });
    return seen.map((id) => visibleById.get(id)).filter(Boolean).slice(0, 6);
  }, [records, visibleById]);
  const mostUsed = useMemo(() => Object.entries(counts).sort((a, b) => b[1] - a[1])
    .map(([id]) => visibleById.get(id)).filter(Boolean).slice(0, 8), [counts, visibleById]);
  const query = q.trim().toLowerCase();
  const filtering = Boolean(query) || cat !== 'All types';
  const shown = useMemo(() => visibleTypes.filter((t) =>
    (cat === 'All types' || categoryOf(t) === cat) &&
    (!query || t.displayName.toLowerCase().includes(query) || t.name.toLowerCase().includes(query) ||
      (t.iesName || '').toLowerCase().includes(query) ||
      (t.arabic || '').toLowerCase().includes(query) || categoryOf(t).toLowerCase().includes(query) ||
      t.category.toLowerCase().includes(query) || t.description.toLowerCase().includes(query))
  ), [cat, query, visibleTypes]);
  const grouped = CATEGORIES.map((c) => ({ category: c, types: shown.filter((t) => categoryOf(t) === c) })).filter((g) => g.types.length);
  const catTypeCount = (c) => visibleTypes.filter((t) => categoryOf(t) === c).length;
  const shownCategories = CATEGORIES.filter((c) => catTypeCount(c) > 0 || cat === c);

  return (
    <div className="ceo-page gen-page">
      <nav className="gen-breadcrumb" aria-label="Breadcrumb">
        <Link href="/dashboard/ceo">Dashboard</Link> <span aria-hidden="true">›</span> <span>Generate certificate</span>
      </nav>
      <div className="gen-chips">
        <Link href="/dashboard/ceo/settings" className="gen-chip">⚙ Settings</Link>
        <Link href="/dashboard/ceo/tools#letterhead" className="gen-chip">▤ Letterhead printing</Link>
        <Link href="/dashboard/ceo/tools#repair-specifications" className="gen-chip">✎ Repair specifications</Link>
      </div>
      <h1 className="gen-title">What are you certifying?</h1>
      <div className="gen-actions"><Link href="/dashboard/import" className="btn gen-multi">▦ Generate multiple at once</Link></div>
      <p className="ceo-note gen-helper">Search for the equipment or trade, or pick a category below. Only categories with certificate generation available are listed.</p>
      <div className="gen-search">
        <svg viewBox="0 0 24 24" width="17" height="17" fill="none" stroke="currentColor" strokeWidth="2" aria-hidden="true"><circle cx="11" cy="11" r="7" /><path d="m20 20-3.5-3.5" /></svg>
        <input value={q} onChange={(e) => setQ(e.target.value)} placeholder="Search certificate types — try “excavator”, “sling”, “gauge”..." aria-label="Search certificate types" />
        <kbd>/</kbd>
      </div>
      <div className="gen-pills" role="tablist" aria-label="Categories">
        {['All types', ...shownCategories].map((name) => (
          <button key={name} type="button" role="tab" aria-selected={cat === name}
            className={'gen-pill' + (cat === name ? ' active' : '')} onClick={() => setCat(name)}>{name}</button>
        ))}
      </div>
      <div className="gen-layout">
        <aside className="gen-cats">
          <button type="button" className={'gen-cat' + (cat === 'All types' ? ' active' : '')} onClick={() => setCat('All types')}>
            <span>All types</span><span>{visibleTypes.length}</span>
          </button>
          {shownCategories.map((c) => (
            <button key={c} type="button" className={'gen-cat' + (cat === c ? ' active' : '')} onClick={() => setCat(c)}>
              <span>{c}</span><span>{catTypeCount(c)}</span>
            </button>
          ))}
          <p className="gen-cat-note">Numbers beside categories are certificate types available. Saved-record counts show on each card.</p>
        </aside>
        <div className="gen-main">
          {records === null && <p className="ceo-note">Loading certificate types…</p>}
          {!filtering && recent.length > 0 && (
            <section className="gen-panel"><div className="gen-panel-head"><span>↻ RECENTLY USED</span></div><h2>Recently used</h2>
              <div className="gen-grid">{recent.map((t) => <TypeCard key={t.id} type={t} count={counts[t.id] || 0} />)}</div></section>
          )}
          {!filtering && mostUsed.length > 0 && (
            <section className="gen-panel"><div className="gen-panel-head"><span>★ MOST USED</span></div><h2>Most used</h2>
              <div className="gen-grid">{mostUsed.map((t) => <TypeCard key={t.id} type={t} count={counts[t.id] || 0} />)}</div></section>
          )}
          {filtering && shown.length === 0 && (
            <section className="gen-panel"><p className="ceo-note">No certificate type matches “{q}”.</p></section>
          )}
          {filtering && grouped.map((g) => (
            <section className="gen-panel" key={g.category}>
              <div className="gen-panel-head"><span>{g.category.toUpperCase()} · {g.types.length}</span></div>
              <h2>{g.category}</h2>
              <div className="gen-grid">{g.types.map((t) => <TypeCard key={t.id} type={t} count={counts[t.id] || 0} />)}</div>
            </section>
          ))}
          {!filtering && (
            <section className="gen-panel">
              <div className="gen-panel-head"><span>ALL TYPES · {visibleTypes.length}</span></div>
              <h2>Pick a category or search</h2>
              <p className="ceo-note">{visibleTypes.filter((t) => t.kind === 'equipment').length} equipment types and {visibleTypes.filter((t) => t.kind !== 'equipment').length} operator / welder types. Choose a category on the left, or search above — for example “excavator”, “chain sling”, “fire extinguisher”, “pressure gauge”.</p>
            </section>
          )}
        </div>
      </div>
    </div>
  );
}
