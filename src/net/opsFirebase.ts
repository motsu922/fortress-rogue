import { initializeApp } from 'firebase/app';
import { getAuth, connectAuthEmulator } from 'firebase/auth';
import { getFirestore, connectFirestoreEmulator } from 'firebase/firestore/lite';

const projectId = import.meta.env.VITE_FIREBASE_PROJECT_ID;
const app = initializeApp(
  { projectId, apiKey: import.meta.env.VITE_FIREBASE_API_KEY, authDomain: projectId + '.firebaseapp.com' },
  'arch-ops',
);
export const db = getFirestore(app);
export const auth = getAuth(app);

if (import.meta.env.DEV && projectId === 'demo-arch') {
  connectAuthEmulator(auth, 'http://127.0.0.1:9297', { disableWarnings: true });
  connectFirestoreEmulator(db, '127.0.0.1', 8197);
}
