/**
 * 強化：戦闘で手に入る素材を使って、英雄（書→経験値）と装備品（強化石・輝石→強化値 +1〜+10）を強くする。
 * どれも純粋な関数（セーブを受け取って書き換える）。乱数は戦闘の種から作る（決定論的）。DECISIONS 174。
 */
import { noteDaily } from './daily';
import { Rng } from '../core/rng';
import { chapterOf } from '../data/story';
import type { Difficulty } from '../core/types';
import { BOOKS, MATERIALS, MATERIAL_DROP, MATERIAL_LIST } from '../data/materials';
import type { MaterialId } from '../data/materials';
import { addMaterials, gearById, materialCount } from './collection';
import type { HeroUnit, SaveData } from './collection';
import { enhanceCost, gearPlus } from './gear';
import { giveXp, levelFromXp, maxLevel, PROGRESSION, unitLevel, xpForLevel } from './progression';

export type MaterialBag = Partial<Record<MaterialId, number>>;

export interface BattleLoot {
  win: boolean;
  difficulty: Difficulty;
  /** 味方が倒した敵の数 */
  kills: number;
  /** ライバル冒険者入りの強敵 */
  elite?: boolean;
  boss?: boolean;
  storyId?: string;
}

function addBag(out: MaterialBag, add: MaterialBag, times = 1): void {
  for (const [k, v] of Object.entries(add) as [MaterialId, number][]) out[k] = (out[k] ?? 0) + v * times;
}

/** 戦闘で手に入る素材（同じ戦闘なら同じ物） */
export function battleMaterials(seed: number, loot: BattleLoot): MaterialBag {
  const out: MaterialBag = {};
  const part = loot.storyId ? chapterOf(loot.storyId)?.part : undefined;
  const books = part ? MATERIAL_DROP.storyBooks[part - 1] : undefined;
  addBag(out, loot.win ? MATERIAL_DROP.win[loot.difficulty] : MATERIAL_DROP.lose);
  if (loot.win && loot.boss) addBag(out, MATERIAL_DROP.boss);
  if (loot.win && books) {
    for (const id of BOOKS) delete out[id];
    addBag(out, books.win);
    if (loot.boss) addBag(out, books.boss);
  }
  if (loot.win && loot.elite) addBag(out, MATERIAL_DROP.elite);
  const rng = new Rng(((seed >>> 0) ^ 0x5bd1e995) >>> 0);
  for (let i = 0; i < loot.kills; i++) {
    // 確率が0でも抽選の順序は変えず、同じ種の石の内訳を保つ。
    for (const [k, p] of Object.entries(MATERIAL_DROP.perKill) as [MaterialId, number][]) {
      const chance = books && k === 'book_m' ? books.perKillM : p;
      if (rng.next() < chance) out[k] = (out[k] ?? 0) + 1;
    }
  }
  // 表示の順（素材の一覧の順）にそろえる
  const sorted: MaterialBag = {};
  for (const m of MATERIAL_LIST) if (out[m.id]) sorted[m.id] = out[m.id];
  return sorted;
}

/** 今の最大レベルまでに足りない経験値 */
export function xpToCap(u: HeroUnit): number {
  return Math.max(0, xpForLevel(maxLevel(u)) - u.xp);
}
/** 最大レベルまでにこの書が何冊いるか（端数は切り上げ） */
export function booksToCap(u: HeroUnit, book: MaterialId): number {
  const xp = MATERIALS[book].xp ?? 0;
  return xp > 0 ? Math.ceil(xpToCap(u) / xp) : 0;
}
export function canUseBook(save: SaveData, u: HeroUnit, book: MaterialId): boolean {
  return BOOKS.includes(book) && materialCount(save, book) > 0 && xpToCap(u) > 0;
}

