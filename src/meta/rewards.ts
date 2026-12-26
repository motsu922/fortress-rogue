import type { Difficulty, UnitStats } from '../core/types';
import { REWARDS } from '../data/gacha';

/** 戦闘報酬（金貨）の計算 */
export function battleReward(victory: boolean, difficulty: Difficulty, enemyCount: number, stats: Pick<UnitStats, 'kills'>): number {
  const base = victory ? REWARDS.victory : REWARDS.defeat;
  const mult = REWARDS.difficultyMult[difficulty] * (1 + REWARDS.perEnemyExtra * Math.max(0, enemyCount - 1));
  return Math.round(base * mult + stats.kills * REWARDS.perKill);
}
