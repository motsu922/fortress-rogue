import type { BlessingId } from '../data/blessings';
import type { Backdrop } from '../background/pixelBackground';
import type { BattleMode, Difficulty } from '../core/types';
import type { PilotId, PilotMods } from '../data/pilots';
import type { TankId } from '../data/tanks';

/** シーン間で共有するサービス */
export const services: { bg: Backdrop | null } = { bg: null };

/** 敵の編成：'3' = 3体、'4' = 4体、'3x2' = 3体×2チームの混戦（敵同士も撃ち合う）、'boss' = 巨竜＋手下2体 */
export type EnemyFormation = '1' | '3' | '4' | '3x2' | 'boss';
/** 味方の操作：'all' = 3台とも自分で操作、'leader' = 1台目のみ（他はAI） */
export type AllyControl = 'all' | 'leader';

export interface BattleConfig {
  mode: BattleMode;
  /** 味方の編成（1枠目がリーダー） */
  team: { tankId: TankId; pilotId: PilotId | null; unitUid?: string; gearMods?: PilotMods }[];
  allyControl: AllyControl;
  difficulty: Difficulty;
  formation: EnemyFormation;
  /** 敵の総数（報酬計算用） */
  enemyCount: number;
  stageId: string; // 'random' 可
  seed?: number;
  /** 遠征の戦闘：どのマスか・出撃した仲間（パーティ内の番号）・開始HP・祝福 */
  expedition?: { nodeId: number; members: number[]; startHp: number[]; blessings: BlessingId[] };
  /** 敵に混じるライバルの冒険者（英雄）。敵チームの先頭から入る（遠征の強敵。DECISIONS 172） */
  rivals?: { tankId: TankId; level: number; stars: number }[];
  /** 敵をはっきり決める（ストーリー・対戦）。あれば formation の代わりにこの並びで敵チームを作る。英雄はレベル・星つき */
  enemies?: { tankId: TankId; level?: number; stars?: number }[];
  /** ストーリーの戦闘（ステージID） */
  story?: { stageId: string };
  /** 対戦（ランク戦）：相手の強さの段と名前 */
  arena?: { tier: number; name: string };
  /** 週替わりイベント：週の番号と段（DECISIONS 193） */
  event?: { week: number; tier: number };
}

export const LOGICAL_W = 1280;
export const LOGICAL_H = 720;
