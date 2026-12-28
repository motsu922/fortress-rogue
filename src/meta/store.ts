import { isArtisan } from '../data/workshop';
import { GACHA } from '../data/gacha';
import { TANKS } from '../data/tanks';
import type { TankId } from '../data/tanks';
import { addUnit, assignHero, newSave, sanitizeSave, unlockAllHeroes } from './collection';
import type { SaveData } from './collection';
import { notifyStored } from '../platform/storageHook';
import { convertSpares } from './orb';

import type { CloudLink } from './cloudSave';

const KEY = 'fortress-rogue.save.v1';
const BEFORE_SOULS = KEY + '.before-souls';
let needsSave = false;
let revision = 0;
// 端末専用。通信前に終了しても旧IDを再利用しない。クラウドの進行とは独立。
export let mailResetPending = false;
export let mailGeneration = 0;
export function finishMailReset() {
  mailResetPending = false;
  persist();
}
export let cloudLink: CloudLink | undefined;
let onSaved: (() => void) | undefined;
export function observeSaves(fn: () => void) { onSaved = fn; }
export function storedGame(): SaveData {
  const raw = localStorage.getItem(KEY);
  if (!raw) throw Error('保存なし');
  return JSON.parse(raw) as SaveData;
}

/** 所持データの保存先（ブラウザの localStorage。使えない環境ではメモリ上のみ） */
function load(): SaveData {
  try {
    const raw = localStorage.getItem(KEY);
    if (raw) {
      const old = JSON.parse(raw) as Partial<SaveData> & { revision?: number; cloud?: CloudLink };
      mailResetPending = (old as { mailResetPending?: boolean })?.mailResetPending === true;
      if (typeof old?.revision === 'number' && Number.isSafeInteger(old.revision)) revision = Math.max(0, old.revision);
      const loaded = sanitizeSave(old,Date.now());
      if(loaded.artisans?.length && !old.artisans?.length) needsSave=true;
      // 旧版で同じ英雄を複数育てた場合の振り分けを端末内に一度だけ控える。
      if (Array.isArray(old?.units) && new Set(old.units.map(u => u?.tank)).size < old.units.length) {
        needsSave = true;
        try {
          if (!localStorage.getItem(BEFORE_SOULS)) localStorage.setItem(BEFORE_SOULS, JSON.stringify({ units: old.units, team: old.team, autoUnits: old.autoUnits }));
        } catch { /* 控えを保存できなくても、読み込んだデータはそのまま使う */ }
      }
      if (typeof old.cloud?.uid === 'string' && typeof old.cloud.stamp === 'string') cloudLink = old.cloud;
      return loaded;
    }
  } catch {
    /* noop */
  }
  return newSave();
}

export const save: SaveData = load();
// お試し：すべてのキャラクターを使えるようにする（data/gacha.ts の unlockAllHeroes）
if (GACHA.unlockAllHeroes && unlockAllHeroes(save) > 0) needsSave = true;
/**
 * 試遊（DECISIONS 363）：URL に ?trial=flower_fairy（カンマ区切りで複数）を付けると、練り直し中のキャラを1体ずつ手持ちに加える。
 * 保存はしない（persist で練り直し中のキャラを手持ちから外して書く）ので、付けずに開けば元どおり。
 */
// 公開ページでは URL の ? が中のゲームまで届かないことがあるので、ビルド時の VITE_TRIAL でも指定できる（DECISIONS 368）
const TRIAL_SRC = (typeof location !== 'undefined' ? new URLSearchParams(location.search).get('trial') : null) ?? (import.meta.env?.VITE_TRIAL as string | undefined) ?? '';
// 召喚に戻ったキャラも試遊できる（DECISIONS 398）。持っていなければ仮に加え、保存はしない
const TRIAL = TRIAL_SRC.split(',').filter((id) => { const d = TANKS[id as TankId]; return !!d && !d.monster && !d.retired && !isArtisan(id); });
/** 試遊の前の編成（保存はこちらを書く） */
const TEAM_BEFORE_TRIAL = TRIAL.length ? save.team.map((s) => ({ ...s })) : null;
/** 試遊のために仮に加えたキャラ（保存しない） */
const TRIAL_ADDED = new Set<string>();
// 試遊のキャラは編成の先頭から入れる（すぐ戦って確かめられるように）
TRIAL.forEach((id, i) => {
  let u = save.units.find((x) => x.tank === id);
  if (!u) {
    u = addUnit(save, id as TankId);
    TRIAL_ADDED.add(u.uid);
  }
  assignHero(save, u.uid, i, Date.now());
});

