// Pure search helpers for the GTI dashboard — topbar dropdown, search
// page, sidebar page filter, certificates/registers filtering and the
// tools data-quality checks. No fetch, no window: everything here is
// plain data in, ranked results out, so scripts/check-search.mjs can
// test it in Node.
//
// Matching rule: every word typed must match somewhere in the item
// (AND across words), case-insensitively, as a substring. Ranking:
// exact field > field starts with the word > a word in the field starts
// with it > substring anywhere, weighted by how important the field is
// (name/certificate number beat city/examiner). A full-phrase hit in a
// strong field gets a bonus.

export function normalizeText(value) {
  return String(value == null ? '' : value).toLowerCase().replace(/\s+/g, ' ').trim();
}

export function queryTokens(query) {
  const q = normalizeText(query);
  return q ? q.split(' ') : [];
}

// Score one token against one field value. 0 = no match.
function tokenFieldScore(token, value) {
  const v = normalizeText(value);
  if (!v || !token) return 0;
  if (v === token) return 100;
  if (v.startsWith(token)) return 70;
  if (v.split(/[\s\-_/]+/).some((w) => w.startsWith(token))) return 50;
  if (v.includes(token)) return 25;
  return 0;
}

// fields: [{ value, weight }] — weight defaults to 1.
// Returns 0 when any token matches nothing (AND semantics).
export function scoreFields(fields, query) {
  const tokens = queryTokens(query);
  if (!tokens.length) return 0;
  const weighted = (fields || []).map((f) => ({
    value: f && f.value,
    weight: (f && f.weight) || 1,
  }));
  let total = 0;
  for (const token of tokens) {
    let best = 0;
    for (const f of weighted) {
      best = Math.max(best, tokenFieldScore(token, f.value) * f.weight);
    }
    if (best === 0) return 0;
    total += best;
  }
  // Phrase bonus: the whole query appearing in a strong field.
  const phrase = normalizeText(query);
  if (tokens.length > 1) {
    for (const f of weighted) {
      if (normalizeText(f.value).includes(phrase)) total += 40 * f.weight;
    }
  }
  return total;
}

export function matchesQuery(fields, query) {
  if (!queryTokens(query).length) return true;
  return scoreFields(fields, query) > 0;
}

// --- Dashboard pages (topbar + search page "Pages" group) ---------------
export const DASHBOARD_PAGES = [
  { label: 'Dashboard', href: '/dashboard/ceo', section: 'CEO', keywords: 'home overview ceo summary' },
  { label: 'Generate certificate', href: '/dashboard/ceo/generate', section: 'Certificates', keywords: 'new create card operator welder equipment' },
  { label: 'Orders & Jobs', href: '/dashboard/ceo/orders', section: 'Orders & Jobs', keywords: 'jobs inspections work' },
  { label: 'Certificates', href: '/dashboard/ceo/certificates', section: 'Certificates', keywords: 'cards issued equipment operator welder' },
  { label: 'Checklists', href: '/dashboard/checklists', section: 'Certificates', keywords: 'inspection checklist points' },
  { label: 'Sticker stock', href: '/dashboard/ceo/stickers', section: 'Certificates', keywords: 'stickers available used void next up' },
  { label: 'Expired inspections', href: '/dashboard/expired', section: 'Certificates', keywords: 'expired expiry renewal' },
  { label: 'Import Cards data', href: '/dashboard/import', section: 'Certificates', keywords: 'import upload excel csv' },
  { label: 'Clients', href: '/dashboard/ceo/clients', section: 'Clients', keywords: 'companies customers inspectors' },
  { label: 'Companies', href: '/dashboard/companies', section: 'Clients', keywords: 'company list manage' },
  { label: 'Inspectors', href: '/dashboard/inspectors', section: 'Clients', keywords: 'examiner inspector list manage' },
  { label: 'Quotes', href: '/dashboard/ceo/quotes', section: 'Quotes', keywords: 'quotation estimate price offer' },
  { label: 'Invoices', href: '/dashboard/ceo/invoices', section: 'Invoices', keywords: 'bill billing overdue paid' },
  { label: 'Payments', href: '/dashboard/ceo/payments', section: 'Payments', keywords: 'paid received money sar' },
  { label: 'Team & accounts', href: '/dashboard/ceo/team', section: 'Team', keywords: 'employees logins accounts staff' },
  { label: 'Registers', href: '/dashboard/ceo/registers', section: 'Registers', keywords: 'register list city records csv' },
  { label: 'Reports', href: '/dashboard/ceo/reports', section: 'Reports', keywords: 'summary csv download by city trade employee' },
  { label: 'Tools', href: '/dashboard/ceo/tools', section: 'Tools', keywords: 'data quality checks letterhead fix duplicates missing' },
  { label: 'Letterhead', href: '/dashboard/ceo/tools#letterhead', section: 'Tools', keywords: 'letterhead print download pdf docx' },
  { label: 'Settings', href: '/dashboard/ceo/settings', section: 'Settings', keywords: 'setup signed in employees' },
  { label: 'Search records', href: '/dashboard/search', section: 'Search', keywords: 'find record name certificate' },
  { label: 'Cards', href: '/dashboard/cards', section: 'Certificates', keywords: 'issue cards list' },
  { label: 'Certificate review', href: '/dashboard/certificates', section: 'Certificates', keywords: 'uploaded certificate files review' },
  { label: 'Welder cards', href: '/dashboard/welder-cards', section: 'Certificates', keywords: 'welder cards list' },
  { label: 'Inspections', href: '/dashboard/inspections', section: 'Orders & Jobs', keywords: 'inspection jobs list' },
  { label: 'Todo List', href: '/dashboard/todos', section: 'Team', keywords: 'tasks todo messages' },
  { label: 'Verify a certificate', href: '/verification', section: 'Certificates', keywords: 'verification public qr check' },
];

