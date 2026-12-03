/**
 * 連鎖の相性（DECISIONS 162）。編成の3人で、誰の弾が誰を通ると何が起きるかを見積もる（画面の表示用・純粋関数）。
 * 撃つ人の向き不向き（まっすぐ飛ぶ銃は味方を通しやすい・山なりの弓や魔法はやや通しにくい・剣はほぼ撃たない）
 * × 通る味方の連鎖の強さ（R＜SR＜SSR）。
 */
import { linkFor, linkShort, LINK_TIER_NAME } from '../data/links';
import type { LinkDef, LinkTier } from '../data/links';
import { TANKS } from '../data/tanks';
import type { TankDef, TankId } from '../data/tanks';
import { WEAPONS } from '../data/weapons';

/** 撃つ人の向き不向き（0〜1） */
export function shooterFactor(def: TankDef): number {
  const shots = def.weapons.filter((w) => {
    const d = WEAPONS[w];
    return !(d.melee || d.leap || d.guard || d.instant || d.revive);
  });
  if (!shots.length) return 0;
  const base = def.base ?? def.id;
  if (base === 'phantom_mirage') return 1;
  if (base === 'guardian' || base === 'phantom') return 0.35;
  return 0.7;
}

export const CHAIN_VALUE: Record<LinkTier, number> = { R: 1, SR: 1.6, SSR: 2.4 };

export interface SynergyPair {
  shooter: TankId;
  ally: TankId;
  link: LinkDef;
  tier: LinkTier;
  score: number;
  text: string;
}

export function teamSynergy(team: TankId[]): { stars: number; score: number; pairs: SynergyPair[] } {
  const pairs: SynergyPair[] = [];
  for (const a of team)
    for (const b of team) {
      if (a === b && team.indexOf(a) === team.lastIndexOf(a)) continue;
      const da = TANKS[a];
      const db = TANKS[b];
      const l = linkFor(db.id, db.base);
      if (!l) continue;
      const tier = (db.rarity ?? 'R') as LinkTier;
      const score = shooterFactor(da) * CHAIN_VALUE[tier];
      if (score <= 0) continue;
      pairs.push({ shooter: a, ally: b, link: l, tier, score, text: `${LINK_TIER_NAME[tier]}「${l.name}」${linkShort(l)}${l.awaken ? `＋覚醒「${l.awaken.name}」` : ''}` });
    }
  pairs.sort((x, y) => y.score - x.score);
  // 1人の弾に乗るのは2人まで：撃つ人ごとに上位2つだけ数える
  const per = new Map<TankId, number>();
  let score = 0;
  for (const p of pairs) {
    const n = per.get(p.shooter) ?? 0;
    if (n >= 2) continue;
    per.set(p.shooter, n + 1);
    score += p.score;
  }
  const stars = Math.max(1, Math.min(5, Math.round(score / 2.2)));
  return { stars, score, pairs };
}