export function persist(): boolean {
  try {
    // 試遊で加えた練り直し中のキャラは保存しない（編成に入れていたら外す）
    const units = save.units.filter((u) => !TANKS[u.tank]?.shelved && !TRIAL_ADDED.has(u.uid));
    const data = units.length === save.units.length ? save : { ...save, units, team: TEAM_BEFORE_TRIAL ?? save.team };
    const json = JSON.stringify({ ...data, cloud: cloudLink, revision: ++revision, mailResetPending: mailResetPending || undefined });
    // 片方の容量不足でももう片方には書く。購入処理は両方の成功を確認する。
    const queued = notifyStored(KEY, json);
    localStorage.setItem(KEY, json);
    if (cloudLink && queued) onSaved?.();
    return queued;
  } catch {
    return false;
  }
}

/** 進行とクラウドの世代を同じ保存に書き、失敗したら元の進行に戻す。 */
export function changeCloud(link?: CloudLink, restored?: SaveData): boolean {
  const before = { ...save }, old = cloudLink;
  const replace = (next: SaveData) => {
    for (const k of Object.keys(save)) Reflect.deleteProperty(save, k);
    Object.assign(save, next);
  };
  if (restored) replace(restored);
  cloudLink = link;
  if (persist()) return true;
  cloudLink = old;
  replace(before);
  persist();
  return false;
}

/**
 * 所持データの初期化（設定の「データをリセット」。DECISIONS 435）。進み具合も買ったダイヤ・アイテムもすべて消して始めからにする。
 * 買い物の記録（受け取り済みの取引・はじめての2倍・スターターパック・生まれた年と月・今月使った金額）だけは残す：同じ購入を二重に受け取らないため、
 * はじめての特典は一度きりのため、月の課金上限をリセットで外せないようにするため。音や画質の設定は残す。
 */
export function resetSave(): void {
  mailGeneration++;
  mailResetPending = true;
  cloudLink = undefined;
  try { localStorage.removeItem(BEFORE_SOULS); } catch { /* 保存不可 */ }
  const shop = save.shop;
  // 前の保存にだけあった項目（ストーリー・ショップなど）も残さないように、いったん全部消してから入れ直す
  for (const k of Object.keys(save)) delete (save as unknown as Record<string, unknown>)[k];
  Object.assign(save, newSave());
  // 年齢と今月使った金額も残す：リセットで月の課金上限（DECISIONS 478）を数え直せないように
  if (shop) save.shop = { day: '', adGems: 0, adDouble: 0, grade: 0, bought: [], packs: {}, firstBuy: [...(shop.firstBuy ?? [])], paid: 0, tx: [...(shop.tx ?? [])], ...(shop.starter ? { starter: true } : {}),
    ...(shop.birth ? { birth: shop.birth } : {}), ...(shop.spendMonth ? { spendMonth: shop.spendMonth, spent: shop.spent ?? 0 } : {}) };
  // お試し中はすべての英雄を使える（data/gacha.ts の unlockAllHeroes）
  if (GACHA.unlockAllHeroes) unlockAllHeroes(save);
  persist();
}

// 試遊用の定数を初期化してから移行結果を保存する。
if (!save.orb?.migrated) {
  convertSpares(save);
  needsSave = true;
}
if (needsSave) persist();
