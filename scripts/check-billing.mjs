// Logic tests for CEO billing: schema allowlist (extended fields),
// VAT totals, invoice paid/partial/unpaid from linked payments, search
// filter, line-item parsing, quote→invoice conversion, billing totals.
// Run: node scripts/check-billing.mjs
import assert from 'node:assert';
import {
  vatTotals, grandTotal, invoicePaymentState, filterBilling,
  parseItemsText, quoteToInvoice, cleanBillingItem, billingTotals,
} from '../lib/dashboard/billing.js';
import { validateBillingInput, isBillingKind } from '../lib/dashboard/billing-schema.js';

// --- Schema allowlist: extended fields kept, extras dropped ----------
let v = validateBillingInput('orders', {
  client: ' Acme ', title: 'Crane test', amount: '2000', status: 'In progress',
  date: '2027-01-05', dueDate: '2027-01-20', note: 'gate pass',
  site: 'Plant 4', city: 'Jubail', service: 'Crane load test',
  inspector: 'Ali', reference: 'GTI-O-1', itemsText: 'Crane | 1 | 2000',
  quoteId: 'quote-abc', invoiceId: 'invoice-def', paymentId: 'payment-ghi',
  clientId: 'client-jkl', vatPercent: 15,
  evil: 'drop me', role: 'admin', isAdmin: true,
});
assert.equal(v.ok, true);
assert.equal(v.id, null);
assert.equal(v.data.client, 'Acme');
assert.equal(v.data.amount, 2000);
assert.equal(v.data.site, 'Plant 4');
assert.equal(v.data.city, 'Jubail');
assert.equal(v.data.service, 'Crane load test');
assert.equal(v.data.inspector, 'Ali');
assert.equal(v.data.reference, 'GTI-O-1');
assert.equal(v.data.itemsText, 'Crane | 1 | 2000');
assert.equal(v.data.quoteId, 'quote-abc');
assert.equal(v.data.invoiceId, 'invoice-def');
assert.equal(v.data.paymentId, 'payment-ghi');
assert.equal(v.data.clientId, 'client-jkl');
assert.equal(v.data.vatPercent, 15);
assert.equal('evil' in v.data, false);
assert.equal('role' in v.data, false);
assert.equal('isAdmin' in v.data, false);

// Backward compat: old payload without new fields gets safe defaults.
v = validateBillingInput('invoices', {
  client: 'Old Co', amount: 500, status: 'Sent', date: '2026-12-01',
});
assert.equal(v.ok, true);
assert.equal(v.data.vatPercent, 0);
assert.equal(v.data.site, '');
assert.equal(v.data.itemsText, '');
assert.equal(v.data.quoteId, '');
assert.equal(v.data.invoiceId, '');

// Clamps + drops: VAT out of range, malformed link ids, bad status,
// over-long text, unknown kind, non-object input.
v = validateBillingInput('quotes', {
  client: 'X', amount: 100, status: 'Bogus', vatPercent: 250,
  invoiceId: 'bad/id with spaces', site: 's'.repeat(500),
});
assert.equal(v.data.vatPercent, 100);
assert.equal(v.data.invoiceId, '');
assert.equal(v.data.status, 'Draft');
assert.equal(v.data.site.length, 200);
v = validateBillingInput('quotes', { client: 'X', amount: 100, vatPercent: -5 });
assert.equal(v.data.vatPercent, 0);
v = validateBillingInput('quotes', { client: 'X', amount: 'nope', vatPercent: 'nope' });
assert.equal(v.data.amount, 0);
assert.equal(v.data.vatPercent, 0);
assert.equal(validateBillingInput('bogus', {}).ok, false);
assert.equal(validateBillingInput('quotes', null).ok, false);
assert.equal(validateBillingInput('quotes', []).ok, false);
assert.equal(validateBillingInput('quotes', { id: 'bad/id' }).ok, false);
assert.equal(isBillingKind('orders'), true);
assert.equal(isBillingKind('clients'), false);

