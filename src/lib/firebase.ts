import { initializeApp } from 'firebase/app';
import { getAuth, GoogleAuthProvider } from 'firebase/auth';
import { doc, getDocFromServer, getFirestore } from 'firebase/firestore';
import firebaseConfig from '../../firebase-applet-config.json';

const app = initializeApp(firebaseConfig);
const firestoreDatabaseId = (firebaseConfig as { firestoreDatabaseId?: string }).firestoreDatabaseId;

export const db = firestoreDatabaseId
  ? getFirestore(app, firestoreDatabaseId)
  : getFirestore(app);
export const auth = getAuth(app);

export const SHEETS_SCOPES = [
  'https://www.googleapis.com/auth/spreadsheets',
] as const;

// Standard Google Auth provider for Firebase Firestore login
export const googleProvider = new GoogleAuthProvider();
googleProvider.setCustomParameters({ prompt: 'select_account' });

// Google Sheets scoped provider used when user explicitly authorizes Google Sheets sync
export const googleSheetsProvider = new GoogleAuthProvider();
SHEETS_SCOPES.forEach((scope) => googleSheetsProvider.addScope(scope));
googleSheetsProvider.setCustomParameters({ prompt: 'select_account' });

// In-memory OAuth access token cache only (never stored in localStorage/sessionStorage)
let cachedSheetsAccessToken: string | null = null;

export function setCachedAccessToken(token: string | null) {
  cachedSheetsAccessToken = token;
}

export function getCachedAccessToken(): string | null {
  return cachedSheetsAccessToken;
}

async function testConnection() {
  try {
    await getDocFromServer(doc(db, 'test', 'connection'));
  } catch (error) {
    if (error instanceof Error && error.message.includes('the client is offline')) {
      console.error('Please check your Firebase configuration.');
    }
  }
}

void testConnection();
