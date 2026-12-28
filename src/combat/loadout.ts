import { passiveOf } from '../data/passives';
import { PILOTS } from '../data/pilots';
import { MOVE_RANGE_SCALE } from '../data/turns';
import { defenseMult } from '../data/balance';
import type { PilotId, PilotMods } from '../data/pilots';
import { WEAPONS } from '../data/weapons';
import { TANKS } from '../data/tanks';
import type { TankDef, TankId } from '../data/tanks';

/** 装備の限界突破1段階ごとの上昇（最大4段階）・旧データの引き継ぎの上限 */
export const LIMIT_BREAK_STEP = 0.01;
export const LIMIT_BREAK_MAX = 4;
/** 英雄の覚醒（星が1つ増える）1回ごとの HP・攻撃力の上がり幅。上限なし（R は赤★6 まで9回で HP +36%・攻撃力 +27%）。DECISIONS 248 */
export const AWAKEN_HP = 0.04;
export const AWAKEN_ATK = 0.03;

/**
 * 機体＋パイロット＋限界突破から、戦闘で使う実効性能を作る（純粋関数）。
 */
/** gearMods：装備の個体の効果（数値・追加効果込み）。無ければその装備の標準の効果 */
/** レアリティごとの能力の上乗せ（データ駆動。SSR をはっきり強く。DECISIONS 142） */
export const RARITY_BONUS: Record<string, { hp: number; power: number }> = {
  R: { hp: 1, power: 1 },
  // 素の値は職業の基本値にそろえ、差はこの上乗せだけ（DECISIONS 360）。入手時 SR 109・SSR 116〜118、育て切りで SR 106・SSR 110〜111（R＝100）
  SR: { hp: 1.09, power: 1.09 },
  SSR: { hp: 1.18, power: 1.16 },
};

export function effectiveTankDef(tankId: TankId, pilotId?: PilotId, tankLimitBreak = 0, pilotLimitBreak = 0, gearMods?: PilotMods, passiveLevel = 1): TankDef {
  const raw = TANKS[tankId];
  const base = passiveLevel > 1 ? { ...raw, ...passiveOf(raw, passiveLevel)?.bonus } : raw;
  const m = gearMods ?? (pilotId ? PILOTS[pilotId].mods : {});
  // 覚醒の回数（tankLimitBreak）ぶん HP・攻撃力が上がる
  const aw = Math.max(0, tankLimitBreak);
  const plb = 1 + Math.min(LIMIT_BREAK_MAX, Math.max(0, pilotLimitBreak)) * LIMIT_BREAK_STEP * (pilotId ? 1 : 0);
  // レアリティの上乗せ：SSR ははっきり強く（HP・攻撃力）
  const rb = RARITY_BONUS[base.rarity ?? 'R'] ?? { hp: 1, power: 1 };
  return {
    ...base,
    maxHp: Math.round(base.maxHp * (m.hpMult ?? 1) * (1 + AWAKEN_HP * aw) * plb * rb.hp),
    firepower: base.firepower * (m.firepowerMult ?? 1) * (1 + AWAKEN_ATK * aw) * rb.power,
    // 銃士は職業シナジーで素早さがさらに上がる（手番の間が短くなる）
    delayMult: base.delayMult * (m.delayMult ?? 1) * (isGunner(base) ? 1 - (m.gunDelayCut ?? 0) : 1),
    moveRange: Math.round(base.moveRange * (m.moveRangeMult ?? 1) * MOVE_RANGE_SCALE),
    // 防御力（DECISIONS 386）：素の防御力＋装備の防御力から被ダメージ倍率を出す
    defense: (base.defense ?? 0) + Math.round(m.defenseAdd ?? 0),
    armor: (base.defense !== undefined ? defenseMult(base.defense + (m.defenseAdd ?? 0)) : base.armor) * (m.armorMult ?? 1),
    weakPointBonus: (base.weakPointBonus ?? 0) + (m.weakPointBonus ?? 0) + (base.headshotKill ? (m.archerHeadAdd ?? 0) : 0),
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
    gearFx: m.fx,
  };
}

/** 銃士（銃士から派生したキャラも） */
const isGunner = (d: TankDef) => d.id === 'phantom_mirage' || d.base === 'phantom_mirage';

/** 装備比較・最強装備・閃きで、本人の技で発動できる効果を共通判定 */
export function gearKeyActive(k: string, tankId: TankId): boolean {
  const b = TANKS[tankId];
  switch (k) {
    case 'skillDmg': return b.weapons.slice(1).some(id => {
      const w = WEAPONS[id], a = w.warhead;
      return a.damage > 0 || !!(w.leap || w.melee || w.carry || w.airstrike || a.bloom || w.breath || a.turret
        || (w.smoke && 'damage' in w.smoke) || w.cast === 'wrathBurst' || w.cast === 'hail');
    });
    case 'weak':
    case 'u_headCd': return !!b.headshotKill || b.weapons.some(id => id === 'rail' || WEAPONS[id].warhead.executeOnWeak);
    case 'area': return b.weapons.some(id => WEAPONS[id].warhead.zone || WEAPONS[id].warhead.pull);
    case 'blast': return b.weapons.some(id => {
      if (id === 'flag_throw') return false; // 見下ろしでは旗槍は近接攻撃
      const w = WEAPONS[id];
      return w.warhead.blastRadius > 0 || !!w.breath || !!w.warhead.keg || !!w.airstrike || !!w.split?.child.blastRadius;
    });
    case 'dot': return b.weapons.some(id => {
      const a = WEAPONS[id].warhead;
      return a.poison || a.zone?.kind === 'fire' || a.zone?.kind === 'miasma';
    });
    case 'support': return !!b.interceptHeal || b.weapons.some(id => {
      const w = WEAPONS[id], a = w.warhead;
      return a.heal || a.zone?.kind === 'heal' || w.instant?.kind === 'sanctuary' || a.allyDrain || a.purgeReturn?.heal
        || a.bloom || w.cast === 'rescue' || w.hideSelf || a.rekindle;
    });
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
