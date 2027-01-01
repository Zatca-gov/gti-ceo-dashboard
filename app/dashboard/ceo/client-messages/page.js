// CEO — Client messages. Saved message drafts / log from the CEO-only
// ceoClientMessages list. Picking a template fills the message text
// (edit it before saving). Sending is always manual: Copy the text or
// click the WhatsApp link and send it yourself, then edit the status
// to “Sent manually”. Nothing is sent automatically.
'use client';
import CeoCrud, { CopyButton, WhatsAppLink } from '../../../../components/dashboard/CeoCrud';

const STATUSES = ['Draft', 'Sent manually', 'Received'];
const CHANNELS = ['WhatsApp', 'Email', 'Phone', 'Other'];
const today = () => new Date().toISOString().slice(0, 10);

// Template text only — no amounts, dates or client details are
// invented; the CEO edits the filled text before sending.
const TEMPLATES = {
  Reminder:
    'Assalamu alaikum, this is Gulf Technical Inspection. This is a reminder about your upcoming inspection. Please contact us to confirm the date and site access. Thank you.',
  Statement:
    'Assalamu alaikum, this is Gulf Technical Inspection. Your statement is ready. Please contact us if you need a copy or have any question about it. Thank you.',
  Welcome:
    'Assalamu alaikum, this is Gulf Technical Inspection. Thank you for choosing us for your inspection and certification work. Please contact us any time you need support. Thank you.',
  Renewal:
    'Assalamu alaikum, this is Gulf Technical Inspection. Your certificate is due for renewal soon. Please contact us so we can schedule the re-inspection before it expires. Thank you.',
};
const TEMPLATE_NAMES = Object.keys(TEMPLATES);

const FIELDS = [
  { key: 'client', label: 'Client', required: true },
  { key: 'phone', label: 'Phone (WhatsApp)', type: 'tel' },
  { key: 'channel', label: 'Channel', type: 'select', options: CHANNELS, defaultValue: 'WhatsApp' },
  {
    key: 'template', label: 'Template', type: 'select', options: TEMPLATE_NAMES,
    // Choosing a template fills the message; clearing it leaves the
    // message as typed.
    onChange: (value) => (TEMPLATES[value] ? { message: TEMPLATES[value] } : {}),
  },
  { key: 'message', label: 'Message', type: 'textarea', wide: true, rows: 5, required: true },
  { key: 'date', label: 'Date', type: 'date', defaultValue: today },
  { key: 'status', label: 'Status', type: 'select', options: STATUSES, defaultValue: 'Draft' },
  { key: 'note', label: 'Note', type: 'textarea', wide: true, rows: 2 },
];

export default function CeoClientMessages() {
  return (
    <CeoCrud
      kind="clientMessages"
      title="Client messages"
      note="Message drafts and log. Sending is manual: copy the text or click WhatsApp and send it yourself, then set the status to Sent manually."
      fields={FIELDS}
      filters={[
        { key: 'status', label: 'Status', options: STATUSES },
        { key: 'channel', label: 'Channel', options: CHANNELS },
        { key: 'template', label: 'Template', options: TEMPLATE_NAMES },
      ]}
      searchPlaceholder="Search client, phone, message…"
      addLabel="Add message"
      emptyText="No client messages yet. Add the first one above — pick a template to fill the text."
      extraActions={(item) => (
        <>
          <CopyButton text={item.message} label="Copy" />{' '}
          <WhatsAppLink phone={item.phone} message={item.message} />
        </>
      )}
    />
  );
}
