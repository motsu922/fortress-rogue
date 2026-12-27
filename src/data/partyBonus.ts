import { heroTypeOf } from './heroTypes';
import type { TankId } from './tanks';

/**
 * 編成ボーナス（DECISIONS 763〜765、数値は仮）。3人のタイプの組み合わせで、どれか1つが付く。対戦では付かない。
 * power：与えるダメージの倍率、skill：そのうち技だけの倍率、take：受けるダメージの倍率、
 * regen：立っている全員が毎秒回復する割合（最大HP）、start：最初に増えるエネルギー、heal：敵を1体倒すごとに全員が回復する割合（最大HP）
 */
export interface PartyBonus {
  name: string; need: string; text: string;
  power?: number; skill?: number; take?: number; regen?: number; start?: number; heal?: number;
}
export const PARTY_BONUS = {
  rush: { name: '猛攻', need: '攻撃・特殊だけの3人', text: '攻撃1.4倍・敵を倒すと全員8%回復', power: 1.4, heal: .08 },
  wall: { name: '鉄壁', need: '守護2人以上', text: '受けるダメージ15%減・攻撃1.2倍', power: 1.2, take: .85 },
  bless: { name: '祝福', need: '支援2人以上', text: '攻撃1.3倍・毎秒HPが1%回復', power: 1.3, regen: .01 },
  trick: { name: '奇策', need: '特殊2人と、守護か支援1人', text: '技の威力1.4倍', skill: 1.4 },
  escort: { name: '護衛', need: '攻撃・特殊2人と、守護か支援1人', text: '攻撃1.25倍・敵を倒すと全員6%回復', power: 1.25, heal: .06 },
  royal: { name: '王道', need: '守護・支援・攻撃か特殊が1人ずつ', text: '最初からエネルギー+3', start: 3 },
} as const satisfies Record<string, PartyBonus>;
export type BonusKey = keyof typeof PARTY_BONUS;

export function bonusKeyOf(ids: readonly string[]): BonusKey | undefined {
  if (ids.length !== 3) return undefined;
  const n = { attack: 0, guard: 0, support: 0, special: 0 };
  for (const id of ids) {
    const type = heroTypeOf(id as TankId);
    if (!type) return undefined;
    n[type]++;
  }
  if (n.guard + n.support === 0) return 'rush';
  if (n.guard >= 2) return 'wall';
  if (n.support >= 2) return 'bless';
  if (n.guard && n.support) return 'royal';
  return n.special === 2 ? 'trick' : 'escort';
}
export function partyBonus(ids: readonly string[]): PartyBonus | undefined {
  const key = bonusKeyOf(ids);
  return key && PARTY_BONUS[key];
}
export const bonusLine = (b: PartyBonus) => `${b.name}：${b.text}`;