/** 次のスキルポイントまで。経験値の超過が最小、同点なら冊数が最小になる組み合わせ。 */
export function planSkillPoint(save: SaveData, u: HeroUnit) {
  const step=PROGRESSION.levelsPerPoint, cap=maxLevel(u);
  const goal=(Math.floor(unitLevel(u)/step)+1)*step;
  if (goal>cap) return;
  const need=xpForLevel(goal)-u.xp;
  const [s,m,l]=BOOKS.map(book=>({book,xp:MATERIALS[book].xp!,have:materialCount(save,book)}));
  const missing=Math.max(0,need-s.have*s.xp-m.have*m.xp-l.have*l.xp);
  let best: {xp:number;total:number;counts:number[]} | undefined;
  if (!missing) {
    // 大・中の書は目標に届く冊数までで十分。残りを最小の書で埋める。
    for (let k=0;k<=Math.min(l.have,Math.ceil(need/l.xp));k++) {
      const rest=Math.max(0,need-k*l.xp);
      for (let j=0;j<=Math.min(m.have,Math.ceil(rest/m.xp));j++) {
        const i=Math.max(0,Math.ceil((rest-j*m.xp)/s.xp));
        if (i>s.have) continue;
        const xp=i*s.xp+j*m.xp+k*l.xp,total=i+j+k;
        if (!best || xp<best.xp || xp===best.xp && total<best.total) best={xp,total,counts:[i,j,k]};
      }
    }
  }
  const items=BOOKS.map((book,i)=>({book,count:best?.counts[i]??0})).filter(item=>item.count>0);
  const to=levelFromXp(u.xp+(best?.xp??0),cap);
  return { goal,need,missing,items,to,total:best?.total??0,points:Math.floor(to/step)-Math.floor(unitLevel(u)/step) };
}

/** 訓練の精算や所持数の変化で必要な書が変わっていれば、使わずに画面を更新する。 */
export function usePointBooks(save: SaveData, u: HeroUnit, shown: NonNullable<ReturnType<typeof planSkillPoint>>) {
  const current=planSkillPoint(save,u);
  if (!current?.total || current.goal!==shown.goal || current.to!==shown.to || current.items.length!==shown.items.length ||
      current.items.some((v,i)=>v.book!==shown.items[i].book || v.count!==shown.items[i].count)) return false;
  for (const {book,count} of current.items) useBooks(save,u,book,count);
  return true;
}

/** おまかせ強化の内訳。表示と確定に同じ冊数を使い、上限を超えた経験値は含めない。 */
export function planBooks(save: SaveData, u: HeroUnit) {
  const items: { book: MaterialId; count: number }[] = [];
  const limit = xpToCap(u);
  let xp = 0, total = 0;
  for (const book of BOOKS) {
    if (xp >= limit) break;
    const value = MATERIALS[book].xp ?? 0;
    if (value <= 0) continue;
    const count = Math.min(materialCount(save, book), Math.ceil((limit - xp) / value));
    if (count <= 0) continue;
    items.push({ book, count });
    total += count;
    xp += count * value;
  }
  return { items, total, xp: Math.min(xp, limit) };
}

/**
 * 書を使う（count 冊。持っている数と最大レベルまでの必要数で止まる）。
 * 戻り値：使った冊数・与えた経験値・レベルの変化。
 */
export function useBooks(save: SaveData, u: HeroUnit, book: MaterialId, count = 1): { used: number; xp: number; from: number; to: number } {
  const from = unitLevel(u);
  if (!canUseBook(save, u, book)) return { used: 0, xp: 0, from, to: from };
  const used = Math.max(0, Math.min(Math.floor(count), materialCount(save, book), booksToCap(u, book)));
  const before = u.xp;
  giveXp(u, used * (MATERIALS[book].xp ?? 0));
  addMaterials(save, { [book]: -used });
  if (used > 0) noteDaily(save, 'enhance');
  return { used, xp: u.xp - before, from, to: unitLevel(u) };
}

/** 装備品を強化できるか（素材・金貨が足りる。最大なら不可） */
export function canEnhanceGear(save: SaveData, uid: string): boolean {
  const g = gearById(save, uid);
  const c = g ? enhanceCost(g) : null;
  return !!c && materialCount(save, 'stone') >= c.stone && materialCount(save, 'gem') >= c.gem && save.coins >= c.coins;
}
/** 装備品を1段強化する（成功で新しい強化値、できなければ null。失敗はしない） */
export function enhanceGear(save: SaveData, uid: string): number | null {
  const g = gearById(save, uid);
  const c = g ? enhanceCost(g) : null;
  if (!g || !c || !canEnhanceGear(save, uid)) return null;
  addMaterials(save, { stone: -c.stone, gem: -c.gem });
  save.coins -= c.coins;
  g.plus = gearPlus(g) + 1;
  noteDaily(save, 'enhance');
  return g.plus;
}
