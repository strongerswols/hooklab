// HookLab — Firebase setup.
//
// Configuration comes from environment variables (see .env.example).
// With no config present, isFirebaseConfigured() returns false and the app
// runs in DEMO MODE (mock data, clearly labelled). No secrets are ever
// committed: .env is git-ignored.
//
// App Check: Firebase AI Logic requires App Check. For local development the
// App Check debug provider is used (debug tokens are accepted by the
// hackathon). For a hosted build, set VITE_FIREBASE_APPCHECK_SITE_KEY to a
// reCAPTCHA v3 site key registered for the project, or register the debug
// token printed in the browser console in the Firebase console under
// App Check > Apps > Manage debug tokens.

import { getApp, getApps, initializeApp, type FirebaseApp } from 'firebase/app';
import { initializeAppCheck, ReCaptchaV3Provider } from 'firebase/app-check';

const firebaseConfig = {
  apiKey: import.meta.env.VITE_FIREBASE_API_KEY as string | undefined,
  authDomain: import.meta.env.VITE_FIREBASE_AUTH_DOMAIN as string | undefined,
  projectId: import.meta.env.VITE_FIREBASE_PROJECT_ID as string | undefined,
  storageBucket: import.meta.env.VITE_FIREBASE_STORAGE_BUCKET as string | undefined,
  messagingSenderId: import.meta.env.VITE_FIREBASE_MESSAGING_SENDER_ID as string | undefined,
  appId: import.meta.env.VITE_FIREBASE_APP_ID as string | undefined,
};

/** True once a real Firebase project config has been supplied via .env. */
export function isFirebaseConfigured(): boolean {
  return Boolean(firebaseConfig.apiKey && firebaseConfig.projectId && firebaseConfig.appId);
}

let app: FirebaseApp | null = null;
let appCheckReady = false;

function initAppCheck(firebaseApp: FirebaseApp): void {
  if (appCheckReady) return;
  appCheckReady = true;
  const siteKey = import.meta.env.VITE_FIREBASE_APPCHECK_SITE_KEY as string | undefined;
  const debugToken = import.meta.env.VITE_FIREBASE_APPCHECK_DEBUG_TOKEN as string | undefined;
  try {
    if (debugToken) {
      // A registered debug token (see README). The SDK then uses the debug
      // provider instead of reCAPTCHA attestation.
      (self as unknown as Record<string, unknown>).FIREBASE_APPCHECK_DEBUG_TOKEN = debugToken;
    } else if (import.meta.env.DEV) {
      // Local dev: let the SDK print a fresh debug token to the console;
      // register it once in the Firebase console to make AI calls work.
      (self as unknown as Record<string, unknown>).FIREBASE_APPCHECK_DEBUG_TOKEN = true;
    }
    if (siteKey) {
      initializeAppCheck(firebaseApp, {
        provider: new ReCaptchaV3Provider(siteKey),
        isTokenAutoRefreshEnabled: true,
      });
    } else if (debugToken || import.meta.env.DEV) {
      // Debug mode bypasses reCAPTCHA attestation, but a provider instance
      // is still required by the SDK — the placeholder key is never used.
      initializeAppCheck(firebaseApp, {
        provider: new ReCaptchaV3Provider('debug-no-recaptcha-key'),
        isTokenAutoRefreshEnabled: true,
      });
    }
  } catch (err) {
    console.warn('[HookLab] App Check init skipped:', err);
  }
}

/** Returns the initialized Firebase app, or null when not configured. */
export function getFirebaseApp(): FirebaseApp | null {
  if (!isFirebaseConfigured()) return null;
  if (!app) {
    app = getApps().length > 0 ? getApp() : initializeApp(firebaseConfig);
    initAppCheck(app);
  }
  return app;
}
