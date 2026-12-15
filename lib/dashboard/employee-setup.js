// Employee logins — setup text shared by the Team page and Settings page.
// Client-safe: no secrets here.
//
// Since the 2026-12-16 lockdown, employee logins (and records/todos/billing) are
// read and written only by the GTI server via the Firebase Admin SDK.
// No Firestore rule needs to be added for employee accounts; the live
// rules deny all direct client access. The snippet below is kept only so
// the old setup panels, if they ever render, show the safe deny-all rule
// instead of the old permissive one. Full steps:
// ~/workspace/security/gti-security-fix-steps.md
export const EMPLOYEES_RULES_SNIPPET = `match /{document=**} {
  // No direct client access. The GTI server (Admin SDK) is the only
  // reader/writer of records, todos, employees and billing.
  allow read, write: if false;
}`;

// Full lockdown rules file (also saved as firestore.rules in the repo).
// Paste in the Firebase console ONLY AFTER the new server code is live
// on Vercel with the FIREBASE_ADMIN_* env vars set and verified.
export const FIRESTORE_RULES_PROPOSED = `rules_version = '2';
service cloud.firestore {
  match /databases/{database}/documents {
    match /{document=**} {
      allow read, write: if false;
    }
  }
}`;
