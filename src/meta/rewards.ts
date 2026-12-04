import type { Difficulty, UnitStats } from '../core/types';
import { GEMS, REWARDS } from '../data/gacha';

/** 戦闘報酬（金貨）の計算 */
export function battleReward(victory: boolean, difficulty: Difficulty, enemyCount: number, stats: Pick<UnitStats, 'perfectHits' | 'kills'>): number {
  const base = victory ? REWARDS.victory : REWARDS.defeat;
  const mult = REWARDS.difficultyMult[difficulty] * (1 + REWARDS.perEnemyExtra * Math.max(0, enemyCount - 1));
  return Math.round(base * mult + stats.perfectHits * REWARDS.perPerfect + stats.kills * REWARDS.perKill);
}

/** 自由戦闘のダイヤ（勝ったときだけ。難易度で増える） */
export function battleGems(victory: boolean, difficulty: Difficulty): number {
  return victory ? Math.round(GEMS.battleWin * REWARDS.difficultyMult[difficulty]) : 0;
}
