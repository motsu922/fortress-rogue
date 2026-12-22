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
  const apple = (id, auth_time=Math.floor(Date.now()/1000))=>env.authenticatedContext(id,{auth_time,firebase:{sign_in_provider:'apple.com'}}).firestore();
  const cloud = 'cloudSaves/alice';
  const owner = doc(apple('alice'),cloud);
  const v1={format:1,payload:'{}',savedAt:serverTimestamp(),stamp:'1'.repeat(36),previous:null};
  await assertFails(setDoc(doc(a,cloud),v1));
  await assertSucceeds(setDoc(owner,v1));
  await assertSucceeds(getDoc(owner));
  for(const client of [op,a,apple('bob'),env.unauthenticatedContext().firestore()]){
    await assertFails(getDoc(doc(client,cloud)));
    await assertFails(deleteDoc(doc(client,cloud)));
    await assertFails(setDoc(doc(client,cloud),{...v1,previous:v1.stamp,stamp:'2'.repeat(36)}));
  }
  await assertFails(getDocs(collection(apple('alice'),'cloudSaves')));
  const v2={...v1,previous:v1.stamp,stamp:'2'.repeat(36)};
  await assertFails(setDoc(owner,{...v2,format:2}));
  await assertFails(setDoc(owner,{...v2,stamp:v1.stamp}));
  await assertSucceeds(setDoc(owner,v2));
  await assertFails(setDoc(owner,{...v2,stamp:'3'.repeat(36)}));
  await assertFails(deleteDoc(doc(apple('alice',1),cloud)));
  await assertSucceeds(deleteDoc(owner));
  console.log('Cloud owner, stale saves and reauthentication OK');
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
  const broadcast = 'opsDispatch/all/letters/gift';
  const gift = profile + '/receipts/gift';
  const take = { ...claim, audience: 'all' };
  await assertSucceeds(setDoc(doc(op, broadcast), data));
  await assertSucceeds(setDoc(doc(op, broadcast + 'note'), { ...data, gems: 0 }));
  await assertSucceeds(setDoc(doc(a, gift), take));
  await assertFails(setDoc(doc(a, gift), take));
  const fresh = 'opsRecipients/bob';
  await assertFails(setDoc(doc(db('bob'), fresh + '/receipts/gift'), take));
  await assertSucceeds(setDoc(doc(db('bob'), fresh), { joined: serverTimestamp() }));
  await assertSucceeds(setDoc(doc(db('bob'), fresh + '/receipts/gift'), take));
  await assertSucceeds(deleteDoc(doc(a, profile)));
  await assertSucceeds(deleteDoc(doc(a, gift)));
  await assertSucceeds(setDoc(doc(a, profile), { joined: serverTimestamp() }));
  await assertFails(setDoc(doc(a, receipt), claim));
  await assertFails(setDoc(doc(a, gift + 'note'), take));
  await assertSucceeds(setDoc(doc(a, gift), take));
  await assertFails(setDoc(doc(a, gift), take));
  await env.withSecurityRulesDisabled(async (ctx) =>
    setDoc(doc(ctx.firestore(), broadcast + 'expired'), { ...data, at: Timestamp.fromMillis(0), expiry: Timestamp.now() }),
  );
  await assertFails(setDoc(doc(a, gift + 'expired'), take));
  await env.withSecurityRulesDisabled(async (ctx) => {
    const db = ctx.firestore();
    for (const suffix of ['', 'note', 'expired']) await deleteDoc(doc(db, broadcast + suffix));
  });
  console.log('Firestore rules passed');
} finally {
  await env.cleanup();
}
