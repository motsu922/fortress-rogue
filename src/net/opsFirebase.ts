import { initializeApp } from 'firebase/app';
import { type Auth, connectAuthEmulator } from 'firebase/auth';
import { getFirestore, connectFirestoreEmulator } from 'firebase/firestore/lite';

const projectId = import.meta.env.VITE_FIREBASE_PROJECT_ID;
const app = initializeApp(
  { projectId, apiKey: import.meta.env.VITE_FIREBASE_API_KEY, authDomain: projectId + '.firebaseapp.com' },
  'arch-ops',
);
// 保存済みの匿名IDを引き続き使うためアプリ名は変更しない。
export function opsFirebase(createAuth: (instance: typeof app) => Auth) {
  const auth = createAuth(app);
  const db = getFirestore(app);
  if (import.meta.env.DEV && projectId === 'demo-arch') {
    connectAuthEmulator(auth, 'http://127.0.0.1:9297', { disableWarnings: true });
    connectFirestoreEmulator(db, '127.0.0.1', 8197);
  }
  return { auth, db };
}
