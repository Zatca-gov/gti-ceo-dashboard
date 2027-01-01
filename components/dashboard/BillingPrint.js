// Printable quote / invoice — black professional A4 layout matching the
// GTI quotation design, bilingual English/Arabic labels. Opens a new
// window with its own inline print CSS (dashboard.css is untouched)
// and triggers the browser print dialog (Save as PDF from there).
//
// Company/bank/VAT details come from lib/dashboard/ceo-data.js
// (loadSettings / DEFAULT_SETTINGS) when that module is present; the
// dynamic import is defensive so this view still works with the known
// GTI contact details if settings are unavailable. Bank details are
// never invented: blank settings print "shared on acceptance".
import { vatTotals, parseItemsText, fmtSAR } from '../../lib/dashboard/billing.js';

const FALLBACK_SETTINGS = {
  companyName: 'Gulf Technical Inspection',
  phone: '+966 50 962 4697',
  email: 'info@gulftechnicalinspection.com',
  website: 'gulftechnicalinspection.com',
  offices: 'Dammam | Riyadh | Jeddah | Jubail',
  address: 'Kingdom of Saudi Arabia',
  vat: '',
  bankName: '',
  accountName: '',
  iban: '',
  accountNumber: '',
  swift: '',
};

function esc(v) {
  return String(v == null ? '' : v)
    .replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;').replace(/'/g, '&#39;');
}

function pick(obj, keys) {
  for (const k of keys) {
    if (obj && obj[k] != null && String(obj[k]).trim() !== '') return String(obj[k]).trim();
  }
  return '';
}

// Normalise whatever shape ceo-data settings arrive in.
export function normalizeSettings(raw) {
  const s = (raw && (raw.settings || raw)) || {};
  const bank = (s && typeof s.bank === 'object' && s.bank) || {};
  const offices = Array.isArray(s.offices) ? s.offices.join(' | ') : pick(s, ['offices']);
  return {
    companyName: pick(s, ['companyName', 'name']) || FALLBACK_SETTINGS.companyName,
    phone: pick(s, ['phone', 'mobile', 'contactPhone']) || FALLBACK_SETTINGS.phone,
    email: pick(s, ['email', 'contactEmail']) || FALLBACK_SETTINGS.email,
    website: pick(s, ['website', 'site']) || FALLBACK_SETTINGS.website,
    offices: offices || FALLBACK_SETTINGS.offices,
    address: pick(s, ['address']) || FALLBACK_SETTINGS.address,
    vat: pick(s, ['vat', 'vatNumber', 'vatNo', 'trn', 'taxNumber']),
    bankName: pick(s, ['bankName']) || pick(bank, ['bankName', 'name']),
    accountName: pick(s, ['bankAccountTitle', 'accountName', 'beneficiary', 'beneficiaryName']) || pick(bank, ['accountName', 'beneficiary']),
    iban: pick(s, ['bankIban', 'iban', 'IBAN']) || pick(bank, ['iban', 'IBAN']),
    accountNumber: pick(s, ['bankAccountNumber', 'accountNumber', 'accountNo']) || pick(bank, ['accountNumber', 'accountNo']),
    swift: pick(s, ['swift', 'swiftCode', 'bic']) || pick(bank, ['swift', 'swiftCode', 'bic']),
  };
}

async function loadPrintSettings() {
  let settings = normalizeSettings(null);
  try {
    const mod = await import('../../lib/dashboard/ceo-data.js');
    let raw = null;
    if (mod && typeof mod.loadSettings === 'function') {
      raw = await mod.loadSettings().catch(() => null);
    }
    if (!raw && mod && mod.DEFAULT_SETTINGS) raw = mod.DEFAULT_SETTINGS;
    if (raw && mod && mod.DEFAULT_SETTINGS) raw = { ...mod.DEFAULT_SETTINGS, ...(raw.settings || raw) };
    settings = normalizeSettings(raw);
  } catch { /* fallback settings above */ }
  // Extended Settings: default bank account + quotation wording +
  // scope exclusions. Fail soft to null (old terms text, company bank
  // fields). Employees receive bankAccounts: [] from the API, so an
  // employee print falls back to the company bank fields.
  let extended = null;
  try {
    const ext = await import('../../lib/dashboard/settings-extended.js');
    extended = await ext.loadExtendedSettings();
  } catch { extended = null; }
  return { settings, extended };
}

