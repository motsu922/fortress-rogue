import { getAuth, GoogleAuthProvider, onAuthStateChanged, signInWithPopup, signInWithRedirect, getRedirectResult, signOut } from 'firebase/auth';
import {
  collection,
  doc,
  getDoc,
  getCount,
  runTransaction,
  serverTimestamp,
  Timestamp,
} from 'firebase/firestore/lite';
import { opsFirebase } from '../src/net/opsFirebase';
import { campaignValid, conflict } from '../src/meta/liveOps';
import { EVENTS } from '../src/data/events';

const { db, auth } = opsFirebase(getAuth);
const $ = (id) => document.getElementById(id);
const jst = (ms) => new Date(ms + 32400000).toISOString().slice(0, 16);
const ms = (s) => Date.parse(s + ':00+09:00');
const date = (n) => jst(n).replace('T', ' ');
const day = 86400000;
const rates = { drop: '装備ドロップ率', insight: '閃き確率', xp: '訓練経験値' };
const board = doc(db, 'opsPrivate/schedule');
const live = doc(db, 'opsPublic/live');
const letter = (r) => doc(db, 'opsDispatch', r.target, 'letters', r.id);
let mode = 'campaign',
  pending,
  busy = false;
function status(msg) {
  $('status').textContent = msg;
}
function failure(err) {
  status(err.code ? '操作できませんでした。接続と権限をご確認ください。 ' + err.code : err.message);
}
function add(el, tag, text) {
  const child = document.createElement(tag);
  child.textContent = text;
  el.append(child);
  return child;
}
// Firebase の認証ハンドラーと同じオリジンで、認証前後のブラウザ状態を維持する。
const url = new URL($('loginUrl').href);
const sameOrigin = location.origin === url.origin;
const mobile = /Android|iPhone|iPod|iPad|Mobile/i.test(navigator.userAgent)
  || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);
const useRedirect = import.meta.env.PROD && sameOrigin;
let loginError = '';
function loginFailure(err) {
  loginError = 'ログインできませんでした。SafariかChromeの通常タブで、下のURLからやり直してください。'
    + (err?.code ? '（' + err.code + '）' : '');
  status(loginError);
  $('loginHelp').hidden = false;
  $('login').disabled = false;
}
$('copyUrl').onclick = async () => {
  try {
    await navigator.clipboard.writeText(url.href);
    $('copyUrl').textContent = 'コピーしました';
  } catch {
    $('copyUrl').textContent = 'URLを長押ししてコピーしてください';
  }
};
$('login').onclick = async () => {
  $('login').disabled = true;
  loginError = '';
  try {
    const provider = new GoogleAuthProvider();
    provider.setCustomParameters({prompt:'select_account'});
    if (useRedirect) {
      sessionStorage.setItem('ac.ops.redirect', '1');
      status('このタブでGoogleログインを続けます。');
      await signInWithRedirect(auth, provider);
    } else {
      await signInWithPopup(auth, provider);
    }
  } catch (err) {
    loginFailure(err);
  } finally {
    $('login').disabled = false;
  }
};
const redirectReady = useRedirect ? getRedirectResult(auth).then(result => {
  const started = sessionStorage.getItem('ac.ops.redirect');
  sessionStorage.removeItem('ac.ops.redirect');
  if (started && !result && !auth.currentUser) loginFailure();
}).catch(loginFailure) : Promise.resolve();
$('logout').onclick = () =>
  signOut(auth)
    .then(() => location.reload())
    .catch(failure);
