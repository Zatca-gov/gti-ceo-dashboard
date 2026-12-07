// Employee logins — setup text shared by the Team page, Settings page and
// the server API routes. Client-safe: no secrets here, only the public
// Firestore rule the CEO must paste in the Firebase console.
//
// Why a rule is needed at all: the `employees` collection does not exist in
// the live Firestore rules yet, so reads and writes to it are denied
// (verified 2026-12-08: anonymous token gets PERMISSION_DENIED). Until the
// CEO adds the block below in Firebase console > Firestore Database >
// Rules, creating or signing in with an employee login answers with a clear
// "not set up yet" message instead of failing silently.
export const EMPLOYEES_RULES_SNIPPET = `match /employees/{email} {
  // Employee logins are created and checked by the GTI server only.
  // Signed-in access is needed because the server reads/writes with an
  // anonymous token. Passwords are stored only as salted scrypt hashes.
  allow read, write: if request.auth != null;
}`;

// Full proposed rules file (also saved as firestore.rules in the repo).
// Merge with the live rules in the Firebase console — do not paste this
// over the top without checking the records/todos blocks match what is live.
export const FIRESTORE_RULES_PROPOSED = `rules_version = '2';
service cloud.firestore {
  match /databases/{database}/documents {
    // Public certificate verification reads single records by id.
    match /records/{id} {
      allow read: if true;
      allow write: if request.auth != null;
    }
    // Todo list: only signed-in users.
    match /todos/{id} {
      allow read, write: if request.auth != null;
    }
    // Employee logins (GTI dashboard Team & accounts). Created and
    // checked by the GTI server only; the browser never sees hashes.
    match /employees/{email} {
      allow read, write: if request.auth != null;
    }
    // Everything else stays closed.
    match /{document=**} {
      allow read, write: if false;
    }
  }
}`;
