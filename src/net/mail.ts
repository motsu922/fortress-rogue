import { browserLocalPersistence, browserSessionPersistence, indexedDBLocalPersistence, initializeAuth, deleteUser, signInAnonymously, signOut } from 'firebase/auth';
import {
  Timestamp,
  collection,
  deleteDoc,
  doc,
  getDoc,
  getDocs,
  query,
  runTransaction,
  serverTimestamp,
  where,
  writeBatch,
} from 'firebase/firestore/lite';
import { opsFirebase } from './opsFirebase';
import { applyGift, type Gift } from '../meta/liveOps';
import { finishMailReset, mailGeneration, mailResetPending, persist, save } from '../meta/store';
import { flushNativeStorage } from '../platform/native';

// 受信箱は匿名認証だけ。iOSでGoogle用の認証iframeを先読みすると、回線によっては初期化が進まない。
const { auth, db } = opsFirebase(app => initializeAuth(app, {
  persistence: [indexedDBLocalPersistence, browserLocalPersistence, browserSessionPersistence],
}));

export interface Letter extends Gift {
  id: string;
  audience: string;
  subject: string;
  letter: string;
  expiry: Timestamp;
  at: Timestamp;
}
const profile = (id: string) => doc(db, 'opsRecipients', id);
export async function identity() {
  await auth.authStateReady();
  return auth.currentUser?.uid;
}
let registering: Promise<string> | undefined;
export async function register() {
  const generation = mailGeneration;
  if (registering && mailResetPending) await registering.catch(() => undefined);
  if (generation !== mailGeneration) throw Error('データが変更されました');
  return registering ??= createInbox().finally(() => { registering = undefined; });
}
async function createInbox() {
  const generation = mailGeneration;
  if (mailResetPending) {
    await auth.authStateReady();
    await eraseInbox();
    if (generation !== mailGeneration) throw Error('データが変更されました');
  }
  const uid = (await identity()) ?? (await signInAnonymously(auth)).user.uid;
  const ref = profile(uid);
  await runTransaction(db, async (tx) => {
    if (!(await tx.get(ref)).exists()) tx.set(ref, { joined: serverTimestamp() });
  });
  if (generation !== mailGeneration) throw Error('データが変更されました');
  if (mailResetPending) finishMailReset();
  return uid;
}
export async function inbox(uid: string) {
  const generation = mailGeneration;
  if (mailResetPending || uid !== (await identity())) return [];
  // 端末の時計が進んでいても予約中のメールを問い合わせない。
  const user = profile(uid);
  let snapshot = await getDoc(user);
  if (!snapshot.exists()) {
    await register();
    snapshot = await getDoc(user);
  }
  const joined = snapshot.get('joined') as Timestamp;
  const base =
    import.meta.env.DEV && db.app.options.projectId === 'demo-arch'
      ? 'http://127.0.0.1:8197'
      : 'https://firestore.googleapis.com';
  const path = 'projects/' + db.app.options.projectId + '/databases/(default)/documents';
  const result = await fetch(base + '/v1/' + path + ':batchGet', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ documents: [path + '/opsPublic/live'], mask: { fieldPaths: ['updatedAt'] } }),
  });
  if (!result.ok) throw Error('時計を確認できません');
  const checked = Timestamp.fromMillis(Date.parse((await result.json())[0].readTime));
  const groups = await Promise.all(
    ['all', uid].map(async (audience) => {
      const letters = collection(db, 'opsDispatch', audience, 'letters');
      const sent = where('at', '<=', checked);
      const rows = await getDocs(audience === 'all' ? query(letters, sent) : query(letters, where('at', '>=', joined), sent));
      return rows.docs.map((r) => ({ ...r.data(), id: r.id, audience }) as Letter)
        .filter(l => l.at.toMillis() >= joined.toMillis() || (audience === 'all' && (l.gems > 0 || l.coins > 0 || l.stone > 0)));
    }),
  );
  if (generation !== mailGeneration) return [];
  const all = groups.flat();
  for (const l of all) {
    if (localStorage.getItem(pendingKey(uid, l.id))) {
      const record = await getDoc(doc(user, 'receipts', l.id));
      if (record.exists()) await claim(uid, l);
      else if (l.expiry.toMillis() <= checked.toMillis()) localStorage.removeItem(pendingKey(uid, l.id));
    }
  }
  return all.filter((r) => r.expiry.toMillis() > checked.toMillis()).sort((a, b) => b.at.toMillis() - a.at.toMillis());
}

const pendingKey = (uid: string, id: string) => 'arch.mail.pending.' + uid + '.' + id;
export async function claim(uid: string, mail: Letter) {
  const generation = mailGeneration;
  if (mailResetPending || uid !== (await identity())) return;
  const key = pendingKey(uid, mail.id);
  const nonce = localStorage.getItem(key) ?? crypto.randomUUID();
  localStorage.setItem(key, nonce);
  const receipt = doc(profile(uid), 'receipts', mail.id);
  const reward = await runTransaction(db, async (tx) => {
    const prior = await tx.get(receipt);
    if (prior.exists() && prior.get('nonce') !== nonce) throw Error('受取済み');
    const letter = await tx.get(doc(db, 'opsDispatch', mail.audience, 'letters', mail.id));
    if (!letter.exists()) throw Error('配信終了');
    if (!prior.exists()) tx.set(receipt, { audience: mail.audience, nonce, at: serverTimestamp() });
    return letter.data() as Gift;
  });
  if (generation !== mailGeneration || auth.currentUser?.uid !== uid) return;
  applyGift(save, mail.id, reward);
  const stored = persist();
  if (!(await flushNativeStorage()) || !stored) throw Error('保存失敗');
  localStorage.removeItem(key);
}
/** force：アカウントを削除（DECISIONS 683）。古い匿名ログインで削除だけ断られても、データを消したうえでログアウトして終える */
export async function eraseInbox(force = false) {
  await auth.authStateReady();
  const user = auth.currentUser;
  if (!user) return;
  const ref = profile(user.uid);
  await deleteDoc(ref);
  const receipts = await getDocs(collection(ref, 'receipts'));
  for (let i = 0; i < receipts.size; i += 400) {
    const batch = writeBatch(db);
    for (const r of receipts.docs.slice(i, i + 400)) batch.delete(r.ref);
    await batch.commit();
  }
  try {
    await deleteUser(user);
  } catch (error) {
    // 古い匿名ログインでは、再認証が必要でもリセット後の再発行を止めない。
    if (!(mailResetPending || force) || (error as { code?: string }).code !== 'auth/requires-recent-login') throw error;
    await signOut(auth);
  }
  const prefix = 'arch.mail.pending.' + user.uid + '.';
  for (const key of Object.keys(localStorage)) if (key.startsWith(prefix)) localStorage.removeItem(key);
}
