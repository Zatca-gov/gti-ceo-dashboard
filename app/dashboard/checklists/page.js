'use client';
import { Suspense, useEffect, useMemo, useState } from 'react';
import Link from 'next/link';
import { useSearchParams } from 'next/navigation';
import {
  CERTIFICATE_TYPES, IES_CHECKLIST_GROUPS, OPERATOR_CATEGORIES,
  typeById, displayNameFor,
  checklistCategoryFor, checklistOrderedTypes,
} from '../../../lib/dashboard/certificate-types';
import { sheetModelFor } from '../../../lib/dashboard/checklist-sheet';

// Blank site checklists: search, category sections with counts, type
// cards with view / share / download-print, and "Download all"
// printing every checklist so it can be saved as one PDF. The sheet
// layout is similar to the IES checklist PDF (white A4, particulars,
// results/examination sections, defects, conclusion) with GTI's own
// logo/name — see lib/dashboard/checklist-sheet.js.
function LineFields({ fields }) {
  return (
    <div className="chk-lines">
      {fields.map((label) => (
        <div key={label} className="chk-line"><span>{label}</span><i /></div>
      ))}
    </div>
  );
}

// Balanced fixed table layout: Comments/Remarks get the widest
// column, No./Result/Status stay narrow, the rest share equally.
// Widths always sum to 100% so no table can push past the sheet.
function columnWidths(columns) {
  const weight = (c) => {
    const name = c.toUpperCase();
    if (name === 'NO.' || name === 'NO') return 0.45;
    if (name.includes('COMMENT') || name.includes('REMARK')) return 1.8;
    if (name.includes('RESULT') || name.includes('STATUS')) return 0.85;
    return 1;
  };
  const weights = columns.map(weight);
  const total = weights.reduce((a, b) => a + b, 0);
  return weights.map((w) => ((w / total) * 100).toFixed(2) + '%');
}

function SheetSection({ section }) {
  return (
    <div className="chk-sec">
      <h3 className="chk-sec-title">{section.title}</h3>
      {section.kind === 'lines' && <LineFields fields={section.fields} />}
      {section.kind === 'points' && (
        <table className="chk-table">
          <colgroup>
            <col style={{ width: '5%' }} /><col style={{ width: '45%' }} />
            <col style={{ width: '6%' }} /><col style={{ width: '6%' }} />
            <col style={{ width: '6%' }} /><col style={{ width: '32%' }} />
          </colgroup>
          <thead>
            <tr><th className="chk-no">No.</th><th>Inspection Point</th><th className="chk-tick">S</th><th className="chk-tick">U</th><th className="chk-tick">N/A</th><th className="chk-remarks">Remarks</th></tr>
          </thead>
          <tbody>
            {section.points.map((point, i) => (
              <tr key={i}>
                <td className="chk-no">{i + 1}</td>
                <td>{point}</td>
                <td className="chk-tick" /><td className="chk-tick" /><td className="chk-tick" />
                <td className="chk-remarks" />
              </tr>
            ))}
          </tbody>
        </table>
      )}
      {section.kind === 'table' && (
        <table className="chk-table">
          <colgroup>
            {columnWidths(section.columns).map((w, i) => <col key={i} style={{ width: w }} />)}
          </colgroup>
          <thead>
            <tr>{section.columns.map((c) => <th key={c}>{c}</th>)}</tr>
          </thead>
          <tbody>
            {Array.from({ length: section.rows }, (_, r) => (
              <tr key={r}>{section.columns.map((c, ci) => (
                <td key={c}>{(section.rowData && section.rowData[r] && section.rowData[r][ci]) || ''}</td>
              ))}</tr>
            ))}
          </tbody>
        </table>
      )}
    </div>
  );
}

// White A4 sheet, layout similar to the IES checklist PDF: GTI
// shield/name left, CHECKLIST FOR <TYPE> right, standard under the
// title, PARTICULARS label + line fields, results / examination
// sections, DEFECTS FOUND / REMARKS, CONCLUSION, signature + date.
function ChecklistSheet({ type }) {
  const m = sheetModelFor(type);
  return (
    <section className="chk-sheet">
      <div className="chk-head">
        <div className="chk-brand">
          <img src="/card-logos/gti-shield.png" alt="GTI shield" />
          <div>
            <b>GULF TECHNICAL<br />INSPECTION</b>
            <span>Inspection · Testing · Certification</span>
          </div>
        </div>
        <div className="chk-head-right">
          <h2 className="chk-title">{m.title}</h2>
          {m.standard ? <p className="chk-standard">{m.standard}</p> : null}
        </div>
      </div>
      <div className="chk-sec">
        <h3 className="chk-sec-title">PARTICULARS</h3>
        <LineFields fields={m.particulars} />
      </div>
      {m.specs.length > 0 && (
        <div className="chk-sec">
          <h3 className="chk-sec-title">SPECIFICATIONS</h3>
          <LineFields fields={m.specs} />
        </div>
      )}
      {m.sections.map((section) => <SheetSection key={section.title} section={section} />)}
      <div className="chk-sec">
        <h3 className="chk-sec-title">DEFECTS FOUND / REMARKS</h3>
        <div className="chk-box" />
      </div>
      <div className="chk-sec">
        <h3 className="chk-sec-title">CONCLUSION</h3>
        <div className="chk-conclusion">{m.conclusion}</div>
      </div>
      <div className="chk-signs">
        <div className="chk-sign-block">
          <div><span>Inspector Name</span><i /></div>
          <div><span>Inspector Signature</span><i /></div>
          <div><span>Date</span><i /></div>
        </div>
        <div className="chk-sign-block">
          <div><span>Client Representative Name</span><i /></div>
          <div><span>Client Representative Signature</span><i /></div>
          <div><span>Date</span><i /></div>
        </div>
      </div>
      <p className="chk-foot">Site checklist from the GTI portal · printed {new Date().toLocaleDateString('en-GB', { day: 'numeric', month: 'short', year: 'numeric' })} · Gulf Technical Inspection · +966 50 962 4697 · info@gulftechnicalinspection.com</p>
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
            <p className="lead">{checklistCategoryFor(viewType)}{viewType.gtiOnly ? ' · GTI' : ''} · {sheetModelFor(viewType).pointsShown || sheetModelFor(viewType).sections.length} {sheetModelFor(viewType).pointsShown ? 'points' : 'result sections'} · blank site checklist</p>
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