// Client clean mirrors the allowlist and drops extras too.
const clean = cleanBillingItem('payments', {
  client: ' Acme ', amount: '750', status: 'Received', invoiceId: 'invoice-1',
  reference: 'TRX-9', hacked: true,
});
assert.equal(clean.client, 'Acme');
assert.equal(clean.amount, 750);
assert.equal(clean.invoiceId, 'invoice-1');
assert.equal(clean.reference, 'TRX-9');
assert.equal('hacked' in clean, false);

// --- VAT totals --------------------------------------------------------
assert.deepEqual(vatTotals(1000, 15), { subtotal: 1000, vatPercent: 15, vat: 150, total: 1150 });
assert.deepEqual(vatTotals(1000, 0), { subtotal: 1000, vatPercent: 0, vat: 0, total: 1000 });
assert.deepEqual(vatTotals(1000), { subtotal: 1000, vatPercent: 0, vat: 0, total: 1000 });
assert.equal(vatTotals(333.33, 15).vat, 50); // 49.9995 rounds to 50.00
assert.equal(vatTotals(333.33, 15).total, 383.33);
assert.equal(vatTotals(100, 999).vatPercent, 100);
assert.equal(vatTotals(100, -5).total, 100);
assert.equal(grandTotal({ amount: 2000, vatPercent: 15 }), 2300);
assert.equal(grandTotal({ amount: 2000 }), 2000); // legacy record, no VAT field
assert.equal(grandTotal(null), 0);

// --- Invoice paid / partial / unpaid from linked payments --------------
const invoice = { id: 'invoice-1', amount: 1000, vatPercent: 15, status: 'Sent' }; // total 1150
let s = invoicePaymentState(invoice, []);
assert.deepEqual(s, { total: 1150, paid: 0, balance: 1150, overpaid: 0, state: 'Unpaid' });

s = invoicePaymentState(invoice, [
  { invoiceId: 'invoice-1', amount: 500, status: 'Received' },
  { invoiceId: 'invoice-1', amount: 650, status: 'Pending' }, // not counted
  { invoiceId: 'invoice-2', amount: 9999, status: 'Received' }, // other invoice
  { amount: 9999, status: 'Received' }, // unlinked
]);
assert.deepEqual(s, { total: 1150, paid: 500, balance: 650, overpaid: 0, state: 'Partial' });

s = invoicePaymentState(invoice, [
  { invoiceId: 'invoice-1', amount: 500, status: 'Received' },
  { invoiceId: 'invoice-1', amount: 650, status: 'Received' },
]);
assert.deepEqual(s, { total: 1150, paid: 1150, balance: 0, overpaid: 0, state: 'Paid' });

s = invoicePaymentState(invoice, [{ invoiceId: 'invoice-1', amount: 1200, status: 'Received' }]);
assert.equal(s.state, 'Paid');
assert.equal(s.balance, 0);
assert.equal(s.overpaid, 50);

s = invoicePaymentState({ ...invoice, status: 'Cancelled' },
  [{ invoiceId: 'invoice-1', amount: 1150, status: 'Received' }]);
assert.equal(s.state, 'Cancelled');

