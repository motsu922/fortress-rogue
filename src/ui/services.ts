import type { Background3D } from '../background/background3d';
import type { BattleMode, Difficulty } from '../core/types';
import type { PilotId } from '../data/pilots';
import type { TankId } from '../data/tanks';

/** シーン間で共有するサービス */
export const services: { bg: Background3D | null } = { bg: null };

/** 敵の編成：'3' = 3台、'4' = 4台、'3x2' = 3台×2チームの混戦（敵同士も撃ち合う） */
export type EnemyFormation = '1' | '3' | '4' | '3x2';
/** 味方の操作：'all' = 3台とも自分で操作、'leader' = 1台目のみ（他はAI） */
export type AllyControl = 'all' | 'leader';

export interface BattleConfig {
  mode: BattleMode;
  /** 味方の編成（1枠目がリーダー） */
  team: { tankId: TankId; pilotId: PilotId | null }[];
  allyControl: AllyControl;
  difficulty: Difficulty;
  formation: EnemyFormation;
  /** 敵の総数（報酬計算用） */
  enemyCount: number;
  stageId: string; // 'random' 可
  seed?: number;
}

export const LOGICAL_W = 1280;
export const LOGICAL_H = 720;
