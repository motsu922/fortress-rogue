import { GACHA } from '../data/gacha';
import { TANKS } from '../data/tanks';
import type { TankId } from '../data/tanks';
import { addUnit, newSave, sanitizeSave, unlockAllHeroes } from './collection';
import type { SaveData } from './collection';
import { notifyStored } from '../platform/storageHook';
import { convertSpares } from './orb';

const KEY = 'fortress-rogue.save.v1';

/** 所持データの保存先（ブラウザの localStorage。使えない環境ではメモリ上のみ） */
function load(): SaveData {
  try {
    const raw = localStorage.getItem(KEY);
    if (raw) return sanitizeSave(JSON.parse(raw));
  } catch {
    /* noop */
  }
  return newSave();
}

export const save: SaveData = load();
// お試し：すべてのキャラクターを使えるようにする（data/gacha.ts の unlockAllHeroes）
if (GACHA.unlockAllHeroes && unlockAllHeroes(save) > 0) persist();
/**
 * 試遊（DECISIONS 363）：URL に ?trial=flower_fairy（カンマ区切りで複数）を付けると、練り直し中のキャラを1体ずつ手持ちに加える。
 * 保存はしない（persist で練り直し中のキャラを手持ちから外して書く）ので、付けずに開けば元どおり。
 */
// 公開ページでは URL の ? が中のゲームまで届かないことがあるので、ビルド時の VITE_TRIAL でも指定できる（DECISIONS 368）
const TRIAL_SRC = (typeof location !== 'undefined' ? new URLSearchParams(location.search).get('trial') : null) ?? (import.meta.env?.VITE_TRIAL as string | undefined) ?? '';
// 召喚に戻ったキャラも試遊できる（DECISIONS 398）。持っていなければ仮に加え、保存はしない
const TRIAL = TRIAL_SRC.split(',').filter((id) => { const d = TANKS[id as TankId]; return !!d && !d.monster && !d.retired; });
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
  if (save.team[i]) save.team[i] = { ...save.team[i], tank: u.tank, unit: u.uid };
});

export function persist(): void {
  try {
    // 試遊で加えた練り直し中のキャラは保存しない（編成に入れていたら外す）
    const units = save.units.filter((u) => !TANKS[u.tank]?.shelved && !TRIAL_ADDED.has(u.uid));
    const json = JSON.stringify(units.length === save.units.length ? save : { ...save, units, team: TEAM_BEFORE_TRIAL ?? save.team });
    localStorage.setItem(KEY, json);
    notifyStored(KEY, json);
  } catch {
    /* 保存不可でもプレイは継続 */
  }
}

export function resetSave(): void {
  Object.assign(save, newSave());
  persist();
}

// 前からいた溢れたキャラ（育て切ったキャラの手を付けていない同名）を一度だけオーブの欠片に変える（DECISIONS 419）。
// persist が試遊の定数を使うので、それを作った後（ファイルの最後）で行う
if (!save.orb?.migrated) {
  convertSpares(save);
  persist();
}
