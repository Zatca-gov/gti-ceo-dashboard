// CEO — Client feedback. Real feedback rows from the CEO-only
// ceoClientFeedback list, with the average rating from the real
// 1–5 ratings entered.
'use client';
import CeoCrud from '../../../../components/dashboard/CeoCrud';
import { averageRating } from '../../../../lib/dashboard/ceo-crud-helpers';

const STATUSES = ['New', 'Reviewed', 'Actioned'];
const RATINGS = ['5', '4', '3', '2', '1'];
const today = () => new Date().toISOString().slice(0, 10);

const FIELDS = [
  { key: 'client', label: 'Client', required: true },
  { key: 'contact', label: 'Contact' },
  { key: 'rating', label: 'Rating (1–5)', type: 'select', options: RATINGS },
  { key: 'comment', label: 'Comment', type: 'textarea', wide: true, rows: 4 },
  { key: 'date', label: 'Date', type: 'date', defaultValue: today },
  { key: 'status', label: 'Status', type: 'select', options: STATUSES, defaultValue: 'New' },
  { key: 'note', label: 'Note', type: 'textarea', wide: true, rows: 2 },
];

export default function CeoClientFeedback() {
  return (
    <CeoCrud
      kind="clientFeedback"
      title="Client feedback"
      note="Feedback received from clients, logged here with its rating and follow-up status."
      fields={FIELDS}
      filters={[
        { key: 'status', label: 'Status', options: STATUSES },
        { key: 'rating', label: 'Rating', options: RATINGS },
      ]}
      searchPlaceholder="Search client, contact, comment…"
      addLabel="Add feedback"
      emptyText="No client feedback yet. Add the first one above."
      summary={(items) => {
        const { average, rated } = averageRating(items);
        const fresh = items.filter((x) => (x.status || 'New') === 'New').length;
        return (
          <div className="ceo-cards">
            <div className="ceo-card hero">
              <span>Average rating</span>
              <b>{average == null ? '—' : average.toFixed(1) + ' / 5'}</b>
              <span>{rated ? 'from ' + rated + ' rated feedback' : 'no ratings yet'}</span>
            </div>
            <div className="ceo-card">
              <span>All feedback</span><b>{items.length}</b><span>logged here</span>
            </div>
            <div className="ceo-card">
              <span>New</span><b>{fresh}</b><span>waiting for review</span>
            </div>
            <div className="ceo-card">
              <span>5-star</span>
              <b>{items.filter((x) => x.rating === '5').length}</b>
              <span>top ratings</span>
            </div>
          </div>
        );
      }}
    />
  );
}
