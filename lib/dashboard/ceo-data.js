// CEO data — clients / companies / inspectors / company settings, plus
// the CEO-only lists (field reports, gas cylinders, client messages /
// feedback / notices, targets, incentive rules).
// The browser talks only to the GTI server API
// (/dashboard/api/ceo-data/<kind>), which checks the session before
// touching Firestore with the Admin SDK. The browser never talks to
// Firestore directly.
//
// Auth summary (enforced on the server, see the API routes):
//   every kind except companies / inspectors:
//                      CEO only, read and write.
//   settings           CEO only, read and write. loadSettings() falls
//                      back to DEFAULT_SETTINGS when the API refuses or
//                      fails, so a print view can always render; pass
//                      { throwOnError: true } (the Settings page does)
//                      to surface the error instead.
//   companies /
//   inspectors         any signed-in session may read the list and add
//                      a name (entry forms need both); editing details
//                      and deleting are CEO-only.
import {
  DEFAULT_SETTINGS,
  LEGACY_NAME_KEYS,
  dedupeNames,
  mergeSettings,
  sortCeoItems,
} from './ceo-data-schema';

export { DEFAULT_SETTINGS, LEGACY_NAME_KEYS };

async function api(path, options) {
  const r = await fetch(path, {
    credentials: 'same-origin',
    headers: { 'Content-Type': 'application/json' },
    ...options,
  });
  const j = await r.json().catch(() => null);
  if (!r.ok) {
    const e = new Error((j && j.error) || 'Request failed (' + r.status + ')');
    e.status = r.status;
    throw e;
  }
  return j;
}

// --- Settings (singleton) -------------------------------------------------

export async function loadSettings(options) {
  try {
    const j = await api('/dashboard/api/ceo-data/settings');
    return mergeSettings(j.settings);
  } catch (e) {
    if (options && options.throwOnError) throw e;
    return { ...DEFAULT_SETTINGS };
  }
}

export async function saveSettings(settings) {
  const j = await api('/dashboard/api/ceo-data/settings', {
    method: 'POST',
    body: JSON.stringify(mergeSettings(settings)),
  });
  return mergeSettings(j.settings);
}

// --- CEO-data lists (clients, companies, inspectors, CEO-only lists) -------

export async function loadCeoData(kind) {
  const j = await api('/dashboard/api/ceo-data/' + encodeURIComponent(kind));
  return sortCeoItems(kind, j.items || []);
}

// Add (no id) or edit (with id). Companies/inspectors dedupe by name on
// add: the server returns the existing entry instead of a duplicate.
export async function saveCeoData(kind, item) {
  const j = await api('/dashboard/api/ceo-data/' + encodeURIComponent(kind), {
    method: 'POST',
    body: JSON.stringify(item || {}),
  });
  return j.item;
}

export async function deleteCeoData(kind, id) {
  await api(
    '/dashboard/api/ceo-data/' + encodeURIComponent(kind) + '/' + encodeURIComponent(id),
    { method: 'DELETE' },
  );
}

// --- Legacy localStorage name lists ----------------------------------------
// Names added before the shared API lived only in this browser. The
// companies/inspectors pages import them once (server dedupes by name)
// and clear the local key only after every name is safely shared; on
// any failure the local list is kept untouched and the error is thrown
// for the page to show.

export function readLegacyNames(kind) {
  const key = LEGACY_NAME_KEYS[kind];
  if (!key || typeof window === 'undefined') return [];
  try {
    const raw = window.localStorage.getItem(key);
    const list = raw ? JSON.parse(raw) : [];
    return dedupeNames(Array.isArray(list) ? list : []);
  } catch {
    return [];
  }
}

export async function importLegacyNames(kind) {
  const names = readLegacyNames(kind);
  if (names.length === 0) return { imported: 0 };
  for (const name of names) {
    // Name-only create: allowed for any signed-in session, deduped
    // server-side, never overwrites an existing entry's details.
    await saveCeoData(kind, { name });
  }
  // All names are shared now — only then drop the local copy.
  try {
    window.localStorage.removeItem(LEGACY_NAME_KEYS[kind]);
  } catch { /* already shared; a stale local copy only re-dedupes */ }
  return { imported: names.length };
}
