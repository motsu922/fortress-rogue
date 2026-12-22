// ローカル専用。実プロジェクトの資格情報やデータを使わない。
import { initializeTestEnvironment, assertFails, assertSucceeds } from '@firebase/rules-unit-testing';
import {
  doc,
  getDoc,
  setDoc,
  deleteDoc,
  Timestamp,
  serverTimestamp,
  getDocs,
  where,
  query,
  collection,
  setLogLevel,
} from 'firebase/firestore';
import { readFileSync } from 'node:fs';
import assert from 'node:assert/strict';
setLogLevel('silent');
const env = await initializeTestEnvironment({
  projectId: 'demo-arch',
  firestore: { host: '127.0.0.1', port: 8197, rules: readFileSync('firebase/firestore.rules', 'utf8') },
});
try {
  await env.clearFirestore();
  const db = (id) => env.authenticatedContext(id).firestore();
  const a = db('alice'),
    b = db('bob');
  const op = env
    .authenticatedContext('operator', { email_verified: true, firebase: { sign_in_provider: 'google.com' } })
    .firestore();
  const publicDoc = 'opsPublic/live',
    privateDoc = 'opsPrivate/schedule';
  await assertFails(setDoc(doc(op, publicDoc), { payload: '[]' }));
  await assertFails(setDoc(doc(a, 'opsAdmins/alice'), {}));
  await env.withSecurityRulesDisabled(async (ctx) =>
    setDoc(doc(ctx.firestore(), 'opsAdmins/operator'), { role: 'admin' }),
  );
  await assertSucceeds(setDoc(doc(op, publicDoc), { payload: '[]' }));
  await assertSucceeds(getDoc(doc(env.unauthenticatedContext().firestore(), publicDoc)));
  await assertFails(getDoc(doc(a, privateDoc)));
  await assertFails(setDoc(doc(a, publicDoc), { payload: '[]' }));
  const profile = 'opsRecipients/alice';
  await assertSucceeds(setDoc(doc(a, profile), { joined: serverTimestamp() }));
  await assertFails(setDoc(doc(a, profile), { joined: Timestamp.fromMillis(0) }));
  await assertFails(getDoc(doc(b, profile)));
  await assertFails(getDocs(collection(b, 'opsRecipients')));
  await assertSucceeds(getDocs(collection(op, 'opsRecipients')));
  const letter = 'opsDispatch/alice/letters/test',
    receipt = profile + '/receipts/test';
  const data = {
    at: serverTimestamp(),
    expiry: Timestamp.fromMillis(Date.now() + 60000),
    gems: 100,
    coins: 0,
    stone: 0,
  };
  await assertFails(setDoc(doc(a, letter), data));
  await assertSucceeds(setDoc(doc(op, letter), data));
  await assertFails(setDoc(doc(op, letter), data));
  await new Promise((resolve) => setTimeout(resolve, 1100));
  await assertSucceeds(getDoc(doc(db('alice'), letter)));
  await assertFails(getDoc(doc(b, letter)));
  await assertSucceeds(setDoc(doc(op, letter + 'future'), { ...data, at: Timestamp.fromMillis(Date.now() + 30000) }));
  await assertFails(getDoc(doc(a, letter + 'future')));
  const joined = (await getDoc(doc(a, profile))).get('joined');
  const result = await getDocs(
    query(
      collection(db('alice'), 'opsDispatch/alice/letters'),
      where('at', '>=', joined),
      where('at', '<=', Timestamp.fromMillis(Date.now() - 500)),
    ),
  );
  assert.equal(result.size, 1);
  const claim = { at: serverTimestamp(), audience: 'alice', nonce: 'test' };
  await assertFails(setDoc(doc(b, receipt), claim));
  await assertFails(setDoc(doc(a, receipt + 'future'), claim));
  await assertSucceeds(setDoc(doc(a, receipt), claim));
  await assertFails(setDoc(doc(a, receipt), claim));
  await assertFails(deleteDoc(doc(a, receipt)));
  await env.withSecurityRulesDisabled(async (ctx) =>
    setDoc(doc(ctx.firestore(), letter + 'expired'), { ...data, at: Timestamp.now(), expiry: Timestamp.now() }),
  );
  await assertFails(setDoc(doc(a, receipt + 'expired'), claim));
  await assertSucceeds(deleteDoc(doc(a, profile)));
  await assertSucceeds(deleteDoc(doc(a, receipt)));
  await assertSucceeds(setDoc(doc(a, profile), { joined: serverTimestamp() }));
  await assertFails(setDoc(doc(a, receipt), claim));
  console.log('Firestore rules passed');
} finally {
  await env.cleanup();
}
