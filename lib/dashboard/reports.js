// Pure report computations for the CEO Reports page. No fetch, no
// window: records / billing / clients / targets / incentive rules in,
// tables out, so scripts/check-reports.mjs can test everything in Node.
//
// Money follows lib/dashboard/billing.js: invoice/quote amounts are
// subtotals before VAT, grandTotal() adds VAT; "billed" excludes Draft
// and Cancelled invoices; "received" counts only Received payments.
// Targets/incentive rules arrive from ceo-data kinds `targets` and
// `incentiveRules`; their numeric fields may be strings (ceo-data
// schema stores text), so every number here is coerced with num().

import { grandTotal, invoicePaymentState, round2 } from './billing.js';
import { dataQuality, isMissingSticker, normalizeText, recordTypeOf, RECORD_TYPE_LABELS } from './search.js';

export { round2 };

export const REPORT_VIEWS = [
  ['overview', 'Overview'],
  ['technical', 'Technical'],
  ['settled', 'Settled (money in)'],
  ['renewal', 'Renewal forecast'],
  ['demand', 'Demand'],
  ['inspector', 'Inspectors'],
  ['drifting', 'Drifting clients'],
  ['winback', 'Win-back'],
  ['targets', 'Targets'],
  ['incentives', 'Incentives'],
  ['needs-fixing', 'Needs fixing'],
  ['data-quality', 'Data quality'],
];

export function num(v) {
  const n = Number(String(v == null ? '' : v).replace(/,/g, ''));
  return Number.isFinite(n) ? n : 0;
}

const blank = (v) => !String(v == null ? '' : v).trim();
const text = (v, fallback) => (blank(v) ? fallback : String(v).trim());

// --- Dates (date-only, UTC arithmetic so DST never shifts a bucket) -----
export function dateOnly(v) {
  const s = String(v == null ? '' : v).slice(0, 10);
  return /^\d{4}-\d{2}-\d{2}$/.test(s) ? s : '';
}

export function todayStr(now = new Date()) {
  const d = now instanceof Date ? now : new Date(now);
  const p = (n) => String(n).padStart(2, '0');
  return d.getFullYear() + '-' + p(d.getMonth() + 1) + '-' + p(d.getDate());
}

function utcMs(dateStr) {
  const [y, m, d] = dateStr.split('-').map(Number);
  return Date.UTC(y, m - 1, d);
}

export function addDays(dateStr, days) {
  const d = new Date(utcMs(dateStr) + days * 86400000);
  return d.toISOString().slice(0, 10);
}

// Whole days from a to b (b - a); null when either date is missing.
export function daysBetween(a, b) {
  const da = dateOnly(a);
  const db = dateOnly(b);
  if (!da || !db) return null;
  return Math.round((utcMs(db) - utcMs(da)) / 86400000);
}

export function monthKey(v) {
  const s = dateOnly(v);
  return s ? s.slice(0, 7) : '';
}

const recordDate = (r) => dateOnly(r && (r.createdAt || r.issueDate));
const billingDate = (x) => dateOnly(x && (x.date || x.createdAt));

