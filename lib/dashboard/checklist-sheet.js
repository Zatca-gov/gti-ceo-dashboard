// Blank checklist sheet model — layout similar to the IES checklist
// PDF (Sameer, 2027-01-01: "UI too much change make all similar and
// compare all"): white A4, GTI shield/name left, "CHECKLIST FOR
// <TYPE>" right with the reference standard under it, PARTICULARS
// two-column label + line fields, the type's own results / visual
// examination sections, DEFECTS FOUND / REMARKS, CONCLUSION, then
// inspector signature + date. Content per type comes from the IES
// blank-checklist extraction (ies-form-data.js); GTI logo/name only,
// IES logo is never used.
import {
  checklistFor, formDataFor, conclusionFor, displayNameFor,
} from './certificate-types.js';

export const OPERATOR_CHECKLIST = [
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

const OPERATOR_PARTICULARS = [
  'Candidate Name', 'Iqama / Passport No.', 'Client', 'Location / Site',
  'Equipment / Task', 'Date of Assessment', 'Assessor', 'Next Assessment',
];

// Results tables whose columns were captured from the IES sheet but
// are not a named section in the extraction (particulars only).
const SPECIAL_RESULTS = {
  'bolt-tightening-inspection': {
    title: 'RESULTS OF INSPECTION',
    columns: ['Bracket / Joint Ref.', 'Bolt Reference', 'Required Torque (Nm)', 'Measured Torque (Nm)', 'Final Result', 'Comments'],
    rows: 10,
  },
  'hydrostatic-leak-test': {
    title: 'RESULTS OF TEST',
    columns: ['Line / Item No.', 'Test Pressure', 'Pressure at Start', 'Pressure at End', 'Hold Time', 'Result', 'Remarks'],
    rows: 8,
  },
  'ndt-test-report-other-method': {
    title: 'EXAMINATION RESULTS',
    columns: ['Item / Weld ID', 'Location', 'Size / Length', 'Indication', 'Result'],
    rows: 10,
  },
  'torque-wrench': {
    title: 'DETAILS OF EXAMINATION OF TORQUE WRENCH',
    columns: ['Set Torque', 'Permissible Min', 'Permissible Max', 'Test Result', 'Result'],
    rows: 8,
  },
  'total-station': {
    title: 'TASK 2.1 - ELECTRONIC DISTANCE MEASUREMENT (EDM) TESTING',
    columns: ['Trial', 'Standard Output (m)', 'UUC Output (m)', 'Tolerance', 'Deviation', 'Result'],
    rows: 6,
  },
  pwas: {
    title: 'CALIBRATION RESULTS',
    columns: ['Test Point', 'Standard Applied', 'Measured Reading', 'Error', 'Status'],
    rows: 10,
  },
};

const CALIBRATION_COLUMNS = ['Test Point', 'Standard Applied', 'Measured Reading', 'Error', 'Status'];
const LOAD_TEST_COLUMNS = ['Working Radius', 'Boom Length', 'Test Load', 'SWL', 'Result'];

function isPointsSection(title) {
  return /INSPECTION POINTS|DETAILS OF VISUAL|VISUAL AND FUNCTIONAL CHECKS|^CHECKLIST FOR/.test(title);
}

// One section of the sheet: kind 'points' (S/U/N/A table) or 'table'
// (blank result rows) or 'lines' (label + line fields).
function sectionModel(title, type, points) {
  if (isPointsSection(title)) {
    return { title, kind: 'points', points };
  }
  if (/^CALIBRATION RESULTS/.test(title)) {
    return { title, kind: 'table', columns: CALIBRATION_COLUMNS, rows: 8 };
  }
  if (/^LOAD TEST/.test(title)) {
    return { title, kind: 'table', columns: LOAD_TEST_COLUMNS, rows: 5 };
  }
  if (title === 'RESULTS') {
    return { title, kind: 'table', columns: ['Test / Parameter', 'Reference / Expected', 'Measured / Observed', 'Result', 'Remarks'], rows: 8 };
  }
  if (title === 'COMPONENTS INSPECTED') {
    return { title, kind: 'table', columns: ['Component / Item', 'Serial / ID', 'Location', 'Result', 'Remarks'], rows: 8 };
  }
  if (title === 'ITEMS EXAMINED') {
    return { title, kind: 'table', columns: ['Description / Type', 'Serial / ID', 'Capacity / Length', 'Condition / Defects', 'Result'], rows: 8 };
  }
  if (title === 'EQUIPMENT') {
    return { title, kind: 'lines', fields: ['Equipment / Instrument', 'Make / Model', 'Serial No.', 'Calibration Due'] };
  }
  if (title === 'TECHNIQUE') {
    return { title, kind: 'lines', fields: ['Technique / Method', 'Procedure / Standard', 'Acceptance Criteria', 'Coverage'] };
  }
  if (title === 'CONSUMABLES') {
    return { title, kind: 'lines', fields: ['Consumable', 'Brand / Type', 'Batch No.', 'Expiry Date'] };
  }
  return { title, kind: 'table', columns: ['Item', 'Result', 'Remarks'], rows: 6 };
}

export function sheetModelFor(type) {
  const operator = type.kind !== 'equipment';
  const fdata = (!operator && formDataFor(type)) || {};
  const iesPoints = fdata.points || [];
  const points = operator ? OPERATOR_CHECKLIST : checklistFor(type);
  const particulars = operator
    ? OPERATOR_PARTICULARS
    : (fdata.particulars && fdata.particulars.length
      ? fdata.particulars
      : ['Client', 'Location / Site', 'Make', 'Model', 'Serial Number', 'Capacity / WLL', 'Date of Inspection', 'Next Inspection']);
  const specs = operator ? [] : (fdata.specs || []);

  let sections = [];
  if (operator) {
    sections = [{ title: 'DETAILS OF ASSESSMENT', kind: 'points', points }];
  } else if (fdata.sections && fdata.sections.length) {
    const body = fdata.sections.filter(
      (s) => !['PARTICULARS', 'SPECIFICATIONS', 'DEFECTS FOUND / REMARKS', 'CONCLUSION'].includes(s),
    );
    sections = body.map((title) => sectionModel(title, type, points));
    // Types whose IES sheet is a results table captured only in the
    // particulars extraction (Bolt Tightening etc.).
    if (SPECIAL_RESULTS[type.id] && !sections.some((s) => s.kind === 'table')) {
      sections.push({ ...SPECIAL_RESULTS[type.id], kind: 'table' });
    }
    // IES points must never drop: if the sheet has points but no
    // points section was captured (Total Station functional checks),
    // show them before the results table.
    if (iesPoints.length && !sections.some((s) => s.kind === 'points')) {
      sections.unshift({ title: 'DETAILS OF VISUAL AND FUNCTIONAL EXAMINATION', kind: 'points', points });
    }
    // No body section at all: fall back to the points table so the
    // sheet is never empty.
    if (!sections.length) {
      sections = [{ title: 'DETAILS OF VISUAL EXAMINATION', kind: 'points', points }];
    }
  } else {
    // GTI-only equipment (Ring Clutch, Stack Emission Report).
    sections = [{ title: 'DETAILS OF VISUAL EXAMINATION', kind: 'points', points }];
  }

  return {
    title: 'CHECKLIST FOR ' + displayNameFor(type).toUpperCase(),
    standard: fdata.standard || type.standard || '',
    particulars,
    specs,
    sections,
    // IES points are shown in full; calibration/NDT types without an
    // IES points table show their results sections instead.
    pointsShown: sections.some((s) => s.kind === 'points') ? points.length : 0,
    iesPoints: iesPoints.length,
    conclusion: operator
      ? 'The candidate was assessed in theory and practice for the equipment / task stated above, and the result is recorded in this checklist.'
      : conclusionFor(type),
  };
}
