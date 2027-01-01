// Logic tests for CEO reports: settled money, renewal buckets, demand,
// drifting/win-back, target progress, incentive calc, technical /
// inspector / needs-fixing / data-quality, search filter and CSV escape.
// Run: node scripts/check-reports.mjs
import assert from 'node:assert';
import {
  csvCell, toCsv, filterRows, daysBetween, periodRange,
  overviewReport, technicalReport, expiryBucket, settledReport,
  renewalReport, demandReport, inspectorReport, driftingReport,
  winbackReport, whatsappUrl, targetProgress, incentiveCalc,
  needsFixingReport, dataQualityReport,
} from '../lib/dashboard/reports.js';

const now = new Date(2027, 0, 15); // 15 Jan 2027 local

// CSV escape: commas, quotes, newlines; plain values untouched.
assert.equal(csvCell('Acme, Ltd'), '"Acme, Ltd"');
assert.equal(csvCell('Say "hi"'), '"Say ""hi"""');
assert.equal(csvCell('a\nb'), '"a\nb"');
assert.equal(csvCell(null), '');
assert.equal(csvCell(42), '42');
assert.equal(toCsv(['A', 'B'], [['x,y', 1], ['z', null]]), 'A,B\n"x,y",1\nz,');

// Search filter: every word must match somewhere in the row.
const rows = [{ company: 'Acme Ltd', city: 'Riyadh' }, { company: 'Beta', city: 'Jeddah' }];
assert.equal(filterRows(rows, 'acme riyadh').length, 1);
assert.equal(filterRows(rows, 'acme jeddah').length, 0);
assert.equal(filterRows(rows, '').length, 2);

// Dates / periods.
assert.equal(daysBetween('2027-01-15', '2027-02-14'), 30);
assert.equal(daysBetween('', '2027-02-14'), null);
assert.deepEqual(periodRange('monthly', '', '', now),
  { start: '2027-01-01', end: '2027-01-31', label: 'This month' });
assert.equal(periodRange('quarterly', '', '', now).end, '2027-03-31');
assert.equal(periodRange('yearly', '', '', now).start, '2027-01-01');
assert.equal(periodRange('custom', '2027-02-01', '2027-02-28', now).start, '2027-02-01');
assert.equal(periodRange('', '', '', now).label, 'All time');

const records = [
  { id: 'r1', name: 'Ali', trade: 'Crane Operator', company: 'Acme Ltd', city: 'Riyadh', certNo: 'IRC1', stickerNo: 'STK-1', expiryDate: '2027-02-14', examiner: 'Mehtab', createdBy: 'Sufyan', createdAt: '2027-01-10T09:00:00Z', certificatePdf: { name: 'a.pdf' } },
  { id: 'r2', name: 'Omar', trade: 'Welder 6G', recordType: 'welder', company: 'Acme Ltd', city: 'Riyadh', certNo: 'IRC2', stickerNo: 'STK-2', expiryDate: '2026-12-01', examiner: 'Mehtab', createdBy: 'Sufyan', createdAt: '2026-06-01T09:00:00Z' },
  { id: 'r3', name: 'Forklift 1', trade: 'Forklift', recordType: 'equipment', company: 'Beta Co', city: 'Jeddah', certNo: '', stickerNo: 'STK-000000', expiryDate: '', examiner: '', createdBy: '', createdAt: '2026-01-05T09:00:00Z' },
  { id: 'r4', name: 'Sara', trade: 'Crane Operator', company: '', city: '', certNo: 'IRC2', stickerNo: 'STK-2', expiryDate: '2027-07-20', examiner: 'Hassan', createdBy: 'Hassan', createdAt: '2027-01-15T09:00:00Z' },
];

// Overview keeps the original counts.
const ov = overviewReport(records, now);
assert.equal(ov.total, 4);
assert.equal(ov.today, 1);
assert.equal(ov.thisMonth, 2);
assert.equal(ov.expired, 1);
assert.equal(ov.byCity[0].key, 'Riyadh');

// Technical: trade/type/status + expiry buckets.
const tech = technicalReport(records, now);
assert.equal(tech.byTrade.find((r) => r.key === 'Crane Operator').total, 2);
assert.equal(tech.byType.find((r) => r.key === 'Equipment').total, 1);
assert.equal(tech.byType.find((r) => r.key === 'Welder').expired, 1);
assert.equal(expiryBucket(records[0], now), '0–30 days'); // exactly 30 days
assert.equal(expiryBucket(records[1], now), 'Expired');
assert.equal(expiryBucket(records[2], now), 'No expiry');
assert.equal(expiryBucket(records[3], now), 'Over 180 days');
assert.equal(tech.expiryBuckets.reduce((a, b) => a + b.count, 0), 4);

