/**
 * Client-side Google Workspace OAuth authentication powered by Firebase Auth.
 *
 * Security invariants:
 * 1. Requests minimal least-privilege scopes (`spreadsheets` + `drive.file` only).
 * 2. Keeps the OAuth access token strictly in memory (`cachedAccessToken`) — NEVER
 *    persists access tokens to `localStorage` or `sessionStorage`.
 * 3. Uses popup-based client auth (no server-side redirect flows) so it works
 *    both on AI Studio preview URLs and static GitHub Pages deployments.
 */

import { initializeApp } from 'firebase/app';
import {
  getAuth,
  GoogleAuthProvider,
  onAuthStateChanged,
  signInWithPopup,
  type User,
} from 'firebase/auth';
import firebaseConfig from '../../firebase-applet-config.json';

/** Minimal OAuth scopes needed to discover, create, read, and update the user's workshop Sheet. */
export const SCOPES = [
  'https://www.googleapis.com/auth/spreadsheets',
  'https://www.googleapis.com/auth/drive.file',
];

const app = initializeApp(firebaseConfig);
const auth = getAuth(app);

const provider = new GoogleAuthProvider();
for (const scope of SCOPES) {
  provider.addScope(scope);
}
provider.setCustomParameters({ prompt: 'select_account' });

// Flag prevents onAuthStateChanged from clearing the token while popup login is still resolving
let isSigningIn = false;
// In-memory OAuth access token cache (cleared on sign-out or page reload)
let cachedAccessToken: string | null = null;

/** Subscribes to Firebase auth state and reports whether a valid in-memory OAuth token is available. */
export const initAuth = (
  onAuthSuccess?: (user: User, token: string) => void,
  onAuthFailure?: (user: User | null) => void
) => {
  return onAuthStateChanged(auth, (user: User | null) => {
    if (user) {
      if (cachedAccessToken) {
        onAuthSuccess?.(user, cachedAccessToken);
      } else if (!isSigningIn) {
        cachedAccessToken = null;
        onAuthFailure?.(user);
      }
    } else {
      cachedAccessToken = null;
      onAuthFailure?.(null);
    }
  });
};

export const googleSignIn = async (): Promise<{
  user: User;
  accessToken: string;
}> => {
  try {
    isSigningIn = true;
    const result = await signInWithPopup(auth, provider);
    const credential = GoogleAuthProvider.credentialFromResult(result);
    if (!credential?.accessToken) {
      throw new Error('توکن دسترسی گوگل دریافت نشد. لطفاً دوباره وارد شوید.');
    }
    cachedAccessToken = credential.accessToken;
    return { user: result.user, accessToken: cachedAccessToken };
  } finally {
    isSigningIn = false;
  }
};

export const getAccessToken = (): string | null => {
  return cachedAccessToken;
};

export const clearAccessToken = (): void => {
  cachedAccessToken = null;
};

export const logout = async (): Promise<void> => {
  cachedAccessToken = null;
  await auth.signOut();
};
