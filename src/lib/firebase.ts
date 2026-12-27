import { initializeApp, type FirebaseApp } from 'firebase/app'
import { getAuth, indexedDBLocalPersistence, initializeAuth, type Auth } from 'firebase/auth'
import { isNative } from './platform'

const config = {
  apiKey: import.meta.env.VITE_FIREBASE_API_KEY,
  authDomain: import.meta.env.VITE_FIREBASE_AUTH_DOMAIN,
  projectId: import.meta.env.VITE_FIREBASE_PROJECT_ID,
  storageBucket: import.meta.env.VITE_FIREBASE_STORAGE_BUCKET,
  messagingSenderId: import.meta.env.VITE_FIREBASE_MESSAGING_SENDER_ID,
  appId: import.meta.env.VITE_FIREBASE_APP_ID,
}

/** False when the VITE_FIREBASE_* variables are missing: the app then runs in device-only mode. */
export const isFirebaseConfigured = Boolean(
  config.apiKey && config.authDomain && config.projectId && config.appId,
)

export const app: FirebaseApp | null = isFirebaseConfigured ? initializeApp(config) : null

/**
 * In the Android app there are no popups or redirects: Google sign-in runs natively and hands
 * its credential to this SDK. IndexedDB persistence keeps people signed in across app restarts.
 */
export const auth: Auth | null = app
  ? isNative
    ? initializeAuth(app, { persistence: indexedDBLocalPersistence })
    : getAuth(app)
  : null

// Firestore (the database) is loaded on demand, after sign-in: see cloudStore.ts.
