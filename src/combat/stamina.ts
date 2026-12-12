/**
 * スタミナの計算（DECISIONS 407）。戦闘本体・AI・画面が同じ式を使う（Phaser に依存しない）。
 * スタミナ ＝ max −（歩いた距離 × walkFull / moveRange）−（攻撃・スキルで使った分 actSpent）。
 */
import type { TankState } from '../core/types';
import type { TankDef } from '../data/tanks';
import type { WeaponDef } from '../data/weapons';
import { STAMINA } from '../data/turns';

type Unit = Pick<TankState, 'moveUsed' | 'actSpent' | 'rootedTurn'>;

/** 残りのスタミナ（0〜max） */
export function staminaLeft(t: Unit, def: Pick<TankDef, 'moveRange'>): number {
  const walked = def.moveRange > 0 ? (t.moveUsed * STAMINA.walkFull) / def.moveRange : 0;
  return Math.max(0, STAMINA.max - walked - (t.actSpent ?? 0));
}

/** 歩いた距離（px）に直したスタミナの量 */
export function staminaToPx(stamina: number, def: Pick<TankDef, 'moveRange'>): number {
  return (stamina * def.moveRange) / STAMINA.walkFull;
}

/** あと歩ける距離（px）。移動封じの手番は 0 */
export function moveLeftPx(t: Unit, def: Pick<TankDef, 'moveRange'>): number {
  if (t.rootedTurn) return 0;
  return staminaToPx(staminaLeft(t, def), def);
}

/** わざ1回に使うスタミナ。cdTurns はそのわざのクールダウン（0＝通常攻撃） */
export function attackStamina(w: WeaponDef, cdTurns: number): number {
  if (w.stamina !== undefined) return w.stamina;
  if (w.guard) return STAMINA.guard;
  if (cdTurns === 0 && !w.instant && !w.cast) return w.melee || w.leap ? STAMINA.melee : STAMINA.attack;
  return STAMINA.skill;
}