// --- Search + status filter ---------------------------------------------
const rows = [
  { id: 'order-1', client: 'Acme Steel', title: 'Crane test', status: 'New', reference: 'GTI-O-1', site: 'Plant 4', inspector: 'Ali', city: 'Jubail', service: 'Load test' },
  { id: 'order-2', client: 'Beta Marine', title: 'Forklift cert', status: 'Completed', reference: 'GTI-O-2', site: 'Port gate', inspector: 'Omar', city: 'Dammam', service: 'Forklift' },
  { id: 'order-3', client: 'Acme Steel', title: 'Sling inspection', status: 'Completed', reference: 'GTI-O-3', site: 'Plant 9', inspector: 'Ali', city: 'Jubail', service: 'Rigging' },
];
assert.equal(filterBilling(rows, {}).length, 3);
assert.equal(filterBilling(rows, { query: 'acme' }).length, 2);
assert.equal(filterBilling(rows, { query: 'ACME jubail' }).length, 2); // every word must match
assert.equal(filterBilling(rows, { query: 'acme dammam' }).length, 0);
assert.equal(filterBilling(rows, { query: 'ali' }).length, 2); // inspector
assert.equal(filterBilling(rows, { query: 'plant 4' }).length, 1); // site
assert.equal(filterBilling(rows, { query: 'GTI-O-2' }).length, 1); // reference
assert.equal(filterBilling(rows, { query: 'crane' }).length, 1); // title
assert.equal(filterBilling(rows, { status: 'Completed' }).length, 2);
assert.equal(filterBilling(rows, { query: 'acme', status: 'Completed' }).length, 1);
assert.equal(filterBilling(rows, { query: 'zzz' }).length, 0);
assert.equal(filterBilling(null, { query: 'x' }).length, 0);

// --- Line items -----------------------------------------------------------
assert.deepEqual(parseItemsText('Crane load test | 2 | 1500\nMobilisation | 500\nVisual inspection'), [
  { description: 'Crane load test', qty: 2, unitPrice: 1500, amount: 3000 },
  { description: 'Mobilisation', qty: 1, unitPrice: 500, amount: 500 },
  { description: 'Visual inspection', qty: 1, unitPrice: 0, amount: 0 },
]);
assert.deepEqual(parseItemsText(''), []);
assert.deepEqual(parseItemsText('  \n\n'), []);
assert.equal(parseItemsText('Test | 1,000')[0].amount, 1000);

// --- Quote → invoice conversion -------------------------------------------
const inv = quoteToInvoice({
  id: 'quote-9', client: 'Acme', clientId: 'client-1', title: 'Crane test',
  amount: 2000, vatPercent: 15, itemsText: 'Crane | 1 | 2000',
  site: 'Plant 4', city: 'Jubail', service: 'Load test', inspector: 'Ali',
  reference: 'GTI-Q-9', status: 'Accepted', date: '2027-01-01', dueDate: '2027-01-31',
  note: 'gate pass',
}, '2027-01-10');
assert.equal(inv.status, 'Draft');
assert.equal(inv.quoteId, 'quote-9');
assert.equal(inv.reference, 'GTI-Q-9');
assert.equal(inv.client, 'Acme');
assert.equal(inv.amount, 2000);
assert.equal(inv.vatPercent, 15);
assert.equal(inv.itemsText, 'Crane | 1 | 2000');
assert.equal(inv.date, '2027-01-10');
assert.equal(inv.dueDate, '2027-01-31');
assert.equal('id' in inv, false);
// Reference falls back to the quote id when the quote has none.
assert.equal(quoteToInvoice({ id: 'quote-7', client: 'B', amount: 10 }).reference, 'quote-7');
// Converted invoice passes the server schema unchanged in substance.
v = validateBillingInput('invoices', inv);
assert.equal(v.ok, true);
assert.equal(v.data.quoteId, 'quote-9');
assert.equal(v.data.status, 'Draft');

// --- Billing totals (incl. VAT, honest zeros) ------------------------------
assert.deepEqual(billingTotals([], []), { billed: 0, received: 0, pending: 0, overdue: 0 });
const totals = billingTotals(
  [
    { id: 'i1', amount: 1000, vatPercent: 15, status: 'Sent', dueDate: '2999-01-01' },
    { id: 'i2', amount: 500, vatPercent: 0, status: 'Draft' }, // excluded
    { id: 'i3', amount: 500, vatPercent: 0, status: 'Cancelled' }, // excluded
    { id: 'i4', amount: 200, vatPercent: 0, status: 'Overdue' },
  ],
  [
    { amount: 1150, status: 'Received' },
    { amount: 100, status: 'Pending' }, // excluded
  ],
);
assert.deepEqual(totals, { billed: 1350, received: 1150, pending: 200, overdue: 200 });

console.log('billing logic checks passed');