// --- CSV ------------------------------------------------------------------
export function csvCell(value) {
  const s = String(value == null ? '' : value);
  return /[",\n\r]/.test(s) ? '"' + s.replace(/"/g, '""') + '"' : s;
}

export function toCsv(headers, rows) {
  const lines = [(headers || []).map(csvCell).join(',')];
  (rows || []).forEach((row) => lines.push((row || []).map(csvCell).join(',')));
  return lines.join('\n');
}

// Every-word-must-match search over a row's values (arrays flattened).
export function filterRows(rows, query) {
  const words = normalizeText(query).split(' ').filter(Boolean);
  if (!words.length) return rows || [];
  return (rows || []).filter((row) => {
    const hay = normalizeText(
      Object.values(row || {})
        .flatMap((v) => (Array.isArray(v) ? v : [v]))
        .filter((v) => v == null || typeof v !== 'object')
        .join(' '),
    );
    return words.every((w) => hay.includes(w));
  });
}

function countBy(list, keyOf) {
  const map = new Map();
  (list || []).forEach((item) => {
    const key = keyOf(item);
    map.set(key, (map.get(key) || 0) + 1);
  });
  return [...map.entries()]
    .map(([key, count]) => ({ key, count }))
    .sort((a, b) => b.count - a.count || String(a.key).localeCompare(String(b.key)));
}

export function recordStatus(rec, now = new Date()) {
  const expiry = dateOnly(rec && rec.expiryDate);
  if (!expiry) return 'No expiry';
  return expiry < todayStr(now) ? 'Expired' : 'Valid';
}

// --- Overview (the original report) ----------------------------------------
export function overviewReport(records, now = new Date()) {
  const list = records || [];
  const today = todayStr(now);
  const month = today.slice(0, 7);
  return {
    total: list.length,
    today: list.filter((r) => recordDate(r) === today).length,
    thisMonth: list.filter((r) => monthKey(recordDate(r)) === month).length,
    withCertificate: list.filter((r) => r.certificatePdf && (r.certificatePdf.name || r.certificatePdf.dataUrl)).length,
    expired: list.filter((r) => recordStatus(r, now) === 'Expired').length,
    valid: list.filter((r) => recordStatus(r, now) === 'Valid').length,
    byCity: countBy(list, (r) => text(r.city, 'Not set')),
    byEmployee: countBy(list, (r) => text(r.createdBy, 'Not named')),
    byTrade: countBy(list, (r) => text(r.trade, 'Not set')),
  };
}

// --- Technical --------------------------------------------------------------
export const EXPIRY_BUCKETS = ['Expired', '0–30 days', '31–60 days', '61–90 days', '91–180 days', 'Over 180 days', 'No expiry'];

export function expiryBucket(rec, now = new Date()) {
  const expiry = dateOnly(rec && rec.expiryDate);
  if (!expiry) return 'No expiry';
  const days = daysBetween(todayStr(now), expiry);
  if (days < 0) return 'Expired';
  if (days <= 30) return '0–30 days';
  if (days <= 60) return '31–60 days';
  if (days <= 90) return '61–90 days';
  if (days <= 180) return '91–180 days';
  return 'Over 180 days';
}

export function technicalReport(records, now = new Date()) {
  const list = records || [];
  const group = (keyOf) => {
    const map = new Map();
    list.forEach((r) => {
      const key = keyOf(r);
      if (!map.has(key)) map.set(key, { key, total: 0, valid: 0, expired: 0, noExpiry: 0 });
      const row = map.get(key);
      row.total += 1;
      const s = recordStatus(r, now);
      if (s === 'Valid') row.valid += 1;
      else if (s === 'Expired') row.expired += 1;
      else row.noExpiry += 1;
    });
    return [...map.values()].sort((a, b) => b.total - a.total || a.key.localeCompare(b.key));
  };
  const buckets = EXPIRY_BUCKETS.map((label) => ({
    label,
    count: list.filter((r) => expiryBucket(r, now) === label).length,
  }));
  return {
    total: list.length,
    byTrade: group((r) => text(r.trade, 'Not set')),
    byType: group((r) => RECORD_TYPE_LABELS[recordTypeOf(r)]),
    byStatus: countBy(list, (r) => text(r.status, 'Enabled')),
    byValidity: countBy(list, (r) => recordStatus(r, now)),
    expiryBuckets: buckets,
  };
}

// --- Settled (money in) -----------------------------------------------------
// Payments carry no stored method field in the billing schema today, so
// method grouping uses method/paymentMethod when present and honestly
// shows "Not recorded" otherwise.
export function paymentMethod(p) {
  return text(p && (p.method || p.paymentMethod), 'Not recorded');
}

export function settledReport(invoices, payments) {
  const inv = invoices || [];
  const pay = payments || [];
  const received = pay.filter((p) => p.status === 'Received');
  const sum = (rows, of) => round2(rows.reduce((a, x) => a + of(x), 0));

  const groupMoney = (rows, keyOf, amountOf) => {
    const map = new Map();
    rows.forEach((x) => {
      const key = keyOf(x);
      if (!map.has(key)) map.set(key, { key, count: 0, amount: 0 });
      const row = map.get(key);
      row.count += 1;
      row.amount = round2(row.amount + amountOf(x));
    });
    return [...map.values()];
  };

  const invoiceRows = inv.map((x) => {
    const s = invoicePaymentState(x, pay);
    return {
      id: x.id || '',
      client: text(x.client, 'Not named'),
      title: x.title || '',
      reference: x.reference || '',
      date: billingDate(x),
      dueDate: dateOnly(x.dueDate),
      status: x.status || '',
      state: s.state,
      total: s.total,
      paid: s.paid,
      balance: s.balance,
    };
  }).sort((a, b) => b.date.localeCompare(a.date));

  // Drafts are not billed yet and cancelled invoices are dead: neither
  // counts as paid/pending money.
  const live = invoiceRows.filter((r) => r.state !== 'Cancelled' && r.status !== 'Draft');
  return {
    totals: {
      received: sum(received, (p) => num(p.amount)),
      receivedCount: received.length,
      pendingPayments: sum(pay.filter((p) => p.status === 'Pending'), (p) => num(p.amount)),
      pendingPaymentsCount: pay.filter((p) => p.status === 'Pending').length,
      failedCount: pay.filter((p) => p.status === 'Failed').length,
      billed: sum(inv.filter((x) => x.status !== 'Cancelled' && x.status !== 'Draft'), grandTotal),
      invoiceCount: inv.length,
      paidInvoices: live.filter((r) => r.state === 'Paid').length,
      paidAmount: sum(live.filter((r) => r.state === 'Paid'), (r) => r.total),
      partialInvoices: live.filter((r) => r.state === 'Partial').length,
      unpaidInvoices: live.filter((r) => r.state === 'Unpaid').length,
      pendingAmount: sum(live, (r) => r.balance),
    },
    byMonth: groupMoney(received, (p) => monthKey(billingDate(p)) || 'No date', (p) => num(p.amount))
      .sort((a, b) => b.key.localeCompare(a.key)),
    byMethod: groupMoney(received, paymentMethod, (p) => num(p.amount))
      .sort((a, b) => b.amount - a.amount),
    byClient: groupMoney(received, (p) => text(p.client, 'Not named'), (p) => num(p.amount))
      .sort((a, b) => b.amount - a.amount),
    invoiceRows,
    paymentRows: received.map((p) => ({
      id: p.id || '',
      client: text(p.client, 'Not named'),
      title: p.title || '',
      method: paymentMethod(p),
      date: billingDate(p),
      month: monthKey(billingDate(p)),
      amount: round2(num(p.amount)),
      reference: p.reference || '',
      inspector: p.inspector || '',
    })).sort((a, b) => b.date.localeCompare(a.date)),
  };
}

// --- Renewal forecast ---------------------------------------------------------
export function renewalReport(records, now = new Date()) {
  const today = todayStr(now);
  const rows = (records || [])
    .map((r) => {
      const expiry = dateOnly(r.expiryDate);
      const daysLeft = expiry ? daysBetween(today, expiry) : null;
      return {
        id: r.id || '',
        name: r.name || '',
        trade: r.trade || '',
        type: RECORD_TYPE_LABELS[recordTypeOf(r)],
        company: r.company || '',
        city: r.city || '',
        certNo: r.certNo || '',
        stickerNo: r.stickerNo || '',
        expiryDate: expiry,
        daysLeft,
        examiner: r.examiner || '',
        createdBy: r.createdBy || '',
      };
    })
    .filter((r) => r.daysLeft != null && r.daysLeft >= 0 && r.daysLeft <= 180)
    .sort((a, b) => a.daysLeft - b.daysLeft || a.name.localeCompare(b.name));
  const within = (n) => rows.filter((r) => r.daysLeft <= n).length;
  return {
    rows,
    counts: { next30: within(30), next60: within(60), next90: within(90), next180: within(180) },
    expired: (records || []).filter((r) => recordStatus(r, now) === 'Expired').length,
  };
}

// --- Demand (last 12 months) --------------------------------------------------
export function demandReport(records, quotes, now = new Date(), months = 12) {
  const today = todayStr(now);
  const [y, m] = today.slice(0, 7).split('-').map(Number);
  const rows = [];
  for (let i = months - 1; i >= 0; i -= 1) {
    const d = new Date(Date.UTC(y, m - 1 - i, 1));
    const month = d.toISOString().slice(0, 7);
    const recs = (records || []).filter((r) => monthKey(recordDate(r)) === month);
    const qs = (quotes || []).filter((q) => monthKey(billingDate(q)) === month);
    rows.push({
      month,
      records: recs.length,
      quotes: qs.length,
      quoteAmount: round2(qs.reduce((a, q) => a + grandTotal(q), 0)),
      acceptedQuotes: qs.filter((q) => q.status === 'Accepted').length,
    });
  }
  return {
    rows,
    totals: {
      records: rows.reduce((a, r) => a + r.records, 0),
      quotes: rows.reduce((a, r) => a + r.quotes, 0),
      quoteAmount: round2(rows.reduce((a, r) => a + r.quoteAmount, 0)),
    },
  };
}

// --- Inspectors / creators ------------------------------------------------------
export function inspectorReport(records, now = new Date()) {
  const list = records || [];
  const month = todayStr(now).slice(0, 7);
  const group = (role, keyOf) => {
    const map = new Map();
    list.forEach((r) => {
      const person = text(keyOf(r), 'Not named');
      if (!map.has(person)) {
        map.set(person, { role, person, total: 0, valid: 0, expired: 0, noExpiry: 0, thisMonth: 0, lastDate: '' });
      }
      const row = map.get(person);
      row.total += 1;
      const s = recordStatus(r, now);
      if (s === 'Valid') row.valid += 1;
      else if (s === 'Expired') row.expired += 1;
      else row.noExpiry += 1;
      const d = recordDate(r);
      if (monthKey(d) === month) row.thisMonth += 1;
      if (d > row.lastDate) row.lastDate = d;
    });
    return [...map.values()].sort((a, b) => b.total - a.total || a.person.localeCompare(b.person));
  };
  return {
    byExaminer: group('Examiner', (r) => r.examiner),
    byCreator: group('Created by', (r) => r.createdBy),
  };
}

// --- Drifting / win-back ---------------------------------------------------------
// A company is drifting when its last record or invoice is 90+ days ago
// (or it is a saved client with no record/invoice at all). Saved clients
// supply phone/contact/city; companies are matched by normalised name.
export function driftingReport({ records = [], invoices = [], clients = [] } = {}, now = new Date(), days = 90) {
  const today = todayStr(now);
  const map = new Map();
  const ensure = (name) => {
    const key = normalizeText(name);
    if (!key) return null;
    if (!map.has(key)) {
      map.set(key, {
        company: String(name).trim(), contactPerson: '', phone: '', email: '', city: '',
        records: 0, invoices: 0, lastRecordDate: '', lastInvoiceDate: '', savedClient: false,
      });
    }
    return map.get(key);
  };
  (clients || []).forEach((c) => {
    const row = ensure(c.company || c.name);
    if (!row) return;
    row.savedClient = true;
    row.contactPerson = c.contactPerson || '';
    row.phone = c.phone || '';
    row.email = c.email || '';
    row.city = c.city || '';
  });
  (records || []).forEach((r) => {
    const row = ensure(r.company);
    if (!row) return;
    row.records += 1;
    const d = recordDate(r) || dateOnly(r.issueDate);
    if (d > row.lastRecordDate) row.lastRecordDate = d;
    if (!row.city && r.city) row.city = r.city;
  });
  (invoices || []).forEach((x) => {
    if (x.status === 'Cancelled' || x.status === 'Draft') return;
    const row = ensure(x.client);
    if (!row) return;
    row.invoices += 1;
    const d = billingDate(x);
    if (d > row.lastInvoiceDate) row.lastInvoiceDate = d;
  });
  return [...map.values()]
    .map((row) => {
      const lastActivity = [row.lastRecordDate, row.lastInvoiceDate].sort().pop() || '';
      return {
        ...row,
        lastActivity,
        daysSince: lastActivity ? daysBetween(lastActivity, today) : null,
      };
    })
    .filter((row) => row.daysSince == null || row.daysSince >= days)
    .sort((a, b) => (b.daysSince == null ? -1 : a.daysSince == null ? 1 : b.daysSince - a.daysSince)
      || a.company.localeCompare(b.company));
}

export function winbackMessage(row) {
  const who = row && row.contactPerson ? ' ' + row.contactPerson : '';
  const company = (row && row.company) || 'your company';
  const since = row && row.lastActivity
    ? ' It has been a while since our last inspection work with ' + company + '.'
    : '';
  return 'Assalamu alaikum' + who + ', this is Gulf Technical Inspection (GTI).' + since
    + ' We are ready for your next operator, welder and equipment inspections and certificate renewals. '
    + 'Please share your requirement and we will send our best quotation. Thank you.';
}

export function whatsappUrl(phone, message) {
  const digits = String(phone || '').replace(/\D/g, '');
  if (digits.length < 7) return '';
  return 'https://wa.me/' + digits + '?text=' + encodeURIComponent(message || '');
}

export function winbackReport(data, now = new Date(), days = 90) {
  return driftingReport(data, now, days).map((row) => {
    const message = winbackMessage(row);
    return { ...row, message, whatsapp: whatsappUrl(row.phone, message) };
  });
}

// --- Periods, targets, incentives -------------------------------------------------
// Explicit start/end dates win. Otherwise the period containing `now`:
// monthly / quarterly / yearly / weekly (Mon–Sun); anything else = all time.
export function periodRange(period, startDate, endDate, now = new Date()) {
  const start = dateOnly(startDate);
  const end = dateOnly(endDate);
  if (start || end) return { start: start || '0000-01-01', end: end || '9999-12-31', label: 'Custom dates' };
  const today = todayStr(now);
  const p = normalizeText(period);
  if (p.startsWith('month')) {
    const s = today.slice(0, 7) + '-01';
    const [y, m] = today.slice(0, 7).split('-').map(Number);
    return { start: s, end: new Date(Date.UTC(y, m, 0)).toISOString().slice(0, 10), label: 'This month' };
  }
  if (p.startsWith('quarter')) {
    const [y, m] = today.slice(0, 7).split('-').map(Number);
    const qm = Math.floor((m - 1) / 3) * 3 + 1;
    return {
      start: y + '-' + String(qm).padStart(2, '0') + '-01',
      end: new Date(Date.UTC(y, qm + 2, 0)).toISOString().slice(0, 10),
      label: 'This quarter',
    };
  }
  if (p.startsWith('year') || p.startsWith('annual')) {
    return { start: today.slice(0, 4) + '-01-01', end: today.slice(0, 4) + '-12-31', label: 'This year' };
  }
  if (p.startsWith('week')) {
    const dow = new Date(utcMs(today)).getUTCDay(); // 0 Sun
    const monday = addDays(today, -((dow + 6) % 7));
    return { start: monday, end: addDays(monday, 6), label: 'This week' };
  }
  return { start: '0000-01-01', end: '9999-12-31', label: 'All time' };
}

const inRange = (date, range) => {
  const d = dateOnly(date);
  return !!d && d >= range.start && d <= range.end;
};

export const TARGET_METRICS = [
  ['records', 'Records created (count)'],
  ['invoices', 'Invoices billed (SAR, incl. VAT)'],
  ['payments', 'Payments received (SAR)'],
  ['quotes', 'Quotes created (count)'],
];

export function normalizeMetric(metric) {
  const m = normalizeText(metric);
  if (m.includes('invoice') || m.includes('billed') || m.includes('billing')) return 'invoices';
  if (m.includes('payment') || m.includes('received') || m.includes('settled')) return 'payments';
  if (m.includes('quote') || m.includes('quotation')) return 'quotes';
  return 'records';
}

// Progress of one target against real data. metric: records | invoices
// (billed SAR) | payments (received SAR) | quotes (count).
export function targetProgress(target, data = {}, now = new Date()) {
  const t = target || {};
  const metric = normalizeMetric(t.metric);
  const range = periodRange(t.period, t.startDate, t.endDate, now);
  let actual = 0;
  if (metric === 'records') {
    actual = (data.records || []).filter((r) => inRange(recordDate(r), range)).length;
  } else if (metric === 'invoices') {
    actual = round2((data.invoices || [])
      .filter((x) => x.status !== 'Cancelled' && x.status !== 'Draft' && inRange(billingDate(x), range))
      .reduce((a, x) => a + grandTotal(x), 0));
  } else if (metric === 'payments') {
    actual = round2((data.payments || [])
      .filter((x) => x.status === 'Received' && inRange(billingDate(x), range))
      .reduce((a, x) => a + num(x.amount), 0));
  } else {
    actual = (data.quotes || []).filter((x) => inRange(billingDate(x), range)).length;
  }
  const goal = num(t.targetAmount);
  const percent = goal > 0 ? round2((actual / goal) * 100) : 0;
  return {
    id: t.id || '',
    name: t.name || '',
    metric,
    metricLabel: (TARGET_METRICS.find(([k]) => k === metric) || [])[1] || metric,
    unit: metric === 'invoices' || metric === 'payments' ? 'SAR' : 'count',
    period: t.period || '',
    range,
    actual,
    targetAmount: goal,
    percent,
    remaining: round2(Math.max(0, goal - actual)),
    reached: goal > 0 && actual >= goal,
    note: t.note || '',
  };
}

// Incentive rule meaning (also stated in the UI):
//   basis "records":  rate = SAR paid per record ABOVE the threshold,
//                     counted per person (createdBy, else examiner).
//   basis "payments": rate = percent (%) of Received payments ABOVE
//                     the threshold (SAR), per payment inspector.
// Period works like targets (monthly default when blank).
export function incentiveCalc(rule, data = {}, now = new Date()) {
  const r = rule || {};
  const basis = normalizeText(r.basis).includes('payment') ? 'payments' : 'records';
  const rate = num(r.rate);
  const threshold = num(r.threshold);
  const range = periodRange(r.period || 'monthly', r.startDate, r.endDate, now);
  const map = new Map();
  const ensure = (person) => {
    const name = text(person, 'Not named');
    if (!map.has(name)) map.set(name, { person: name, count: 0, amount: 0 });
    return map.get(name);
  };
  if (basis === 'records') {
    (data.records || [])
      .filter((x) => inRange(recordDate(x), range))
      .forEach((x) => { ensure(x.createdBy || x.examiner).count += 1; });
  } else {
    (data.payments || [])
      .filter((x) => x.status === 'Received' && inRange(billingDate(x), range))
      .forEach((x) => {
        const row = ensure(x.inspector);
        row.count += 1;
        row.amount = round2(row.amount + num(x.amount));
      });
  }
  const rows = [...map.values()].map((row) => {
    const base = basis === 'records' ? row.count : row.amount;
    const above = round2(Math.max(0, base - threshold));
    const incentive = basis === 'records' ? round2(above * rate) : round2((above * rate) / 100);
    return {
      ruleId: r.id || '', ruleName: r.name || '', basis, person: row.person,
      count: row.count, amount: row.amount, base, threshold, above, rate, incentive,
    };
  }).sort((a, b) => b.incentive - a.incentive || b.base - a.base || a.person.localeCompare(b.person));
  return {
    ruleId: r.id || '', ruleName: r.name || '', basis, rate, threshold, range,
    rows,
    totalIncentive: round2(rows.reduce((a, x) => a + x.incentive, 0)),
  };
}

// --- Needs fixing / data quality ----------------------------------------------------
export function missingFields(rec) {
  const missing = [];
  if (blank(rec && rec.certNo)) missing.push('Certificate no.');
  if (blank(rec && rec.expiryDate)) missing.push('Expiry date');
  if (isMissingSticker(rec)) missing.push('Sticker no.');
  if (blank(rec && rec.company)) missing.push('Company');
  if (blank(rec && rec.city)) missing.push('City');
  return missing;
}

export function needsFixingReport(records) {
  return (records || [])
    .map((r) => ({
      id: r.id || '',
      name: r.name || '',
      trade: r.trade || '',
      type: RECORD_TYPE_LABELS[recordTypeOf(r)],
      company: r.company || '',
      city: r.city || '',
      certNo: r.certNo || '',
      stickerNo: r.stickerNo || '',
      expiryDate: dateOnly(r.expiryDate),
      examiner: r.examiner || '',
      createdBy: r.createdBy || '',
      createdAt: dateOnly(r.createdAt),
      missing: missingFields(r),
    }))
    .filter((r) => r.missing.length > 0)
    .sort((a, b) => b.missing.length - a.missing.length || a.name.localeCompare(b.name));
}

const DQ_ISSUES = [
  ['missingCertNo', 'Missing certificate no.'],
  ['missingExpiry', 'Missing expiry'],
  ['missingSticker', 'Missing sticker'],
  ['duplicateStickers', 'Duplicate sticker'],
  ['duplicateCertNos', 'Duplicate certificate no.'],
  ['missingCompany', 'Missing company'],
  ['missingCity', 'Missing city'],
];

// Per-person flagged counts. Person = createdBy, else examiner, else
// "Not named" (older records often have no creator). Issue groups come
// from dataQuality() in lib/dashboard/search.js.
export function dataQualityReport(records) {
  const list = records || [];
  const dq = dataQuality(list);
  const personOf = (r) => text(r.createdBy || r.examiner, 'Not named');
  const map = new Map();
  const ensure = (person) => {
    if (!map.has(person)) {
      const row = { person, total: 0, flagged: 0 };
      DQ_ISSUES.forEach(([key]) => { row[key] = 0; });
      map.set(person, row);
    }
    return map.get(person);
  };
  list.forEach((r) => { ensure(personOf(r)).total += 1; });
  const flaggedByPerson = new Map();
  DQ_ISSUES.forEach(([key]) => {
    (dq[key] || []).forEach((r) => {
      const person = personOf(r);
      ensure(person)[key] += 1;
      if (!flaggedByPerson.has(person)) flaggedByPerson.set(person, new Set());
      flaggedByPerson.get(person).add(r.id || r);
    });
  });
  const rows = [...map.values()]
    .map((row) => ({ ...row, flagged: (flaggedByPerson.get(row.person) || new Set()).size }))
    .sort((a, b) => b.flagged - a.flagged || b.total - a.total || a.person.localeCompare(b.person));
  return {
    rows,
    issues: DQ_ISSUES.map(([key, label]) => ({ key, label, count: (dq[key] || []).length })),
    flaggedCount: dq.flaggedCount,
    total: list.length,
  };
}
