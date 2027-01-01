'use client';
import { Suspense, useEffect, useMemo, useState } from 'react';
import Link from 'next/link';
import { useSearchParams } from 'next/navigation';
import {
  CERTIFICATE_TYPES, IES_CHECKLIST_GROUPS, OPERATOR_CATEGORIES,
  checklistFor, typeById, formDataFor, displayNameFor,
  checklistCategoryFor, checklistOrderedTypes,
} from '../../../lib/dashboard/certificate-types';

// Blank site checklists with GTI's own design (changed from the IES
// look at Sameer's ask, 2027-01-01):
// search, category sections with counts, type cards with view / share /
// download-print, and "Download all" printing every checklist (one per
// page) so it can be saved as one PDF. Points come from the same
// checklistFor() resolution the certificate uses, so each type shows
// its own points. Operator/welder types have no equipment template, so
// they get a candidate-assessment checklist.
const OPERATOR_CHECKLIST = [
  'Candidate identity document checked (Iqama / passport)',
  'Candidate medical / fitness declaration received',
  'Theory assessment completed',
  'Theory assessment result recorded',
  'Practical assessment completed on the equipment / task',
  'Pre-start inspection demonstrated by candidate',
  'Safe operation, controls and warning devices demonstrated',
  'Load / task handling and shutdown demonstrated safely',
  'Emergency procedure knowledge checked',
  'Assessor comments recorded',
];

function pointsFor(type) {
  return type.kind === 'operator' ? OPERATOR_CHECKLIST : checklistFor(type);
}

function ChecklistSheet({ type }) {
  const points = pointsFor(type);
  const operator = type.kind === 'operator';
  const fdata = (!operator && formDataFor(type)) || {};
  const particularLabels = (fdata.particulars || [])
    .filter((f) => !/^(client|location \/ site|date of inspection|next inspection)$/i.test(f.trim()))
    .slice(0, 6);
  const fields = [
    ['Client / Company', 'Site / Location'],
    ['Date', 'Inspector / Assessor'],
    [operator ? 'Candidate name' : 'Equipment / Serial No.', operator ? 'Iqama / Passport No.' : 'ID / Plate / Sticker No.'],
    ...particularLabels.reduce((rows, label, i) => {
      if (i % 2 === 0) rows.push([label]); else rows[rows.length - 1].push(label);
      return rows;
    }, []),
  ];
  return (
    <section className="chk-sheet">
      <div className="chk-head">
        <span className="chk-logo"><img src="/card-logos/gti-shield.png" alt="GTI shield" /></span>
        <div className="chk-brand">
          <b>GULF TECHNICAL INSPECTION</b>
          <span>Inspection · Testing · Certification</span>
        </div>
        <div className="chk-head-right">
          <strong>Site Inspection Checklist</strong>
          <em>{checklistCategoryFor(type)}{type.gtiOnly ? ' · GTI' : ''}</em>
        </div>
      </div>
      <div className="chk-titlebar">
        <h2 className="chk-title">{displayNameFor(type)}</h2>
        <span className="chk-count">{points.length} points</span>
      </div>
      <p className="chk-sub">Print one before going to site · Tick S / U / N/A for every point{fdata.standard ? ' · Reference: ' + fdata.standard : ''}</p>
      <div className="chk-fields">
        {fields.flat().map((label) => (
          <label key={label} className="chk-field"><span>{label}</span><i /></label>
        ))}
      </div>
      <table className="chk-table chk-points">
        <thead>
          <tr>
            <th className="chk-no">#</th>
            <th>Inspection point</th>
            <th className="chk-tick">S</th>
            <th className="chk-tick">U</th>
            <th className="chk-tick">N/A</th>
            <th className="chk-remarks">Remarks</th>
          </tr>
        </thead>
        <tbody>
          {points.map((point, i) => (
            <tr key={point}>
              <td className="chk-no"><span>{i + 1}</span></td>
              <td>{point}</td>
              <td className="chk-tick"><i /></td>
              <td className="chk-tick"><i /></td>
              <td className="chk-tick"><i /></td>
              <td className="chk-remarks" />
            </tr>
          ))}
        </tbody>
      </table>
      <p className="chk-legend">
        <span className="chk-key s">S</span> Satisfactory
        <span className="chk-key u">U</span> Unsatisfactory
        <span className="chk-key na">N/A</span> Not applicable
      </p>
      <div className="chk-result">
        <span className="chk-result-lbl">Overall result</span>
        <span className="chk-pill">☐ Fit / Pass</span>
        <span className="chk-pill">☐ Unfit / Fail</span>
        <span className="chk-pill">☐ Re-inspection required</span>
      </div>
      <label className="chk-field chk-defects"><span>Defects / comments</span><i /></label>
      <div className="chk-signs">
        <div><div className="chk-sign-rule" /><span>Inspector / Assessor signature</span></div>
        <div><div className="chk-sign-rule" /><span>Client representative signature</span></div>
        <div><div className="chk-sign-rule" /><span>Date</span></div>
      </div>
      <p className="chk-foot">Gulf Technical Inspection · +966 50 962 4697 · info@gulftechnicalinspection.com · Dammam | Riyadh | Jeddah | Jubail, Kingdom of Saudi Arabia</p>
    </section>
  );
}

