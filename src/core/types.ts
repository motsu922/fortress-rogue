import type { TankId } from '../data/tanks';

export type Difficulty = 'easy' | 'normal' | 'hard';

/** 味方のチーム番号（結果・戦績） */
export const PLAYER_TEAM = 0;

export interface UnitStats {
  damageDealt: number;
  /** コンボをつないだ回数 */
  links: number;
  damageTaken: number;
  kills: number;
}

/** 結果の画面に渡す1人分 */
export interface ResultUnit {
  id: number;
  team: number;
  defId: TankId;
  hp: number;
  maxHp: number;
  alive: boolean;
  stats: UnitStats;
}
