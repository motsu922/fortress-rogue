import { Capacitor, registerPlugin } from '@capacitor/core';
import { initializeApp } from 'firebase/app';
import {
  initializeAuth,
  indexedDBLocalPersistence,
  connectAuthEmulator,
  signInWithCredential,
  OAuthProvider,
  reauthenticateWithCredential,
  signOut,
  deleteUser,
} from 'firebase/auth';
import {
  getFirestore,
  connectFirestoreEmulator,
  doc,
  runTransaction,
  getDoc,
  serverTimestamp,
  Timestamp,
} from 'firebase/firestore/lite';
import { cloudLink, save, persist, storedGame, changeCloud, observeSaves } from '../meta/store';
import { SaveError, encodeBackup, decodeBackup, prepareTransfer, verifyStamp, conflict } from '../meta/cloudSave';
import { flushNativeStorage } from '../platform/native';

const projectId = import.meta.env.VITE_FIREBASE_PROJECT_ID;
const apiKey = import.meta.env.VITE_FIREBASE_API_KEY;
const app = initializeApp({ projectId, apiKey, authDomain: projectId + '.firebaseapp.com' }, 'arch-cloud');
const auth = initializeAuth(app, { persistence: indexedDBLocalPersistence });
const db = getFirestore(app);
if (import.meta.env.DEV && projectId === 'demo-arch') {
  connectAuthEmulator(auth, 'http://127.0.0.1:9297');
  connectFirestoreEmulator(db, '127.0.0.1', 8197);
}
const apple = registerPlugin<{
  status(options: { user: string }): Promise<{ authorized: boolean }>;
  authorize(): Promise<{ idToken: string; rawNonce: string; code: string }>;
}>('AppleAccount');
const ref = (uid: string) => doc(db, 'cloudSaves', uid);
const credential = (result: { idToken: string; rawNonce: string }) =>
  new OAuthProvider('apple.com').credential({ idToken: result.idToken, rawNonce: result.rawNonce });
