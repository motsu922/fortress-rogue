import { PILOTS } from '../data/pilots';
import { MOVE_RANGE_SCALE } from '../data/turns';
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
/** レアリティごとの能力の上乗せ（データ駆動。SSR をはっきり強く。DECISIONS 142） */
export const RARITY_BONUS: Record<string, { hp: number; power: number }> = {
  R: { hp: 1, power: 1 },
  SR: { hp: 1, power: 1 },
  SSR: { hp: 1.22, power: 1.18 },
};

export function effectiveTankDef(tankId: TankId, pilotId?: PilotId, tankLimitBreak = 0, pilotLimitBreak = 0, gearMods?: PilotMods): TankDef {
  const base = TANKS[tankId];
  const m = gearMods ?? (pilotId ? PILOTS[pilotId].mods : {});
  const lb = 1 + Math.min(LIMIT_BREAK_MAX, Math.max(0, tankLimitBreak)) * LIMIT_BREAK_STEP;
  const plb = 1 + Math.min(LIMIT_BREAK_MAX, Math.max(0, pilotLimitBreak)) * LIMIT_BREAK_STEP * (pilotId ? 1 : 0);
  // レアリティの上乗せ：SSR ははっきり強く（HP・攻撃力）
  const rb = RARITY_BONUS[base.rarity ?? 'R'] ?? { hp: 1, power: 1 };
  return {
    ...base,
    maxHp: Math.round(base.maxHp * (m.hpMult ?? 1) * lb * plb * rb.hp),
    firepower: base.firepower * (m.firepowerMult ?? 1) * lb * rb.power,
    // 銃士は職業シナジーで素早さがさらに上がる（手番の間が短くなる）
    delayMult: base.delayMult * (m.delayMult ?? 1) * (isGunner(base) ? 1 - (m.gunDelayCut ?? 0) : 1),
    moveRange: Math.round(base.moveRange * (m.moveRangeMult ?? 1) * MOVE_RANGE_SCALE),
    craterMult: base.craterMult * (m.craterMult ?? 1),
    windScale: (base.windScale ?? 1) * (m.windScale ?? 1),
    weakPointBonus: (base.weakPointBonus ?? 0) + (m.weakPointBonus ?? 0),
    hookRangeMult: (base.hookRangeMult ?? 1) * (m.hookRangeMult ?? 1),
    hookCostMult: (base.hookCostMult ?? 1) * (m.hookCostMult ?? 1),
    guideMult: (base.guideMult ?? 1) * (m.guideMult ?? 1),
    aimAssistDeg: (base.aimAssistDeg ?? 0) + (m.aimAssistDeg ?? 0),
    supportMult: (base.supportMult ?? 1) * (m.supportMult ?? 1),
    // 職業のシナジー：その仕組みを持つキャラにだけ効く（持たないキャラには何も起きない）
    intercept: base.intercept ? Math.round(base.intercept * (m.interceptMult ?? 1)) : base.intercept,
    shotHitPad: base.headshotKill ? (base.shotHitPad ?? 0) + (m.shotPadAdd ?? 0) : base.shotHitPad,
    homing: base.homing ? { ...base.homing, range: Math.round(base.homing.range * (m.homingRangeMult ?? 1)) } : base.homing,
    markOnHit: base.markOnHit ? { bonus: base.markOnHit.bonus + (m.markBonusAdd ?? 0) } : base.markOnHit,
    pierceBonus: base.weapons.includes('bullet_pierce') ? (base.pierceBonus ?? 0) + (m.pierceBonusAdd ?? 0) : base.pierceBonus,
    hitRefundMove: base.hitRefundMove ? base.hitRefundMove + Math.round(m.refundMoveAdd ?? 0) : base.hitRefundMove,
    healHaste: base.weapons.includes('repair') ? (base.healHaste ?? 0) + Math.round(m.healHaste ?? 0) : base.healHaste,
  };
}

/** 銃士（銃士から派生したキャラも） */
const isGunner = (d: TankDef) => d.id === 'phantom_mirage' || d.base === 'phantom_mirage';

/** 職業のシナジー効果が、このキャラに効くか（装備の画面で「この職業には効かない」を出す） */
export function gearKeyActive(k: string, tankId: TankId): boolean {
  const b = TANKS[tankId];
  switch (k) {
    case 'c_guard': return !!b.intercept;
    case 'c_archer': return !!b.headshotKill;
    case 'c_mage': return !!b.homing;
    case 'c_alch': return !!b.markOnHit;
    case 'c_gun': return isGunner(b);
    case 'c_thief': return !!b.hitRefundMove;
    case 'c_cleric': return b.weapons.includes('repair');
    default: return true;
  }
}
