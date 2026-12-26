// CEO — Generate Certificate. Layout/style copied from Sameer's IES
// screenshot; every type below is a real GTI trade already in the entry
// form (plus Forklift / Manlift-and-Scissor trades already on saved
// records). Counts are real saved-record counts. IES itself untouched.
'use client';
import { useEffect, useMemo, useState } from 'react';
import Link from 'next/link';
import { loadRecords, isWelder } from '../../../../lib/dashboard/store';

const CATEGORIES = [
  { name: 'Earth-moving & plant', types: [
    'Bulldozer Operator', 'Excavator Operator', 'Backhoe Loader Operator',
    'Wheel Loader Operator', 'Skid Loader Operator', 'Grader Operator',
    'Asphalt Paver Operator', 'Pneumatic Tyre Roller Operator',
    'Roller Compactor Operator', 'Drilling Rig Machine Operator',
    'Cutting Machine Operator', 'Thread Machine Operator', 'Mixer Operator',
  ] },
  { name: 'Cranes & lifting', types: [
    'Mobile Crane Operator', 'Ship Crane and Mobile Crane Operator',
    'Boom Truck Operator', 'Rigger Level III', 'Rigging Training', 'Lifting Training',
  ] },
  { name: 'Access & height', types: [
    'Manlift and Scissor lift Operator', 'Manlift Operator', 'MEWP Operator',
    'Scaffolding Erector and Dismantler', 'Scaffolding Supervisor', 'Work at Height',
  ] },
  { name: 'Trucks & driving', types: [
    'Forklift Operator', 'Dump Truck Operator', 'Truck Operator',
    'Trailer Driver', 'Water Tanker Operator', 'Defensive Driving',
  ] },
  { name: 'Welding', types: ['Welder', 'Welding', 'Welding Qualifications'] },
  { name: 'Safety & permits', types: [
    'Confined Space Attendant', 'Confined Space Blaster', 'Confined Space Fire Watcher',
    'Confined Space Gas Tester', 'Confined Space Rescue and SCBA', 'Fire Watcher',
    'First Aider', 'Flagman', 'Health & Safety Courses', 'QHSE Training',
    'Work Permit Coordinator', 'Work Permit Receiver', 'Train the Trainer',
  ] },
  { name: 'Spraying', types: ['GRC Spray Applicator', 'Liquid Spraying Operator'] },
  { name: 'Training & certification', types: [
    'Operator Training & Certification', 'Personal Certifications', 'NDT Training',
  ] },
];
const ALL_TYPES = CATEGORIES.flatMap((c) => c.types.map((t) => ({ type: t, category: c.name })));

function hrefFor(type) {
  if (type === 'Welder' || type === 'Welding Qualifications') return '/dashboard/welder/new';
  return '/dashboard/new?trade=' + encodeURIComponent(type);
}
function TypeCard({ type, category, count }) {
  return (
    <Link href={hrefFor(type)} className="gen-card">
      <span className="gen-card-icon" aria-hidden="true">
        <svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round"><path d="M7 3h7l4 4v14H7zM14 3v4h4M10 12h5M10 16h5" /></svg>
      </span>
      <b>{type}</b>
      <span>{category}{count > 0 ? ' · ' + count + ' saved' : ''}</span>
    </Link>
  );
}

