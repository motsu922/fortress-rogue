import { effectiveTankDef } from '../combat/loadout';
import { applyLevel } from '../data/growth';
import { DUEL } from '../data/duel';
import type { PilotMods } from '../data/pilots';
import { pvpTune } from '../data/pvp';
import type { ValleyHero, ValleyStage } from '../data/scroll';
import type { TankId } from '../data/tanks';
import type { WeaponId } from '../data/weapons';
import { makeValleyHero } from '../data/valleyKit';

/** 対戦の相手1人分（守りの編成・作り物の相手・昇格戦の門番） */
export interface DuelFoe {
  tankId: TankId; level?: number; stars?: number; gearMods?: PilotMods; skillLevels?: Partial<Record<WeaponId | 'passive', number>>;
}
/** 対戦の釣り合いの表を重ねる。両チームに同じように掛かる */
function tuned(h: ValleyHero): ValleyHero {
  const t = pvpTune(h.id as TankId);
  const hero={ ...h, hp: Math.round(h.hp * t.hp), duel: t.dmg };
  // 生活の効果は冒険用。対戦では両陣営とも無効。
  delete hero.life;
  return hero;
}
/** 相手の英雄。自分の英雄（valleyHero）と同じ式で作る */
export function duelHero(e: DuelFoe): ValleyHero {
  const level = e.level ?? 1, stars = e.stars ?? 1, awake = Math.max(0, stars - 1);
  const def = applyLevel(effectiveTankDef(e.tankId, undefined, awake, 0, e.gearMods, e.skillLevels?.passive), level);
  return makeValleyHero(def, e.skillLevels, stars, level, e.gearMods?.moveRangeMult ?? 1, awake > 0);
}
/** 対戦の戦場。両チームが左右対称に並び、指示なしで戦う（DECISIONS 751） */
export function duelStage(party: ValleyHero[], rivals: ValleyHero[], seed: number, name: string): ValleyStage {
  return { name, party: party.map(tuned), rivals: rivals.map(tuned), foes: [], seed, end: DUEL.field, goal: DUEL.limit,
    land: 'ruins', backdrop: 'twilightHighland', panorama: 'twilightHighland', tint: '#0000' };
}
