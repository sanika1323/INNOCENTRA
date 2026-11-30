import { initializeApp, type FirebaseApp } from 'firebase/app';
import { initializeAppCheck, ReCaptchaEnterpriseProvider } from 'firebase/app-check';
import { getAI, GoogleAIBackend, type AI } from 'firebase/ai';
import { getAuth, type Auth } from 'firebase/auth';
import { getFirestore, type Firestore } from 'firebase/firestore';

const env = import.meta.env;

export const firebaseConfig = {
  apiKey: env.VITE_FIREBASE_API_KEY as string | undefined,
  authDomain: env.VITE_FIREBASE_AUTH_DOMAIN as string | undefined,
  projectId: env.VITE_FIREBASE_PROJECT_ID as string | undefined,
  storageBucket: env.VITE_FIREBASE_STORAGE_BUCKET as string | undefined,
  messagingSenderId: env.VITE_FIREBASE_MESSAGING_SENDER_ID as string | undefined,
  appId: env.VITE_FIREBASE_APP_ID as string | undefined,
};

export const CLOUD_MODEL = (env.VITE_CLOUD_MODEL as string | undefined) || 'gemini-3.5-flash-lite';

export const isFirebaseConfigured = Boolean(firebaseConfig.apiKey && firebaseConfig.projectId && firebaseConfig.appId);

export interface FirebaseHandles {
  app: FirebaseApp;
  ai: AI;
  auth: Auth;
  db: Firestore;
  appCheck: 'recaptcha-enterprise' | 'debug' | 'off';
}

let handles: FirebaseHandles | null = null;

/** Lazily initialises Firebase. Returns null when the app is running without a Firebase project. */
export function firebase(): FirebaseHandles | null {
  if (!isFirebaseConfigured) return null;
  if (handles) return handles;
  const app = initializeApp(firebaseConfig as Required<typeof firebaseConfig>);
  let appCheck: FirebaseHandles['appCheck'] = 'off';
  const siteKey = env.VITE_RECAPTCHA_ENTERPRISE_SITE_KEY as string | undefined;
  if (env.DEV && env.VITE_APPCHECK_DEBUG === 'true') {
    // Prints a debug token in the console; register it in Firebase console → App Check → Manage debug tokens.
    (self as unknown as { FIREBASE_APPCHECK_DEBUG_TOKEN: boolean }).FIREBASE_APPCHECK_DEBUG_TOKEN = true;
    appCheck = 'debug';
  }
  if (siteKey || appCheck === 'debug') {
    initializeAppCheck(app, {
      provider: new ReCaptchaEnterpriseProvider(siteKey || 'debug-only'),
      isTokenAutoRefreshEnabled: true,
    });
    if (appCheck !== 'debug') appCheck = 'recaptcha-enterprise';
  }
  handles = {
    app,
    ai: getAI(app, { backend: new GoogleAIBackend() }),
    auth: getAuth(app),
    db: getFirestore(app),
    appCheck,
  };
  return handles;
}