export function searchPages(query, pages = DASHBOARD_PAGES, limit = 6) {
  if (!queryTokens(query).length) return [];
  return (pages || [])
    .map((page) => ({
      page,
      score: scoreFields([
        { value: page.label, weight: 3 },
        { value: page.section, weight: 1.5 },
        { value: page.keywords, weight: 1 },
      ], query),
    }))
    .filter((r) => r.score > 0)
    .sort((a, b) => b.score - a.score || a.page.label.localeCompare(b.page.label))
    .slice(0, limit);
}

// --- Records -------------------------------------------------------------
// Mirrors lib/dashboard/store.js isEquipment/isWelder without importing
// it (store talks to the API; this file stays pure).
export function recordTypeOf(rec) {
  if (!rec) return 'operator';
  if (rec.recordType === 'equipment') return 'equipment';
  if (rec.recordType === 'welder' || /^welder\b/i.test(String(rec.trade || '').trim())) return 'welder';
  return 'operator';
}

export const RECORD_TYPE_LABELS = { equipment: 'Equipment', operator: 'Operator', welder: 'Welder' };

export function recordStatusOf(rec, now = new Date()) {
  if (!rec || !rec.expiryDate) return 'No expiry';
  return new Date(rec.expiryDate) < now ? 'Expired' : 'Valid';
}

export function recordSearchFields(rec) {
  if (!rec) return [];
  return [
    { value: rec.name, weight: 3 },
    { value: rec.certNo, weight: 3 },
    { value: rec.referenceId, weight: 2.5 },
    { value: rec.stickerNo, weight: 2.5 },
    { value: rec.iqama, weight: 2.5 },
    { value: rec.equipmentSerial, weight: 2.5 },
    { value: rec.equipmentPlateId, weight: 2 },
    { value: rec.company, weight: 2 },
    { value: rec.owner, weight: 2 },
    { value: rec.trade, weight: 1.5 },
    { value: rec.certificateCategory, weight: 1.5 },
    { value: rec.equipmentManufacturer, weight: 1.5 },
    { value: rec.equipmentModel, weight: 1.5 },
    { value: rec.city, weight: 1 },
    { value: rec.equipmentLocation, weight: 1 },
    { value: rec.examiner, weight: 1 },
    { value: rec.employeeNo, weight: 1 },
    { value: RECORD_TYPE_LABELS[recordTypeOf(rec)], weight: 1 },
  ];
}

export function searchRecords(records, query, limit = 20) {
  if (!queryTokens(query).length) return [];
  return (records || [])
    .map((record) => ({ record, score: scoreFields(recordSearchFields(record), query) }))
    .filter((r) => r.score > 0)
    .sort((a, b) =>
      b.score - a.score ||
      String(b.record.createdAt || '').localeCompare(String(a.record.createdAt || '')) ||
      String(a.record.name || '').localeCompare(String(b.record.name || '')))
    .slice(0, limit);
}

// Count of matches before the cap, for "showing X of Y".
export function countRecordMatches(records, query) {
  if (!queryTokens(query).length) return (records || []).length;
  return (records || []).filter((r) => scoreFields(recordSearchFields(r), query) > 0).length;
}

// Certificates / registers table filtering. type: all|equipment|operator|
// welder, status: all|valid|expired, city: '' or a city name (exact,
// case/space-insensitive so "RedSea" matches "Red Sea").
export function filterRecords(records, { q = '', type = 'all', status = 'all', city = '' } = {}, now = new Date()) {
  const normCity = (c) => normalizeText(c).replace(/\s+/g, '');
  return (records || []).filter((rec) => {
    if (type && type !== 'all' && recordTypeOf(rec) !== type) return false;
    if (status === 'valid' && recordStatusOf(rec, now) !== 'Valid') return false;
    if (status === 'expired' && recordStatusOf(rec, now) !== 'Expired') return false;
    if (city && normCity(rec.city) !== normCity(city)) return false;
    if (q && scoreFields(recordSearchFields(rec), q) === 0) return false;
    return true;
  });
}