export default function GenerateCertificate() {
  const [records, setRecords] = useState(null);
  const [q, setQ] = useState('');
  const [cat, setCat] = useState('All types');

  useEffect(() => {
    loadRecords({ lite: true }).then((r) => setRecords(r || [])).catch(() => setRecords([]));
  }, []);

  const counts = useMemo(() => {
    const m = {};
    (records || []).forEach((r) => {
      const t = isWelder(r) ? 'Welder' : (r.trade || '').trim();
      if (t) m[t] = (m[t] || 0) + 1;
    });
    return m;
  }, [records]);

  const recent = useMemo(() => {
    const seen = [];
    (records || []).forEach((r) => {
      const t = isWelder(r) ? 'Welder' : (r.trade || '').trim();
      if (t && !seen.includes(t)) seen.push(t);
    });
    return seen.slice(0, 6).map((t) => ({
      type: t,
      category: (ALL_TYPES.find((x) => x.type === t) || {}).category || 'Saved records',
    }));
  }, [records]);

  const mostUsed = useMemo(
    () => Object.entries(counts).sort((a, b) => b[1] - a[1]).slice(0, 8)
      .map(([t]) => ({ type: t, category: (ALL_TYPES.find((x) => x.type === t) || {}).category || 'Saved records' })),
    [counts]
  );

  const query = q.trim().toLowerCase();
  const shown = ALL_TYPES.filter((x) =>
    (cat === 'All types' || x.category === cat) &&
    (!query || x.type.toLowerCase().includes(query) || x.category.toLowerCase().includes(query)));
  const catCount = (c) => c.types.reduce((n, t) => n + (counts[t] || 0), 0);
  const filtering = Boolean(query) || cat !== 'All types';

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
      <div className="gen-actions">
        <Link href="/dashboard/import" className="btn gen-multi">▦ Generate multiple at once</Link>
      </div>
      <p className="ceo-note gen-helper">Search for the trade, or pick a category below. Only GTI trades with certificate generation available are listed.</p>

      <div className="gen-search">
        <svg viewBox="0 0 24 24" width="17" height="17" fill="none" stroke="currentColor" strokeWidth="2" aria-hidden="true"><circle cx="11" cy="11" r="7" /><path d="m20 20-3.5-3.5" /></svg>
        <input value={q} onChange={(e) => setQ(e.target.value)}
          placeholder="Search certificate types — try “forklift”, “crane”, “welder”..."
          aria-label="Search certificate types" />
        <kbd>/</kbd>
      </div>

      <div className="gen-pills" role="tablist" aria-label="Categories">
        {['All types', ...CATEGORIES.map((c) => c.name)].map((name) => (
          <button key={name} type="button" role="tab" aria-selected={cat === name}
            className={'gen-pill' + (cat === name ? ' active' : '')} onClick={() => setCat(name)}>{name}</button>
        ))}
      </div>

      <div className="gen-layout">
        <aside className="gen-cats">
          <button type="button" className={'gen-cat' + (cat === 'All types' ? ' active' : '')} onClick={() => setCat('All types')}>
            <span>All types</span><span>{ALL_TYPES.length}</span>
          </button>
          {CATEGORIES.map((c) => (
            <button key={c.name} type="button" className={'gen-cat' + (cat === c.name ? ' active' : '')} onClick={() => setCat(c.name)}>
              <span>{c.name}</span><span>{catCount(c)}</span>
            </button>
          ))}
          <p className="gen-cat-note">Numbers beside categories are saved records. “All types” shows how many types can be generated.</p>
        </aside>

        <div className="gen-main">
          {records === null && <p className="ceo-note">Loading certificate types…</p>}

          {!filtering && recent.length > 0 && (
            <section className="gen-panel">
              <div className="gen-panel-head"><span>↻ RECENT</span></div>
              <h2>Recently used</h2>
              <div className="gen-grid">
                {recent.map((x) => <TypeCard key={x.type} {...x} count={counts[x.type] || 0} />)}
              </div>
            </section>
          )}

          {!filtering && mostUsed.length > 0 && (
            <section className="gen-panel">
              <div className="gen-panel-head"><span>★ MOST USED</span></div>
              <h2>Most used</h2>
              <div className="gen-grid">
                {mostUsed.map((x) => <TypeCard key={x.type} {...x} count={counts[x.type] || 0} />)}
              </div>
            </section>
          )}

          {filtering && (
            <section className="gen-panel">
              <div className="gen-panel-head"><span>{cat === 'All types' ? 'ALL TYPES' : cat.toUpperCase()}</span></div>
              <h2>{shown.length} type{shown.length === 1 ? '' : 's'}</h2>
              {shown.length === 0 && <p className="ceo-note">No certificate type matches “{q}”.</p>}
              <div className="gen-grid">
                {shown.map((x) => <TypeCard key={x.type} {...x} count={counts[x.type] || 0} />)}
              </div>
            </section>
          )}
        </div>
      </div>
    </div>
  );
}
