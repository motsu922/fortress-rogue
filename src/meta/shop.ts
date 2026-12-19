/**
 * ショップの進み方（Phaser なし・純粋な関数）。日付は呼ぶ側が 'YYYY-MM-DD' で渡す（日が変わると回数と品ぞろえが戻る）。DECISIONS 182。
 */
import { AD_DOUBLE, AD_GEMS, DAILY, FIRST_BUY_MULT, GEM_PRODUCTS, PACKS, STARTER_PACK } from '../data/shop';
import type { ShopBag, ShopCurrency } from '../data/shop';
import type { MaterialId } from '../data/materials';
import { PILOTS } from '../data/pilots';
import type { PilotId } from '../data/pilots';
import type { Rarity } from '../data/tanks';
import { Rng } from '../core/rng';
import { addGear, addMaterials } from './collection';
import type { SaveData } from './collection';
import type { GearItem } from './gear';

export interface ShopState {
  /** この日の記録（'YYYY-MM-DD'） */
  day: string;
  /** 今日、広告でダイヤをもらった回数 */
  adGems: number;
  /** 今日、勝ったあとの広告で報酬を2倍にした回数（DECISIONS 416） */
  adDouble?: number;
  /** 今日の品ぞろえのランク（広告で上がる） */
  grade: number;
  /** 今日買った日替わりの枠 */
  bought: number[];
  /** 今日買った強化パックの数 */
  packs: Record<string, number>;
  /** 一度でも買ったダイヤの商品（はじめての2倍の判定。日が変わっても消えない） */
  firstBuy: string[];
  /** 有償ダイヤ（お金で買った分。おまけ・はじめての2倍は無償）。ダイヤは無償から先に使う（資金決済法の記録。DECISIONS 299） */
  paid?: number;
  /** 受け取り済みのストアの取引 ID（同じ購入を二重に受け取らない。新しい順に最大100） */
  tx?: string[];
  /** スターターパックを買った（DECISIONS 421。日が変わっても消えない） */
  starter?: boolean;
  /** 生まれた年と月 'YYYY-MM'（年齢ごとの月の課金上限。最初の購入のときに一度だけ聞く。DECISIONS 478） */
  birth?: string;
  /** 使った金額を数えている月 'YYYY-MM' と、その月に使った金額（円） */
  spendMonth?: string;
  spent?: number;
}