// --- Billing (quotes / invoices / payments / orders) ---------------------
export function billingSearchFields(item) {
  if (!item) return [];
  return [
    { value: item.client, weight: 3 },
    { value: item.title, weight: 2.5 },
    { value: item.status, weight: 1.5 },
    { value: item.note, weight: 1 },
    { value: item.date, weight: 0.5 },
    { value: item.dueDate, weight: 0.5 },
  ];
}

// Clicking a billing result opens that kind's page pre-filtered by ?q=
// (the billing pages read ?q= and ?status= — see sidebar links).
export function billingHref(kind, item) {
  const q = (item && (item.client || item.title)) || '';
  return '/dashboard/ceo/' + kind + (q ? '?q=' + encodeURIComponent(q) : '');
}

export function searchBilling(items, query, limit = 10) {
  if (!queryTokens(query).length) return [];
  return (items || [])
    .map((item) => ({ item, score: scoreFields(billingSearchFields(item), query) }))
    .filter((r) => r.score > 0)
    .sort((a, b) =>
      b.score - a.score ||
      String(b.item.date || b.item.createdAt || '').localeCompare(String(a.item.date || a.item.createdAt || '')))
    .slice(0, limit);
}

// --- Clients (companies on records + client names on billing) ------------
export function deriveClients(records, billingLists = []) {
  const byName = new Map();
  const add = (raw, key) => {
    const name = String(raw || '').trim();
    if (!name) return;
    const k = normalizeText(name);
    if (!byName.has(k)) byName.set(k, { name, records: 0, billing: 0 });
    byName.get(k)[key] += 1;
  };
  (records || []).forEach((r) => add(r.company, 'records'));
  (billingLists || []).forEach((list) => (list || []).forEach((item) => add(item.client, 'billing')));
  return [...byName.values()].sort((a, b) => (b.records + b.billing) - (a.records + a.billing) || a.name.localeCompare(b.name));
}

export function searchClients(clients, query, limit = 8) {
  if (!queryTokens(query).length) return [];
  return (clients || [])
    .map((client) => ({ client, score: scoreFields([{ value: client.name, weight: 3 }], query) }))
    .filter((r) => r.score > 0)
    .sort((a, b) => b.score - a.score || (b.client.records + b.client.billing) - (a.client.records + a.client.billing))
    .slice(0, limit);
}

// --- Data-quality checks (Tools page; also the sidebar Tools count) ------
// Note: loadRecords() fills a missing stickerNo with STK-<cert digits>
// (or STK-000000 when there is no cert number), so a truly blank sticker
// rarely reaches the browser. STK-000000 is therefore treated as missing;
// an auto-filled STK-<digits> cannot be told apart from a typed one.
export function isMissingSticker(rec) {
  const s = String((rec && rec.stickerNo) || '').trim();
  return !s || /^STK-0+$/i.test(s);
}

function duplicatesBy(records, valueOf) {
  const counts = new Map();
  (records || []).forEach((r) => {
    const v = normalizeText(valueOf(r));
    if (v) counts.set(v, (counts.get(v) || 0) + 1);
  });
  return (records || []).filter((r) => {
    const v = normalizeText(valueOf(r));
    return v && counts.get(v) > 1;
  });
}

export function dataQuality(records) {
  const list = records || [];
  const blank = (v) => !String(v || '').trim();
  const groups = {
    missingSticker: list.filter(isMissingSticker),
    duplicateStickers: duplicatesBy(list.filter((r) => !isMissingSticker(r)), (r) => r.stickerNo),
    duplicateCertNos: duplicatesBy(list, (r) => r.certNo),
    missingExpiry: list.filter((r) => blank(r.expiryDate)),
    missingCertNo: list.filter((r) => blank(r.certNo)),
    missingCompany: list.filter((r) => blank(r.company)),
    missingCity: list.filter((r) => blank(r.city)),
  };
  const flagged = new Set();
  Object.values(groups).forEach((rows) => rows.forEach((r) => flagged.add(r.id || r)));
  return { ...groups, flaggedCount: flagged.size };
}

// --- CSV -----------------------------------------------------------------
export function csvCell(value) {
  const s = String(value == null ? '' : value);
  return /[",\n]/.test(s) ? '"' + s.replace(/"/g, '""') + '"' : s;
}

export function recordsToCsv(records, now = new Date()) {
  const header = ['Name', 'Type', 'Trade', 'Company', 'City', 'Certificate no.', 'Sticker no.', 'Serial / plate', 'Issue date', 'Expiry date', 'Examiner', 'Created by', 'Created at', 'Status'];
  const lines = [header.map(csvCell).join(',')];
  [...(records || [])]
    .sort((a, b) => String(b.createdAt || '').localeCompare(String(a.createdAt || '')))
    .forEach((r) => {
      lines.push([
        r.name, RECORD_TYPE_LABELS[recordTypeOf(r)], r.trade, r.company, r.city,
        r.certNo, r.stickerNo, r.equipmentSerial || r.equipmentPlateId || '',
        r.issueDate, r.expiryDate, r.examiner, r.createdBy, r.createdAt,
        recordStatusOf(r, now),
      ].map(csvCell).join(','));
    });
  return lines.join('\n');
}
