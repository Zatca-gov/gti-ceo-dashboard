// CEO — Client notices. Saved notices from the CEO-only
// ceoClientNotices list. Sending is always manual: Copy the text or
// click the WhatsApp link (specific client) and send it yourself,
// then set the status to “Sent manually”. There is no bulk send.
'use client';
import CeoCrud, { CopyButton, WhatsAppLink } from '../../../../components/dashboard/CeoCrud';

const STATUSES = ['Draft', 'Sent manually'];
const AUDIENCES = ['All clients', 'Specific client'];
const today = () => new Date().toISOString().slice(0, 10);

const FIELDS = [
  { key: 'title', label: 'Notice title', required: true },
  { key: 'audience', label: 'Audience', type: 'select', options: AUDIENCES, defaultValue: 'All clients' },
  { key: 'phone', label: 'Phone (specific client)', type: 'tel' },
  { key: 'message', label: 'Message', type: 'textarea', wide: true, rows: 5, required: true },
  { key: 'date', label: 'Date', type: 'date', defaultValue: today },
  { key: 'status', label: 'Status', type: 'select', options: STATUSES, defaultValue: 'Draft' },
  { key: 'note', label: 'Note', type: 'textarea', wide: true, rows: 2 },
];

export default function CeoClientNotices() {
  return (
    <CeoCrud
      kind="clientNotices"
      title="Client notices"
      note="Notices for all clients or one specific client. Sending is manual — copy the text or use the WhatsApp link, then mark it Sent manually."
      fields={FIELDS}
      filters={[
        { key: 'status', label: 'Status', options: STATUSES },
        { key: 'audience', label: 'Audience', options: AUDIENCES },
      ]}
      searchPlaceholder="Search title, message…"
      addLabel="Add notice"
      emptyText="No client notices yet. Add the first one above."
      extraActions={(item) => (
        <>
          <CopyButton text={item.message} label="Copy" />{' '}
          <WhatsAppLink phone={item.phone} message={item.message} />
        </>
      )}
    />
  );
}
