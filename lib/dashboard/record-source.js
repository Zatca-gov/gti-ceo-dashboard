// Record source separation (pure, shared by API routes, UI and tests).
//
// The CEO portal and the main gulftechnicalinspection.com dashboard
// share one Firestore `records` collection, but Sameer wants the CEO
// portal to show ONLY records generated in the CEO portal. Main-site
// operator/welder cards stay in the database (they still verify and
// print on the main site) — they are simply hidden here.
//
// Classification:
// - source === 'ceo-portal'  -> generated in the CEO portal (every new
//   CEO create is stamped server-side with this).
// - equipment records        -> CEO-generated: the 249 equipment types
//   exist only in the CEO portal, so pre-tag equipment records count
//   as CEO records without any destructive migration.
// - anything else (untagged operator/welder) -> main-dashboard data,
//   hidden from the CEO portal, never deleted.

export const CEO_PORTAL_SOURCE = 'ceo-portal';

export function isEquipmentRecord(rec) {
  return !!rec && (rec.recordType === 'equipment' || !!rec.certificateTypeId);
}

export function isCeoPortalRecord(rec) {
  if (!rec) return false;
  if (rec.source === CEO_PORTAL_SOURCE) return true;
  return isEquipmentRecord(rec);
}

// Normalised source value to store/display for a record.
export function recordSource(rec) {
  if (rec && rec.source) return String(rec.source);
  return isEquipmentRecord(rec) ? CEO_PORTAL_SOURCE : '';
}

export function filterCeoPortalRecords(records) {
  return (records || []).filter(isCeoPortalRecord);
}
