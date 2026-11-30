import { GACHA } from '../data/gacha';
import { newSave, sanitizeSave, unlockAllHeroes } from './collection';
import type { SaveData } from './collection';
import { notifyStored } from '../platform/storageHook';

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

export function persist(): void {
  try {
    const json = JSON.stringify(save);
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