// Settled: received by month/method/client, invoice paid vs pending.
const invoices = [
  { id: 'inv1', client: 'Acme Ltd', title: 'Crane tests', amount: 1000, vatPercent: 15, status: 'Sent', date: '2027-01-02' },
  { id: 'inv2', client: 'Beta Co', title: 'Forklift', amount: 500, vatPercent: 0, status: 'Sent', date: '2026-09-02' },
  { id: 'inv3', client: 'Beta Co', title: 'Draft job', amount: 999, status: 'Draft', date: '2027-01-03' },
  { id: 'inv4', client: 'Beta Co', title: 'Cancelled', amount: 888, status: 'Cancelled', date: '2027-01-04' },
];
const payments = [
  { id: 'p1', client: 'Acme Ltd', amount: 1150, status: 'Received', date: '2027-01-10', invoiceId: 'inv1', inspector: 'Sufyan' },
  { id: 'p2', client: 'Beta Co', amount: 200, status: 'Received', date: '2026-09-20', invoiceId: 'inv2', method: 'Bank transfer', inspector: 'Sufyan' },
  { id: 'p3', client: 'Beta Co', amount: 300, status: 'Pending', date: '2027-01-12' },
  { id: 'p4', client: 'Beta Co', amount: 50, status: 'Failed', date: '2027-01-12' },
];
const settled = settledReport(invoices, payments);
assert.equal(settled.totals.received, 1350);
assert.equal(settled.totals.billed, 1650); // 1150 incl VAT + 500; draft/cancelled out
assert.equal(settled.totals.paidInvoices, 1);
assert.equal(settled.totals.partialInvoices, 1);
assert.equal(settled.totals.pendingAmount, 300); // inv2 balance
assert.equal(settled.totals.pendingPayments, 300);
assert.equal(settled.byMonth.find((r) => r.key === '2027-01').amount, 1150);
assert.equal(settled.byMethod.find((r) => r.key === 'Not recorded').amount, 1150);
assert.equal(settled.byMethod.find((r) => r.key === 'Bank transfer').amount, 200);
assert.equal(settled.byClient[0].key, 'Acme Ltd');
assert.equal(settled.invoiceRows.find((r) => r.id === 'inv1').state, 'Paid');

// Renewal buckets: cumulative 30/60/90/180, expired/no-expiry excluded.
const renewal = renewalReport([
  ...records,
  { id: 'r5', name: 'In45', expiryDate: '2027-03-01', company: 'Acme Ltd' }, // 45 days
  { id: 'r6', name: 'In100', expiryDate: '2027-04-25', company: 'Acme Ltd' }, // 100 days
], now);
assert.equal(renewal.counts.next30, 1);
assert.equal(renewal.counts.next60, 2);
assert.equal(renewal.counts.next90, 2);
assert.equal(renewal.counts.next180, 3); // + Sara (186 days? no: 2027-07-20 is 186) -> r1,r5,r6
assert.equal(renewal.rows[0].id, 'r1');
assert.equal(renewal.rows[0].daysLeft, 30);
assert.equal(renewal.expired, 1);

// Demand: last 12 months, records + quotes per month, zero-filled.
const quotes = [
  { id: 'q1', client: 'Acme Ltd', amount: 2000, vatPercent: 15, status: 'Accepted', date: '2027-01-05' },
  { id: 'q2', client: 'Beta Co', amount: 1000, status: 'Sent', date: '2026-06-15' },
  { id: 'q3', client: 'Old Co', amount: 500, status: 'Sent', date: '2025-01-15' }, // outside 12m
];
const demand = demandReport(records, quotes, now);
assert.equal(demand.rows.length, 12);
assert.equal(demand.rows[0].month, '2026-02');
assert.equal(demand.rows[11].month, '2027-01');
assert.equal(demand.rows[11].records, 2);
assert.equal(demand.rows[11].quotes, 1);
assert.equal(demand.rows[11].quoteAmount, 2300);
assert.equal(demand.totals.quotes, 2); // old quote outside window
assert.equal(demand.rows.find((r) => r.month === '2026-06').records, 1);

// Inspector: per examiner and per creator.
const insp = inspectorReport(records, now);
const mehtab = insp.byExaminer.find((r) => r.person === 'Mehtab');
assert.deepEqual([mehtab.total, mehtab.valid, mehtab.expired, mehtab.thisMonth], [2, 1, 1, 1]);
assert.equal(insp.byCreator.find((r) => r.person === 'Not named').total, 1);

