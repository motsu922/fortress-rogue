import { PILOTS } from '../data/pilots';
import type { PilotId, PilotMods } from '../data/pilots';
import { TANKS } from '../data/tanks';
import type { TankDef, TankId } from '../data/tanks';

/** 限界突破1段階ごとのHP・火力上昇（最大4段階）。性能差が勝敗を支配しないよう小さく設定 */
export const LIMIT_BREAK_STEP = 0.01;
export const LIMIT_BREAK_MAX = 4;

/**
 * 機体＋パイロット＋限界突破から、戦闘で使う実効性能を作る（純粋関数）。
 */
/** gearMods：装備の個体の効果（数値・追加効果込み）。無ければその装備の標準の効果 */
export function effectiveTankDef(tankId: TankId, pilotId?: PilotId, tankLimitBreak = 0, pilotLimitBreak = 0, gearMods?: PilotMods): TankDef {
  const base = TANKS[tankId];
  const m = gearMods ?? (pilotId ? PILOTS[pilotId].mods : {});
  const lb = 1 + Math.min(LIMIT_BREAK_MAX, Math.max(0, tankLimitBreak)) * LIMIT_BREAK_STEP;
  const plb = 1 + Math.min(LIMIT_BREAK_MAX, Math.max(0, pilotLimitBreak)) * LIMIT_BREAK_STEP * (pilotId ? 1 : 0);
  return {
    ...base,
    maxHp: Math.round(base.maxHp * (m.hpMult ?? 1) * lb * plb),
    firepower: base.firepower * (m.firepowerMult ?? 1) * lb,
    delayMult: base.delayMult * (m.delayMult ?? 1),
    moveRange: Math.round(base.moveRange * (m.moveRangeMult ?? 1)),
    craterMult: base.craterMult * (m.craterMult ?? 1),
    windScale: (base.windScale ?? 1) * (m.windScale ?? 1),
    weakPointBonus: (base.weakPointBonus ?? 0) + (m.weakPointBonus ?? 0),
    hookRangeMult: (base.hookRangeMult ?? 1) * (m.hookRangeMult ?? 1),
    hookCostMult: (base.hookCostMult ?? 1) * (m.hookCostMult ?? 1),
    guideMult: (base.guideMult ?? 1) * (m.guideMult ?? 1),
    aimAssistDeg: (base.aimAssistDeg ?? 0) + (m.aimAssistDeg ?? 0),
    supportMult: (base.supportMult ?? 1) * (m.supportMult ?? 1),
  };
}
