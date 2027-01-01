// Pure load-test calculator + standards-reference helpers for the CEO
// Tools page. No React, no fetch, no localStorage — unit-tested by
// scripts/check-tools-dashboard.mjs.
//
// IMPORTANT: the SWL-at-radius figures are a simple load-moment
// ESTIMATE (allowable = rated capacity × reference radius ÷ radius,
// never above the rated capacity). They are not a manufacturer's load
// chart. The inspector must verify every figure against the crane's
// own load chart before any test.

export function round2(n) {
  return Math.round((Number(n) || 0) * 100) / 100;
}

function positive(value) {
  const n = Number(value);
  return Number.isFinite(n) && n > 0 ? n : null;
}

// Allowable load (SWL estimate, tonnes) at `radius` for a crane rated
// `ratedCapacity` tonnes at `referenceRadius` metres. Capped at the
// rated capacity — a shorter radius never raises the rating.
export function allowableAtRadius(ratedCapacity, referenceRadius, radius) {
  const cap = positive(ratedCapacity);
  const ref = positive(referenceRadius);
  const r = positive(radius);
  if (!cap || !ref || !r) return null;
  return round2(Math.min(cap, (cap * ref) / r));
}

// Full calculation. Inputs (tonnes / metres / percent):
//   ratedCapacity   rated capacity at the reference radius
//   referenceRadius radius the rated capacity applies at
//   radius          test radius (where the test load will hang)
//   boomLength      boom length in use (radius cannot exceed it)
//   testLoadPercent test load as a % of the SWL at the test radius
// Returns { ok, errors, swlAtRadius, testLoad, loadMoment,
//           testMoment, utilisationPercent, warnings }.
export function calculateLoadTest(input = {}) {
  const ratedCapacity = positive(input.ratedCapacity);
  const referenceRadius = positive(input.referenceRadius);
  const radius = positive(input.radius);
  const boomLength = positive(input.boomLength);
  const pct = Number(input.testLoadPercent);
  const errors = [];
  if (!ratedCapacity) errors.push('Rated capacity must be more than 0 tonnes');
  if (!referenceRadius) errors.push('Reference radius must be more than 0 m');
  if (!radius) errors.push('Test radius must be more than 0 m');
  if (input.boomLength !== '' && input.boomLength != null && !boomLength) {
    errors.push('Boom length must be more than 0 m');
  }
  if (!Number.isFinite(pct) || pct <= 0 || pct > 200) {
    errors.push('Test load % must be between 1 and 200');
  }
  if (errors.length) return { ok: false, errors, warnings: [] };

  const swlAtRadius = allowableAtRadius(ratedCapacity, referenceRadius, radius);
  const testLoad = round2((swlAtRadius * pct) / 100);
  const warnings = [];
  if (boomLength && radius > boomLength) {
    warnings.push('Test radius ' + radius + ' m is longer than the boom length '
      + boomLength + ' m — this radius cannot be reached with this boom.');
  }
  if (pct > 100) {
    warnings.push('Test load is ' + pct + '% of the SWL at this radius — above 100% '
      + 'is an overload test and must follow the manufacturer / standard procedure.');
  }
  return {
    ok: true,
    errors: [],
    ratedCapacity,
    referenceRadius,
    radius,
    boomLength: boomLength || null,
    testLoadPercent: pct,
    swlAtRadius,
    testLoad,
    // Load moment at the SWL and at the actual test load (tonne-metres).
    loadMoment: round2(swlAtRadius * radius),
    testMoment: round2(testLoad * radius),
    utilisationPercent: round2((testLoad / swlAtRadius) * 100),
    warnings,
  };
}

// SWL-at-radius table rows: [{ radius, allowableLoad, loadMoment }].
// Default radii step out from half the reference radius to three times
// it, never beyond the boom length (the boom length itself is always
// included as the last reachable radius when given).
export function swlTable({ ratedCapacity, referenceRadius, boomLength, radii } = {}) {
  const cap = positive(ratedCapacity);
  const ref = positive(referenceRadius);
  if (!cap || !ref) return [];
  const boom = positive(boomLength);
  let list = Array.isArray(radii) && radii.length
    ? radii.map(Number).filter((r) => Number.isFinite(r) && r > 0)
    : [0.5, 0.75, 1, 1.25, 1.5, 2, 2.5, 3].map((f) => round2(ref * f));
  if (boom) {
    list = list.filter((r) => r <= boom);
    if (!list.some((r) => Math.abs(r - boom) < 0.005)) list.push(boom);
  }
  list = [...new Set(list.map(round2))].sort((a, b) => a - b);
  return list.map((radius) => {
    const allowableLoad = allowableAtRadius(cap, ref, radius);
    return { radius, allowableLoad, loadMoment: round2(allowableLoad * radius) };
  });
}

// --- Standards reference -------------------------------------------------

// Rows for the standards table from the certificate-type catalogue:
// one row per type with its reference standard ('' when none recorded).
export function standardsRows(types) {
  return (types || []).map((t) => ({
    id: t.id || '',
    type: t.iesName || t.name || '',
    category: t.checklistCategory || t.category || '',
    kind: t.kind || '',
    standard: String(t.standard || '').trim(),
    validity: t.validity || '',
  })).filter((r) => r.type);
}

// Search + category filter. Every search word must match the type,
// category or standard text.
export function searchStandards(rows, { query = '', category = 'all', kind = 'all' } = {}) {
  const words = String(query || '').trim().toLowerCase().split(/\s+/).filter(Boolean);
  return (rows || []).filter((r) => {
    if (category && category !== 'all' && r.category !== category) return false;
    if (kind && kind !== 'all' && r.kind !== kind) return false;
    if (!words.length) return true;
    const hay = [r.type, r.category, r.kind, r.standard].join(' ').toLowerCase();
    return words.every((w) => hay.includes(w));
  });
}

// --- Saved calculations + CSV -------------------------------------------

export function filterSavedCalculations(list, query = '') {
  const words = String(query || '').trim().toLowerCase().split(/\s+/).filter(Boolean);
  const rows = Array.isArray(list) ? list : [];
  if (!words.length) return rows;
  return rows.filter((c) => {
    const hay = [c.label, c.ratedCapacity, c.referenceRadius, c.radius,
      c.boomLength, c.testLoadPercent, c.testLoad, c.swlAtRadius, c.savedAt]
      .map((v) => String(v ?? '').toLowerCase()).join(' ');
    return words.every((w) => hay.includes(w));
  });
}

// RFC-4180-style CSV from row objects + [{ key, label }] columns.
export function toCsv(rows, columns) {
  const esc = (v) => {
    const s = String(v ?? '');
    return /[",\n\r]/.test(s) ? '"' + s.replace(/"/g, '""') + '"' : s;
  };
  const head = columns.map((c) => esc(c.label)).join(',');
  const body = (rows || []).map((r) => columns.map((c) => esc(r[c.key])).join(','));
  return [head, ...body].join('\r\n') + '\r\n';
}
