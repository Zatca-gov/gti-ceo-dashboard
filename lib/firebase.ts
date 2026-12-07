// Firebase client setup — GTI website (project: gti-dashboard-86fc5).
// Config comes only from NEXT_PUBLIC_FIREBASE_* env vars (set in .env.local
// locally and in Vercel for production). No keys or secrets are hardcoded here.
// The Firestore `records` collection is publicly readable, so the public
// verification page can look up operator cards without any login.
import { initializeApp, getApps, type FirebaseApp } from "firebase/app";
import { getFirestore, type Firestore } from "firebase/firestore";

const firebaseConfig = {
  apiKey: process.env.NEXT_PUBLIC_FIREBASE_API_KEY,
  authDomain: process.env.NEXT_PUBLIC_FIREBASE_AUTH_DOMAIN,
  projectId: process.env.NEXT_PUBLIC_FIREBASE_PROJECT_ID,
  storageBucket: process.env.NEXT_PUBLIC_FIREBASE_STORAGE_BUCKET,
  messagingSenderId: process.env.NEXT_PUBLIC_FIREBASE_MESSAGING_SENDER_ID,
  appId: process.env.NEXT_PUBLIC_FIREBASE_APP_ID,
};

// True only when every config value is present. When false (e.g. env vars not
// set yet in Vercel), the verification form shows a "not connected yet"
// message instead of a demo result.
export const firebaseConfigured =
  typeof window !== "undefined" &&
  Object.values(firebaseConfig).every(
    (v) => typeof v === "string" && v.length > 0,
  );

let app: FirebaseApp | null = null;
let db: Firestore | null = null;

if (firebaseConfigured) {
  app = getApps().length ? getApps()[0] : initializeApp(firebaseConfig);
  db = getFirestore(app);
}

export { db };
