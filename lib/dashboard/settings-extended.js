// Browser client for extended GTI Settings (/dashboard/api/settings).
// Signed-in sessions read the operational subset (services, numbering,
// notifications, permissions, signatures, wording); bank accounts and
// writes are CEO-only, enforced on the server.
import { DEFAULT_EXTENDED, mergeExtended } from './settings-extended-schema';

export { DEFAULT_EXTENDED };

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

export async function loadExtendedSettings(options) {
  try {
    const j = await api('/dashboard/api/settings');
    return mergeExtended(j.settings);
  } catch (e) {
    if (options && options.throwOnError) throw e;
    return mergeExtended(null);
  }
}

// Save one or more sections, e.g. saveExtendedSettings({ services: {...} })
export async function saveExtendedSettings(partial) {
  const j = await api('/dashboard/api/settings', {
    method: 'POST',
    body: JSON.stringify(partial || {}),
  });
  return mergeExtended(j.settings);
}