onAuthStateChanged(auth, async (user) => {
  await redirectReady;
  if (auth.currentUser !== user) return;
  if (!user && import.meta.env.PROD && !sameOrigin && (mobile || location.hostname === 'arch-chronicle.web.app')) {
    location.replace(url.href);
    return;
  }
  $('loginHelp').hidden = !!user || !import.meta.env.PROD;
  $('login').disabled = false;
  $('login').hidden = !!user;
  $('logout').hidden = !user;
  $('app').hidden = true;
  if (import.meta.env.DEV && import.meta.env.VITE_FIREBASE_PROJECT_ID === 'demo-arch')
    document.querySelector('header strong').textContent = 'ARCH CHRONICLE ／ ローカル検証';
  if (!user) return status(loginError || '運営アカウントでログインしてください。');
  try {
    if (user.isAnonymous || !(await getDoc(doc(db, 'opsAdmins', user.uid))).exists())
      return status('管理者登録が必要です。あなたの運営UID　' + user.uid);
    await getDoc(board);
    $('app').hidden = false;
    status('運営者　' + user.email);
    tab('campaign');
  } catch (e) {
    failure(e);
  }
});
for (const e of EVENTS) add($('event'), 'option', e.name).value = e.id;
for (const [id, name] of Object.entries(rates)) {
  const label = add($('rates'), 'label', name + '　');
  add(label, 'strong', '').id = id + 'out';
  const input = add(label, 'input', '');
  Object.assign(input, {
    id,
    type: 'range',
    min: id === 'drop' ? 1 : 0.5,
    max: id === 'insight' ? 5 : 3,
    step: 0.1,
    value: 1,
  });
}
function reset() {
  $('form').reset();
  const t = Math.ceil((Date.now() + 60000) / 3600000) * 3600000;
  $('start').value = jst(t);
  $('end').value = jst(t + (mode === 'mail' ? 7 : 2) * day);
  for (const k in rates) $(k).value = 1;
}
function read() {
  const mail = mode === 'mail';
  const now = mail && $('now').checked;
  const r = {
    kind: mode,
    title: $('title').value.trim(),
    body: $('body').value.trim(),
    start: now ? Date.now() : ms($('start').value),
    end: ms($('end').value),
  };
  return mail
    ? {
        ...r,
        now,
        target: $('target').value === 'all' ? 'all' : $('uid').value.trim(),
        gems: +$('gems').value,
        coins: +$('coins').value,
        stone: +$('stone').value,
      }
    : {
        ...r,
        event: $('event').value,
        drop: +$('drop').value,
        xp: +$('xp').value,
        insight: +$('insight').value,
        send: $('send').checked,
      };
}
function describe(r) {
  const lines = [r.title, (r.now && r === pending ? '即時' : date(r.start)) + ' 〜 ' + date(r.end) + ' JST'];
  if (r.kind === 'mail') {
    lines.push(
      '宛先　' + (r.target === 'all' ? '全登録者' : r.target),
      r.body,
      '1人あたり　無償ダイヤ ' + r.gems + ' ／ 金貨 ' + r.coins + ' ／ 強化石 ' + r.stone,
    );
  } else {
    lines.push(r.send ? 'ホーム告知あり' : '告知なし');
    if (r.send) lines.push(r.body);
    if (r.event) lines.push(EVENTS.find((e) => e.id === r.event)?.name);
    for (const k in rates) if (r[k] !== 1) lines.push(rates[k] + ' ×' + r[k]);
  }
  return lines.join('\n');
}
function update() {
  const mail = mode === 'mail',
    r = read();
  $('personal').hidden = $('target').value === 'all';
  $('begin').hidden = $('start').disabled = !!r.now;
  $('endlabel').textContent = mail ? '受取期限' : '終了日時';
  $('body').required = mail;
  if (!mail) {
    $('dropout').textContent = '×' + r.drop + '　通常 35% → ' + +Math.min(100, r.drop * 35).toFixed(1) + '%';
    $('insightout').textContent = '×' + r.insight + '　毎時 1% → ' + r.insight + '%';
    $('xpout').textContent = '×' + r.xp + '　Lv30まで約' + +(72 / r.xp).toFixed(1) + '時間相当';
  }
  $('preview').textContent = (r.now || r.start) && r.end ? describe(r) : '日時を入力してください';
}
async function tab(k) {
  mode = k;
  for (const id of ['campaign', 'mail', 'list']) $(id).setAttribute('aria-pressed', String(id === k));
  $('history').hidden = k !== 'list';
  $('form').hidden = k === 'list';
  if (k === 'list') return historyList();
  $('bonus').hidden = k === 'mail';
  for (const id of ['gift', 'audience', 'instant']) $(id).hidden = k !== 'mail';
  reset();
  update();
}
for (const id of ['campaign', 'mail', 'list']) $(id).onclick = () => tab(id).catch(failure);
$('form').oninput = update;
$('weekend').onclick = () => {
  const d = new Date(Date.now() + 32400000),
    days = (6 - d.getUTCDay() + 7) % 7 || 7;
  const start = Date.UTC(d.getUTCFullYear(), d.getUTCMonth(), d.getUTCDate() + days) - 32400000;
  $('now').checked = false;
  $('start').value = jst(start);
  $('end').value = jst(start + day * 2);
  update();
};
$('day').onclick = () => {
  $('end').value = jst((read().start || Date.now()) + day);
  update();
};
function fill(r) {
  tab(r.kind);
  for (const k of ['title', 'body', 'event', 'drop', 'xp', 'insight', 'gems', 'coins', 'stone'])
    if (k in r) $(k).value = r[k];
  $('send').checked = !!r.send;
  $('target').value = !r.target || r.target === 'all' ? 'all' : 'one';
  $('uid').value = r.target === 'all' ? '' : r.target || '';
  if (!r.id) {
    $('now').checked = !!r.now;
    if (r.start) $('start').value = jst(r.start);
    if (r.end) $('end').value = jst(r.end);
  }
  update();
  scrollTo(0, 0);
}
const localKey = () => auth.currentUser.uid + '.ops.' + mode;
$('draft').onclick = () => {
  localStorage.setItem(localKey(), JSON.stringify(read()));
  status('この端末に下書きを保存しました。');
};
$('load').onclick = () => {
  const v = localStorage.getItem(localKey());
  if (v) fill(JSON.parse(v));
  else status('下書きがありません。');
};
function validate(r) {
  if (!r.title || !(r.end > r.start) || (!r.now && r.start <= Date.now()))
    throw Error('件名と開催日時をご確認ください。');
  if (r.kind === 'campaign') {
    if (!campaignValid(r) || (!r.send && !r.event && Object.keys(rates).every((k) => r[k] === 1)))
      throw Error('企画内容を設定してください。');
  } else if (!r.body || (r.target !== 'all' && !/^[a-zA-Z0-9_-]{20,128}$/.test(r.target)))
    throw Error('本文と宛先をご確認ください。');
}
$('form').onsubmit = async (e) => {
  e.preventDefault();
  try {
    const r = read();
    if (mode === 'mail' && $('target').value === 'one' && r.target === 'all') throw Error('個別のIDが必要です。');
    validate({ ...r, id: crypto.randomUUID() });
    $('app').inert = true;
    let estimate = '';
    if (mode === 'mail') {
      const count = r.target === 'all' ? (await getCount(collection(db, 'opsRecipients'))).data().count : 1;
      const openGift = r.target === 'all' && (r.gems > 0 || r.coins > 0 || r.stone > 0);
      if (!count && !openGift) throw Error('現在、配信できるプレイヤーがいません。');
      if (r.target !== 'all' && !(await getDoc(doc(db, 'opsRecipients', r.target))).exists())
        throw Error('登録のない宛先です。');
      estimate =
        '\n\n現在の対象 ' +
        count +
        '人。合計の見込み\n無償ダイヤ ' +
        (count * r.gems).toLocaleString() +
        ' ／ 金貨 ' +
        (count * r.coins).toLocaleString() +
        ' ／ 強化石 ' +
        (count * r.stone).toLocaleString() +
        (openGift ? '\n期限内に新しく始めた人やリセットした人も受け取れるため、総数は変動します。' : '');
    }
    pending = { ...r, id: crypto.randomUUID() };
    $('detail').textContent = describe(pending) + estimate;
    $('check').checked = false;
    $('publish').disabled = true;
    $('review').showModal();
  } catch (e) {
    failure(e);
    scrollTo(0, 0);
  } finally {
    $('app').inert = false;
  }
};
$('check').onchange = () => ($('publish').disabled = !$('check').checked);
$('back').onclick = () => $('review').close();
$('publish').onclick = () => {
  if ($('check').checked) {
    $('review').close();
    commit(pending, false);
  }
};
function rowsOf(s) {
  return JSON.parse(s.get('payload') || '[]');
}
async function commit(input, stop) {
  if (busy) return;
  busy = true;
  $('app').inert = true;
  try {
    const audit = doc(collection(db, 'opsAudit'));
    await runTransaction(db, async (tx) => {
      const rows = rowsOf(await tx.get(board));
      const now = Date.now();
      const r = stop ? rows.find((x) => x.id === input.id) : { ...input };
      if (!r || r.stopped || r.end <= now) throw Error('期間終了または変更済みです。再確認してください。');
      if (stop) {
        if (r.kind === 'mail') tx.delete(letter(r));
        r.stopped = now;
        r.end = Math.min(r.end, now);
      } else {
        if (r.now) r.start = now;
        validate(r);
        if (rows.some((x) => x.id === r.id)) throw Error('登録済みです。');
        if (r.kind === 'campaign') {
          if (rows.some((x) => x.kind === 'campaign' && x.start < x.end && conflict(x, r)))
            throw Error('同じ効果またはイベントの開催期間が重なります。');
        } else {
          if (r.target !== 'all' && !(await tx.get(doc(db, 'opsRecipients', r.target))).exists())
            throw Error('登録のない宛先です。');
          tx.set(letter(r), {
            subject: r.title,
            letter: r.body,
            at: r.now ? serverTimestamp() : Timestamp.fromMillis(r.start),
            expiry: Timestamp.fromMillis(r.end),
            gems: r.gems,
            coins: r.coins,
            stone: r.stone,
          });
        }
        rows.push(r);
      }
      const recent = rows.filter((x) => x.end > now - 90 * day);
      tx.set(board, { payload: JSON.stringify(recent) });
      if (r.kind === 'campaign')
        tx.set(live, {
          payload: JSON.stringify(
            recent
              .filter((x) => x.kind === 'campaign' && x.start < x.end)
              .map((x) => ({
                ...x,
                body: x.send ? x.body : '',
                title: x.send ? x.title : EVENTS.find((e) => e.id === x.event)?.name || '期間限定',
              })),
          ),
        });
      tx.set(audit, { by: auth.currentUser.uid, at: serverTimestamp(), action: stop ? 'stop' : 'publish', record: r });
    });
    status(stop ? '停止しました。' : '登録しました。');
    await tab('list');
    scrollTo(0, 0);
  } catch (e) {
    failure(e);
    scrollTo(0, 0);
  } finally {
    busy = false;
    $('app').inert = false;
  }
}
async function historyList() {
  const list = $('history');
  list.textContent = '読み込み中…';
  const rows = rowsOf(await getDoc(board));
  list.textContent = rows.length ? '' : 'まだ配信がありません。';
  for (const r of rows.reverse()) {
    const c = add(list, 'article', '');
    const state = r.stopped
      ? '停止済み'
      : Date.now() < r.start
        ? '予約中'
        : Date.now() >= r.end
          ? '終了'
          : r.kind === 'mail'
            ? '送信済み'
            : '開催中';
    add(c, 'strong', state);
    add(c, 'p', describe(r));
    add(c, 'button', '複製').onclick = () => fill(r);
    if (state === '予約中' || state === '開催中')
      add(c, 'button', state === '予約中' ? '予約取消' : '停止').onclick = () => {
        if (confirm('「' + r.title + '」を停止しますか？')) commit(r, true);
      };
  }
}