function ChecklistsInner() {
  const params = useSearchParams();
  const [query, setQuery] = useState('');
  const [copied, setCopied] = useState('');
  const viewType = typeById(params.get('type') || '');
  const printAll = params.get('all') === '1';
  const autoPrint = params.get('print') === '1';

  useEffect(() => {
    if (!autoPrint) return;
    const t = setTimeout(() => window.print(), 600);
    return () => clearTimeout(t);
  }, [autoPrint]);

  // Groups, order and display names match the IES checklists page
  // content (Access Equipment 6, Calibration 73, ... = 256), GTI
  // design unchanged. GTI-only types sit in their group marked GTI;
  // operator/welder (52, no IES checklist) follow in own categories.
  // Search matches IES name, old GTI name and group.
  const groups = useMemo(() => {
    const q = query.trim().toLowerCase();
    const ordered = checklistOrderedTypes(CERTIFICATE_TYPES);
    const matches = (t, category) => !q ||
      displayNameFor(t).toLowerCase().includes(q) ||
      t.name.toLowerCase().includes(q) ||
      category.toLowerCase().includes(q);
    const equipment = IES_CHECKLIST_GROUPS.map((category) => {
      const all = ordered.filter((t) => t.kind === 'equipment' && checklistCategoryFor(t) === category);
      return {
        category,
        iesCount: all.filter((t) => !t.gtiOnly).length,
        gtiCount: all.filter((t) => t.gtiOnly).length,
        types: all.filter((t) => matches(t, category)),
      };
    });
    const operator = OPERATOR_CATEGORIES.map((category) => {
      const all = ordered.filter((t) => t.kind !== 'equipment' && t.category === category);
      return {
        category: 'Operator / Welder — ' + category,
        iesCount: 0,
        gtiCount: all.length,
        types: all.filter((t) => matches(t, category)),
      };
    });
    return [...equipment, ...operator].filter((g) => g.types.length > 0);
  }, [query]);

  const share = async (type) => {
    const url = window.location.origin + '/dashboard/checklists?type=' + type.id;
    try {
      await navigator.clipboard.writeText(url);
      setCopied(type.id);
      setTimeout(() => setCopied(''), 2000);
    } catch {
      window.prompt('Copy checklist link:', url);
    }
  };

  if (printAll) {
    return (
      <div className="chk-wrap">
        <div className="chk-toolbar no-print">
          <div>
            <h1>All checklists</h1>
            <p className="lead">{CERTIFICATE_TYPES.length} blank checklists (256 IES equipment + 2 GTI equipment + 52 operator/welder), one per page. Print or save as one PDF.</p>
          </div>
          <div className="chk-actions">
            <button type="button" className="btn" onClick={() => window.print()}>Print / Save as PDF</button>
            <Link className="btn ghost" href="/dashboard/checklists">Back to Checklists</Link>
          </div>
        </div>
        <div className="chk-all">
          {checklistOrderedTypes(CERTIFICATE_TYPES).map((type) => <ChecklistSheet key={type.id} type={type} />)}
        </div>
      </div>
    );
  }

  if (viewType) {
    return (
      <div className="chk-wrap">
        <div className="chk-toolbar no-print">
          <div>
            <h1>{displayNameFor(viewType)} checklist</h1>
            <p className="lead">{checklistCategoryFor(viewType)}{viewType.gtiOnly ? ' · GTI' : ''} · {pointsFor(viewType).length} points · blank site checklist</p>
          </div>
          <div className="chk-actions">
            <button type="button" className="btn" onClick={() => window.print()}>Download / Print</button>
            <button type="button" className="btn ghost" onClick={() => share(viewType)}>
              {copied === viewType.id ? 'Link copied' : 'Share'}
            </button>
            <Link className="btn ghost" href="/dashboard/checklists">Back to Checklists</Link>
          </div>
        </div>
        <ChecklistSheet type={viewType} />
      </div>
    );
  }

  return (
    <div className="chk-wrap">
      <div className="chk-toolbar">
        <div>
          <h1>Checklists</h1>
          <p className="lead">
            Blank site checklists for all {CERTIFICATE_TYPES.length} certificate types (256 IES equipment + 2 GTI + 52 operator/welder) — print one before going to site.
          </p>
        </div>
        <Link className="btn" href="/dashboard/checklists?all=1&print=1">Download all (one PDF)</Link>
      </div>
      <div className="chk-search">
        <input
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          placeholder="Search — e.g. elevator, forklift, PAT, micrometer"
          aria-label="Search checklists"
        />
      </div>
      {groups.length === 0 && <p className="lead">No checklist matches “{query}”.</p>}
      {groups.map((group) => (
        <section key={group.category} className="chk-group">
          <h2>{group.category.toUpperCase()} ({group.iesCount > 0 ? group.iesCount + (group.gtiCount ? ' + ' + group.gtiCount + ' GTI' : '') : group.types.length})</h2>
          <div className="chk-grid">
            {group.types.map((type) => (
              <div key={type.id} className="chk-card">
                <span className="chk-card-name">{displayNameFor(type)}{type.gtiOnly ? <span className="chk-gti-tag"> GTI</span> : null}</span>
                <span className="chk-card-actions">
                  <Link href={'/dashboard/checklists?type=' + type.id} title={'View ' + displayNameFor(type) + ' checklist'} aria-label={'View ' + displayNameFor(type) + ' checklist'}>
                    <svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" strokeWidth="1.8" aria-hidden="true"><path d="M2 12s3.5-7 10-7 10 7 10 7-3.5 7-10 7-10-7-10-7z" /><circle cx="12" cy="12" r="3" /></svg>
                  </Link>
                  <button type="button" onClick={() => share(type)} title={'Share ' + displayNameFor(type) + ' checklist'} aria-label={'Share ' + displayNameFor(type) + ' checklist'}>
                    {copied === type.id ? (
                      <svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" strokeWidth="2" aria-hidden="true"><path d="M4 12l5 5L20 6" /></svg>
                    ) : (
                      <svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" strokeWidth="1.8" aria-hidden="true"><circle cx="6" cy="12" r="2.5" /><circle cx="18" cy="6" r="2.5" /><circle cx="18" cy="18" r="2.5" /><path d="m8.2 10.8 7.6-3.6M8.2 13.2l7.6 3.6" /></svg>
                    )}
                  </button>
                  <Link href={'/dashboard/checklists?type=' + type.id + '&print=1'} title={'Download / print ' + displayNameFor(type) + ' checklist'} aria-label={'Download ' + displayNameFor(type) + ' checklist'}>
                    <svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" strokeWidth="1.8" aria-hidden="true"><path d="M12 3v12m0 0 4.5-4.5M12 15 7.5 10.5M4 19h16" /></svg>
                  </Link>
                </span>
              </div>
            ))}
          </div>
        </section>
      ))}
    </div>
  );
}

export default function Checklists() {
  return (
    <Suspense fallback={<p className="lead">Loading…</p>}>
      <ChecklistsInner />
    </Suspense>
  );
}