// Drifting: 90+ days since last record/invoice; saved client with no
// activity included; recent company excluded; phone matched from clients.
const clients = [
  { id: 'c1', company: 'Beta Co', contactPerson: 'Mr Beta', phone: '+966 50 000 0001', city: 'Jeddah' },
  { id: 'c2', company: 'Acme Ltd', phone: '+966 50 000 0002' },
  { id: 'c3', company: 'Never Co', phone: '966500000003' },
];
const drifting = driftingReport({ records, invoices, clients }, now);
const driftNames = drifting.map((r) => r.company);
assert.ok(driftNames.includes('Beta Co'), 'Beta last invoice 2026-09-02 is 135 days ago');
assert.ok(!driftNames.includes('Acme Ltd'), 'Acme active Jan 2027');
assert.ok(driftNames.includes('Never Co'));
const beta = drifting.find((r) => r.company === 'Beta Co');
assert.equal(beta.phone, '+966 50 000 0001');
assert.equal(beta.lastActivity, '2026-09-02');
assert.equal(beta.daysSince, 135);
const never = drifting.find((r) => r.company === 'Never Co');
assert.equal(never.daysSince, null);

// Win-back: message + wa.me link only with a usable phone.
const winback = winbackReport({ records, invoices, clients }, now);
const wbBeta = winback.find((r) => r.company === 'Beta Co');
assert.ok(wbBeta.message.includes('Beta Co'));
assert.ok(wbBeta.whatsapp.startsWith('https://wa.me/966500000001?text='));
assert.equal(whatsappUrl('123', 'hi'), '');
assert.equal(whatsappUrl('', 'hi'), '');

// Targets: metric + period/range, string numbers from ceo-data.
const data = { records, invoices, payments, quotes };
const tRecords = targetProgress(
  { name: 'Jan records', metric: 'records', period: 'monthly', targetAmount: '4' }, data, now);
assert.deepEqual([tRecords.actual, tRecords.targetAmount, tRecords.percent, tRecords.remaining], [2, 4, 50, 2]);
const tBilled = targetProgress(
  { name: 'Jan billed', metric: 'invoices', period: 'monthly', targetAmount: 1150 }, data, now);
assert.equal(tBilled.actual, 1150);
assert.equal(tBilled.reached, true);
const tPaid = targetProgress(
  { name: 'Q1 received', metric: 'payments received', period: 'quarterly', targetAmount: 2000 }, data, now);
assert.equal(tPaid.actual, 1150);
const tQuotes = targetProgress(
  { name: 'Custom quotes', metric: 'quotes', period: 'custom', startDate: '2026-01-01', endDate: '2026-12-31', targetAmount: 2 }, data, now);
assert.equal(tQuotes.actual, 1);
assert.equal(tQuotes.range.label, 'Custom dates');
assert.equal(targetProgress({ metric: 'records', targetAmount: 0 }, data, now).percent, 0);

// Incentives: records = SAR per record above threshold; payments = %
// of received above threshold, per inspector. String rate/threshold.
const incRecords = incentiveCalc(
  { name: 'Record bonus', basis: 'records', rate: '10', threshold: '1', period: 'all-time' }, data, now);
const sufyan = incRecords.rows.find((r) => r.person === 'Sufyan');
assert.deepEqual([sufyan.count, sufyan.above, sufyan.incentive], [2, 1, 10]);
assert.equal(incRecords.rows.find((r) => r.person === 'Hassan').incentive, 0);
const incPayments = incentiveCalc(
  { name: 'Collection bonus', basis: 'payments', rate: '5', threshold: '1000', period: 'monthly' }, data, now);
const payRow = incPayments.rows.find((r) => r.person === 'Sufyan');
assert.deepEqual([payRow.amount, payRow.above, payRow.incentive], [1150, 150, 7.5]);
assert.equal(incPayments.totalIncentive, 7.5);

// Needs fixing + data quality per person.
const fixing = needsFixingReport(records);
assert.equal(fixing.length, 2); // r3 (4 missing) and r4 (company+city)
assert.equal(fixing[0].id, 'r3');
assert.deepEqual(fixing[0].missing, ['Certificate no.', 'Expiry date', 'Sticker no.']);
assert.deepEqual(fixing[1].missing, ['Company', 'City']);
const dq = dataQualityReport(records);
assert.equal(dq.total, 4);
assert.ok(dq.flaggedCount >= 3); // r2/r4 duplicate cert+sticker, r3 missing fields
const dqSufyan = dq.rows.find((r) => r.person === 'Sufyan');
assert.equal(dqSufyan.duplicateCertNos, 1);
assert.equal(dq.issues.find((i) => i.key === 'missingCompany').count, 1);

console.log('check-reports: all assertions passed');
