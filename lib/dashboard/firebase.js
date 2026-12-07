// Firebase client setup — GTI Dashboard (project: gti-dashboard-86fc5).
// Config comes only from NEXT_PUBLIC_FIREBASE_* env vars (set in .env.local
// locally and in Vercel for production). No keys or secrets are hardcoded here.
import { initializeApp, getApps } from 'firebase/app';
import { getFirestore } from 'firebase/firestore';
import { getAuth, signInAnonymously } from 'firebase/auth';

const firebaseConfig = {
  apiKey: process.env.NEXT_PUBLIC_FIREBASE_API_KEY,
  authDomain: process.env.NEXT_PUBLIC_FIREBASE_AUTH_DOMAIN,
  projectId: process.env.NEXT_PUBLIC_FIREBASE_PROJECT_ID,
  storageBucket: process.env.NEXT_PUBLIC_FIREBASE_STORAGE_BUCKET,
  messagingSenderId: process.env.NEXT_PUBLIC_FIREBASE_MESSAGING_SENDER_ID,
  appId: process.env.NEXT_PUBLIC_FIREBASE_APP_ID,
};

// True only when every config value is present. When false (e.g. env vars not
// set yet), the store falls back to browser localStorage so the dashboard
// still works locally.
export const firebaseConfigured =
  typeof window !== 'undefined' &&
  Object.values(firebaseConfig).every((v) => typeof v === 'string' && v.length > 0);

let app = null;
let db = null;
let auth = null;

if (firebaseConfigured) {
  app = getApps().length ? getApps()[0] : initializeApp(firebaseConfig);
  db = getFirestore(app);
  auth = getAuth(app);
}

export { db, auth };

let anonPromise = null;

// Firestore rules require a signed-in user for writes (request.auth != null).
// Anonymous sign-in satisfies that and keeps the public /verify page working
// without any login — reads of records are public.
export function ensureAuth() {
  if (!firebaseConfigured) return Promise.resolve(null);
  if (auth.currentUser) return Promise.resolve(auth.currentUser);
  if (!anonPromise) {
    anonPromise = signInAnonymously(auth)
      .then((cred) => cred.user)
      .catch((err) => {
        anonPromise = null;
        throw err;
      });
  }
  return anonPromise;
}
