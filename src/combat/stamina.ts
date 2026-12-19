/**
 * スタミナの計算（DECISIONS 407）。戦闘本体・AI・画面が同じ式を使う（Phaser に依存しない）。
 * スタミナ ＝ max −（歩いた距離 × walkFull / moveRange）−（攻撃・スキルで使った分 actSpent）。
 */
import type { TankState } from '../core/types';
import type { TankDef } from '../data/tanks';
import type { WeaponDef } from '../data/weapons';
import { WEAPONS } from '../data/weapons';
import { STAMINA } from '../data/turns';

type Unit = Pick<TankState, 'moveUsed' | 'actSpent' | 'rootedTurn'>;
type Def = Pick<TankDef, 'moveRange'> & { weapons?: readonly string[] };

const meleeCache = new WeakMap<object, boolean>();
/** 近接職（斬る・跳び掛かりのわざを持つ）か。歩きのスタミナが軽くなる（DECISIONS 417） */
export function isMeleeDef(def: Def): boolean {
  const ws = def.weapons;
  if (!ws) return false;
  let v = meleeCache.get(ws);
  if (v === undefined) {
    v = ws.some((id) => {
      const w = (WEAPONS as Record<string, WeaponDef | undefined>)[id];
      return !!(w && (w.melee || w.leap));
    });
    meleeCache.set(ws, v);
  }
  return v;
}

/** 歩ける距離（moveRange）を歩き切ったときに減るスタミナ。近接職は軽い */
export function walkFullOf(def: Def): number {
  return isMeleeDef(def) ? STAMINA.walkFullMelee : STAMINA.walkFull;
}

/** 残りのスタミナ（0〜max） */
export function staminaLeft(t: Unit, def: Def): number {
  const walked = def.moveRange > 0 ? (t.moveUsed * walkFullOf(def)) / def.moveRange : 0;
  return Math.max(0, STAMINA.max - walked - (t.actSpent ?? 0));
}

/** 歩いた距離（px）に直したスタミナの量 */
export function staminaToPx(stamina: number, def: Def): number {
  return (stamina * def.moveRange) / walkFullOf(def);
}

/** あと歩ける距離（px）。移動封じの手番は 0 */
export function moveLeftPx(t: Unit, def: Def): number {
  if (t.rootedTurn) return 0;
  return staminaToPx(staminaLeft(t, def), def);
}

/** わざを使うと手番の行動を使い切るか（DECISIONS 427。構え・隠れ身・影分身は使い切らない） */
export function endsAction(w: WeaponDef): boolean {
  // わざの1回に数えないわざ（燃え上がる命・軍旗の号令。DECISIONS 480）
  return !w.guard && !w.freeAction;
}

/** わざ1回に使うスタミナ。cdTurns はそのわざのクールダウン（0＝通常攻撃） */
export function attackStamina(w: WeaponDef, cdTurns: number): number {
  if (w.stamina !== undefined) return w.stamina;
  if (w.guard) return STAMINA.guard;
  if (cdTurns === 0 && !w.instant && !w.cast) return w.melee || w.leap ? STAMINA.melee : STAMINA.attack;
  return STAMINA.skill;
}
