/**
 * 年齢ごとの月の課金上限の判定（Phaser なし・純粋な関数。DECISIONS 478）。
 * 生まれた年と月（'YYYY-MM'）は最初の購入のときに一度だけ聞き、ショップの記録（save.shop）に残す。
 * 使った金額は受け取りのとき（meta/shop.ts の grantGemProduct）に月（'YYYY-MM'）ごとに数え、月が変わると 0 に戻る。
 * 金額は data/shop の円（ストアの値段ではなく）で数える。
 */
import { SPEND_LIMIT } from '../data/spendLimit';
import type { SaveData } from './collection';
import { shopOf } from './shop';

const BIRTH_RE = /^(\d{4})-(\d{2})$/;

/** 'YYYY-MM' として正しいか（月は 1〜12） */
export function validBirth(s: unknown): s is string {
  if (typeof s !== 'string') return false;
  const m = BIRTH_RE.exec(s);
  return !!m && +m[2] >= 1 && +m[2] <= 12;
}

/**
 * その日の満年齢。日まではわからないので、生まれた月のあいだはまだ誕生日の前として数える（上限は低いほうになる）
 */
export function ageOn(birth: string, day: string): number {
  const [by, bm] = birth.split('-').map(Number);
  const y = +day.slice(0, 4);
  const m = +day.slice(5, 7);
  return y - by - (m <= bm ? 1 : 0);
}

/** その年齢の1か月の上限（円）。上限なしなら null */
export function capForAge(age: number): number | null {
  for (const b of SPEND_LIMIT.bands) if (age <= b.maxAge) return b.yen;
  return null;
}

export const isMinor = (age: number): boolean => age < SPEND_LIMIT.adultAge;

const monthOf = (day: string) => day.slice(0, 7);

/** 今月使った金額（円） */
export function spentThisMonth(save: SaveData, day: string): number {
  const s = save.shop;
  return s && s.spendMonth === monthOf(day) ? s.spent ?? 0 : 0;
}

export interface SpendInfo {
  /** 年齢をまだ聞いていない */
  needAge: boolean;
  age: number | null;
  /** 1か月の上限（円）。上限なし・まだわからないなら null */
  cap: number | null;
  spent: number;
  /** 今月のこり（円）。上限なしなら null */
  left: number | null;
  minor: boolean;
}

export function spendInfo(save: SaveData, day: string): SpendInfo {
  const birth = save.shop?.birth;
  const spent = spentThisMonth(save, day);
  if (!validBirth(birth)) return { needAge: true, age: null, cap: null, spent, left: null, minor: false };
  const age = ageOn(birth, day);
  const cap = capForAge(age);
  return { needAge: false, age, cap, spent, left: cap === null ? null : Math.max(0, cap - spent), minor: isMinor(age) };
}

export type SpendCheck = 'ok' | 'needAge' | 'over';

/** この金額を買ってよいか（保護者の確認は画面の側で、未成年なら毎回聞く） */
export function checkSpend(save: SaveData, day: string, yen: number): SpendCheck {
  const i = spendInfo(save, day);
  if (i.needAge) return 'needAge';
  if (i.left !== null && yen > i.left) return 'over';
  return 'ok';
}

/** 生まれた年と月を決める（一度だけ。もう決まっていれば変えずに false） */
export function setBirth(save: SaveData, day: string, birth: string): boolean {
  if (!validBirth(birth)) return false;
  const s = shopOf(save, day);
  if (validBirth(s.birth)) return false;
  s.birth = birth;
  return true;
}

/** 来月の1日（'M月1日'。上限に届いたときの「いつ戻るか」） */
export function resetLabel(day: string): string {
  const m = +day.slice(5, 7);
  return `${(m % 12) + 1}月1日`;
}

/** 生まれた年のダイヤルの範囲と最初の位置 */
export function birthDial(day: string): { min: number; max: number; start: number } {
  const y = +day.slice(0, 4);
  return { min: y - SPEND_LIMIT.oldest, max: y, start: y - SPEND_LIMIT.dialStartAgo };
}
