// Server-only Firestore queries for CEO-portal records.
//
// Performance rule (Sameer: removing main-dashboard data must not slow
// the site): the CEO portal never downloads all records and filters in
// memory. It asks Firestore only for CEO-portal records:
//   1. source == 'ceo-portal'   (every new CEO create, server-stamped)
//   2. recordType == 'equipment' (pre-tag equipment; those types exist
//      only in the CEO portal)
// Single-field equality queries use Firestore's automatic indexes — no
// composite index to create, and main-dashboard operator/welder cards
// are never read by list/count/search requests at all.
import { CEO_PORTAL_SOURCE } from './record-source.js';

export function ceoRecordQueries(col, selectFields) {
  const bases = [
    col.where('source', '==', CEO_PORTAL_SOURCE),
    col.where('recordType', '==', 'equipment'),
  ];
  return selectFields && selectFields.length
    ? bases.map((q) => q.select(...selectFields))
    : bases;
}

// Run the CEO queries and merge, de-duplicated by document id
// (tagged equipment records match both queries).
export async function loadCeoRecordDocs(db, selectFields) {
  const col = db.collection('records');
  const snaps = await Promise.all(
    ceoRecordQueries(col, selectFields).map((q) => q.get()),
  );
  const byId = new Map();
  for (const snap of snaps) {
    for (const doc of snap.docs) byId.set(doc.id, doc);
  }
  return [...byId.values()];
}
