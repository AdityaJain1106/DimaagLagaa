import { initializeApp, getApps } from 'firebase/app';
import {
  browserLocalPersistence,
  browserPopupRedirectResolver,
  GoogleAuthProvider,
  initializeAuth,
  onIdTokenChanged,
  signInWithPopup,
  signOut,
  type User,
} from 'firebase/auth';

const firebaseConfig = {
  apiKey: import.meta.env.VITE_FIREBASE_API_KEY as string | undefined,
  authDomain: import.meta.env.VITE_FIREBASE_AUTH_DOMAIN as string | undefined,
  projectId: import.meta.env.VITE_FIREBASE_PROJECT_ID as string | undefined,
};

export const isFirebaseConfigured = Boolean(
  firebaseConfig.apiKey && firebaseConfig.authDomain && firebaseConfig.projectId
);

const app = isFirebaseConfigured
  ? getApps()[0] ?? initializeApp(firebaseConfig)
  : null;

// Use initializeAuth without eagerly loading the gapi/apis.google.com iframe on every page load.
// browserPopupRedirectResolver is passed lazily only when signInWithPopup is invoked.
export const firebaseAuth = app
  ? initializeAuth(app, { persistence: browserLocalPersistence })
  : null;

const provider = new GoogleAuthProvider();
provider.setCustomParameters({
  prompt: 'select_account',
});

export async function signInWithGoogle(): Promise<User> {
  if (!firebaseAuth) {
    throw new Error('Firebase is not configured. Check VITE_FIREBASE_* environment variables.');
  }
  const cred = await signInWithPopup(firebaseAuth, provider, browserPopupRedirectResolver);
  return cred.user;
}

export async function signOutUser(): Promise<void> {
  if (firebaseAuth) {
    await signOut(firebaseAuth);
  }
}

export async function getFreshIdToken(forceRefresh = false): Promise<string | null> {
  if (!firebaseAuth?.currentUser) return null;
  return await firebaseAuth.currentUser.getIdToken(forceRefresh);
}

export function subscribeAuthState(cb: (user: User | null) => void): () => void {
  if (!firebaseAuth) {
    cb(null);
    return () => {};
  }
  return onIdTokenChanged(firebaseAuth, cb);
}
