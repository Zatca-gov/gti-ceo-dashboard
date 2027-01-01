// CEO — Gas cylinders. Real saved cylinders from the CEO-only
// ceoGasCylinders list, with an expiry warning summary from the real
// expiry dates (expired, and expiring within 30 days).
'use client';
import CeoCrud from '../../../../components/dashboard/CeoCrud';
import { expiryBucket } from '../../../../lib/dashboard/ceo-crud-helpers';

const STATUSES = ['In service', 'Empty', 'Expired', 'Quarantine'];

const FIELDS = [
  { key: 'serial', label: 'Serial number', required: true },
  { key: 'gasType', label: 'Gas type' },
  { key: 'size', label: 'Size' },
  { key: 'client', label: 'Client' },
  { key: 'location', label: 'Location' },
  { key: 'lastTestDate', label: 'Last test date', type: 'date' },
  { key: 'expiryDate', label: 'Expiry date', type: 'date' },
  { key: 'status', label: 'Status', type: 'select', options: STATUSES, defaultValue: 'In service' },
  { key: 'note', label: 'Note', type: 'textarea', wide: true, rows: 3 },
];

export default function CeoGasCylinders() {
  return (
    <CeoCrud
      kind="gasCylinders"
      title="Gas cylinders"
      note="Cylinders tracked in the CEO portal, with test and expiry dates. The warning count below comes from the real expiry dates."
      fields={FIELDS}
      filters={[{ key: 'status', label: 'Status', options: STATUSES }]}
      searchPlaceholder="Search serial, gas type, client, location…"
      addLabel="Add cylinder"
      emptyText="No gas cylinders yet. Add the first one above."
      summary={(items) => {
        const expired = items.filter((x) => expiryBucket(x.expiryDate) === 'expired').length;
        const expiring = items.filter((x) => expiryBucket(x.expiryDate) === 'expiring').length;
        const quarantine = items.filter((x) => x.status === 'Quarantine').length;
        return (
          <div className="ceo-cards">
            <div className="ceo-card hero">
              <span>All cylinders</span><b>{items.length}</b><span>tracked here</span>
            </div>
            <div className="ceo-card">
              <span>Expired</span><b>{expired}</b>
              <span>{expired ? 'past expiry date — test or remove' : 'none past expiry'}</span>
            </div>
            <div className="ceo-card">
              <span>Expiring soon</span><b>{expiring}</b><span>within 30 days</span>
            </div>
            <div className="ceo-card">
              <span>Quarantine</span><b>{quarantine}</b><span>held out of service</span>
            </div>
          </div>
        );
      }}
    />
  );
}