const ar = (text) => '<span class="ar" dir="rtl">' + text + '</span>';

// extended (optional): merged extended Settings. When present, its
// default bank account replaces the company bank fields and its
// quotation wording / scope exclusions print in Terms. When absent,
// the previous fixed terms text and company bank fields are used.
export function billingPrintHtml(kind, item, settings, paymentState, extended) {
  const s = normalizeSettings(settings);
  const ext = extended && typeof extended === 'object' ? extended : null;
  const defaultBank = ext && Array.isArray(ext.bankAccounts) && ext.bankAccounts.length
    ? (ext.bankAccounts.find((a) => a && a.isDefault) || ext.bankAccounts[0])
    : null;
  if (defaultBank) {
    s.bankName = defaultBank.bankName || '';
    s.accountName = defaultBank.accountTitle || '';
    s.accountNumber = defaultBank.accountNumber || '';
    s.iban = defaultBank.iban || '';
    s.swift = ''; // extended accounts have no SWIFT — never mix banks
  }
  const isQuote = kind === 'quotes';
  const t = vatTotals(item.amount, item.vatPercent);
  const titleEn = isQuote ? 'Quotation' : (t.vatPercent > 0 ? 'Tax Invoice' : 'Invoice');
  const titleAr = isQuote ? 'عرض سعر' : (t.vatPercent > 0 ? 'فاتورة ضريبية' : 'فاتورة');
  const ref = item.reference || item.id || '—';
  const items = parseItemsText(item.itemsText);
  const rows = items.length ? items : [{
    description: item.title || item.service || 'Inspection services',
    qty: 1, unitPrice: t.subtotal, amount: t.subtotal,
  }];
  const detailRows = [
    ['Site', 'الموقع', item.site],
    ['City', 'المدينة', item.city],
    ['Service', 'الخدمة', item.service],
    ['Inspector', 'المفتش', item.inspector],
    ['Status', 'الحالة', item.status],
  ].filter((r) => r[2]);
  const bankLines = [
    ['Bank', 'البنك', s.bankName],
    ['Account name', 'اسم الحساب', s.accountName],
    ['IBAN', 'الآيبان', s.iban],
    ['Account No.', 'رقم الحساب', s.accountNumber],
    ['SWIFT', 'سويفت', s.swift],
  ].filter((r) => r[2]);
  const terms = isQuote
    ? 'This quotation is valid for 30 days from the date above unless a valid-until date is shown. '
      + 'Work is scheduled after written acceptance. Prices are in Saudi Riyals (SAR)'
      + (t.vatPercent > 0 ? ', VAT shown separately.' : '.')
    : 'Payment is due by the due date shown above' + (item.dueDate ? '' : ' / on receipt')
      + '. Please quote the invoice reference with your payment. Prices are in Saudi Riyals (SAR)'
      + (t.vatPercent > 0 ? ', VAT shown separately.' : '.');
  const termsAr = isQuote
    ? 'هذا العرض صالح لمدة 30 يوماً من التاريخ أعلاه ما لم يُذكر تاريخ انتهاء. يبدأ العمل بعد القبول الكتابي.'
    : 'يستحق الدفع في تاريخ الاستحقاق الموضح أعلاه. يرجى ذكر مرجع الفاتورة عند الدفع.';
  // Settings wording sections. Quote: basis + payment terms + general
  // conditions. Invoice: general conditions only (basis/payment terms
  // are quotation-acceptance wording). Scope exclusions print on both.
  const wording = (ext && ext.quotationWording) || {};
  const multiline = (v) => esc(String(v || '').trim()).replace(/\n/g, '<br>');
  const termSections = [];
  if (ext) {
    if (isQuote && wording.basis) termSections.push(['Basis of quotation', wording.basis]);
    if (isQuote && wording.paymentTerms) termSections.push(['Payment terms', wording.paymentTerms]);
    if (wording.generalConditions) termSections.push(['General conditions', wording.generalConditions]);
    if (ext.scopeExclusions) termSections.push(['Scope & exclusions', ext.scopeExclusions]);
  }
  const termsHtml = termSections.length
    ? termSections.map(([h, v]) => '<p style="margin-top:6px"><b>' + esc(h) + ':</b> '
        + multiline(v) + '</p>').join('')
      + '<p class="ar" dir="rtl" style="text-align:left;margin-top:6px">' + esc(termsAr) + '</p>'
    : '<p>' + esc(terms) + '</p><p class="ar" dir="rtl" style="text-align:left;margin-top:6px">'
      + esc(termsAr) + '</p>';

  return '<!DOCTYPE html><html lang="en"><head><meta charset="utf-8">'
    + '<title>' + esc(titleEn) + ' ' + esc(ref) + ' — GTI</title><style>'
    + '@page{size:A4;margin:12mm}'
    + '*{box-sizing:border-box;margin:0;padding:0}'
    + "body{font-family:'Noto Sans',Arial,sans-serif;color:#1a1a1a;font-size:12.5px;line-height:1.45;padding:6mm}"
    + ".ar{font-family:'Noto Sans Arabic','Noto Sans',sans-serif}"
    + 'header{background:linear-gradient(100deg,#111,#242424 60%,#2e2e2e);color:#fff;border-radius:8px;padding:16px 20px;display:flex;align-items:center;gap:16px;-webkit-print-color-adjust:exact;print-color-adjust:exact}'
    + '.logo-chip{background:#fff;border-radius:10px;padding:8px 12px;display:flex;align-items:center}'
    + '.logo-chip img{height:72px}'
    + '.co h1{font-size:20px;letter-spacing:.4px;text-transform:uppercase}'
    + '.co .ar-name{font-size:15px;color:#d9d9d9}'
    + '.co .tag{font-size:10.5px;letter-spacing:2.2px;color:#ccc;margin-top:3px}'
    + '.head-contact{white-space:nowrap;margin-left:auto;text-align:right;font-size:11px;line-height:1.6;color:#ededed}'
    + '.title-row{display:flex;align-items:flex-end;justify-content:space-between;margin:18px 0 6px}'
    + '.title-row h2{font-size:26px;color:#111}.title-row h2 .ar{color:#2e2e2e;font-size:22px}'
    + '.qmeta{text-align:right;font-size:12px}.qmeta .qno{font-size:16px;font-weight:700;color:#2e2e2e}'
    + '.rule{height:3px;background:linear-gradient(90deg,#2e2e2e,#5c5c5c,#111);border-radius:2px;margin-bottom:16px;-webkit-print-color-adjust:exact;print-color-adjust:exact}'
    + '.billto{display:flex;gap:16px;margin-bottom:16px}'
    + '.box{flex:1;border:1px solid #d4d4d4;border-radius:8px;padding:12px 14px;background:#f6f6f6;-webkit-print-color-adjust:exact;print-color-adjust:exact}'
    + '.box h3{font-size:10.5px;letter-spacing:1.6px;color:#2e2e2e;margin-bottom:6px}'
    + '.box .name{font-size:15px;font-weight:700;color:#111}'
    + '.subject{border-left:4px solid #2e2e2e;background:#f0f0f0;padding:9px 14px;border-radius:0 8px 8px 0;margin-bottom:16px;font-size:13px;-webkit-print-color-adjust:exact;print-color-adjust:exact}'
    + 'table{width:100%;border-collapse:collapse}'
    + 'th{background:#111;color:#fff;padding:9px 10px;font-size:11px;letter-spacing:.6px;text-align:left;-webkit-print-color-adjust:exact;print-color-adjust:exact}'
    + 'th.r,td.r{text-align:right}th.c,td.c{text-align:center}'
    + 'td{padding:10px;border-bottom:1px solid #e0e0e0;vertical-align:top}'
    + 'tr:nth-child(even) td{background:#f6f6f6;-webkit-print-color-adjust:exact;print-color-adjust:exact}'
    + '.totals{width:54%;margin-left:auto;margin-top:14px}'
    + '.totals td{border-bottom:1px solid #e0e0e0;padding:7px 10px}'
    + '.totals .grand td{background:#111;color:#fff;font-weight:700;font-size:15px;border:none;-webkit-print-color-adjust:exact;print-color-adjust:exact}'
    + '.totals .grand td:first-child{border-radius:6px 0 0 6px}.totals .grand td:last-child{border-radius:0 6px 6px 0}'
    + 'h3.sec{font-size:14px;color:#111;margin:18px 0 8px;border-bottom:2px solid #2e2e2e;padding-bottom:5px}'
    + '.terms-box{background:#f6f6f6;border:1px solid #d4d4d4;border-radius:8px;padding:12px 16px;-webkit-print-color-adjust:exact;print-color-adjust:exact}'
    + '.bank{margin-top:16px;border:1px dashed #a6a6a6;border-radius:8px;padding:12px 16px}'
    + '.sign-row{display:flex;gap:18px;margin-top:16px}'
    + '.sign-box{flex:1;border:1px solid #d4d4d4;border-radius:8px;padding:14px;min-height:150px}'
    + '.sign-box h4{font-size:11px;letter-spacing:1.4px;color:#2e2e2e;margin-bottom:12px}'
    + '.field{margin-bottom:14px;font-size:12px;color:#404040}.field .line{border-bottom:1px solid #a6a6a6;height:20px}'
    + 'footer{margin-top:22px;border-top:2px solid #2e2e2e;padding-top:8px;font-size:10.5px;color:#404040;display:flex;justify-content:space-between;gap:14px}'
    + '.print-btn{background:#111;color:#fff;border:0;border-radius:8px;padding:11px 20px;font-weight:700;cursor:pointer;margin-bottom:14px}'
    + '@media print{.print-btn{display:none}body{padding:0}}'
    + '</style></head><body>'
    + '<button class="print-btn" onclick="window.print()">Print / Save as PDF</button>'
    + '<header><div class="logo-chip"><img src="/card-logos/gti-shield.png" alt="GTI"></div>'
    + '<div class="co"><h1>' + esc(s.companyName) + '</h1>'
    + '<div class="ar-name ar" dir="rtl">الخليج للفحص الفني</div>'
    + '<div class="tag">THIRD-PARTY INSPECTION · TESTING · CERTIFICATION</div></div>'
    + '<div class="head-contact">' + esc(s.offices) + '<br>' + esc(s.address) + '<br>'
    + esc(s.phone) + '<br>' + esc(s.email) + '<br>' + esc(s.website)
    + (s.vat ? '<br>VAT No. ' + ar('الرقم الضريبي') + ': ' + esc(s.vat) : '')
    + '</div></header>'
    + '<div class="title-row"><h2>' + esc(titleEn) + ' ' + ar(titleAr) + '</h2>'
    + '<div class="qmeta"><div>' + (isQuote ? 'Quotation' : 'Invoice') + ' No. ' + ar('الرقم')
    + ': <span class="qno">' + esc(ref) + '</span></div>'
    + '<div>Date ' + ar('التاريخ') + ': <b>' + esc(item.date || '—') + '</b></div>'
    + (item.dueDate
      ? '<div>' + (isQuote ? 'Valid until ' + ar('صالح حتى') : 'Due date ' + ar('تاريخ الاستحقاق'))
        + ': <b>' + esc(item.dueDate) + '</b></div>'
      : '')
    + (item.quoteId && !isQuote
      ? '<div>Quote ref. ' + ar('مرجع العرض') + ': <b>' + esc(item.quoteId) + '</b></div>' : '')
    + '</div></div><div class="rule"></div>'
    + '<div class="billto"><div class="box"><h3>BILL TO · ' + ar('إلى') + '</h3>'
    + '<div class="name">' + esc(item.client || '—') + '</div>'
    + (item.city ? '<div>' + esc(item.city) + '</div>' : '')
    + '</div>'
    + (detailRows.length
      ? '<div class="box"><h3>DETAILS · ' + ar('التفاصيل') + '</h3>'
        + detailRows.map((r) => '<div>' + r[0] + ' ' + ar(r[1]) + ': <b>' + esc(r[2]) + '</b></div>').join('')
        + '</div>'
      : '')
    + '</div>'
    + (item.title
      ? '<div class="subject"><b>Subject ' + ar('الموضوع') + ':</b> ' + esc(item.title) + '</div>' : '')
    + '<table><thead><tr><th class="c">#</th><th>Description ' + ar('الوصف') + '</th>'
    + '<th class="c">Qty ' + ar('الكمية') + '</th><th class="r">Unit price ' + ar('سعر الوحدة') + '</th>'
    + '<th class="r">Amount ' + ar('المبلغ') + '</th></tr></thead><tbody>'
    + rows.map((r, i) => '<tr><td class="c">' + (i + 1) + '</td><td>' + esc(r.description) + '</td>'
      + '<td class="c">' + esc(r.qty) + '</td><td class="r">' + (r.unitPrice ? esc(fmtSAR(r.unitPrice)) : '—') + '</td>'
      + '<td class="r">' + (r.amount ? esc(fmtSAR(r.amount)) : '—') + '</td></tr>').join('')
    + '</tbody></table>'
    + '<table class="totals"><tbody>'
    + '<tr><td>Subtotal ' + ar('المجموع الفرعي') + '</td><td class="r">' + esc(fmtSAR(t.subtotal)) + '</td></tr>'
    + (t.vatPercent > 0
      ? '<tr><td>VAT ' + ar('ضريبة القيمة المضافة') + ' (' + esc(t.vatPercent) + '%)</td>'
        + '<td class="r">' + esc(fmtSAR(t.vat)) + '</td></tr>'
      : '')
    + '<tr class="grand"><td>Grand total ' + ar('الإجمالي') + '</td><td class="r">' + esc(fmtSAR(t.total)) + '</td></tr>'
    + (paymentState && !isQuote
      ? '<tr><td>Paid ' + ar('المدفوع') + '</td><td class="r">' + esc(fmtSAR(paymentState.paid)) + '</td></tr>'
        + '<tr><td>Balance due ' + ar('المبلغ المتبقي') + '</td><td class="r">' + esc(fmtSAR(paymentState.balance)) + '</td></tr>'
      : '')
    + '</tbody></table>'
    + (item.note ? '<p style="margin-top:12px"><b>Note ' + ar('ملاحظة') + ':</b> ' + esc(item.note) + '</p>' : '')
    + '<h3 class="sec">Terms ' + ar('الشروط') + '</h3>'
    + '<div class="terms-box">' + termsHtml + '</div>'
    + '<div class="bank"><b>Bank details ' + ar('البيانات البنكية') + '</b>'
    + (bankLines.length
      ? bankLines.map((r) => '<div>' + r[0] + ' ' + ar(r[1]) + ': <b>' + esc(r[2]) + '</b></div>').join('')
      : '<div>Bank details will be shared on acceptance. '
        + ar('تُشارك البيانات البنكية عند القبول.') + '</div>')
    + '</div>'
    + '<div class="sign-row">'
    + '<div class="sign-box"><h4>FOR ' + esc(s.companyName.toUpperCase()) + ' · ' + ar('عن الشركة') + '</h4>'
    + '<div class="field">Name ' + ar('الاسم') + '<div class="line"></div></div>'
    + '<div class="field">Signature ' + ar('التوقيع') + '<div class="line"></div></div>'
    + '<div class="field">Date ' + ar('التاريخ') + '<div class="line"></div></div></div>'
    + '<div class="sign-box"><h4>CLIENT ACCEPTANCE · ' + ar('قبول العميل') + '</h4>'
    + '<div class="field">Name ' + ar('الاسم') + '<div class="line"></div></div>'
    + '<div class="field">Signature ' + ar('التوقيع') + '<div class="line"></div></div>'
    + '<div class="field">Date ' + ar('التاريخ') + '<div class="line"></div></div></div>'
    + '</div>'
    + '<footer><span>' + esc(s.companyName) + ' · ' + esc(s.offices) + '</span>'
    + '<span>' + esc(s.phone) + ' · ' + esc(s.email) + ' · ' + esc(s.website) + '</span></footer>'
    + '</body></html>';
}

// Open the print window. The window is opened synchronously (popup
// blockers), settings load after, then the document is written and
// the print dialog triggered. Returns false if the popup was blocked.
export async function openBillingPrint(kind, item, paymentState) {
  const w = window.open('', '_blank');
  if (!w) return false;
  w.document.write('<!DOCTYPE html><title>Preparing…</title><p style="font-family:Arial">Preparing print view…</p>');
  const { settings, extended } = await loadPrintSettings();
  w.document.open();
  w.document.write(billingPrintHtml(kind, item, settings, paymentState, extended));
  w.document.close();
  w.focus();
  setTimeout(() => { try { w.focus(); w.print(); } catch { /* user can use the Print button */ } }, 600);
  return true;
}
