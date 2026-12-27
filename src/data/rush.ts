import { heroTypeOf } from './heroTypes';
import type { TankId } from './tanks';

/**
 * 猛攻（DECISIONS 763、数値は仮）。守護も支援も入れず、攻撃・特殊タイプだけで3人組むと付く。
 * 守りと回復の代わりに、押し切って勝つための決まり。対戦では付かない。
 * power：与えるダメージの倍率、heal：敵を1体倒すごとに、立っている全員が回復する割合（最大HP）
 */
export const RUSH = { size: 3, power: 1.4, heal: .08 } as const;

export const RUSH_TEXT = `猛攻：攻撃${RUSH.power}倍・敵を倒すと全員${Math.round(RUSH.heal * 100)}%回復`;

export function hasRush(ids: readonly string[]): boolean {
  return ids.length === RUSH.size && ids.every(id => ['attack', 'special'].includes(heroTypeOf(id as TankId) ?? ''));
}