export async function login() {
  const result = await apple.authorize();
  await signInWithCredential(auth, credential(result));
  if (cloudLink?.uid === auth.currentUser?.uid) {
    paused = false;
    schedule();
  }
}
let checkedUid = '';
let checking: Promise<void> | undefined;
async function checkApple() {
  const user = auth.currentUser;
  if (!user || Capacitor.getPlatform() !== 'ios' || checkedUid === user.uid) return;
  const subject = user.providerData.find((p) => p.providerId === 'apple.com')?.uid;
  if (!subject) throw new SaveError('Appleでサインインし直してください。');
  const result = await apple.status({ user: subject });
  if (auth.currentUser !== user) return;
  if (result.authorized) {
    checkedUid = user.uid;
    return;
  }
  await signOut(auth);
  warn('Appleの連携が解除されました。再度サインインしてください。');
}
export async function current() {
  await auth.authStateReady();
  checking ??= checkApple().finally(() => {
    checking = undefined;
  });
  await checking;
  return auth.currentUser?.uid;
}
export async function inspect() {
  const uid = await current();
  if (!uid) throw new SaveError('Appleでサインインしてください。');
  const snapshot = await Promise.race([
    getDoc(ref(uid)),
    new Promise<never>((_, reject) =>
      setTimeout(() => reject(new SaveError('クラウドの読み込みがタイムアウトしました。')), 15000),
    ),
  ]);
  if (!snapshot.exists()) return null;
  const { format, stamp, payload, savedAt } = snapshot.data();
  if (
    format !== 1 ||
    typeof stamp !== 'string' ||
    stamp.length !== 36 ||
    typeof payload !== 'string' ||
    !(savedAt instanceof Timestamp)
  )
    throw new SaveError('このセーブを読み込めません。アプリを更新してください。');
  return { stamp, uid, payload, data: decodeBackup(payload,Date.now()), date: savedAt.toDate().toLocaleString('ja-JP') };
}
type Remote = NonNullable<Awaited<ReturnType<typeof inspect>>>;
let queue = Promise.resolve();
function serial<T>(job: () => Promise<T>) {
  const task = queue.then(job);
  queue = task.then(
    () => {},
    () => {},
  );
  return task;
}
let lastPayload = '';
let paused = false;
export let warning = '';
function warn(text: string) {
  warning = text;
  window.dispatchEvent(new CustomEvent('arch-cloud-warning', { detail: text }));
}
const localError = '端末の保存に失敗しました。空き容量を確認してください。';
async function commit(uid: string, previous: string | null, payload: string) {
  const stamp = crypto.randomUUID();
  const target = ref(uid);
  await runTransaction(db, async (tx) => {
    const old = await tx.get(target);
    verifyStamp(old.exists() ? old.get('stamp') : null, previous);
    tx.set(target, { format: 1, previous, stamp, payload, savedAt: serverTimestamp() });
  });
  return { uid, stamp };
}
export function upload(first = false, automatic = false) {
  return serial(async () => {
    const prior = cloudLink;
    const uid = await current();
    if (!uid || (first ? !!prior : prior?.uid !== uid))
      throw new SaveError('連携したApple Accountでサインインしてください。');
    if (!automatic && !persist()) throw new SaveError(localError);
    const payload = encodeBackup(storedGame());
    if (automatic && lastPayload === payload && !warning) return;
    decodeBackup(payload,Date.now());
    if (!(await flushNativeStorage())) throw new SaveError(localError);
    if (prior !== cloudLink) throw new SaveError(conflict);
    const link = await commit(uid, prior?.stamp ?? null, payload).catch((e) => {
      if (e instanceof SaveError) {
        paused = true;
        warn(e.message);
      }
      throw e;
    });
    if (prior !== cloudLink || !changeCloud(link) || !(await flushNativeStorage())) throw new SaveError(localError);
    installCloud();
    lastPayload = payload;
    warn('');
    paused = false;
  });
}
export function transfer(remote: Remote) {
  return serial(async () => {
    if (remote.uid !== (await current()) || (cloudLink && cloudLink.uid !== remote.uid)) throw new SaveError(conflict);
    const before = cloudLink;
    prepareTransfer(save, remote.data);
    if (!persist() || !(await flushNativeStorage())) throw new SaveError(localError);
    // 復元でも世代を更新し、旧端末からの遅延した保存を拒む。
    const link = await commit(remote.uid, remote.stamp, remote.payload);
    if (before !== cloudLink) throw new SaveError(conflict);
    const data = prepareTransfer(save, decodeBackup(remote.payload,Date.now()));
    if (!changeCloud(link, data) || !(await flushNativeStorage())) throw new SaveError(localError);
    lastPayload = encodeBackup(storedGame());
    warn('');
    paused = false;
  });
}
export function disconnect(remove = false) {
  return serial(async () => {
    const user = auth.currentUser;
    let manualRevoke = false;
    if (remove) {
      if (!user) throw new SaveError('サインインし直してください。');
      const result = await apple.authorize();
      await reauthenticateWithCredential(user, credential(result));
      const r =
        import.meta.env.VITE_APPLE_REVOKE_ENABLED === 'true' &&
        (await fetch(
          'https://identitytoolkit.googleapis.com/v2/accounts:revokeToken?key=' + encodeURIComponent(apiKey),
          {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({
              providerId: 'apple.com',
              tokenType: '3',
              token: result.code,
              idToken: await user.getIdToken(),
            }),
          },
        ));
      // Apple側の認可取消ができない場合にもゲーム内のアカウント削除は完了させる。
      manualRevoke = !r || !r.ok;
      await runTransaction(db, async (tx) => {
        const target = ref(user.uid);
        await tx.get(target);
        tx.delete(target);
      });
      await deleteUser(user);
    }
    if (!user || user.uid === cloudLink?.uid) {
      if (!changeCloud() || !(await flushNativeStorage())) throw new SaveError(localError);
    }
    await signOut(auth);
    lastPayload = '';
    warn('');
    paused = false;
    checkedUid = '';
    return manualRevoke;
  });
}
let timer: ReturnType<typeof setTimeout> | undefined;
function schedule(delay = 12000) {
  if (timer || !cloudLink || paused) return;
  timer = setTimeout(() => {
    timer = undefined;
    if (!cloudLink || paused) return;
    void upload(false, true).catch((e) => {
      warn(e instanceof SaveError ? e.message : 'クラウド未保存。接続回復後に再試行します。');
      paused = e instanceof SaveError;
      schedule(60000);
    });
  }, delay);
}
let installed = false;
export function installCloud() {
  if (installed) return;
  installed = true;
  observeSaves(() => schedule());
  schedule();
  window.addEventListener('online', () => schedule(0));
  document.addEventListener('visibilitychange', () => {
    if (document.hidden) {
      clearTimeout(timer);
      timer = undefined;
      schedule(0);
    } else {
      checkedUid = '';
      void current().catch(() => warn('Appleの連携状態を確認できません。'));
      schedule();
    }
  });
}