export function todayKey(d: Date = new Date()): string {
  const p = (n: number) => String(n).padStart(2, '0');
  return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())}`;
}

const fresh = (day: string, keep?: ShopState): ShopState => ({
  day,
  adGems: 0,
  adDouble: 0,
  grade: 0,
  bought: [],
  packs: {},
  firstBuy: keep?.firstBuy ?? [],
  paid: keep?.paid ?? 0,
  tx: keep?.tx ?? [],
  ...(keep?.starter ? { starter: true } : {}),
  // 年齢と今月の課金の記録は日が変わっても残す（月が変わったら recordSpend が数え直す。DECISIONS 478）
  ...(keep?.birth ? { birth: keep.birth } : {}),
  ...(keep?.spendMonth ? { spendMonth: keep.spendMonth, spent: keep.spent ?? 0 } : {}),
});

export function sanitizeShop(raw: unknown): ShopState | undefined {
  if (!raw || typeof raw !== 'object') return undefined;
  const r = raw as Record<string, unknown>;
  const int = (v: unknown, lo: number, hi: number) => (typeof v === 'number' && Number.isFinite(v) ? Math.max(lo, Math.min(hi, Math.floor(v))) : lo);
  const day = typeof r.day === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(r.day) ? r.day : '';
  const packs: Record<string, number> = {};
  if (r.packs && typeof r.packs === 'object') for (const p of PACKS) packs[p.id] = int((r.packs as Record<string, unknown>)[p.id], 0, p.perDay);
  return {
    day,
    adGems: int(r.adGems, 0, AD_GEMS.perDay),
    adDouble: int(r.adDouble, 0, AD_DOUBLE.perDay),
    grade: int(r.grade, 0, DAILY.maxGrade),
    bought: Array.isArray(r.bought) ? [...new Set(r.bought.filter((n): n is number => Number.isInteger(n) && n >= 0 && n < DAILY.slots))] : [],
    packs,
    firstBuy: Array.isArray(r.firstBuy) ? r.firstBuy.filter((s): s is string => typeof s === 'string' && GEM_PRODUCTS.some((p) => p.id === s)) : [],
    paid: int(r.paid, 0, 1e9),
    tx: Array.isArray(r.tx) ? r.tx.filter((s): s is string => typeof s === 'string' && s.length > 0 && s.length < 200).slice(0, 100) : [],
    ...(r.starter === true ? { starter: true } : {}),
    ...(typeof r.birth === 'string' && /^\d{4}-(0[1-9]|1[0-2])$/.test(r.birth) ? { birth: r.birth } : {}),
    ...(typeof r.spendMonth === 'string' && /^\d{4}-\d{2}$/.test(r.spendMonth) ? { spendMonth: r.spendMonth, spent: int(r.spent, 0, 1e9) } : {}),
  };
}

/** 今日のショップの記録（日が変わっていれば回数と品ぞろえを戻す。はじめての購入の記録は残す） */
export function shopOf(save: SaveData, day: string): ShopState {
  const s = save.shop;
  if (!s || s.day !== day) save.shop = fresh(day, s);
  return save.shop!;
}

/** 有償ダイヤの残り（持っているダイヤより多くはならない） */
export function paidGems(save: SaveData): number {
  return Math.min(save.shop?.paid ?? 0, Math.max(0, save.gems));
}
/** ダイヤを使った後に呼ぶ：無償から先に使うので、有償の残りは「持っているダイヤ」を超えない分だけ減る */
export function settlePaidGems(save: SaveData): void {
  if (save.shop && (save.shop.paid ?? 0) > save.gems) save.shop.paid = Math.max(0, save.gems);
}

/** 文字列の種（日付から決まる） */
function hash(s: string): number {
  let h = 2166136261;
  for (let i = 0; i < s.length; i++) h = Math.imul(h ^ s.charCodeAt(i), 16777619);
  return h >>> 0;
}

export type DailyItem =
  | { slot: number; kind: 'gear'; pilot: PilotId; rarity: Rarity; price: number; currency: ShopCurrency }
  | { slot: number; kind: 'mat'; id: MaterialId; n: number; price: number; currency: ShopCurrency };

const pick = <T>(rng: Rng, a: readonly T[]): T => a[Math.floor(rng.next() * a.length) % a.length];
function pickRarity(rng: Rng, w: Record<Rarity, number>): Rarity {
  const tot = w.R + w.SR + w.SSR;
  let r = rng.next() * tot;
  for (const k of ['R', 'SR', 'SSR'] as Rarity[]) {
    if (r < w[k]) return k;
    r -= w[k];
  }
  return 'R';
}

/**
 * 今日の品ぞろえ（日付とランクで決まる。同じ日・同じランクなら同じ）。
 * 0・1＝装備品、2〜4＝素材のまとめ売り（金貨）、5＝英雄の書の特売（ダイヤ）
 */
export function dailyLineup(day: string, grade: number): DailyItem[] {
  const g = Math.max(0, Math.min(DAILY.maxGrade, grade));
  const off = 1 - DAILY.discount * g;
  // 何を並べるかは日付だけで決め、ランクは数・レアリティ・値段だけを変える（ランクを上げても品物が入れ替わらない）
  const rng = new Rng(hash(day));
  const pilots = Object.keys(PILOTS) as PilotId[];
  const out: DailyItem[] = [];
  for (let slot = 0; slot < 2; slot++) {
    const pilot = pick(rng, pilots);
    const roll = rng.next();
    const w = DAILY.gearWeights[g];
    const rarity = pickRarity(new Rng(Math.floor(roll * 1e9)), w);
    out.push({ slot, kind: 'gear', pilot, rarity, price: Math.round((DAILY.gearPrice[rarity] * off) / 10) * 10, currency: 'coins' });
  }
  const mats = [...DAILY.materials];
  for (let slot = 2; slot < 5; slot++) {
    const m = mats.splice(Math.floor(rng.next() * mats.length) % mats.length, 1)[0];
    const n = m.n[g];
    out.push({ slot, kind: 'mat', id: m.id, n, price: Math.round((m.unit * n * off) / 10) * 10, currency: 'coins' });
  }
  out.push({ slot: 5, kind: 'mat', id: DAILY.special.id, n: DAILY.special.n[g], price: DAILY.special.gems[g], currency: 'gems' });
  return out;
}

const wallet = (save: SaveData, c: ShopCurrency) => (c === 'gems' ? save.gems : save.coins);
function pay(save: SaveData, c: ShopCurrency, n: number): boolean {
  if (wallet(save, c) < n) return false;
  if (c === 'gems') {
    save.gems -= n;
    settlePaidGems(save);
  } else save.coins -= n;
  return true;
}
export function giveBag(save: SaveData, bag: ShopBag): void {
  const { coins, gems, ...mats } = bag;
  if (coins) save.coins += coins;
  if (gems) save.gems += gems;
  addMaterials(save, mats);
}

/** 広告を見終えた：ダイヤを受け取る。今日の回数を使い切っていれば 0 */
export function claimAdGems(save: SaveData, day: string): number {
  const s = shopOf(save, day);
  if (s.adGems >= AD_GEMS.perDay) return 0;
  s.adGems++;
  save.gems += AD_GEMS.amount;
  return AD_GEMS.amount;
}

/** 勝ったあとの報酬2倍：今日あと何回できるか */
export function adDoubleLeft(save: SaveData, day: string): number {
  return Math.max(0, AD_DOUBLE.perDay - (shopOf(save, day).adDouble ?? 0));
}

/** 広告を見終えた：その戦闘の金貨と素材をもう一度受け取る（報酬2倍）。今日の回数を使い切っていれば false */
export function claimAdDouble(save: SaveData, day: string, coins: number, mats: Partial<Record<MaterialId, number>>): boolean {
  const s = shopOf(save, day);
  if ((s.adDouble ?? 0) >= AD_DOUBLE.perDay) return false;
  s.adDouble = (s.adDouble ?? 0) + 1;
  if (coins > 0) save.coins += coins;
  addMaterials(save, mats);
  return true;
}

/** 広告を見終えた：品ぞろえのランクを1つ上げる（買った枠はそのまま）。上げられなければ false */
export function upgradeDaily(save: SaveData, day: string): boolean {
  const s = shopOf(save, day);
  if (s.grade >= DAILY.maxGrade) return false;
  s.grade++;
  return true;
}

/**
 * ダイヤの購入が済んだ（ストアの支払いが終わってから呼ぶ）：受け取ったダイヤ。
 * txId（ストアの取引 ID）を渡すと、同じ取引は二度受け取らない（0 を返す）。
 * 値段の分（gems）は有償、おまけ・はじめての2倍の分は無償として数える。
 */
export function grantGemProduct(save: SaveData, day: string, productId: string, txId?: string): number {
  const p = GEM_PRODUCTS.find((q) => q.id === productId);
  if (!p && productId !== STARTER_PACK.id) return 0;
  const s = shopOf(save, day);
  s.tx ??= [];
  if (txId) {
    if (s.tx.includes(txId)) return 0;
    s.tx.unshift(txId);
    s.tx.length = Math.min(s.tx.length, 100);
  }
  recordSpend(s, day, productId);
  // スターターパック：ダイヤ・SSR確定召喚券・素材と金貨（支払い済みなら、買ったことがあっても受け取る。DECISIONS 421）
  if (!p) {
    s.starter = true;
    save.gems += STARTER_PACK.gems;
    s.paid = (s.paid ?? 0) + STARTER_PACK.gems;
    save.ssrTickets = (save.ssrTickets ?? 0) + STARTER_PACK.ssrTickets;
    giveBag(save, STARTER_PACK.items);
    return STARTER_PACK.gems;
  }
  const first = !s.firstBuy.includes(p.id);
  const n = p.gems * (first ? FIRST_BUY_MULT : 1) + p.bonus;
  if (first) s.firstBuy.push(p.id);
  save.gems += n;
  s.paid = (s.paid ?? 0) + p.gems;
  return n;
}

/** 買った金額を今月の分に足す（年齢ごとの月の課金上限。判定は meta/spendLimit.ts。DECISIONS 478） */
function recordSpend(s: ShopState, day: string, productId: string): void {
  const yen = productId === STARTER_PACK.id ? STARTER_PACK.yen : GEM_PRODUCTS.find((q) => q.id === productId)?.yen;
  if (!yen) return;
  const m = day.slice(0, 7);
  if (s.spendMonth !== m) {
    s.spendMonth = m;
    s.spent = 0;
  }
  s.spent = (s.spent ?? 0) + yen;
}

/** スターターパックをまだ買えるか（1つのセーブで1回だけ） */
export const starterAvailable = (save: SaveData): boolean => !save.shop?.starter;

export function packLeft(save: SaveData, day: string, packId: string): number {
  const p = PACKS.find((q) => q.id === packId);
  return p ? p.perDay - (shopOf(save, day).packs[packId] ?? 0) : 0;
}
export function buyPack(save: SaveData, day: string, packId: string): boolean {
  const p = PACKS.find((q) => q.id === packId);
  if (!p || packLeft(save, day, packId) <= 0 || !pay(save, 'gems', p.price)) return false;
  const s = shopOf(save, day);
  s.packs[p.id] = (s.packs[p.id] ?? 0) + 1;
  giveBag(save, p.items);
  return true;
}

/** 日替わりの1品を買う。装備品なら新しい装備を返す */
export function buyDaily(save: SaveData, day: string, slot: number): { ok: boolean; gear?: GearItem } {
  const s = shopOf(save, day);
  const it = dailyLineup(day, s.grade).find((x) => x.slot === slot);
  if (!it || s.bought.includes(slot) || !pay(save, it.currency, it.price)) return { ok: false };
  s.bought.push(slot);
  if (it.kind === 'gear') return { ok: true, gear: addGear(save, it.pilot, new Rng(hash(`${day}:${slot}:${save.nextGearUid}`)), it.rarity, DAILY.gearLv) };
  addMaterials(save, { [it.id]: it.n });
  return { ok: true };
}
