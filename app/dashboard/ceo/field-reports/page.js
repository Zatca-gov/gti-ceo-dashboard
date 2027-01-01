// CEO — Field inspection reports (FIR). Real saved reports from the
// CEO-only ceoFirReports list: add / edit / delete, search (including
// by linked record reference), status filter, CSV export and a clean
// print view per report.
'use client';
import Link from 'next/link';
import CeoCrud from '../../../../components/dashboard/CeoCrud';

const STATUSES = ['Draft', 'Submitted', 'Completed'];
const today = () => new Date().toISOString().slice(0, 10);

const FIELDS = [
  { key: 'title', label: 'Report title', required: true },
  { key: 'recordRef', label: 'Record / certificate ref' },
  { key: 'client', label: 'Client' },
  { key: 'site', label: 'Site' },
  { key: 'date', label: 'Date', type: 'date', defaultValue: today },
  { key: 'inspector', label: 'Inspector' },
  { key: 'status', label: 'Status', type: 'select', options: STATUSES, defaultValue: 'Draft' },
  { key: 'findings', label: 'Findings', type: 'textarea', wide: true, rows: 6 },
  { key: 'note', label: 'Note', type: 'textarea', wide: true, rows: 3 },
];

function escapeHtml(s) {
  return String(s || '')
    .replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

// Simple one-report print view in a new window (plain A4, GTI header).
function printReport(item) {
  const w = window.open('', '_blank');
  if (!w) {
    window.alert('Allow pop-ups for this site to print the report.');
    return;
  }
  const row = (label, value) =>
    value ? '<tr><th>' + label + '</th><td>' + escapeHtml(value) + '</td></tr>' : '';
  w.document.write(
    '<!doctype html><html><head><title>' + escapeHtml(item.title) + '</title>' +
    '<style>body{font-family:Arial,Helvetica,sans-serif;color:#111;margin:40px}' +
    'h1{font-size:20px;margin:0 0 4px}.sub{color:#444;font-size:13px;margin:0 0 20px}' +
    'table{border-collapse:collapse;width:100%;margin-bottom:20px}' +
    'th,td{border:1px solid #bbb;padding:8px 10px;text-align:left;font-size:14px;vertical-align:top}' +
    'th{width:200px;background:#f2f2f2}h2{font-size:15px;margin:18px 0 8px}' +
    '.body{white-space:pre-wrap;font-size:14px;line-height:1.6}</style></head><body>' +
    '<h1>Gulf Technical Inspection</h1>' +
    '<p class="sub">Field inspection report</p>' +
    '<table>' +
    row('Report title', item.title) +
    row('Record / certificate ref', item.recordRef) +
    row('Client', item.client) +
    row('Site', item.site) +
    row('Date', item.date) +
    row('Inspector', item.inspector) +
    row('Status', item.status) +
    '</table>' +
    (item.findings ? '<h2>Findings</h2><div class="body">' + escapeHtml(item.findings) + '</div>' : '') +
    (item.note ? '<h2>Note</h2><div class="body">' + escapeHtml(item.note) + '</div>' : '') +
    '</body></html>',
  );
  w.document.close();
  w.focus();
  w.print();
}

export default function CeoFieldReports() {
  return (
    <CeoCrud
      kind="firReports"
      title="Field inspection reports"
      note="Inspection reports saved in the CEO portal. Link a report to its certificate with the record ref, then use Find record to jump to it."
      fields={FIELDS}
      filters={[{ key: 'status', label: 'Status', options: STATUSES }]}
      searchPlaceholder="Search title, record ref, client, site, inspector…"
      addLabel="Add report"
      emptyText="No field inspection reports yet. Add the first one above."
      printItem={printReport}
      extraActions={(item) =>
        item.recordRef ? (
          <Link
            className="ceo-btn ghost small"
            href={'/dashboard/ceo/certificates?q=' + encodeURIComponent(item.recordRef)}
          >
            Find record
          </Link>
        ) : null
      }
    />
  );
}
