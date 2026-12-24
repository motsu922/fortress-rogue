import { styledWeapons } from '../data/basicStyles';
import { computeHit } from '../combat/damage';
import type { HitResult } from '../combat/damage';
import { effectiveTankDef } from '../combat/loadout';
import { advanceProjectiles, simulateShot, spawnShot } from '../combat/shot';
import { flashTarget, iaiHits, iaiRoute, smokeLanding, type SlashRoute } from '../combat/iai';
import { inSlash, slashBox, startLeap } from '../combat/melee';
import { ANGLE_MAX, ANGLE_MIN, FIXED_DT, rangeBonusFor, RANGE_BONUS, JUMP_COST_PX, JUMP_VX, JUMP_VY, POWER_MAX, POWER_MIN, WIND_MAX, WIND_MAX_CHANGE } from '../data/balance';
import { applyBlessings } from '../data/blessings';
import { applyRelics } from '../data/relics';
import { DEFAULT_DELAYS } from '../data/delays';
import type { DelayTable } from '../data/delays';
import { DEFAULT_HIT } from '../data/hit';
import type { HitTable } from '../data/hit';
import { MONSTER_LINK_SCALE, linkFor, monsterLinkScaled } from '../data/links';
import type { AwakenDef, LinkDef } from '../data/links';
import { MAX_SKILL_LEVEL, coverHeal, revivalRate } from '../data/skillLevels';
import { masterSkill } from '../data/skillMastery';
import { SLOW, STAMINA, TURN, cooldownTurns, slowRate, speedOf } from '../data/turns';
import { attackStamina, endsAction, isMeleeDef, moveLeftPx, staminaLeft as staminaOf } from '../combat/stamina';
import { getStage, scaleStage } from '../data/stages';
import { withField } from '../terrain/field';
import { varyStage } from '../terrain/vary';
import type { StageDef } from '../data/stages';
import { COVER_REDUCTION, TANKS, isBigPrey } from '../data/tanks';
import { MOBS, SWARM, mobTankDef } from '../data/swarm';
import type { MobDef } from '../data/swarm';
import type { StatSkill, StatSkillKind, TankDef, TankId } from '../data/tanks';
import { ABYSS_ARMY, HAIL, FIELD_PULSE, SANCTUARY_SAVE, WEAPONS, isSwordMove, scaleWeaponArea } from '../data/weapons';
import { GEAR_CAP, GEAR_LOW_HP, HEAD_STREAK_MAX } from '../data/gear';
import { evolveWeapon, evolvedWeapons, signatureOf } from '../data/evolutions';
import { bossAimMode, bossArt, BOSS_ARTS } from '../data/bossArts';
import { strikeAt, strikeZones, type StrikeZone } from '../combat/bossStrike';
import { applyBossKit } from '../data/storyBosses';
import type { TurretKind, WarheadDef, WeaponDef, WeaponId } from '../data/weapons';
import type { Collision, GateView, HitboxView, PhysicsEnv, Projectile } from '../physics/projectile';
import { GATE_METEOR, applyLinkToProjectile } from '../physics/projectile';
import { bodyBlocked, hasSupport, dropToGround, groundAt, hoverMove, hoverStep, iceSlideStep, moveStep, settleStep, startJump } from '../physics/tankBody';
import { HOOK, REALTIME } from '../data/realtime';
import { ATB, ATB_RATE } from '../data/atb';
import { generateTerrain } from '../terrain/generate';
import type { Terrain } from '../terrain/terrain';
import { Material } from '../terrain/terrain';
import { PROPS } from '../data/props';
import type { GustBand, PropRect } from '../physics/projectile';
import { forecast, pickNext } from '../turn/delayQueue';
import type { ForecastEntry } from '../turn/delayQueue';
import { NINJAS, TEAM_PLAY } from '../data/synergies';
import { bloomPower, crushMult, triggeredKeg } from '../data/control';
import { FIRE_USERS, REACT, REACTIONS, isFireHit } from '../data/reactions';
import { MAGNET } from '../data/combo';
import { Rng } from './rng';
import { ContribLedger } from './contrib';
import { CONQUEST } from '../data/conquest';
import type { HitFactor } from './contrib';
import type {
  BattleCommand,
  BattleEvent,
  BattleResult,
  BattleSetup,
  Phase,
  RecordedCommand,
  TankState,
  TurnEffectKind,
  PropKind,
  PropSetup,
} from './types';

/** 凍る大地で凍えたときのスロウの強さ（氷結の魔弾と同じ） */
export const ICE_FREEZE_SLOW = 90;
/** 瘴気の雲（DECISIONS 372）：毒の手番数・風1あたりの流れ（ターン制は誰かの手番の始めごと px、リアルタイムは毎秒 px） */
export const MIASMA = { turns: 2, driftPerTurn: 4, driftPerSec: 3 };
const BLOOM_TICKS = Math.round(0.88 / FIXED_DT);
const HAIL_INTERVAL = Math.round(HAIL.interval / FIXED_DT);
const FLASH_TICKS = Math.round(0.8 / FIXED_DT);

const MIN_SETTLE_TICKS = Math.round(0.45 / FIXED_DT);
/** 落ち着くのを待つ上限。誰かが着地しないまま（引っかかって宙に浮いたまま等）でも、これを過ぎたら手番を進める（DECISIONS 492：固まり防止） */
const MAX_SETTLE_TICKS = Math.round(8 / FIXED_DT);
export const PLAYER_TEAM = 0;

/** 砲身の支点と砲口のワールド座標（ロジック・描画で共通） */
export function barrelGeometry(t: TankState, def: TankDef = TANKS[t.defId]) {
  const px = def.barrel.pivotX * t.facing;
  const py = def.barrel.pivotY;
  const c = Math.cos(t.slope);
  const s = Math.sin(t.slope);
  const pivotX = t.x + px * c - py * s;
  const pivotY = t.y + px * s + py * c;
  const a = (t.angle * Math.PI) / 180;
  return {
    pivotX,
    pivotY,
    muzzleX: pivotX + Math.cos(a) * def.barrel.length * t.facing,
    muzzleY: pivotY - Math.sin(a) * def.barrel.length,
  };
}

/** 出撃に適した列か：地面があり、周囲が平坦で、近くに奈落（地面の無い列）が無い */
/** リアルタイムで「押している間だけ続く」構え（盾・反撃の構え。分身・復活の祈りは押した瞬間に効く） */
export const isHoldGuard = (w: WeaponDef): boolean => !!w.guard && !w.decoy && !w.revive && !w.hideSelf;

/** 近接職の英雄が前へ出て立つ距離（px、DECISIONS 418） */
const MELEE_FORWARD = 120;

function goodSpawn(terrain: Terrain, x: number): boolean {
  if (x < 30 || x > terrain.width - 30) return false;
  const g = terrain.firstSolidBelow(x, 0);
  if (g < 0) return false;
  for (let dx = -28; dx <= 28; dx += 4) {
    const c = terrain.firstSolidBelow(x + dx, 0);
    if (c < 0 || c > g + 70) return false; // 奈落・深い谷
    if (Math.abs(dx) <= 14 && Math.abs(c - g) > 10) return false; // 段差・柱・屋根
  }
  return true;
}

/**
 * チームごとの出撃位置を決める。2チーム：左右の端、3チーム：左右＋中央。
 * 各チームは担当区域に等間隔で並び、地形の都合の悪い場所は近くの適地へずらす。
 */
export function teamSpawns(terrain: Terrain, teams: number[], rng: Rng, widths: number[] = [], shuffle = false): number[] {
  const ids = [...new Set(teams)].sort((a, b) => a - b);
  // 混戦：どの陣営がどの区域に出るかを毎回まぜる（端の陣営ばかり有利にならないように。DECISIONS 495）
  if (shuffle) for (let i = ids.length - 1; i > 0; i--) {
    const j = rng.int(0, i);
    [ids[i], ids[j]] = [ids[j], ids[i]];
  }
  const zones: [number, number][] =
    ids.length <= 2
      ? [
          [0.1, 0.36],
          [0.64, 0.9],
        ]
      : ids.length === 3
        ? [
            [0.05, 0.27],
            [0.73, 0.95],
            [0.39, 0.61],
          ]
        : // 4陣営の混戦（DECISIONS 495）：左端・右端・中央の左・中央の右
          [
            [0.03, 0.19],
            [0.81, 0.97],
            [0.29, 0.44],
            [0.56, 0.71],
          ];
  const W = terrain.width;
  const out: number[] = new Array(teams.length).fill(0);
  const used: { x: number; w: number }[] = [];
  const wOf = (i: number) => widths[i] ?? 16;
  ids.forEach((team, zi) => {
    const members = teams.map((t, i) => (t === team ? i : -1)).filter((i) => i >= 0);
    const [z0, z1] = zones[Math.min(zi, zones.length - 1)];
    const outerRight = (z0 + z1) / 2 > 0.5;
    members.forEach((unit, k) => {
      // 巨大なユニットは頭や尾が当たり判定の外へはみ出すので、間隔を広めに取る
      const w = wOf(unit) > 60 ? wOf(unit) * 1.4 : wOf(unit);
      // 巨大なユニット（ボス）は自陣の外側の端に置く
      const ideal = w > 60 ? (outerRight ? W * z1 + 40 - w / 2 : W * z0 - 40 + w / 2) : W * (z0 + ((k + 0.5) / members.length) * (z1 - z0)) + rng.int(-8, 8);
      let best = Math.round(ideal);
      for (let d = 0; d < 260; d += 3) {
        const cands = [Math.round(ideal + d), Math.round(ideal - d)];
        const hit = cands.find((c) => c > w / 2 && c < W - w / 2 && goodSpawn(terrain, c) && used.every((u) => Math.abs(u.x - c) > Math.max(34, (u.w + w) / 2 + 8)));
        if (hit !== undefined) {
          best = hit;
          break;
        }
      }
      used.push({ x: best, w });
      out[unit] = best;
    });
  });
  return out;
}

/** 英雄レベル1つごとの最大HPの上がり幅・スキルレベル1段ごとの威力の上がり幅・リアルタイムの隠れ身の秒数 */
/** レベル1つごとの最大HP・攻撃力の上がり幅（Lv30 で HP +43.5%・攻撃力 +29%。DECISIONS 247） */
export const LEVEL_HP = 0.015;
export const LEVEL_ATK = 0.01;
/** 英雄のレベルを性能に足す（Lv1 はそのまま）。編成の画面の性能の表示にも使う */
export function applyLevel<T extends { maxHp: number; firepower: number }>(def: T, level: number | undefined): T {
  const k = Math.max(0, (level ?? 1) - 1);
  if (!k) return def;
  return { ...def, maxHp: Math.round(def.maxHp * (1 + LEVEL_HP * k)), firepower: def.firepower * (1 + LEVEL_ATK * k) };
}
/**
 * からくりの使い魔の弾（DECISIONS 441）：キャラの通常弾と同じに飛ぶ。爆風は通常弾と同じ広さ、地形はあまり削らない。
 * 狙いのぶれ（errAngle・errPower）は AI の「ふつう」と同じ。giveUp：一番近くても着弾がこれより遠ければ撃たない
 */
export const TURRET_SHOT = { blastRadius: 34, craterRadius: 8, rockPower: 0.15, angles: [20, 35, 50, 65, 78], steps: 9, muzzleY: 16, errAngle: 3.2, errPower: 4.5, giveUp: 120, maxAngle: 80, steepAngle: 70, steepMaxPower: 85 };
export const SKILL_STEP = 0.10;
/** アネモネの使い魔（からくり砲台）：スキルLv 1段ごとの伸び（攻撃・HP）と、置ける数（覚醒すると2体） */
/** taunt：敵のAIが使い魔を狙う重み（使い魔に与えるダメージ×taunt＋壊せば tauntKill。DECISIONS 288） */
/** shadowTaunt：影の兵（ヴァルゼス）を狙う重みの倍率（DECISIONS 480。狙われにくい） */
export const TURRET = { lvDamage: 0.18, lvHp: 0.23, max: 1, maxAwakened: 2, taunt: 1.6, tauntKill: 350, shadowTaunt: 0.3 };
/** 影の兵（ヴァルゼス。DECISIONS 377）：元の敵の通常攻撃の威力（下限・上限）と射程 */
/** 構えの代わり（DECISIONS 378）：突き飛ばしの上向きの勢い・逆鱗解放の倍率・天翼の救援で仲間の隣に降りる距離 */
export const KNOCK_UP = 170;
export const WRATH_BURST_MULT = 1.5;
/** 星門（DECISIONS 380）：門の半径・着いた所から浮かせる高さ・続く手番（開いた本人の手番） */
export const GATE = { radius: 26, lift: 34, turns: 3 };
export const RESCUE_OFFSET = 22;
export const SHADOW = { minDamage: 70, maxDamage: 240, fallbackDamage: 110, range: 700 };
/** 月夜の威力の倍率（仲間の弾すべて・連鎖が乗った弾） */
export const NIGHT = { all: 1.15, linked: 1.4 };
/** 上乗せの割合（月夜の +15% など）がスキルLv 1段ごとに伸びる割合（DECISIONS 355） */
export const BONUS_STEP = 0.18;
/** スキルLvで伸びる上乗せ：1 + (base - 1) × (1 + BONUS_STEP × (Lv - 1)) × 赤星の倍率 */
export function lvBonus(base: number, lv: number, starMult = 1): number {
  return 1 + (base - 1) * (1 + BONUS_STEP * (lv - 1)) * starMult;
}
/** 仲間投げ：投げた仲間の次の1回の攻撃（スキルLvで伸びる） */
export const THROW_BUFF = 1.1;
/** からくり整備：使い魔の攻撃の上乗せ（自分の手番1回。スキルLvで伸びる） */
export const TUNE_BOOST = 1.1;
/**
 * 赤星の段階ボーナス：赤★2・赤★4・赤★6（星 8・10・12）に届くと、全てのわざの性能（威力・回復・効果）が大きく上がる。
 * mult は到達した段階の倍率（重ねがけではなく置き換え）。スキルレベルの倍率に掛け合わせる。
 */
export const RED_STAR_SKILL: { red: number; mult: number }[] = [
  { red: 2, mult: 1.2 },
  { red: 4, mult: 1.45 },
  { red: 6, mult: 1.8 },
];
/** 星の数（1〜12）→ 赤星ボーナスの倍率（届いていなければ 1） */
export function redStarSkillMult(stars: number): number {
  const red = stars - 6;
  let m = 1;
  for (const s of RED_STAR_SKILL) if (red >= s.red) m = s.mult;
  return m;
}
const REALTIME_HIDE_SECONDS = REALTIME.HIDE_SECONDS;
/** ジャンプの強さ（0〜100）→ 初速の倍率。指定なしは全力。弱くても低すぎない（0.55〜1） */
export function hookRange(def: TankDef): number {
  return HOOK.RANGE * (def.hookRangeMult ?? 1);
}
export function hookTurnCost(def: TankDef): number {
  return Math.round(HOOK.TURN_COST * (def.hookCostMult ?? 1));
}
/** 大きな魔物の頭の上の浮島：頭からの高さ・幅・厚さ（小さくさりげなく。DECISIONS 255） */
export const PERCH = { above: 36, w: 56, h: 8 };
export function jumpScale(power?: number): number {
  if (power === undefined) return 1;
  return 0.55 + 0.45 * Math.max(0, Math.min(100, power)) / 100;
}

export function hitboxOf(t: TankState, def: TankDef = TANKS[t.defId]): HitboxView {
  return { id: t.id, x: t.x, y: t.y, w: def.hitbox.w, h: def.hitbox.h, alive: t.alive, team: t.team, shotPad: def.shotHitPad, homing: def.homing, preyId: def.preyHunt && t.preyId !== undefined ? t.preyId : undefined, pierceBonus: def.pierceBonus, pierceMaxAdd: def.pierceMaxAdd, assist: t.controller === 'human', link: tankLink(t, def), linkPad: (def.monster ? MONSTER_LINK_SCALE[t.mobLink && t.mobLink !== 'none' ? t.mobLink : t.difficulty ?? 'hard'].pad : 0) + (def.linkPadAdd ?? 0) };
}
/** そのユニットの連鎖（魔物は戦闘の難しさで強さが変わる） */
export function tankLink(t: TankState, def: TankDef = TANKS[t.defId]) {
  // 群れの雑魚は連鎖を持たない（群れを抜けた敵の弾がみな魔物の連鎖で強くなり、英雄が一撃で倒れていた。DECISIONS 342）
  if (t.mob || t.mobLink === 'none') return undefined;
  const l = linkFor(def.id, def.base);
  const s = l && def.monster ? monsterLinkScaled(def.id, l, t.mobLink ?? t.difficulty) : l;
  const amp = def.gearFx?.chainPow ?? 0;
  return s && amp > 0 ? amplifiedLink(s, amp) : s;
}
/** 装備の「連鎖効果の増幅」：量のある効果（威力・半径・毒の量など）だけを 1+amp 倍（数・回数の効果はそのまま。DECISIONS 308） */
const LINK_AMP_KINDS = new Set(['power', 'blast', 'poison', 'snare', 'vuln', 'knockback', 'drain', 'fire', 'frost', 'heal', 'pull', 'size']);
const ampCache = new WeakMap<object, Map<number, ReturnType<typeof linkFor>>>();
function amplifiedLink(l: NonNullable<ReturnType<typeof linkFor>>, amp: number) {
  let m = ampCache.get(l);
  if (!m) ampCache.set(l, (m = new Map()));
  const hit = m.get(amp);
  if (hit) return hit;
  const f = (p: { kind: string; value: number }) => (LINK_AMP_KINDS.has(p.kind) ? p.value * (1 + amp) : p.value);
  const out = { ...l, value: f(l), also: l.also?.map((p) => ({ ...p, value: f(p) })) };
  m.set(amp, out);
  return out;
}

/**
 * 戦闘のゲーム状態とルール。描画に依存せず、固定タイムステップ step() で進行する。
 * 同じ setup と同じコマンド列（tick付き）から、同じ結果が再現される。
 */
/** 特攻が当たったあと後ろへ下がる速さ（px/秒）。DECISIONS 245 */
export const CHARGE_RECOIL = 70;

/** 弾の改造の貢献度の取り分（改造した弾の一撃を ×1.5 と見る。DECISIONS 396） */
const MOD_CREDIT = 1.5;

/** 戦場の仕掛け（DECISIONS 477）。x,y は矩形の左上。突風の帯は横の範囲だけ使う */
export interface StageProp {
  id: number;
  kind: PropKind;
  x: number;
  y: number;
  w: number;
  h: number;
  alive: boolean;
  /** 突風の向き・動く浮島の進む向き */
  dir?: 1 | -1;
  /** 動く浮島：真ん中の初めの位置 */
  home?: number;
  /** 落雷の塔：置いてから数えた手番 */
  count?: number;
}

export class Battle {
  readonly setup: BattleSetup;
  readonly stage: StageDef;
  readonly terrain: Terrain;
  readonly delays: DelayTable;
  readonly hit: HitTable;
  readonly rng: Rng;
  /** AI専用の乱数系列（戦闘本体の乱数と干渉しない） */
  readonly aiRng: Rng;
  tanks: TankState[] = [];
  /** ユニットごとの実効性能（機体＋パイロット＋限界突破） */
  readonly defs: TankDef[] = [];
  /** ユニットごとのスキルレベル（わざID → 1〜5） */
  readonly skillLv: Partial<Record<WeaponId, number>>[] = [];
  /** 赤星で進化したわざ（個体ごと。data/evolutions.ts） */
  readonly evoW: Partial<Record<WeaponId, WeaponDef>>[] = [];
  /** 実際に使うわざ（進化の上に、通常攻撃の型を重ねたもの。DECISIONS 238） */
  readonly unitW: Partial<Record<WeaponId, WeaponDef>>[] = [];
  private readonly formNormals = new Map<number, WeaponDef>();
  /** 赤星ボーナスの倍率（個体ごと） */
  readonly starMult: number[] = [];
  /** 覚醒の回数（使い魔の数などに使う） */
  readonly awakenCount: number[] = [];
  projectiles: Projectile[] = [];
  /** 置かれた爆薬樽（爆風に巻き込まれると大爆発） */
  kegs: { id: number; x: number; y: number; ownerId: number; blast: WarheadDef }[] = [];
  /** からくり砲台（DECISIONS 195）：置いた本人の手番の始めに、見通せるいちばん近い敵を撃つ */
  /** 手番の終わりに使い魔が撃った弾が飛んでいる（着いたら次の手番へ。DECISIONS 441） */
  private afterVolley = false;
  turrets: { id: number; ownerId: number; team: number; x: number; y: number; hp: number; maxHp: number; turnsLeft: number; damage: number; range: number; kind: TurretKind; src?: string; srcWeapon?: WeaponId }[] = [];
  private turretSeq = 1;
  /** 残る場（火の海・桜の結界・吹雪）。turnsLeft は置いた本人の手番で減る */
  /** 星門（アストレア。DECISIONS 380）：b が無いのは2つ目を待っている門 */
  gates: { id: number; ownerId: number; team: number; ax: number; ay: number; bx?: number; by?: number; turnsLeft: number }[] = [];
  private gateSeq = 1;
  /** 蔓の壁のセル → 置いた人（味方の弾は通り抜ける。DECISIONS 462） */
  vineCells = new Map<number, number>();
  zones: { id: number; ownerId: number; team: number; kind: 'fire' | 'heal' | 'frost' | 'ice' | 'miasma' | 'magnet'; x: number; y: number; radius: number; amount: number; turnsLeft: number; home?: boolean }[] = [];
  /** 押すだけの固有スキルの場（DECISIONS 161）：置いた本人の手番の始めに残りを1減らす */
  fields: { id: number; ownerId: number; team: number; kind: 'night' | 'storm' | 'sanctuary'; x: number; y: number; radius: number; turnsLeft: number }[] = [];
  private fieldSeq = 1;
  /** その陣営に月夜がかかっているか（連鎖の乗った弾の威力 +30%） */
  nightFor(team: number): boolean {
    return this.fields.some((f) => f.kind === 'night' && f.team === team);
  }
  /** 月夜の威力の倍率（かけた人の月夜のスキルLvで伸びる。DECISIONS 355） */
  nightMult(team: number, linked: boolean): number {
    let m = 1;
    for (const f of this.fields) {
      if (f.kind !== 'night' || f.team !== team) continue;
      const o = this.tanks[f.ownerId];
      if (o) m = Math.max(m, lvBonus(linked ? NIGHT.linked : NIGHT.all, this.skillLevel(o, 'moon_night'), this.starSkillMult(o)));
    }
    return m;
  }
  /** 聖域の中か（受けるダメージ -25%） */
  inSanctuary(t: TankState): boolean {
    return this.fields.some((f) => f.kind === 'sanctuary' && f.team === t.team && Math.abs(t.x - f.x) <= f.radius && Math.abs(t.y - f.y) <= f.radius);
  }
  private zoneSeq = 1;
  private kegSeq = 1;
  /** 戦場の仕掛け（DECISIONS 477） */
  props: StageProp[] = [];
  private propSeq = 1;
  wind = 0;
  tick = 0;
  turn = 0;
  phase: Phase = 'aiming';
  activeId = -1;
  result: BattleResult | null = null;
  /** 混戦の順位（陣営 → 1〜。DECISIONS 495）。同じ瞬間に全滅した陣営は同じ順位 */
  placements: Record<number, number> = {};
  /** 陣取りの拠点（DECISIONS 496）：位置・持ち主（null は誰のものでもない） */
  bases: { x: number; y: number; owner: number | null }[] = [];
  /** 陣取りの点（陣営 → 点） */
  scores: Record<number, number> = {};
  moveInput: -1 | 0 | 1 = 0;
  readonly commandLog: RecordedCommand[] = [];
  readonly eventLog: BattleEvent[] = [];
  private pending: BattleEvent[] = [];
  /** 貢献度の記録（読むだけ。DECISIONS 361） */
  readonly contrib = new ContribLedger();
  private projSeq = 1;
  private actSeq = 0;
  private settleTicks = 0;
  private windTimer = 0;
  private actionFired = false;
  private smokeLanded = false;
  /** 星門（DECISIONS 382）：1つ目の門を開いた弾が着いたら、手番を終えずに狙いへ戻る */
  private gateResume = false;
  /** スタミナ制（DECISIONS 407）：この手番を終える指示が出た（続けて動かない） */
  private endRequested = false;
  /** この手番のうちに攻撃した（あとで手番を終えても「撃った」扱い） */
  private attackedThisTurn = false;
  /** この手番に構え・隠れ身・影分身を使ったか（DECISIONS 427） */
  private guardedThisTurn = false;
  /** 手番が終わらずに狙いへ戻った回数（AI が考え直す合図） */
  resumeSeq = 0;
  /** 星門の2発目待ち：手番を終えられず、弾を撃つわざしか使えない（DECISIONS 383） */
  mustShoot = false;
  /** 二度撃ちを使った手番（DECISIONS 388） */
  private doubleTurn = -1;
  private actionHitEnemy = false;
  /** 装備の撃破時の回復をこの行動で使ったか */
  private actionKillHealed = false;
  /** 伝説の装備：1回の行動で1回まで（撃破・ヘッドショットの待ち短縮、連続ヘッドショットの数え） */
  private actionKillCut = false;
  private actionHeadCut = false;
  private actionStreakCounted = false;

  constructor(setup: BattleSetup) {
    this.setup = setup;
    this.hasMobs = setup.units.some((u) => u.mob);
    // レア敵だけなら群れの戦闘にはしない（DECISIONS 478）
    this.swarm = setup.units.some((u) => (u.mob && !MOBS[u.mob].rare) || (u.wave ?? 0) > 0);
    // 配置は戦闘ごとに少し変わる（同じ種なら同じ。src/terrain/vary.ts）
    // ストーリーのステージの作り（DECISIONS 426）：屋根・壁・砦・浮島を足し、配置は毎回同じにする
    const baseStage = setup.field ? withField(getStage(setup.stageId), setup.field) : getStage(setup.stageId);
    this.stage = scaleStage(varyStage(baseStage, setup.seed), setup.stageScale ?? 1);
    this.delays = { ...DEFAULT_DELAYS, ...setup.delays };
    this.hit = { ...DEFAULT_HIT, ...setup.hit };
    this.rng = new Rng(setup.seed);
    this.aiRng = new Rng((setup.seed ^ 0xa5a5a5a5) >>> 0);
    this.terrain = generateTerrain(this.stage, (this.stage.terrainSeed * 31 + (setup.seed % 9973)) >>> 0);
    const W = this.stage.width;
    // 出撃位置：ステージ定義の位置で足りなければ（チーム戦・混戦）チームごとに自動配置
    // 群れの雑魚（DECISIONS 337）は出撃位置の割り当てに入れない（敵側の端に散らばって出てくる）
    const coreIdx = setup.units.map((u, i) => (u.mob ? -1 : i)).filter((i) => i >= 0);
    const slotOf = new Map(coreIdx.map((i, k) => [i, k]));
    const auto = (setup.stageScale ?? 1) !== 1 || coreIdx.length > this.stage.spawns.length;
    const autoXs = auto ? teamSpawns(this.terrain, coreIdx.map((i) => setup.units[i].team), this.rng, coreIdx.map((i) => TANKS[setup.units[i].tankId].hitbox.w), !!setup.ffa) : [];
    const coreX = (k: number) => (auto ? autoXs[k] : (this.stage.spawns[k] ?? (W * (k + 1)) / (coreIdx.length + 1)));
    // 味方が左にいれば、敵の群れは右の端から
    const mineXs = coreIdx.map((i, k) => (setup.units[i].team === PLAYER_TEAM ? coreX(k) : -1)).filter((x) => x >= 0);
    this.mobSide = mineXs.length && mineXs.reduce((a, b) => a + b, 0) / mineXs.length > W / 2 ? -1 : 1;
    setup.units.forEach((u, i) => {
      const mobDef = u.mob ? MOBS[u.mob] : undefined;
      const base = mobDef ? mobTankDef(TANKS[mobDef.look], mobDef, u.mobScale) : effectiveTankDef(u.tankId, u.pilotId, u.tankLimitBreak ?? 0, u.pilotLimitBreak ?? 0, u.gearMods, u.skillLevels?.passive);
      const fired = u.firepowerMult && u.firepowerMult !== 1 ? { ...base, firepower: base.firepower * u.firepowerMult } : base;
      // 対戦の釣り合いの表（DECISIONS 352）：最大HPの倍率
      const powered = u.hpMult && u.hpMult !== 1 ? { ...fired, maxHp: Math.round(fired.maxHp * u.hpMult) } : fired;
      const blessed = applyRelics(applyBlessings(powered, u.blessings), u.relics);
      const leveled = applyLevel(blessed, u.level);
      this.skillLv.push(u.skillLevels ?? {});
      this.starMult.push(redStarSkillMult(u.stars ?? 0));
      this.awakenCount.push(Math.max(0, u.tankLimitBreak ?? 0));
      const evo = evolvedWeapons(leveled, u.stars ?? 0);
      this.evoW.push(evo);
      const styled = styledWeapons(leveled, evo, WEAPONS);
      // ストーリーの重要な敵（DECISIONS 476）：数値はそのまま、わざだけ作り変える
      const def = u.bossKit ? applyBossKit(leveled, styled, WEAPONS, u.bossKit) : leveled;
      // 装備の爆発範囲・スキル範囲（DECISIONS 308）：個体のわざの半径を広げておく（AIの評価と戦闘本体が同じ物を使う）
      const gb = 1 + (def.gearFx?.blast ?? 0);
      const ga = 1 + (def.gearFx?.area ?? 0);
      if (gb !== 1 || ga !== 1) for (const wid of def.weapons) styled[wid] = scaleWeaponArea(styled[wid] ?? WEAPONS[wid], gb, ga);
      const trained = (w: WeaponDef) => !this.realtime && (u.skillLevels?.[w.id] ?? 1) >= MAX_SKILL_LEVEL
        ? masterSkill(def.id, w, this.delays) : w;
      for (const wid of def.weapons) {
        if (u.skillLevels?.[wid]) styled[wid] = trained(styled[wid] ?? WEAPONS[wid]);
      }
      this.unitW.push(styled);
      // 変身中の1枠目。スキルLv・消費・コマンドは通常攻撃と共通。赤星は変化先の技を進化させる。
      const normal = def.fieldForm?.normal;
      if (normal) {
        const tier = this.evoTier({ id: i }, 'normal');
        const move = WEAPONS[normal.move];
        this.formNormals.set(i, trained({
          ...(tier ? evolveWeapon(move, tier) : move), id: 'normal', name: normal.name, description: normal.description,
          ...(normal.move === 'iai' ? { fx: { ...move.fx, color: 0x7deaff, trailColor: 0xd5fbff } } : {}),
        }));
      }
      const boss = u.bossStage && bossArt(u.bossStage, u.tankId);
      this.defs.push(boss ? { ...def, name: boss.title } : def);
      let x = mobDef ? this.mobSpawnX() : coreX(slotOf.get(i) ?? 0);
      if (!auto && !mobDef) x += this.rng.int(-16, 16);
      // 決められた出撃位置（DECISIONS 426）：乱数は上と同じだけ使う
      if (u.x !== undefined) x = Math.round(u.x * (setup.stageScale ?? 1));
      // 近接職の英雄は前寄りに立つ（DECISIONS 418）：初めの手番から斬り合いに届くように
      if (!mobDef && !def.monster && isMeleeDef(def)) x = this.meleeForwardX(x, W);
      const t: TankState = {
        id: i,
        // 雑魚の見た目は群れの表の魔物（DECISIONS 341）
        defId: mobDef ? mobDef.look : u.tankId,
        pilotId: u.pilotId,
        team: u.team,
        name: u.name,
        controller: mobDef ? 'dummy' : u.controller,
        difficulty: u.difficulty,
        ...(u.mobLink ? { mobLink: u.mobLink } : {}),
        x,
        homeX: x,
        y: 0,
        vy: 0,
        grounded: false,
        slope: 0,
        halfSpan: Math.max(3, Math.floor(def.hitbox.w / 2) - 3),
        bodyH: def.hitbox.h,
        fellOut: false,
        facing: x < W / 2 ? 1 : -1,
        angle: 45,
        power: 60,
        weaponId: def.weapons[0],
        hp: u.startHp !== undefined ? Math.max(1, Math.round(def.maxHp * Math.min(1, u.startHp))) : def.maxHp,
        maxHp: def.maxHp,
        alive: true,
        nextTime: def.initiative + this.rng.int(0, 9),
        lastActSeq: 0,
        moveUsed: 0,
        stats: { damageDealt: 0, damageTaken: 0, shots: 0, hits: 0, perfectHits: 0, terrainDestroyed: 0, kills: 0, links: 0 },
      };
      // 群れのステージの元の敵（始めから出る）：1手番ぶん待ってから動く（その間に味方が雑魚を減らせる。DECISIONS 351）
      if (this.swarm && !mobDef && u.team !== PLAYER_TEAM && !(u.wave ?? 0)) t.nextTime += Math.round(((TURN.actionCost * 100) / speedOf(def)) * SWARM.ELITE_START_DELAY);
      if (mobDef) {
        // 雑魚は手番を持たない（ゲージも溜まらない）
        t.mob = { kind: mobDef.kind, cd: mobDef.every * (0.5 + this.rng.next() * 0.5), stuck: 0 };
        if (mobDef.rare) t.rareLeft = mobDef.rare.flee;
        t.nextTime = Infinity;
        t.facing = this.mobSide === 1 ? -1 : 1;
      }
      if ((u.wave ?? 0) > 0) {
        t.wave = u.wave;
        t.dormant = true;
        t.alive = false;
      }
      // 分かれて出てくる子（キングスライム。DECISIONS 349）：親が倒れるまで出てこない
      if (u.splitFrom) {
        t.splitParent = i + u.splitFrom;
        t.dormant = true;
        t.alive = false;
      }
      // 宝箱（ミミック）：群れの出てくる所ではなく、戦場の真ん中あたりに置く
      if (mobDef?.treasure) {
        t.x = W * (0.5 + this.mobSide * (0.06 + 0.1 * this.rng.next()));
        t.homeX = t.x;
      }
      dropToGround(t, this.terrain);
      // 屋根・砦の中に立つ（DECISIONS 426）
      if (u.dropFrom !== undefined) {
        const g = groundAt(this.terrain, t.x, u.dropFrom + 14, t.halfSpan);
        if (g !== Infinity) {
          t.y = g;
          t.grounded = true;
        }
      }
      if (u.hold) t.hold = true;
      // 飛行ユニットは地表から浮いた高度で出撃
      if (def.flying) {
        t.y = Math.max(30, t.y - (def.hoverHeight ?? 60));
        t.grounded = true;
      }
      // 各自の初手は通常の待ち時間から開始。進化やボス専用の技、戦闘ごとのディレイも反映する。
      if (!this.realtime && !t.mob) {
        for (const id of def.weapons) {
          const w = this.weaponFor(t, id);
          const cd = w.mastery?.effect === 'opening' ? 0 : this.turnCooldown(w);
          if (cd > 0) (t.turnCd ??= {})[id] = cd;
        }
      }
      this.tanks.push(t);
    });
    if (setup.playerFirst) {
      // 最初の手番は必ず味方（DECISIONS 324）：敵全員の最初の手番を同じだけ遅らせる（敵どうしの順番は変えない）
      const mine = this.tanks.filter((t) => t.team === PLAYER_TEAM);
      const foes = this.tanks.filter((t) => t.team !== PLAYER_TEAM);
      if (mine.length && foes.length) {
        const lead = Math.min(...mine.map((t) => t.nextTime));
        const gap = lead + 1 - Math.min(...foes.map((t) => t.nextTime));
        if (gap > 0) for (const t of foes) t.nextTime += gap;
      }
    }
    for (const t of this.tanks) if (this.defOf(t).perchIslands) this.addPerch(t);
    // 開幕の使い魔（マリオネッタ）：始めから前に1体立っている（DECISIONS 289）
    for (const t of this.tanks) {
      const wid = this.defOf(t).openingFamiliar;
      const tur = wid ? WEAPONS[wid]?.warhead?.turret : undefined;
      if (wid && tur) this.placeTurret(t, t.x + t.facing * 60, t.y, tur, wid);
    }
    this.placeProps(setup.props);
    // 陣取りの拠点（DECISIONS 496）：地面の上。地面の無い所なら近くの地面へ寄せる
    if (setup.conquest) {
      const W = this.terrain.width;
      // 拠点は、決めた位置の近く（左右 80px）で、地面の高さが戦場のふつうの高さ（中央値）に一番近い所。山の頂や深い穴の底は避ける
      const ground = (x: number) => this.baseGround(x);
      const hs: number[] = [];
      for (let x = 20; x < W - 20; x += 10) if (ground(x) >= 0) hs.push(ground(x));
      hs.sort((p, q) => p - q);
      const mid = hs[Math.floor(hs.length / 2)] ?? this.terrain.height / 2;
      for (const f of CONQUEST.bases) {
        let bx = Math.round(f * W);
        let bestD = Infinity;
        for (let dx = -80; dx <= 80; dx += 4) {
          const x = Math.round(f * W + dx);
          const g = ground(x);
          // 平らなほうがよい：左右 30px の高さの差も少し見る
          const d = g < 0 ? Infinity : Math.abs(g - mid) + Math.abs(ground(x - 30) - g) * 0.5 + Math.abs(ground(x + 30) - g) * 0.5 + Math.abs(dx) * 0.2;
          if (d < bestD) (bestD = d), (bx = x);
        }
        this.bases.push({ x: bx, y: Math.max(0, ground(bx)), owner: null });
      }
      for (const u of this.tanks) if (!u.mob) this.scores[u.team] = 0;
    }
    this.wind = this.rng.int(-5, 5);
    if (setup.wind !== undefined) this.wind = setup.wind;
    this.fixedWind = setup.wind;
    if (setup.realtime) {
      // リアルタイム：全員が同時に動く。activeId は「プレイヤーが操作中のユニット」（見た目・操作の対象）
      this.phase = 'live';
      this.turn = 1;
      const lead = this.tanks.find((t) => t.team === PLAYER_TEAM) ?? this.tanks[0];
      this.activeId = lead.id;
      for (const t of this.tanks) {
        t.moveDir = 0;
        t.cooldowns = {};
        t.hookCd = 0;
        t.stun = 0;
        t.pulse = REALTIME.PULSE_SECONDS + (t.id % 5) * 0.37; // 一斉に効かないよう少しずらす
      }
      this.windTimer = REALTIME.WIND_SECONDS;
      return;
    }
    if (this.atb) {
      // ATB：全員のゲージが 0 から溜まり始める。いちばん早いキャラから動く
      this.clock = 0;
      for (const t of this.tanks) t.gaugeFrom = 0;
      this.activeId = pickNext(this.turnUnits())?.id ?? 0;
      this.phase = 'charging';
      return;
    }
    this.startTurn(true);
  }

  get realtime(): boolean {
    return !!this.setup.realtime;
  }
  /** セミリアルタイム（ATB） */
  get atb(): boolean {
    return !this.realtime && !!this.setup.atb;
  }
  /** ATB の戦闘の時計（ターン制の時刻と同じ単位）。誰も動いていない間だけ進む（DECISIONS 243） */
  clock = 0;
  /** ATB：いまの手番が始まった時刻 */
  private turnClock = 0;
  /** ATB：行動ゲージ（0〜1）。1 で動ける */
  gauge(t: TankState): number {
    if (!t.alive) return 0;
    const from = t.gaugeFrom ?? 0;
    const span = Math.max(1, t.nextTime - from);
    return Math.max(0, Math.min(1, (this.clock - from) / span));
  }
  /** ATB：次に動けるまでの実時間（秒・1倍速）。もう動けるなら 0 */
  secondsUntilReady(t: TankState): number {
    return Math.max(0, t.nextTime - this.clock) / ATB_RATE;
  }

  /** リアルタイム：プレイヤーが操作するユニットを変える（戦闘の結果には影響しない） */
  setFocus(id: number): boolean {
    const t = this.tanks[id];
    if (!this.realtime || !t || !t.alive) return false;
    const prev = this.tanks[this.activeId];
    if (prev && prev.id !== id) prev.moveDir = 0;
    this.activeId = id;
    return true;
  }

  /** わざのクールタイム（秒）＝待ち時間 ÷ 100 × 職業の倍率 */
  weaponCooldown(t: TankState, weapon: WeaponDef): number {
    const sword = weapon.melee?.cooldown ?? weapon.leap?.cooldown ?? weapon.guard?.cooldown;
    if (sword !== undefined) return sword;
    const def = this.defOf(t);
    return (this.delays[weapon.delayKey] * (def.weaponDelayMult ?? 1) * def.delayMult) / REALTIME.COOLDOWN_DIVISOR;
  }
  /** わざの残りクールタイム（秒） */
  cooldownLeft(t: TankState, weaponId: WeaponId): number {
    return Math.max(0, t.cooldowns?.[weaponId] ?? 0);
  }

  // ---------- 参照系 ----------
  get active(): TankState | undefined {
    return this.tanks[this.activeId];
  }
  defOf(t: TankState): TankDef {
    return this.defs[t.id] ?? TANKS[t.defId];
  }
  /** 攻撃者の弱点倍率補正を反映した命中テーブル */
  hitTableFor(attacker: TankState, weaponId?: WeaponId): HitTable {
    const def = this.defOf(attacker);
    // わざごとの頭の倍率の上乗せ（グレイヴの狙撃。DECISIONS 687）
    const bonus = (def.weakPointBonus ?? 0) + (weaponId ? def.weaponHeadAdd?.[weaponId] ?? 0 : 0);
    // 狩人の集中：その手番に歩いていなければ頭の判定がさらに広がる（ターン制）
    const pad = (def.shotHitPad ?? 0) + (def.focusHeadPad && (this.realtime ? attacker.focusShot : attacker.moveUsed < 1) ? def.focusHeadPad : 0);
    if (!bonus && !pad) return this.hit;
    // 弾が太い分、頭の判定も上と左右に広げる（下＝胴の側は広げない）
    return { ...this.hit, weakPoint: this.hit.weakPoint + bonus, weakPointPadding: this.hit.weakPointPadding + pad, weakPadBelow: this.hit.weakPointPadding };
  }
  weaponOf(t: TankState): WeaponDef {
    return this.weaponFor(t, t.weaponId);
  }
  /** 個体のわざの定義（赤星で進化していれば進化後） */
  weaponFor(t: TankState, id: WeaponId): WeaponDef {
    if (id === 'normal' && this.formNormals.has(t.id) && this.fieldFormOf(t)) return this.formNormals.get(t.id)!;
    const w = this.unitW[t.id]?.[id] ?? WEAPONS[id];
    return t.taughtBlast && w.warhead.damage > 0 ? scaleWeaponArea(w, t.taughtBlast, 1) : w;
  }
  /** わざの進化の段階（無ければ null） */
  evoTier(t: Pick<TankState, 'id'>, id: WeaponId): 'kai' | 'shin' | null {
    const w = this.evoW[t.id]?.[id];
    return w ? (w.name.endsWith('真') ? 'shin' : 'kai') : null;
  }
  env(tanks: readonly TankState[] = this.tanks): PhysicsEnv {
    const stopsPierce = (id: number, ownerId: number) => {
      const t = tanks[id];
      return !!t && t.team !== tanks[ownerId]?.team && !t.decoy && (!!this.interceptorFor(t, tanks) || (!!this.coverRadius(t, tanks) &&
        tanks.some(u => u.alive && !u.dormant && !u.decoy && u.team === t.team && this.interceptorFor(u, tanks) === t)));
    };
    return { stopsPierce, terrain: this.terrain, tanks: tanks.map((t) => hitboxOf(t, this.defOf(t))), wind: this.wind, gates: this.gateViews(), vines: this.vineCells.size ? this.vineCells : undefined, ...this.propEnv() };
  }

  /** 戦場の仕掛けのうち、弾の飛び方に効く物（DECISIONS 477。AIの予測も同じ物を使う） */
  propEnv(): { blockers?: PropRect[]; mirrors?: PropRect[]; gusts?: GustBand[] } {
    if (!this.props.length) return {};
    const live = this.props.filter((q) => q.alive);
    const rect = (q: StageProp): PropRect => ({ id: q.id, x: q.x, y: q.y, w: q.w, h: q.h });
    const blockers = live.filter((q) => q.kind === 'barrel').map(rect);
    const mirrors = live.filter((q) => q.kind === 'mirror').map(rect);
    const gusts = live.filter((q) => q.kind === 'gust').map((q) => ({ x0: q.x, x1: q.x + q.w, accel: PROPS.gust.accel * (q.dir ?? 1) }));
    return { ...(blockers.length ? { blockers } : {}), ...(mirrors.length ? { mirrors } : {}), ...(gusts.length ? { gusts } : {}) };
  }
  /** 組になった星門（弾の物理・AI の見積もり用） */
  gateViews(): GateView[] {
    const out: GateView[] = [];
    for (const g of this.gates) if (g.bx !== undefined && g.by !== undefined) out.push({ id: g.id, ownerId: g.ownerId, ax: g.ax, ay: g.ay, bx: g.bx, by: g.by, r: GATE.radius, meteor: this.gateMeteor(this.tanks[g.ownerId]) });
    return out;
  }
  /** 手番を持つユニット（群れの雑魚を除く。DECISIONS 337） */
  turnUnits(): TankState[] {
    return this.hasMobs ? this.tanks.filter((t) => !t.mob) : this.tanks;
  }
  /** 群れの雑魚がいる・波がある（DECISIONS 337） */
  readonly hasMobs: boolean;
  readonly swarm: boolean;
  /** 風を固定する（ストーリー。DECISIONS 426） */
  private fixedWind: number | undefined;
  /** 群れの出てくる側（1＝右の端から、-1＝左の端から） */
  mobSide: 1 | -1 = 1;
  /** 群れ：波の数と、いま何番目の波か（0 から） */
  get waves(): number {
    return 1 + Math.max(0, ...this.setup.units.map((u) => u.wave ?? 0));
  }
  waveNow = 0;
  private mobSpawnX(): number {
    const W = this.stage.width;
    const d = W * SWARM.SPAWN_SPREAD * this.rng.next();
    return this.mobSide === 1 ? W - 20 - d : 20 + d;
  }
  /**
   * 群れの雑魚の1ステップ（DECISIONS 337）。時計が進んでいる間だけ動く：近い味方へ歩き、届いたら殴る。
   * 爆弾ゴブリンは届いたら自爆する。歩けない段差では跳ぶ。
   */
  private stepMobs(dt: number): void {
    for (const m of this.tanks) {
      if (!m.mob || !m.alive) continue;
      const md = MOBS[m.mob.kind];
      const def = this.defOf(m);
      if (md.fly !== undefined) {
        this.stepFlyingMob(m, md.fly, dt);
        continue;
      }
      if (!m.grounded) {
        if (settleStep(m, this.terrain, dt)) this.destroy(m, 'fall');
        continue;
      }
      if (md.treasure) {
        if (md.rare && md.speed > 0) this.stepRareMob(m, md, dt);
        continue;
      }
      const target = this.mobTarget(m);
      if (!target) continue;
      const dx = target.x - m.x;
      const reach = md.ranged ?? def.hitbox.w / 2 + this.defOf(target).hitbox.w / 2 + SWARM.REACH;
      m.facing = dx >= 0 ? 1 : -1;
      if (Math.abs(dx) > reach || (!md.ranged && Math.abs(target.y - m.y) > 40)) {
        if (md.hop) {
          // スライム：その場で少し待ってから、前へぴょんと跳ぶ（DECISIONS 345）
          m.mob.hop = (m.mob.hop ?? md.hop * this.rng.next()) - dt;
          if (m.mob.hop <= 0) {
            m.mob.hop = md.hop;
            m.vy = -SWARM.SLIME_HOP_VY;
            m.vx = m.facing * md.speed;
            m.grounded = false;
          }
          continue;
        }
        const x0 = m.x;
        moveStep(m, this.terrain, m.facing, { speed: md.speed, climbMaxDeg: def.climbMaxDeg }, dt);
        if (Math.abs(m.x - x0) < md.speed * dt * 0.2) m.mob.stuck += dt;
        else m.mob.stuck = 0;
        if (m.mob.stuck >= SWARM.STUCK_SECONDS) {
          m.mob.stuck = 0;
          m.vy = -SWARM.HOP_VY;
          m.x += m.facing * 2;
          m.grounded = false;
        }
        if (!m.grounded && settleStep(m, this.terrain, dt)) this.destroy(m, 'fall');
        continue;
      }
      m.mob.cd -= dt;
      if (m.mob.cd > 0) continue;
      m.mob.cd = md.every;
      if (md.bomb) {
        // 届いたら自爆（destroy の selfDestruct で爆発する）
        m.hp = 0;
        this.destroy(m, 'hp');
        continue;
      }
      if (md.ranged) {
        // 弓兵：その場から矢を射る（見た目の矢は mobShot。ダメージは射た時に入る）
        this.emit({ type: 'mobShot', tick: this.tick, unitId: m.id, targetId: target.id, x: m.x, y: m.y - def.hitbox.h * 0.6, tx: target.x, ty: target.y - this.defOf(target).hitbox.h * 0.5 });
        this.mobStrike(m, target, md.attack, true);
        continue;
      }
      this.mobStrike(m, target, md.attack);
    }
    this.spawnWaveIfClear();
  }
  /** レア敵（DECISIONS 478）：近づかれると離れる方へ逃げる。崖・谷の手前では止まる（自分からは落ちない） */
  private stepRareMob(m: TankState, md: MobDef, dt: number): void {
    const target = this.mobTarget(m);
    if (!target || !m.mob) return;
    const dx = target.x - m.x;
    if (Math.abs(dx) > 300) return;
    let dir: 1 | -1 = dx >= 0 ? -1 : 1;
    const W = this.terrain.width;
    const ahead = Math.round(m.x + dir * 16);
    const g = this.terrain.firstSolidBelow(ahead, Math.max(0, Math.round(m.y - 24)));
    if (ahead < 30 || ahead > W - 30 || g < 0 || g - m.y > 26) dir = (-dir) as 1 | -1;
    const back = this.terrain.firstSolidBelow(Math.round(m.x + dir * 16), Math.max(0, Math.round(m.y - 24)));
    if (back < 0 || back - m.y > 26) return;
    m.facing = dir;
    if (md.hop) {
      m.mob.hop = (m.mob.hop ?? md.hop * this.rng.next()) - dt;
      if (m.mob.hop <= 0) {
        m.mob.hop = md.hop;
        m.vy = -SWARM.SLIME_HOP_VY;
        m.vx = dir * md.speed;
        m.grounded = false;
      }
      return;
    }
    moveStep(m, this.terrain, dir, { speed: md.speed, climbMaxDeg: this.defOf(m).climbMaxDeg }, dt);
  }

  /** レア敵：味方の手番が来るたびに数え、0 になったら逃げる（倒されずに戦場から消える） */
  private rareTick(): void {
    for (const m of this.tanks) {
      if (!m.alive || m.dormant || m.rareLeft === undefined) continue;
      if (--m.rareLeft > 0) continue;
      m.alive = false;
      m.dormant = true;
      m.fled = true;
      this.emit({ type: 'status', tick: this.tick, unitId: m.id, sourceId: m.id, kind: 'flee', value: 0, x: m.x, y: m.y });
    }
  }

  /** 雑魚の狙う相手：いちばん近い（横の距離）敵の英雄。隠れている者は狙わない */
  private mobTarget(m: TankState): TankState | null {
    let target: TankState | null = null;
    for (const o of this.tanks) {
      if (!o.alive || o.team === m.team || o.mob || (o.hidden ?? 0) > 0) continue;
      if (!target || Math.abs(o.x - m.x) < Math.abs(target.x - m.x)) target = o;
    }
    return target;
  }
  /**
   * 空を飛ぶ雑魚（ハーピー。DECISIONS 341）：地形の上を決まった高さで飛んで近づき、
   * 届く所では低く舞い降りてつつく（殴りの間は高さを下げる）。段差・穴には止められない。
   */
  private stepFlyingMob(m: TankState, hover: number, dt: number): void {
    const md = MOBS[m.mob!.kind];
    const def = this.defOf(m);
    const target = this.mobTarget(m);
    // 高さは「自分の真下の地面」から測る（浮き島の上の空を飛び越えて高く上がらない）
    const ground = (): number => {
      let top = Infinity;
      for (let c = Math.floor(m.x) - m.halfSpan; c <= Math.floor(m.x) + m.halfSpan; c += 2) {
        const g = this.terrain.firstSolidBelow(c, Math.max(0, Math.floor(m.y)));
        if (g >= 0) top = Math.min(top, g);
      }
      return top;
    };
    const glide = (want: number, speed: number): void => {
      const step = Math.max(-speed * dt, Math.min(speed * dt, want - m.y));
      if (step !== 0 && !bodyBlocked(this.terrain, m.x, m.y + step, m.halfSpan, m.bodyH ?? 12)) m.y += step;
      m.vy = 0;
      m.grounded = true;
    };
    const g = ground();
    // 真下に地面が無い（浮き島の間の空）：相手の高さまで上がる。下にとどまって島の下に潜らないように（DECISIONS 354）
    const cruise = g === Infinity ? (target ? Math.min(m.y, target.y - hover) : m.y) : Math.max(30, g - hover);
    if (!target) {
      glide(cruise, 70);
      return;
    }
    const dx = target.x - m.x;
    const reach = def.hitbox.w / 2 + this.defOf(target).hitbox.w / 2 + SWARM.REACH;
    m.facing = dx >= 0 ? 1 : -1;
    // 上がりたいのに上がふさがっている（島の下など）：しばらく相手から離れる向きへ出てから上がる
    const stuckNow = (): void => {
      m.mob!.stuck = SWARM.STUCK_SECONDS;
      m.mob!.esc = m.facing === 1 ? -1 : 1;
    };
    const rise = (want: number, speed: number): void => {
      const y0 = m.y;
      glide(want, speed);
      if (m.y === y0 && want < m.y - 6) stuckNow();
    };
    // 壁・崖・島の下：しばらく上へ飛んで越える（その間は高さを下げない）
    if (m.mob!.stuck > 0) {
      m.mob!.stuck -= dt;
      const y0 = m.y;
      glide(m.y - md.speed, md.speed * 0.8);
      if (m.y === y0) {
        // 上もふさがっている（橋・島の下）：決めた向きへ離れて、出てから上がる。横もふさがっていたら少し下がる（島の底のでこぼこに当たっている）
        const esc = m.mob!.esc ?? (m.facing === 1 ? -1 : 1);
        if (hoverMove(m, this.terrain, esc, md.speed * 0.8, dt) === 0) {
          // その向きがふさがっていたら反対へ。両方ふさがっていたら少し下がる
          const back = esc === 1 ? -1 : 1;
          if (hoverMove(m, this.terrain, back, md.speed * 0.8, dt) > 0) m.mob!.esc = back;
          else glide(m.y + md.speed, md.speed * 0.5);
        }
      }
      return;
    }
    if (Math.abs(dx) > reach) {
      rise(cruise, 70);
      if (m.mob!.stuck > 0) return;
      if (hoverMove(m, this.terrain, m.facing, md.speed, dt) === 0) stuckNow();
      return;
    }
    // 届いた：相手の頭の高さまで舞い降りる（地面ごしには殴らない）
    const want = target.y - SWARM.SWOOP_HOVER;
    rise(want, 140);
    if (Math.abs(m.y - want) > 24) return;
    m.mob!.cd -= dt;
    if (m.mob!.cd > 0) return;
    m.mob!.cd = md.every;
    this.mobStrike(m, target, md.attack);
  }
  /** 雑魚の殴り：守り・盾・影分身は英雄の攻撃と同じように効く */
  private mobStrike(m: TankState, target: TankState, base: number, ranged = false): void {
    if (this.dodgeByDecoy(m, target)) return;
    let amount = Math.round(base * this.firepowerOf(m) * this.incomingMult(m, target) * this.guardFactor(target) * this.guardingFactor(target));
    if (amount <= 0) return;
    const actual = this.coverHit(m, target, amount, 'external');
    const covered = actual.recipient !== target;
    target = actual.recipient;
    amount = actual.damage;
    this.noteFactors(m, target);
    if ((target.shield ?? 0) > 0) {
      const absorb = Math.min(target.shield ?? 0, amount);
      target.shield = (target.shield ?? 0) - absorb;
      this.emit({ type: 'status', tick: this.tick, unitId: target.id, sourceId: m.id, kind: 'shield', value: -absorb, x: target.x, y: target.y });
      amount -= absorb;
      if (amount <= 0) return;
    }
    target.hp = Math.max(0, target.hp - amount);
    target.stats.damageTaken += amount;
    m.stats.damageDealt += amount;
    if (!ranged) this.emit({ type: 'mobHit', tick: this.tick, unitId: m.id, targetId: target.id, amount, x: m.x, y: m.y });
    this.emit({ type: 'damage', tick: this.tick, unitId: target.id, sourceId: m.id, amount, hitType: 'direct', x: target.x, y: target.y - 10, hpAfter: target.hp });
    if (covered) this.afterCover(m, target, amount);
    if (target.hp <= 0) {
      this.onKill(m);
      this.destroy(target, 'hp');
      this.checkEnd();
    }
  }
  /** 群れの有無に関係なく、全体の手番が進んだ時だけ復活させる。 */
  private reviveFallen(now: number): void {
    for (const t of this.tanks) {
      if (t.reviveTurn === undefined || t.alive || this.turn < t.reviveTurn) continue;
      t.reviveTurn = undefined;
      if (t.fellOut) continue;
      t.alive = true;
      t.deathCause = undefined;
      // 倒れている間の行動をためず、開始済みの手番にも割り込まない。
      if (!t.mob) t.nextTime = Math.max(now, t.nextTime);
      t.hp = Math.max(1, Math.round(t.maxHp * (this.defOf(t).reviveOnce ?? 0.5)));
      t.poison = undefined;
      this.emit({ type: 'revive', tick: this.tick, unitId: t.id, sourceId: t.id, hp: t.hp, x: t.x, y: t.y });
    }
  }
  /** 群れ：今いる敵が全滅して、まだ出ていない波があれば次の波を出す */
  /** 近接職の出撃位置を中央へ寄せる（DECISIONS 418）。地面が悪ければ少し戻す。中央は越えない */
  private meleeForwardX(x: number, W: number): number {
    const dir = x < W / 2 ? 1 : -1;
    for (let d = MELEE_FORWARD; d > 0; d -= 10) {
      const nx = Math.round(x + dir * d);
      if (dir * (W / 2 - nx) < 60) continue;
      if (goodSpawn(this.terrain, nx)) return nx;
    }
    return x;
  }

  private spawnWaveIfClear(): void {
    if (this.phase === 'over') return;
    if (this.tanks.some((t) => t.alive && t.team !== PLAYER_TEAM && !this.isTreasure(t))) return;
    const pending = this.tanks.filter((t) => t.dormant && t.splitParent === undefined);
    if (!pending.length) return;
    const next = Math.min(...pending.map((t) => t.wave ?? 0));
    this.waveNow = next;
    for (const t of pending) {
      if (t.wave !== next) continue;
      t.dormant = false;
      t.alive = true;
      if (t.mob) t.x = this.mobSpawnX();
      else {
        // 出てきた敵は1手番ぶん待ってから動く（味方が先に構えられる。DECISIONS 344）
        t.gaugeFrom = this.clock;
        t.nextTime = this.clock + this.defOf(t).initiative + this.delayFor(t, true);
      }
      t.y = 0;
      t.vy = 0;
      t.grounded = false;
      dropToGround(t, this.terrain);
      const fd = this.defOf(t);
      if (fd.flying) {
        t.y = Math.max(30, t.y - (fd.hoverHeight ?? 60));
        t.grounded = true;
      }
    }
    this.emit({ type: 'wave', tick: this.tick, wave: next + 1, waves: this.waves });
    // 波を越えた：生きている味方の体力が少し戻る（最後の波の強い敵に、削られきった体で挑まないように。DECISIONS 342）
    for (const t of this.tanks) {
      if (!t.alive || t.team !== PLAYER_TEAM || t.mob) continue;
      const amount = Math.min(t.maxHp - t.hp, Math.round(t.maxHp * SWARM.WAVE_HEAL));
      if (amount <= 0) continue;
      t.hp += amount;
      this.emit({ type: 'heal', tick: this.tick, unitId: t.id, sourceId: t.id, amount, hpAfter: t.hp, x: t.x, y: t.y });
    }
  }
  /** 宝箱（ミミック）：波の全滅・勝ち負けに数えない（DECISIONS 349） */
  isTreasure(t: TankState): boolean {
    return !!t.mob && !!MOBS[t.mob.kind].treasure;
  }
  /** 分かれる雑魚が倒れた：HPで倒れたら子がその場に出てくる。落ちたら子も出ない（DECISIONS 349） */
  private splitOnDeath(t: TankState, cause: 'hp' | 'fall'): void {
    const kids = this.tanks.filter((k) => k.splitParent === t.id && k.dormant);
    kids.forEach((k, j) => {
      k.dormant = false;
      if (cause !== 'hp' || t.fellOut) return;
      k.alive = true;
      k.x = Math.max(6, Math.min(this.terrain.width - 6, t.x + (j - (kids.length - 1) / 2) * 14));
      k.y = t.y;
      k.facing = t.facing;
      // 左右へぴょんと分かれる
      k.vx = (j % 2 === 0 ? -1 : 1) * 50;
      k.vy = -SWARM.SLIME_HOP_VY;
      k.grounded = false;
      if (k.mob) k.mob.cd = MOBS[k.mob.kind].every;
      this.emit({ type: 'status', tick: this.tick, unitId: k.id, sourceId: t.id, kind: 'split', value: kids.length, x: k.x, y: k.y });
    });
  }
  enemiesOf(t: TankState): TankState[] {
    return this.tanks.filter((o) => o.alive && o.team !== t.team);
  }
  /**
   * 行動のあと次の手番までの間：素早さだけで決まる（どのわざでも同じ・歩いても増えない）。撃たずに終えても同じ（DECISIONS 399）。
   * （weapon・moved は使わない。呼び出し側の互換のため残す）
   */
  delayFor(t: TankState, fired: boolean, _weapon?: WeaponDef, _moved?: number): number {
    return Math.round(((fired ? TURN.actionCost : TURN.restCost) * 100) / this.speedOf(t));
  }
  /** 素早さ */
  speedOf(t: TankState): number {
    const ls = this.defOf(t).lastStand;
    const base = speedOf(this.defOf(t));
    return ls ? Math.round(base * (1 + ls.speed * this.lostHpRate(t))) : base;
  }
  /** 失ったHPの割合（0〜1） */
  rekindleLoss(t: TankState): number {
    return Math.max(this.lostHpRate(t), t.rekindleLoss ?? 0);
  }

  private lostHpRate(t: TankState): number {
    return t.maxHp > 0 ? Math.max(0, Math.min(1, 1 - t.hp / t.maxHp)) : 0;
  }
  /** わざのクールダウン（ターン制。自分の手番の回数） */
  turnCooldown(w: WeaponDef): number {
    return cooldownTurns(w, this.delays);
  }
  /** そのわざがあと何回の自分の手番で使えるようになるか（0＝今使える） */
  turnCdLeft(t: TankState, id: WeaponId): number {
    return Math.max(0, t.turnCd?.[id] ?? 0);
  }
  /** 残りのスタミナ（DECISIONS 407）。歩く・跳ぶ・フック・攻撃・スキルで減る */
  staminaLeft(t: TankState): number {
    return staminaOf(t, this.defOf(t));
  }
  /** あと歩ける距離（px）。ターン制はスタミナから、リアルタイムは従来の移動力から */
  moveLeft(t: TankState): number {
    if (t.hold) return 0;
    const def = this.defOf(t);
    if (this.realtime) return t.rootedTurn ? 0 : def.moveRange - t.moveUsed;
    return moveLeftPx(t, def);
  }
  /** わざ1回に使うスタミナ（リアルタイムは 0） */
  attackCost(t: TankState, id: WeaponId): number {
    if (this.realtime) return 0;
    const w = this.weaponFor(t, id);
    return attackStamina(w, this.turnCooldown(w));
  }
  /** スタミナが足りるか。わざ（構え・隠れ身・影分身を除く）は1手番に1回（DECISIONS 427） */
  canAfford(t: TankState, id: WeaponId): boolean {
    if (this.realtime) return true;
    if (this.actionUsed(t) && endsAction(this.weaponFor(t, id))) return false;
    return this.staminaLeft(t) >= this.attackCost(t, id) - 1e-6;
  }
  /** この手番のわざ1回をもう使ったか（DECISIONS 427） */
  actionUsed(t: TankState): boolean {
    return !this.realtime && (t.actSpent ?? 0) >= STAMINA.max;
  }
  /** わざのあとに、まだ使える構え・隠れ身・影分身があるか（あれば手番を自動では終えない。DECISIONS 427） */
  private guardReady(t: TankState): boolean {
    if (this.realtime || this.guardedThisTurn) return false;
    return this.defOf(t).weapons.some((id) => {
      const w = this.weaponFor(t, id);
      if (!w.guard || this.turnCdLeft(t, id) > 0) return false;
      // 影分身は分身が残っていない時、復活の祈りは起こせる仲間がいる時だけ
      if (w.decoy && t.decoy) return false;
      if (w.revive !== undefined) return this.canRevive(t);
      return true;
    });
  }
  /**
   * 復活の祈りを今使えるか（1戦に1回・HPで倒れた仲間がいる）。敵の側（自分の陣営以外）は使えない：
   * 敵は基本起き上がらない（有輝さん「起き上がりは基本廃止で」DECISIONS 670）。敵のエルシアは光弾と癒しの祈りだけで戦う。
   */
  canRevive(t: TankState): boolean {
    if (t.team !== PLAYER_TEAM || t.reviveUsed) return false;
    return this.tanks.some((o) => !o.alive && o.team === t.team && o.id !== t.id && o.deathCause === 'hp' && o.reviveTurn === undefined);
  }
  /** いま使えるか（クールダウンが明けていて、スタミナが足りる） */
  usable(t: TankState, id: WeaponId): boolean {
    // 復活の祈りは敵の側では使えない（canRevive）
    if (t.team !== PLAYER_TEAM && this.weaponFor(t, id).revive !== undefined) return false;
    // 隠れ身はその手番の行動：攻撃した手番には使えない（使うと手番が終わる。ミャオ 691 → 隠れ身を持つ全員 692）
    if (!this.realtime && this.weaponFor(t, id).hideSelf && this.attackedThisTurn && this.activeId === t.id) return false;
    return !this.fieldLock(t, id) && this.turnCdLeft(t, id) === 0 && this.canAfford(t, id);
  }
  /** スタミナを使う。わざ（構え・隠れ身・影分身を除く）は手番の行動を使い切る（移動＋わざ1回。DECISIONS 427） */
  private spend(t: TankState, id: WeaponId): void {
    if (this.realtime) return;
    t.actSpent = (t.actSpent ?? 0) + this.attackCost(t, id);
    const w = this.weaponFor(t, id);
    const effect = w.mastery?.effect;
    if (effect === 'shield' || effect === 'inspire') {
      const ally = this.rescueTarget(t) ?? t;
      if (effect === 'shield') this.giveShield(ally, t, Math.round(ally.maxHp * .08));
      else this.giveBuff(ally, t, 1.2, ally === t ? 2 : 1);
    }
    if (endsAction(w)) t.actSpent = Math.max(t.actSpent, STAMINA.max);
  }

  /** 場から出ると戻る。火竜の体当たりだけは跳んだときの姿と攻撃を着地まで保つ。 */
  fieldFormOf(t: TankState) {
    if (!t.alive) return undefined;
    const form = this.defOf(t).fieldForm;
    if (!form) return undefined;
    if (form.normal.move === 'dragon_leap' && t.charging && t.chargeWeapon === 'normal') return form;
    return this.onFormField(t, form.element) ? form : undefined;
  }

  /** 着地まで続く変身演出とは別に、足元に有効な場があるかを調べる。 */
  fieldLock(t: TankState, id: WeaponId): string | undefined {
    const d = this.defOf(t);
    if (!d.fieldForm || id !== d.weapons[2]) return;
    const element = d.fieldForm.element;
    if (!t.alive || !this.onFormField(t, element)) return element === 'fire' ? '火の海で使用' : '氷の上で使用';
  }

  private onFormField(t: TankState, element: 'fire' | 'ice'): boolean {
    return this.zones.some(z => z.turnsLeft > 0 &&
      (z.kind === element || (element === 'ice' && z.kind === 'frost')) &&
      Math.hypot(t.x - z.x, t.y - 8 - z.y) <= z.radius);
  }

  /** 設置技を実際に放った時だけ足元にも場を作る。重ね撃ちでは自分の足元の場を更新する。 */
  private castHomeZone(t: TankState, weapon: WeaponId) {
    const form = this.defOf(t).fieldForm;
    if (!form || form.cast !== weapon) return;
    const z = { id: this.zoneSeq++, ownerId: t.id, team: t.team, kind: form.element,
      x: t.x, y: t.y, radius: form.radius, amount: form.amount, turnsLeft: form.turns, home: true };
    const old = this.zones.find(q => q.home && q.ownerId === t.id);
    if (old) {
      this.zones.splice(this.zones.indexOf(old), 1);
      this.emit({ type: 'zone', tick: this.tick, id: old.id, ownerId: old.ownerId, kind: old.kind,
        x: old.x, y: old.y, radius: old.radius, turns: 0, state: 'gone' });
    }
    this.zones.push(z);
    this.emit({ type: 'zone', tick: this.tick, id: z.id, ownerId: z.ownerId, kind: z.kind,
      x: z.x, y: z.y, radius: z.radius, turns: z.turnsLeft, state: 'placed' });
  }

  /** 攻撃者の実効火力（闘志：HP半分以下で上昇） */
  firepowerOf(owner: TankState, previewCast?: WeaponId): number {
    const d = this.defOf(owner);
    const moon = d.moonCycle ? 1 + (owner.moon ?? 0) * d.moonCycle.step : 1;
    const charge = d.chargeMagic ? 1 + (owner.charge ?? 0) * d.chargeMagic.step : 1;
    const stand = d.lastStand ? 1 + d.lastStand.attack * this.lostHpRate(owner) : 1;
    const blessing = this.fields.length && this.inSanctuary(owner) ? TEAM_PLAY.wing.attack : 1;
    // 設置技は発射時に変身済み。狙い中も同じ倍率を1回だけ使う。実弾は着弾時の位置で判定。
    const form = d.fieldForm && (previewCast === d.fieldForm.cast ? d.fieldForm : this.fieldFormOf(owner));
    return d.firepower * (form?.attack ?? 1) * blessing * (d.berserk && owner.hp <= owner.maxHp / 2 ? d.berserk : 1) * (owner.buff?.attack ?? 1) * moon * charge * stand;
  }

  /** スキルレベルによる威力・効果の倍率（Lv1 = 1、1段ごとに +SKILL_STEP） */
  skillPower(t: TankState, w: WeaponId | undefined): number {
    if (!w) return 1;
    return (1 + SKILL_STEP * ((this.skillLv[t.id]?.[w] ?? 1) - 1)) * this.starSkillMult(t);
  }
  /** 赤星ボーナスの倍率 */
  starSkillMult(t: TankState): number {
    return this.starMult[t.id] ?? 1;
  }
  skillLevel(t: TankState, w: WeaponId): number {
    return this.skillLv[t.id]?.[w] ?? 1;
  }

  /** 盾を構えている間の被ダメージ倍率 */
  guardingFactor(t: TankState): number {
    if (!((t.guarding ?? 0) > 0)) return 1;
    // スキルレベルで守りが固くなる（Lv5 で ×0.3）
    return Math.max(0.3, WEAPONS.guard.guard!.mult - 0.05 * (this.skillLevel(t, 'guard') - 1));
  }

  /** 強キャラ対策（DECISIONS 431）：その陣営に、field を持つ生きた英雄がいれば、その値（いなければ 0） */
  private auraOf(team: number, field: 'antiSummonAura' | 'groundAura' | 'headWardAura' | 'healCutAura'): number {
    let v = 0;
    for (const u of this.tanks) if (u.alive && u.team === team) v = Math.max(v, this.defOf(u)[field] ?? 0);
    return v;
  }
  coverRadius(g: TankState, units: readonly TankState[] = this.tanks): number {
    const r = this.defOf(g).intercept;
    if (!r || !g.alive || g.hp <= 0 || g.dormant || (g.wingCut ?? 0) > 0) return 0;
    return units.some(u => u.alive && !u.dormant && u.team !== g.team && this.defOf(u).groundAura) ? 0 : r;
  }

  /** 一撃ごとに最も近い守護が一人だけ引き受ける。同距離なら配置順。 */
  interceptorFor(target: TankState, units: readonly TankState[] = this.tanks): TankState | null {
    let best: TankState | null = null;
    let distance = Infinity;
    for (const g of units) {
      if (g.id === target.id || g.team !== target.team) continue;
      const r = this.coverRadius(g, units);
      if (!r) continue;
      const dx = Math.abs(g.x - target.x), dy = Math.abs(g.y - target.y);
      if (dx * dx + dy * dy > r * r || dx * dx + dy * dy >= distance) continue;
      best = g;
      distance = dx * dx + dy * dy;
    }
    return best;
  }

  private coveredDamage(damage: number): number {
    return damage > 0 ? Math.max(1, Math.round(damage * (1 - COVER_REDUCTION))) : 0;
  }

  /** 攻撃の当たり判定後、HPを引く直前に受け手を確定。反撃・継続ダメージには使わない。 */
  private coverHit(owner: TankState, target: TankState, damage: number, shield: 'internal' | 'external' | 'projectile' = 'internal', wave?: number[], area = !!wave) {
    const guard = damage > 0 && !(area && this.defOf(target).intercept) && target.alive && !target.decoy && owner.team !== target.team ? this.interceptorFor(target) : null;
    const recipient = guard ?? target;
    const duplicate = wave?.includes(recipient.id);
    if (!duplicate) wave?.push(recipient.id);
    if (!guard) return { recipient, damage: duplicate ? 0 : damage, duplicate };
    const defense = (t: TankState) => this.defOf(t).armor * this.guardingFactor(t) * this.incomingMult(owner, t);
    const saved = Math.min(target.hp, Math.max(0, damage - (target.shield ?? 0)));
    this.emit({ type: 'intercept', tick: this.tick, fromX: owner.x, unitId: target.id, guardId: guard.id, x: guard.x, y: guard.y, saved });
    if (duplicate) return { recipient, damage: 0, duplicate };
    let moved = Math.max(1, Math.round(damage * defense(guard) / Math.max(.01, defense(target))));
    // 弾は爆風の重複をまとめ、追加ダメージを足した後に一度だけ軽減する。
    if (shield !== 'projectile') moved = this.coveredDamage(moved);
    if (shield === 'internal' && guard.shield) {
      const absorbed = Math.min(moved, guard.shield);
      guard.shield -= absorbed;
      moved -= absorbed;
      this.emit({ type: 'status', tick: this.tick, unitId: guard.id, sourceId: owner.id, kind: 'shield', value: -absorbed, x: guard.x, y: guard.y });
    }
    return { recipient: guard, damage: moved, duplicate };
  }

  private afterCover(owner: TankState, guard: TankState, damage: number) {
    if (guard.defId === 'seraph_knight' && owner.alive) this.counterHit(guard, owner, Math.round(damage * TEAM_PLAY.wing.reflect));
    const heal = this.defOf(guard).interceptHeal;
    if (heal && guard.hp > 0) this.healUnit(guard, guard, Math.round(damage * heal));
  }

  /** 肩代わりとは別の軽減特性（聖女・魔物など）。 */
  guardFactor(target: TankState): number {
    const g = this.guardAuraOf(target);
    return g ? this.defOf(g).auraGuard!.mult : 1;
  }
  /** 守護の騎士（近くにいる、自分以外の味方） */
  guardAuraOf(target: TankState): TankState | null {
    let best: TankState | null = null;
    for (const g of this.tanks) {
      const gd = this.defOf(g).auraGuard;
      if (!gd || !g.alive || g.dormant || g.id === target.id || g.team !== target.team) continue;
      if (Math.abs(g.x - target.x) <= gd.radius && Math.abs(g.y - target.y) <= gd.radius &&
          (!best || gd.mult < this.defOf(best).auraGuard!.mult)) best = g;
    }
    return best;
  }

  /**
   * 1つの着弾が1両に与えるダメージ（副作用なし）。戦闘本体とAIの評価が共通で使う。
   * 命中区分 → 攻撃者の火力・弱点補正 → 被弾側の特性（重装甲など）の順に適用。
   */
  hitFor(owner: TankState, target: TankState, x: number, y: number, directTankId: number | undefined, wh: WarheadDef, weaponId?: WeaponId, shot?: { dist?: number; linked?: boolean; prey?: boolean; familiar?: boolean; preview?: boolean; dir?: { x: number; y: number } }): HitResult | null {
    // 身を隠している（闇討ちの後）：攻撃を受けない
    if ((target.hidden ?? 0) > 0) return null;
    // 味方の攻撃は当たらない（撃った本人の自爆は従来どおり）
    if (target.team === owner.team && target.id !== owner.id) return null;
    // 使い魔の弾は、置いた本人にも当たらない（DECISIONS 449）
    if (shot?.familiar && target.id === owner.id) return null;
    const tdef = this.defOf(target);
    // 雷（連鎖する雷のわざ）と使い魔（置いた使い魔・骸の弾）は、頭に当たってもクリティカルにしない（DECISIONS 509）。
    // 雷はわざの元の定義で見る（仲間を通って雷が乗った矢などは、矢のままクリティカルになる）
    const noHead = !!shot?.familiar || !!(weaponId ? this.weaponFor(owner, weaponId).warhead.chain : wh.chain);
    const r = computeHit({ id: target.id, x: target.x, y: target.y, facing: target.facing, def: tdef }, { x, y, directTankId, dir: shot?.dir, noHead }, wh, this.firepowerOf(owner, shot?.preview ? weaponId : undefined), this.hitTableFor(owner, weaponId));
    if (!r) return null;
    const taken = (r.hitType === 'direct' || r.hitType === 'weak' ? (tdef.directTakenMult ?? 1) : (tdef.blastTakenMult ?? 1)) * this.guardFactor(target) * this.guardingFactor(target);
    // 弓使い（headshotKill）は矢の全部が、銃弾（executeOnWeak：狙撃・銃撃など）は、頭に当てれば一撃必殺（ボスは除く）
    // 影分身：次の一撃を分身が引き受ける（ダメージ0）
    if (target.decoy && target.team !== owner.team) return { ...r, damage: 0 };
    // 獲物の印の矢（DECISIONS 371）：頭に当てても一撃必殺にならない・威力 ×0.8
    const preyMult = shot?.prey ? this.defOf(owner).preyHunt?.mult ?? 1 : 1;
    const execute = (this.defOf(owner).headshotKill || wh.executeOnWeak) && !this.setup.units[owner.id]?.noExecute && !shot?.prey;
    const warded = (target.headWard ?? 0) > 0 || this.auraOf(target.team, 'headWardAura') > 0;
    if (execute && r.hitType === 'weak' && !tdef.boss && target.hp > 0 && !warded) return { ...r, damage: target.hp };
    // 盾ゴブリン（DECISIONS 349）：向いている側から、頭より下に当たった直撃は盾で防ぐ（上からの弾・頭・爆風は通る）
    const sh = target.mob ? MOBS[target.mob.kind].shield : undefined;
    const shielded = sh !== undefined && (r.hitType === 'direct' || r.hitType === 'weak') && (x - target.x) * target.facing > 0 && y > target.y - tdef.hitbox.h * 0.65;
    const rareShell = target.mob ? MOBS[target.mob.kind].rare?.shell : undefined;
    const headOpen = rareShell && r.hitType === 'weak' && target.team !== owner.team ? 1 / rareShell : 1;
    const damage = Math.round(r.damage * preyMult * taken * headOpen * (shielded ? sh : 1) * this.skillPower(owner, weaponId) * this.markMult(owner, target) * this.incomingMult(owner, target) * this.gearHitMult(owner, target, shot) * this.statHitMult(owner, target, wh, weaponId));
    return damage > 0 ? { ...r, damage, ...(shielded ? { shielded: true } : {}) } : null;
  }

  /** ステータスで効くわざ（DECISIONS 439）：そのわざがキャラの statSkill なら、その設定（種類が kinds のどれかのとき） */
  statSkillFor(t: TankState, weaponId: WeaponId | undefined, ...kinds: StatSkillKind[]): StatSkill | undefined {
    const s = this.defOf(t).statSkill;
    return s && weaponId && s.weapon === weaponId && kinds.includes(s.kind) ? s : undefined;
  }
  /** ステータスで効くわざの足し分（ダメージ・回復・盾・HP の量。スキルLvの倍率は掛かる前） */
  statSkillFlat(t: TankState, s: StatSkill, target?: TankState): number {
    switch (s.kind) {
      case 'missingHp': return Math.max(0, t.maxHp - t.hp) * s.mult;
      case 'defense': return (this.defOf(t).defense ?? 0) * s.mult;
      case 'moveSpeed': return this.defOf(t).moveSpeed * s.mult;
      case 'targetHp': return (target?.hp ?? 0) * s.mult;
      case 'targetMaxHp': return (target?.maxHp ?? 0) * s.mult;
      case 'maxHp': case 'allyShield': case 'summonHp': return t.maxHp * s.mult;
      default: return 0;
    }
  }
  /** 当てたときに効くステータスのわざの倍率（相手の今のHP は足し分を倍率に直す。素早さは相手より速いと倍率） */
  statHitMult(owner: TankState, target: TankState, wh: WarheadDef, weaponId: WeaponId | undefined): number {
    if (target.team === owner.team) return 1;
    const s = this.statSkillFor(owner, weaponId, 'targetHp', 'speed');
    if (!s) return 1;
    if (s.kind === 'speed') return this.defOf(owner).delayMult < this.defOf(target).delayMult - 1e-6 ? s.mult : 1;
    const base = wh.damage * this.firepowerOf(owner);
    return base > 0 ? 1 + this.statSkillFlat(owner, s, target) / base : 1;
  }

  /** 相手に状態異常が付いているか（毒・燃焼・鈍足・印・眠り・根・弱体・気絶） */
  hasStatus(t: TankState): boolean {
    return !!(t.poison || t.mark || t.slow || t.rooted || t.asleep || (t.vuln ?? 0) > 0 || (t.stun ?? 0) > 0);
  }
  /**
   * 装備の条件付きの倍率（DECISIONS 308）：撃った側の「ボス特攻・状態異常特攻・瀕死時の攻撃力・連鎖時ダメージ・近距離ダメージ」を
   * 合計して +40% まで、受けた側の「瀕死時の被ダメージ軽減」を掛ける。状態異常はその弾で付ける前に判定する。
   */
  gearHitMult(owner: TankState, target: TankState, shot?: { dist?: number; linked?: boolean }): number {
    const of = this.defOf(owner).gearFx;
    const tdef = this.defOf(target);
    const tf = tdef.gearFx;
    let cond = 0;
    if (of && target.team !== owner.team) {
      if (of.boss && tdef.boss) cond += of.boss;
      if (of.status && this.hasStatus(target)) cond += of.status;
      if (of.lowAtk && owner.hp <= owner.maxHp * GEAR_LOW_HP) cond += of.lowAtk;
      if (of.chainDmg && shot?.linked) cond += of.chainDmg;
      if (of.near && shot?.dist !== undefined && shot.dist <= RANGE_BONUS.NEAR) cond += of.near;
    }
    const low = tf?.lowDef && target.hp <= target.maxHp * GEAR_LOW_HP ? 1 - tf.lowDef : 1;
    // 連続ヘッドショット（伝説の装備。DECISIONS 316）：それまで続けて頭に当てた数 × 上乗せ（最大 +30%）
    const streak = of?.uHeadStreak && target.team !== owner.team ? 1 + Math.min(HEAD_STREAK_MAX, of.uHeadStreak * (owner.headStreak ?? 0)) : 1;
    return (1 + Math.min(GEAR_CAP.cond, cond)) * low * streak;
  }

  /** 雷撃の連鎖先：着弾点から range 内で最も近い敵 */
  /** 雷撃の連鎖先（count 回まで、前の連鎖先から次の最も近い敵へ。同じ敵には1回） */
  chainTargets(owner: TankState, x: number, y: number, wh: WarheadDef, tanks: readonly TankState[] = this.tanks): TankState[] {
    const out: TankState[] = [];
    if (!wh.chain) return out;
    let px = x;
    let py = y;
    for (let i = 0; i < (wh.chain.count ?? 1); i++) {
      const t = this.chainTarget(owner, px, py, wh, tanks, out);
      if (!t) break;
      out.push(t);
      px = t.x;
      py = t.y - 8;
    }
    return out;
  }

  chainTarget(owner: TankState, x: number, y: number, wh: WarheadDef, tanks: readonly TankState[] = this.tanks, exclude: readonly TankState[] = []): TankState | null {
    if (!wh.chain) return null;
    let best: TankState | null = null;
    let bestD = wh.chain.range;
    for (const t of tanks) {
      if (!t.alive || t.team === owner.team || (t.hidden ?? 0) > 0 || exclude.includes(t)) continue;
      const raw = Math.hypot(t.x - x, t.y - 8 - y);
      if (raw > wh.chain.range) continue;
      // 感電（状態の反応）：印・脆弱の敵へ先に跳ぶ
      const d = REACTIONS.on && (t.mark || (t.vuln ?? 0) > 0) ? raw * REACTIONS.shockPull : raw;
      if (d <= bestD) {
        bestD = d;
        best = t;
      }
    }
    return best;
  }

  chainDamage(owner: TankState, target: TankState, wh: WarheadDef): number {
    if (!wh.chain) return 0;
    return Math.round(wh.chain.damage * this.firepowerOf(owner) * this.defOf(target).armor * this.guardingFactor(target));
  }
  /** HUD用：今後 n 回の行動順予測 */
  forecast(n = 5): ForecastEntry[] {
    const cur = this.phase === 'over' || this.phase === 'charging' ? null : this.activeId;
    return forecast(
      this.turnUnits(),
      n,
      (id, isCurrent) => {
        const t = this.tanks[id];
        if (isCurrent) return this.delayFor(t, this.phase === 'aiming' || this.actionFired);
        return this.delayFor(t, true, this.weaponOf(t), 0);
      },
      cur,
    );
  }

  // ---------- 入力 ----------
  /** 行動中ユニットへのコマンド。受理されたら記録して true */
  apply(cmd: BattleCommand, unitId: number = this.activeId): boolean {
    if (this.realtime) return this.applyRealtime(cmd, unitId);
    const t = this.active;
    if (!t || !t.alive || this.phase !== 'aiming') return false;
    const def = this.defOf(t);
    switch (cmd.type) {
      case 'aim':
        t.angle = Math.round(Math.max(ANGLE_MIN, Math.min(ANGLE_MAX, cmd.angle)) * 10) / 10;
        break;
      case 'power':
        t.power = Math.round(Math.max(POWER_MIN, Math.min(POWER_MAX, cmd.power)) * 10) / 10;
        break;
      case 'weapon':
        if (!def.weapons.includes(cmd.weaponId) || this.fieldLock(t, cmd.weaponId)) return false;
        // クールダウン中のわざは選べない
        if (this.turnCdLeft(t, cmd.weaponId) > 0) return false;
        if (this.mustShoot && !this.canForceShot(t, cmd.weaponId)) return false;
        t.weaponId = cmd.weaponId;
        break;
      case 'face':
        t.facing = cmd.facing;
        break;
      case 'move':
        this.moveInput = cmd.dir;
        if (cmd.dir !== 0) t.facing = cmd.dir;
        break;
      case 'jump': {
        // 地上にいて、移動力が残っているときだけ跳べる（移動力を消費＝ディレイ加算）
        const jumpCost = def.freeJump ? 0 : JUMP_COST_PX;
        // 飛翔（DECISIONS 391）：空中でも羽ばたいて跳べる（1回の空中で flaps 回まで）
        const flap = !t.grounded && !!def.flight && (t.flaps ?? 0) < def.flight.flaps && !t.hook && !t.charging && !((t.wingCut ?? 0) > 0) && !this.tanks.some((u) => u.alive && u.team !== t.team && this.defOf(u).groundAura);
        if (def.flying || (!t.grounded && !flap) || t.rootedTurn || this.moveLeft(t) < jumpCost) return false;
        if (flap) t.flaps = (t.flaps ?? 0) + 1;
        if (def.landShock) t.shockArmed = true;
        // 移動入力中ならその方向へ、入力が無ければ真上へ跳ぶ。移動入力は保持し、着地後も移動を続ける
        const k = (def.jumpMult ?? 1) * jumpScale(cmd.power);
        const dir = cmd.dir ?? this.moveInput;
        t.moveUsed += jumpCost;
        startJump(t, dir === 0 ? t.facing : dir, JUMP_VY * k, dir === 0 ? 0 : JUMP_VX * k);
        this.emit({ type: 'jump', tick: this.tick, unitId: t.id, x: t.x, y: t.y, facing: t.facing });
        break;
      }
      case 'fire': {
        if (this.fieldLock(t, t.weaponId)) return false;
        const w = this.weaponOf(t);
        if (this.mustShoot && !this.canForceShot(t, w.id)) return false;
        if (w.melee || w.leap || w.guard) {
          if (!this.swordMove(t, w)) return false;
          break;
        }
        if (this.turnCdLeft(t, w.id) > 0) return false;
        // スタミナが足りなければ撃てない（DECISIONS 407）。二度撃ち・星門の2発目はスタミナを使わない
        const followUp = this.mustShoot;
        if (!followUp && !this.canAfford(t, w.id)) return false;
        // 押すだけの固有スキル：狙わずにその場で発動して手番を終える
        if (w.instant || w.cast) {
          if (w.cast && !this.castSkill(t, w)) return false;
          if (w.instant) this.castField(t, w);
          this.spend(t, w.id);
          // アンコールは仲間に手番を渡すわざなので、使ったら自分の手番を終える（DECISIONS 407）
          if (w.cast === 'encore') this.endRequested = true;
          t.lastWeaponId = w.id;
          const cd0 = this.turnCooldown(w);
          if (cd0 > 0) t.turnCd = { ...t.turnCd, [w.id]: cd0 + 1 };
          this.moveInput = 0;
          this.actionFired = true;
          t.stats.shots++;
          // 使い魔に撃たせるわざは、弾が飛んでいる間は待つ（DECISIONS 441）
          this.phase = this.projectiles.length > 0 ? 'flight' : 'settling';
          this.settleTicks = MIN_SETTLE_TICKS;
          break;
        }
        if (!t.grounded) return false;
        // 隠れている間に攻撃すると姿を現す
        if ((t.hidden ?? 0) > 0) {
          t.hidden = 0;
          this.emit({ type: 'hide', tick: this.tick, unitId: t.id, x: t.x, y: t.y, reveal: true });
        }
        // 仲間投げ：すぐそばに仲間がいなければ使えない
        if (w.carry && !this.carryTarget(t)) return false;
        if (!followUp) this.spend(t, w.id);
        this.fire(t);
        this.mustShoot = false;
        // 二度撃ち（リリィ）：この手番の1発目なら、弾が落ち着いたあとにもう1発（DECISIONS 388）
        if (def.doubleShot && !this.realtime && this.doubleTurn !== this.turn) {
          this.doubleTurn = this.turn;
          this.gateResume = true;
        }
        t.lastWeaponId = w.id;
        // クールダウン：自分の次の手番から N 回のあいだ使えない（手番の始めに1つ減るので +1）
        const cd = this.turnCooldown(w);
        if (cd > 0) t.turnCd = { ...t.turnCd, [w.id]: cd + 1 };
        // 月の満ち欠け：大技を撃ったら、次の手番で新月に戻る
        if (def.moonCycle?.reset.includes(w.id)) t.moonReset = true;
        break;
      }
      case 'release':
        return false;
      case 'hook':
        // フック：歩ける距離を少し使う（刺さったときだけ）
        if (def.flying || t.hook || t.rootedTurn || this.moveLeft(t) < hookTurnCost(def)) return false;
        if (this.startHook(t, cmd.x, cmd.y)) t.moveUsed += hookTurnCost(def);
        break;
      case 'endTurn':
        // 星門の2発目待ち：手番は終えられない。いまの狙いのまま撃つ（撃てない時だけ手番を終える）
        if (this.mustShoot) {
          this.moveInput = 0;
          if (t.grounded && this.canForceShot(t, t.weaponId)) return this.apply({ type: 'fire' });
          this.mustShoot = false;
        }
        this.moveInput = 0;
        this.endRequested = true;
        // 攻撃してから手番を終えたときは「撃った」扱いのまま（スタミナ制。DECISIONS 407）
        this.actionFired = this.attackedThisTurn;
        this.phase = 'settling';
        this.settleTicks = MIN_SETTLE_TICKS;
        break;
    }
    if (cmd.type === 'fire' && (def.rarity === 'SSR' || (!def.enemyOnly && !def.shelved && signatureOf(def) === t.weaponId))) {
      this.emit({ type: 'skillUsed', tick: this.tick, unitId: t.id, weaponId: t.weaponId });
    }
    this.commandLog.push({ tick: this.tick, unitId: t.id, cmd });
    return true;
  }

  private applyRealtime(cmd: BattleCommand, id: number): boolean {
    const t = this.tanks[id];
    if (!t || !t.alive || this.phase !== 'live') return false;
    const def = this.defOf(t);
    // 眠り（攻撃されるまで）は動けない。移動封じは歩く・跳ぶ・フックができない（DECISIONS 211）
    const stunned = (t.stun ?? 0) > 0 || !!t.asleep;
    const rooted = !!t.rooted;
    switch (cmd.type) {
      case 'aim':
        t.angle = Math.round(Math.max(ANGLE_MIN, Math.min(ANGLE_MAX, cmd.angle)) * 10) / 10;
        break;
      case 'power':
        t.power = Math.round(Math.max(POWER_MIN, Math.min(POWER_MAX, cmd.power)) * 10) / 10;
        break;
      case 'weapon':
        if (!def.weapons.includes(cmd.weaponId) || this.fieldLock(t, cmd.weaponId)) return false;
        t.weaponId = cmd.weaponId;
        break;
      case 'face':
        t.facing = cmd.facing;
        break;
      case 'move':
        t.moveDir = cmd.dir;
        if (cmd.dir !== 0) t.facing = cmd.dir;
        break;
      case 'jump': {
        const flapRt = !t.grounded && !!def.flight && (t.flaps ?? 0) < def.flight.flaps && !t.charging;
        if (def.flying || (!t.grounded && !flapRt) || t.hook || stunned || rooted) return false;
        if (flapRt) t.flaps = (t.flaps ?? 0) + 1;
        if (def.landShock) t.shockArmed = true;
        const k = (def.jumpMult ?? 1) * jumpScale(cmd.power);
        const dir = cmd.dir ?? t.moveDir ?? 0;
        startJump(t, dir === 0 ? t.facing : dir, JUMP_VY * k, dir === 0 ? 0 : JUMP_VX * k);
        this.emit({ type: 'jump', tick: this.tick, unitId: t.id, x: t.x, y: t.y, facing: t.facing });
        break;
      }
      case 'fire': {
        if (this.fieldLock(t, t.weaponId)) return false;
        const w = this.weaponOf(t);
        if (stunned || this.cooldownLeft(t, t.weaponId) > 0) return false;
        // 構えたまま別のわざを使うと、構えは解ける
        if (t.guardHold) {
          if (t.guardHold.weaponId === w.id) return false;
          this.endGuardHold(t);
        }
        if (w.melee || w.leap || w.guard) {
          if (!this.swordMove(t, w)) return false;
          // 構え（盾・反撃）：押している間だけ続く。クールタイムは離したときから（DECISIONS 211）
          if (isHoldGuard(w)) t.guardHold = { weaponId: w.id, since: this.tick };
          else t.cooldowns = { ...t.cooldowns, [w.id]: this.weaponCooldown(t, w) };
          break;
        }
        // 押すだけの固有スキル（リアルタイム）：12秒続き、雷雲・聖域は4秒ごとに効く
        if (w.cast) {
          if (!this.castSkill(t, w)) return false;
          t.cooldowns = { ...t.cooldowns, [w.id]: this.weaponCooldown(t, w) };
          break;
        }
        if (w.instant) {
          this.castField(t, w);
          const f = this.fields[this.fields.length - 1];
          if (f) this.fieldClock.set(f.id, { next: this.tick + Math.round(4 / FIXED_DT), end: this.tick + Math.round(12 / FIXED_DT) });
          t.cooldowns = { ...t.cooldowns, [w.id]: this.weaponCooldown(t, w) };
          break;
        }
        if (!t.grounded) return false;
        if (w.carry && !this.carryTarget(t)) return false;
        this.fireRealtime(t);
        t.lastWeaponId = w.id;
        break;
      }
      case 'release':
        if (!t.guardHold) return false;
        this.endGuardHold(t);
        break;
      case 'hook':
        if (def.flying || t.hook || stunned || rooted || (t.hookCd ?? 0) > 0) return false;
        this.startHook(t, cmd.x, cmd.y);
        t.hookCd = HOOK.COOLDOWN * (this.defOf(t).hookCostMult ?? 1);
        break;
      case 'endTurn':
        return false;
    }
    if (cmd.type === 'fire' && (def.rarity === 'SSR' || (!def.enemyOnly && !def.shelved && signatureOf(def) === t.weaponId))) {
      this.emit({ type: 'skillUsed', tick: this.tick, unitId: t.id, weaponId: t.weaponId });
    }
    this.commandLog.push({ tick: this.tick, unitId: t.id, cmd });
    return true;
  }

  /** リアルタイム：押している間の構えを終える（離した・時間切れ）。構えていた長さに応じたクールタイム */
  private endGuardHold(t: TankState): void {
    const h = t.guardHold;
    if (!h) return;
    t.guardHold = null;
    t.guarding = 0;
    t.counter = 0;
    const w = this.weaponFor(t, h.weaponId);
    const held = (this.tick - h.since) * FIXED_DT;
    t.cooldowns = { ...t.cooldowns, [w.id]: Math.max(this.weaponCooldown(t, w), held * REALTIME.GUARD_CD_PER_SEC) };
    this.emit({ type: 'status', tick: this.tick, unitId: t.id, sourceId: t.id, kind: 'guardEnd', value: Math.round(held * 10) / 10, x: t.x, y: t.y });
  }

  /** リアルタイム：手番で数える状態を秒で消す（付いた瞬間から数える。当たって消えたら数え直し）（DECISIONS 211） */
  private tickStatusTimers(t: TankState, dt: number): void {
    const L = (t.rtLeft ??= {});
    const R = REALTIME;
    const watch = (key: keyof NonNullable<TankState['rtLeft']>, on: boolean, sec: number, clear: () => void) => {
      if (!on) {
        delete L[key];
        return;
      }
      if (L[key] === undefined) {
        L[key] = sec;
        return;
      }
      L[key]! -= dt;
      if (L[key]! <= 0) {
        delete L[key];
        clear();
      }
    };
    watch('root', !!t.rooted, R.DISABLE_SECONDS, () => (t.rooted = false));
    watch('sleep', !!t.asleep, R.DISABLE_SECONDS, () => {
      t.asleep = false;
      this.flowerWake(t);
      this.emit({ type: 'status', tick: this.tick, unitId: t.id, sourceId: t.id, kind: 'wake', value: 0, x: t.x, y: t.y });
    });
    watch('vuln', !!t.vuln, R.ONE_HIT_SECONDS, () => (t.vuln = undefined));
    watch('ward', !!t.ward, R.ONE_HIT_SECONDS, () => (t.ward = undefined));
    watch('decoy', !!t.decoy, R.ONE_HIT_SECONDS, () => (t.decoy = false));
    watch('shield', !!t.shield, R.SHIELD_SECONDS, () => {
      t.shield = undefined;
      t.shieldTurns = undefined;
    });
    // 弱点の印は、付けられた敵の側で数える
    watch('mark', !!t.mark, R.ONE_HIT_SECONDS, () => (t.mark = undefined));
  }

  /** リアルタイム：手番を早める（ターン制の時間 amount）＝わざのクールタイムを amount ÷ 100 秒縮める */
  private hasteRealtime(t: TankState, owner: TankState, amount: number): void {
    const sec = amount / REALTIME.HASTE_DIVISOR;
    if (sec <= 0 || !t.cooldowns) return;
    const cds = { ...t.cooldowns };
    let any = false;
    for (const k of Object.keys(cds) as WeaponId[]) {
      if ((cds[k] ?? 0) > 0) any = true;
      cds[k] = Math.max(0, (cds[k] ?? 0) - sec);
    }
    t.cooldowns = cds;
    if (any) this.emit({ type: 'status', tick: this.tick, unitId: t.id, sourceId: owner.id, kind: 'haste', value: Math.round(amount), x: t.x, y: t.y });
  }

  /**
   * スロウ（DECISIONS 261）：行動ゲージの溜まりを遅くする（強さ amount から割合 15〜40%）。
   * ターン制・ATB：今溜めているゲージの残りと、次の1回の待ち時間が遅くなる。リアルタイム：その秒数のあいだ、クールタイムの戻りと歩く速さが遅くなる。
   * 返り値は遅くなる割合（%、知らせに出す）
   */
  private applySlow(t: TankState, amount: number, owner: TankState): number {
    const rate = slowRate(amount);
    const prev = t.slow;
    if (this.realtime) {
      t.slow = { rate: Math.max(rate, prev?.rate ?? 0), turns: 0, sec: Math.max(amount / REALTIME.SLOW_SEC_DIVISOR, prev?.sec ?? 0) };
    } else {
      // 今溜めているゲージ：残りを遅くする（もうスロウなら、強くなった分だけ）
      const before = prev?.rate ?? 0;
      if (t !== this.active && rate > before) {
        const now = this.atb ? this.clock : (this.active?.nextTime ?? t.nextTime);
        const rem = Math.max(0, t.nextTime - now);
        t.nextTime = now + Math.round((rem * (1 - before)) / (1 - rate));
      }
      t.slow = { rate: Math.max(rate, before), turns: Math.max(this.gearTurns(owner, t, SLOW.turns, true), prev?.turns ?? 0), sec: 0 };
    }
    const pct = Math.round(t.slow.rate * 100);
    this.emit({ type: 'status', tick: this.tick, unitId: t.id, sourceId: owner.id, kind: 'snare', value: pct, x: t.x, y: t.y });
    return pct;
  }

  /**
   * 剣士のわざ：跳躍（自分を飛ばす）・斬撃（目の前の敵を斬る）。手番は終わらない（そのあと歩ける）。
   * ターン制では近接の攻撃（斬る・特攻）は1手番に1回で、そのあとは撃てない（スタミナは廃止。DECISIONS 400）
   */
  private swordMove(t: TankState, w: WeaponDef): boolean {
    // ターン制：振り終わる前に続けて振れないよう、短い間を空ける
    if (!this.realtime && this.cooldownLeft(t, w.id) > 0) return false;
    // 隠れ身は1手番に1回（ターン制）
    if (!this.realtime && w.leap?.hide && t.hiddenUsed) return false;
    // 隠れ身・影分身などクールダウンのあるわざ（ターン制。DECISIONS 287）
    if (!this.realtime && this.turnCdLeft(t, w.id) > 0) return false;
    if ((w.leap || w.iaiBodies) && (!t.grounded || t.hook)) return false;
    // スタミナが足りれば何度でも振れる（DECISIONS 407）
    if (!this.canAfford(t, w.id)) return false;
    this.spend(t, w.id);
    if (!w.guard) this.actionHitEnemy = false;
    if (!this.realtime && !w.guard) this.attackedThisTurn = true;
    const recover = !this.guardedThisTurn && (w.hideSelf || w.decoy || w.mastery?.effect === 'recover');
    if (!this.realtime && w.guard) this.guardedThisTurn = true;
    // 隠れている間に攻撃すると姿を現す（構えは攻撃ではない）
    if (!w.guard && (t.hidden ?? 0) > 0) {
      t.hidden = 0;
      this.emit({ type: 'hide', tick: this.tick, unitId: t.id, x: t.x, y: t.y, reveal: true });
    }
    if (w.leap?.hide) t.hiddenUsed = true;
    if (!this.realtime && w.cooldownTurns) t.turnCd = { ...t.turnCd, [w.id]: w.cooldownTurns + 1 };
    if (w.iaiBodies) {
      const def = this.defOf(t);
      const route = iaiRoute(this.terrain, t, def, t.angle, t.facing, w.iaiBodies);
      const targets = this.tanks.filter((o) => o.alive && o.team !== t.team && !o.hidden && iaiHits(route, def, o, this.defOf(o)));
      // 白狼が斬り抜けて氷を出ても、踏み切った時の攻撃倍率を使う。
      const power = def.fieldForm ? this.firepowerOf(t) : undefined;
      this.teleport(t, route);
      this.emit({ type: 'iai', tick: this.tick, unitId: t.id, weaponId: w.id, ...route, targets: targets.map((o) => ({ x: o.x, y: o.y - this.defOf(o).hitbox.h / 2 })) });
      t.stats.shots++;
      if (w.leap) {
        // レンは跳び掛かりの固有効果・装備・使い魔への特効を残す。
        this.chargeHits(t, w, [], route, targets);
      } else if (w.melee) {
        const base = w.melee.damage * (t.smokeBoost ?? 1);
        t.smokeBoost = undefined;
        for (const o of targets) this.iaiStrike(t, o, w.id, base, power);
      }
    } else if (w.leap) {
      if (this.realtime) t.moveDir = 0;
      else this.moveInput = 0;
      startLeap(t, w, t.angle, t.power, t.facing);
      if (w.leap.damage) {
        t.charging = [];
        t.leapsThisTurn = (t.leapsThisTurn ?? 0) + 1;
        t.leapFromY = t.y;
        t.leapFromX = t.x;
        t.chargeWeapon = w.id;
        t.chargeHide = !!w.leap.hide;
      }
      this.emit({ type: 'leap', tick: this.tick, unitId: t.id, x: t.x, y: t.y, facing: t.facing });
    } else if (w.revive) {
      // 復活の祈り：倒れた仲間（落下以外）を起こす。1戦に1回
      const fallen = this.tanks.find((o) => !o.alive && o.team === t.team && o.id !== t.id && o.deathCause === 'hp' && o.reviveTurn === undefined);
      if (!fallen || !this.canRevive(t)) return false;
      t.reviveUsed = true;
      fallen.alive = true;
      fallen.deathCause = undefined;
      const rate = this.realtime || w.mastery ? w.revive : revivalRate(w.revive, this.skillLevel(t, w.id));
      fallen.hp = Math.max(1, Math.round(fallen.maxHp * rate));
      fallen.poison = undefined;
      fallen.nextTime = Math.max(fallen.nextTime, t.nextTime) + 40;
      dropToGround(fallen, this.terrain);
      this.emit({ type: 'revive', tick: this.tick, unitId: fallen.id, sourceId: t.id, hp: fallen.hp, x: fallen.x, y: fallen.y });
    } else if (w.hideSelf) {
      // 隠れ身：その場で身を隠す（次の自分の手番まで攻撃を受けない。攻撃すると姿を現す）
      t.hidden = this.realtime ? REALTIME_HIDE_SECONDS : 1;
      if (this.realtime) t.moveDir = 0;
      else if (w.hideRefund) t.moveUsed = 0;
      // 隠れ身を使うとその手番は終わる（隠れてから跳び掛かれない。有輝さん「1で」691、「隠れ身キャラは統一してほしい」692）
      if (!this.realtime) {
        this.moveInput = 0;
        this.endRequested = true;
        this.actionFired = this.attackedThisTurn;
        this.phase = 'settling';
        this.settleTicks = MIN_SETTLE_TICKS;
      }
      this.emit({ type: 'hide', tick: this.tick, unitId: t.id, x: t.x, y: t.y });
    } else if (w.decoy) {
      // 影分身：次の一撃を分身が引き受ける
      t.decoy = true;
      if (this.realtime) t.moveDir = 0;
      else this.moveInput = 0;
      this.emit({ type: 'status', tick: this.tick, unitId: t.id, sourceId: t.id, kind: 'decoy', value: 1, x: t.x, y: t.y });
    } else if (w.guard) {
      t.guarding = this.realtime ? w.guard.seconds : 1;
      // 反撃の構え：構えている間に攻撃してきた敵へダメージを返す
      t.counter = w.guard.counter ?? 0;
      if (this.realtime) t.moveDir = 0;
      else this.moveInput = 0;
      this.emit({ type: 'guard', tick: this.tick, unitId: t.id, x: t.x, y: t.y });
    } else if (w.melee) {
      const def = this.defOf(t);
      const box = slashBox(t.x, t.y, t.facing, def, w);
      // 突進（アルトの突き飛ばし。DECISIONS 693）：前へまっすぐ駆け、通り道の敵を全員まとめて殴って前へ吹き飛ばす。
      // 一番手前の敵の前で止まる（敵をすり抜けない）。
      let rushIds: Set<number> | undefined;
      if (w.melee.rush) {
        const full = iaiRoute(this.terrain, t, def, 0, t.facing, w.melee.rush);
        const hit = this.tanks.filter((o) => o.alive && o.team !== t.team && !((o.hidden ?? 0) > 0) && (iaiHits(full, def, o, this.defOf(o)) || inSlash(box, o.x, o.y, this.defOf(o))));
        rushIds = new Set(hit.map((o) => o.id));
        let route = full;
        if (hit.length) {
          const first = hit.reduce((a, o) => ((o.x - t.x) * t.facing < (a.x - t.x) * t.facing ? o : a));
          const stop = Math.max(0, (first.x - t.x) * t.facing - (def.hitbox.w + this.defOf(first).hitbox.w) / 2 - 2);
          route = iaiRoute(this.terrain, t, def, 0, t.facing, stop / def.hitbox.h);
        }
        this.teleport(t, route);
        this.emit({ type: 'iai', tick: this.tick, unitId: t.id, weaponId: w.id, ...route, targets: hit.map((o) => ({ x: o.x, y: o.y - this.defOf(o).hitbox.h / 2 })) });
      }
      let hits = 0;
      let backstabs = 0;
      for (let o of this.tanks) {
        if (!o.alive || o.team === t.team || (o.hidden ?? 0) > 0) continue;
        const odef = this.defOf(o);
        if (rushIds ? !rushIds.has(o.id) : !inSlash(box, o.x, o.y, odef)) continue;
        // 背後から（相手がこちらに背を向けている）：倍率（盗賊は追加効果でさらに上がる）
        const backFacing = o.facing === t.facing && (o.x - t.x) * t.facing >= 0;
        const sleepAmbush = !!w.melee.backstab && REACTIONS.on && !!o.asleep && !backFacing;
        const behind = !!w.melee.backstab && (backFacing || sleepAmbush);
        if (sleepAmbush) this.emitReact(o, t, REACT.ambush);
        if (behind) backstabs++;
        const fx = def.stabEffect;
        const backMult = fx?.kind === 'backstab' ? fx.mult : def.backstab ?? w.melee.backstab ?? 1;
        {
          if (this.dodgeByDecoy(t, o)) {
            hits++;
            continue;
          }
          const strike = t.hookStrikeReady ? def.hookStrike ?? 1 : 1;
          let damage = Math.max(1, Math.round(w.melee.damage * (behind ? backMult : 1) * strike * this.firepowerOf(t) * odef.armor * this.guardFactor(o) * this.guardingFactor(o) * this.skillPower(t, w.id) * this.markMult(t, o) * this.incomingMult(t, o)));
          damage += this.takeWrath(t, o);
          if (REACTIONS.on && FIRE_USERS.includes(def.id)) damage += this.fireReact(t, o, damage);
          // 暗殺：弱った敵を背後から刺すと一撃
          if (behind && def.assassinate && !odef.boss && o.hp <= o.maxHp * def.assassinate) damage = o.hp;
          const actual = this.coverHit(t, o, damage);
          if (!actual.damage) { hits++; continue; }
          const covered = actual.recipient !== o;
          o = actual.recipient;
          damage = actual.damage;
          this.consumeOnHit(t, o);
          o.hp = Math.max(0, o.hp - damage);
          o.stats.damageTaken += damage;
          t.stats.damageDealt += damage;
          if (hits === 0 && !this.actionHitEnemy) {
            this.actionHitEnemy = true;
            t.stats.hits++;
          }
          this.emit({ type: 'damage', tick: this.tick, unitId: o.id, sourceId: t.id, amount: damage, hitType: 'direct', x: o.x, y: o.y - odef.hitbox.h / 2, hpAfter: o.hp });
          if (covered) this.afterCover(t, o, damage);
          if (o.hp <= 0) {
            this.onKill(t);
            this.destroy(o, 'hp');
          } else {
            if (fx) this.stabEffect(t, o, fx);
            this.assistHit(t, o);
            // 突き飛ばし（DECISIONS 378）：大きく後ろへ吹き飛ばす
            if (w.melee.knock && this.canShove(o)) this.shove(o, t.facing, KNOCK_UP, w.melee.knock);
          }
        }
        hits++;
      }
      t.stats.shots++;
      t.hookStrikeReady = false;
      // 刺して離れる（盗賊）：当たると移動力が戻る（ターン制）
      if (hits > 0 && def.hitRefundMove && !this.realtime) t.moveUsed = Math.max(0, t.moveUsed - def.hitRefundMove);
      this.emit({ type: 'slash', tick: this.tick, unitId: t.id, weaponId: w.id, x: t.x, y: t.y, facing: t.facing, hits, backstabs });
    }
    if (!this.realtime) {
      if (recover && t.hp < t.maxHp && this.skillLevel(t, w.id) > 1) this.healUnit(t, t, t.maxHp * coverHeal(this.skillLevel(t, w.id)));
      this.actionFired = true;
      t.cooldowns = { ...t.cooldowns, [w.id]: this.weaponCooldown(t, w) };
      // 斬って敵がいなくなったら決着
      if (this.checkEnd()) return true;
    }
    return true;
  }

  /** 刺突の追加効果（DECISIONS 285）：毒・スロウ・吹き飛ばし・弱点の印（背後の倍率は刺すときに掛ける） */
  private stabEffect(t: TankState, o: TankState, fx: NonNullable<TankDef['stabEffect']>): void {
    if (fx.kind === 'poison') {
      o.poison = { turns: this.gearTurns(t, o, fx.turns, true), damage: Math.round(fx.damage * this.skillPower(t, 'stab') * this.dotMult(t)), sourceId: t.id };
      this.emit({ type: 'status', tick: this.tick, unitId: o.id, sourceId: t.id, kind: 'poison', value: fx.turns, x: o.x, y: o.y });
    } else if (fx.kind === 'slow') {
      this.applySlow(o, fx.amount, t);
    } else if (fx.kind === 'knockback') {
      if (this.canShove(o)) this.shove(o, t.facing, 120, fx.power);
    } else if (fx.kind === 'mark') {
      o.mark = { bonus: fx.bonus, sourceId: t.id, team: t.team, uses: this.defOf(t).markUses ?? 1 };
      this.emit({ type: 'status', tick: this.tick, unitId: o.id, sourceId: t.id, kind: 'mark', value: Math.round(fx.bonus * 100), x: o.x, y: o.y });
    }
  }

  /** 凍結（DECISIONS 362・370）：スロウと一緒に付く。凍っている間は動けない（次の手番は歩けない＝移動封じ）・次の一撃 ×1.3 */
  private freezeUnit(t: TankState, sourceId: number): void {
    t.frozen = true;
    t.rooted = true;
    this.emit({ type: 'status', tick: this.tick, unitId: t.id, sourceId, kind: 'freeze', value: 1, x: t.x, y: t.y });
  }

  /** 獲物の印（ノクト・DECISIONS 371）：当てた敵を獲物にする（1体だけ。新しく当てた敵に移る） */
  private markPrey(owner: TankState, t: TankState): void {
    if (!this.defOf(owner).preyHunt || owner.preyId === t.id) return;
    owner.preyId = t.id;
    this.emit({ type: 'status', tick: this.tick, unitId: t.id, sourceId: owner.id, kind: 'prey', value: 1, x: t.x, y: t.y });
  }

  /** 瘴気の雲を風で流す（風1あたり perWind px）。ステージの外へは出ない */
  private driftMiasma(perWind: number): void {
    for (const z of this.zones) {
      if (z.kind !== 'miasma' || this.wind === 0) continue;
      const nx = Math.max(0, Math.min(this.terrain.width, z.x + this.wind * perWind));
      if (nx === z.x) continue;
      z.x = nx;
      const last = this.miasmaSent.get(z.id) ?? -Infinity;
      if (!this.realtime || Math.abs(z.x - last) >= 6) {
        this.miasmaSent.set(z.id, z.x);
        this.emit({ type: 'zone', tick: this.tick, id: z.id, ownerId: z.ownerId, kind: z.kind, x: z.x, y: z.y, radius: z.radius, turns: z.turnsLeft, state: 'move' });
      }
    }
  }
  private miasmaSent = new Map<number, number>();

  /**
   * 落下を1ステップ進める（settleStep）。飛翔（セラフィナ。DECISIONS 391）なら、空中はゆっくり降り、
   * 場外へ落ちたら最後に立っていた所へ舞い戻る。@returns 場外へ落ちて倒れるとき true
   */
  private settleUnit(t: TankState, dt: number): boolean {
    const fl = this.defOf(t).flight;
    if (!fl) return settleStep(t, this.terrain, dt);
    const out = settleStep(t, this.terrain, dt);
    if (t.grounded) {
      t.flaps = 0;
      t.lastGroundX = t.x;
    } else if (!t.charging && t.vy > fl.glide) t.vy = fl.glide;
    if (!out) return false;
    t.fellOut = false;
    t.x = t.lastGroundX ?? t.x;
    t.vx = 0;
    dropToGround(t, this.terrain);
    if (!t.grounded) return true; // 戻る所も無い（地面ごと消えた）
    t.flaps = 0;
    this.emit({ type: 'status', tick: this.tick, unitId: t.id, sourceId: t.id, kind: 'flight', value: 0, x: t.x, y: t.y });
    return false;
  }

  /** 掘削弾（DECISIONS 373）：地形の中を進んでいる弾の所を掘り、トンネルを残す */
  private drillTunnels(): void {
    for (const p of this.projectiles) {
      if (!p.alive) continue;
      // 蔓の橋（DECISIONS 391）：飛んだ道を覚えておく（着弾したとき、その前の一続きが橋になる）
      const vb = p.warhead.vineBridge;
      if (vb) {
        const path = (p.vinePath ??= []);
        const n = path.length;
        if (n < 2 || Math.hypot(p.x - path[n - 2], p.y - path[n - 1]) >= 4) path.push(p.x, p.y);
        // 長さが len を超えた分は前から捨てる
        let total = 0;
        for (let i = path.length - 2; i >= 2; i -= 2) {
          total += Math.hypot(path[i] - path[i - 2], path[i + 1] - path[i - 1]);
          if (total > vb.len) {
            path.splice(0, i - 2);
            break;
          }
        }
      }
      const d = (p.weapon ?? WEAPONS[p.weaponId]).drill;
      if (!d) continue;
      const owner = this.tanks[p.ownerId];
      // 1ステップで進んだ線の上を、すき間なく掘る（弾の後ろだけ。前を掘ると掘れる距離が延びてしまう）
      for (const k of [1, 0.5]) {
        const x = p.x - p.vx * FIXED_DT * k;
        const y = p.y - p.vy * FIXED_DT * k;
        if (!this.terrain.isSolid(x, y)) continue;
        const carve = this.terrain.carve(x, y, d.radius, 'circle', 1);
        if (owner) owner.stats.terrainDestroyed += carve.removed;
      }
    }
  }

  /** 凍る大地の上にいるか（DECISIONS 367）。ボス・飛ぶもの・ぶら下がり中は滑らない */
  onIce(t: TankState): boolean {
    if (!t.grounded || t.hook || this.defOf(t).boss || this.defOf(t).flying || this.defOf(t).fieldForm?.element === 'ice') return false;
    return this.zones.some((z) => z.kind === 'ice' && Math.abs(t.x - z.x) <= z.radius && Math.abs(t.y - z.y) <= z.radius);
  }

  /** 待ち伏せ（ミャオ。DECISIONS 431）：空から降りてきた敵（飛ぶ・高く跳ぶ・特攻）が近くに着地すると、待ち伏せで斬り返す（airAmbush） */
  private airAmbush(t: TankState): void {
    const td = this.defOf(t);
    for (const u of this.tanks) {
      const ud = this.defOf(u);
      if (!ud.airAmbush || !u.alive || u.team === t.team || u.asleep || !t.alive) continue;
      if (Math.hypot(u.x - t.x, u.y - t.y) > 140) continue;
      const dmg = Math.max(1, Math.round(240 * ud.airAmbush * this.firepowerOf(u) * td.armor * this.incomingMult(u, t)));
      t.hp = Math.max(0, t.hp - dmg);
      t.stats.damageTaken += dmg;
      u.stats.damageDealt += dmg;
      t.wingCut = 2;
      this.emit({ type: 'damage', tick: this.tick, unitId: t.id, sourceId: u.id, amount: dmg, hpAfter: t.hp, x: t.x, y: t.y, hitType: 'direct' });
      if (t.hp <= 0) {
        this.onKill(u);
        this.destroy(t, 'hp');
        if (!this.realtime) this.checkEnd();
        return;
      }
    }
  }

  /** 黄昏の呪い（エルド。DECISIONS 431）：敵の回復の一部をダメージに変える（healInvertAura。倒しはしない） */
  private healInvert(t: TankState, amount: number): void {
    let f = 0, src: TankState | undefined;
    for (const u of this.tanks) if (u.alive && u.team !== t.team && (this.defOf(u).healInvertAura ?? 0) > f) { f = this.defOf(u).healInvertAura!; src = u; }
    if (!src || f <= 0 || amount <= 0 || !t.alive) return;
    const dmg = Math.min(t.hp - 1, Math.round(amount * f));
    if (dmg <= 0) return;
    t.hp -= dmg;
    t.stats.damageTaken += dmg;
    src.stats.damageDealt += dmg;
    this.emit({ type: 'damage', tick: this.tick, unitId: t.id, sourceId: src.id, amount: dmg, hpAfter: t.hp, x: t.x, y: t.y, hitType: 'direct' });
  }

  /** 猫の着地：跳び掛かりを始めた高さから、今どれだけ下にいるか（下にいるほど強い） */
  catDropMult(t: TankState): number {
    const cl = this.defOf(t).catLanding;
    if (!cl || t.leapFromY === undefined) return 1;
    const fell = Math.max(0, t.y - t.leapFromY);
    return 1 + (cl.max - 1) * Math.min(1, fell / cl.fullDrop);
  }

  /** 特攻：飛んでいる間、体が敵に触れたらダメージ。当たると勢いを失う。着地で特攻は終わる */
  private chargeContact(t: TankState): void {
    if (!t.charging || !t.alive) return;
    if (t.grounded || t.fellOut) {
      // 竜爪の大地割り：着地の衝撃で前の地面を大きく割る
      const landed = this.weaponFor(t, t.chargeWeapon ?? 'leap');
      const lw = landed.leap;
      if (lw?.passThrough && t.grounded) this.chargeHits(t, landed, t.charging);
      if (lw?.landCrater && t.grounded) this.landCrater(t, lw.landCrater);
      if (lw?.fireTrail && t.leapFromX !== undefined) this.fireTrail(t, t.leapFromX, lw.fireTrail);
      t.charging = null;
      if (t.grounded) this.airAmbush(t);
      // 闇討ち：着地したら身を隠す
      if (t.chargeHide && t.grounded) {
        t.hidden = this.realtime ? REALTIME_HIDE_SECONDS : 1;
        this.emit({ type: 'hide', tick: this.tick, unitId: t.id, x: t.x, y: t.y });
      }
      t.chargeHide = false;
      return;
    }
    const def = this.defOf(t);
    const w = this.weaponFor(t, t.chargeWeapon ?? 'leap');
    // 天翔の加護：飛んだ道の上の仲間に守りの羽
    if (w.leap?.ward) {
      for (const o of this.tanks) {
        if (!o.alive || o.team !== t.team || o.id === t.id || t.charging.includes(o.id)) continue;
        const od = this.defOf(o);
        if (Math.abs(o.x - t.x) > (od.hitbox.w + def.hitbox.w) / 2 + 6 || !(t.y >= o.y - od.hitbox.h - 10 && t.y - def.hitbox.h <= o.y + 4)) continue;
        t.charging.push(o.id);
        o.ward = w.leap.ward;
        o.wingBy = t.id;
        this.emit({ type: 'status', tick: this.tick, unitId: o.id, sourceId: t.id, kind: 'ward', value: Math.round((1 - w.leap.ward) * 100), x: o.x, y: o.y });
      }
    }
    this.chargeHits(t, w, t.charging);
  }

  /** 跳躍は現在の接触、直線移動はすでに軌道上に絞った相手に同じ追加効果を適用する。 */
  private chargeHits(t: TankState, w: WeaponDef, hit: number[], route?: SlashRoute, targets = this.tanks): void {
    const def = this.defOf(t);
    for (let o of targets) {
      if (!o.alive || o.team === t.team || hit.includes(o.id) || (o.hidden ?? 0) > 0) continue;
      const od = this.defOf(o);
      if (!route) {
        const overlapX = Math.abs(o.x - t.x) <= (od.hitbox.w + def.hitbox.w) / 2;
        const overlapY = t.y >= o.y - od.hitbox.h && t.y - def.hitbox.h <= o.y;
        if (!overlapX || !overlapY) continue;
      }
      hit.push(o.id);
      if (this.dodgeByDecoy(t, o)) continue;
      // 跳び掛かり（盗賊。DECISIONS 287）：背中から当てると倍率・フック強襲の上乗せ・キャラごとの追加効果
      const pounce = !!w.leap!.once;
      const backFacing = o.facing === t.facing && (o.x - (route?.fromX ?? t.x)) * t.facing >= 0;
      // 眠りの不意打ち（状態の反応）：眠っている敵への跳び掛かりは背中から当たった扱い
      const sleepAmbush = pounce && REACTIONS.on && !!o.asleep && !def.alwaysBehind && !backFacing;
      const behind = pounce && (!!def.alwaysBehind || backFacing || sleepAmbush);
      if (sleepAmbush) this.emitReact(o, t, REACT.ambush);
      const fx = pounce ? def.stabEffect : undefined;
      const backMult = behind ? (fx?.kind === 'backstab' ? fx.mult : def.backstab ?? w.leap!.backstab ?? 1) : 1;
      const strike = pounce && t.hookStrikeReady ? def.hookStrike ?? 1 : 1;
      const drop = pounce ? this.catDropMult(t) : 1;
      if (drop > 1.05) this.emit({ type: 'status', tick: this.tick, unitId: t.id, sourceId: t.id, kind: 'catDrop', value: Math.round(drop * 100), x: t.x, y: t.y });
      const air = pounce && def.antiAir && (od.flight || od.flying || !o.grounded || (od.jumpMult ?? 1) >= 1.5) ? def.antiAir : 1;
      if (air > 1) o.wingCut = 2;
      // 後衛狩り（ミャオ。DECISIONS 437）：近接でない敵への跳び掛かりは倍率。
      // ターン制では手番の最初の跳び掛かりだけ（有輝さん「全部」、DECISIONS 687）
      const hunt = pounce && def.rangedHunt && !isMeleeDef(od) && (this.realtime || (t.leapsThisTurn ?? 1) <= 1) ? def.rangedHunt : 1;
      // 移動の速さで効く跳び掛かり（レン）・防御力で効く突撃（カイエン）（DECISIONS 439）
      const quick = this.statSkillFor(t, w.id, 'moveSpeed', 'defense');
      const leapBase = (w.leap!.damage ?? 0) + (quick ? this.statSkillFlat(t, quick) / this.firepowerOf(t) : 0);
      let damage = Math.max(1, Math.round(leapBase * backMult * strike * drop * air * hunt * this.firepowerOf(t) * od.armor * this.guardFactor(o) * this.guardingFactor(o) * this.skillPower(t, w.id) * this.markMult(t, o) * this.incomingMult(t, o)));
      // 暗殺：弱った敵を背後から一撃
      if (behind && def.assassinate && !od.boss && o.hp <= o.maxHp * def.assassinate) damage = o.hp;
      damage += this.takeWrath(t, o);
      if (REACTIONS.on && FIRE_USERS.includes(def.id)) damage += this.fireReact(t, o, damage);
      if (pounce) {
        t.hookStrikeReady = false;
        // 刺して離れる：当たると移動力が戻る（ターン制）
        if (def.hitRefundMove && !this.realtime && !this.actionHitEnemy) t.moveUsed = Math.max(0, t.moveUsed - def.hitRefundMove);
      }
      const actual = this.coverHit(t, o, damage);
      if (!actual.damage) { continue; }
      const covered = actual.recipient !== o;
      o = actual.recipient;
      damage = actual.damage;
      this.consumeOnHit(t, o);
      o.hp = Math.max(0, o.hp - damage);
      o.stats.damageTaken += damage;
      t.stats.damageDealt += damage;
      if (!this.actionHitEnemy) {
        this.actionHitEnemy = true;
        t.stats.hits++;
      }
      // ぶつかって勢いが止まる。上へ昇っている途中でも、それ以上は昇らずに少し後ろへ下がって降りる
      // （近くで特攻すると、斬ったあと真上へ飛び上がっていた。DECISIONS 245）
      if (!route && !w.leap?.passThrough) {
        t.vx = -t.facing * CHARGE_RECOIL;
        if (t.vy < 0) t.vy = 0;
      }
      this.emit({ type: 'damage', tick: this.tick, unitId: o.id, sourceId: t.id, amount: damage, hitType: 'direct', x: o.x, y: o.y - od.hitbox.h / 2, hpAfter: o.hp });
      if (covered) this.afterCover(t, o, damage);
      this.emit({ type: 'slash', tick: this.tick, unitId: t.id, weaponId: w.id, x: route ? o.x : t.x, y: route ? o.y : t.y, facing: t.facing, hits: 1, backstabs: behind ? 1 : 0 });
      if (fx && o.hp > 0) this.stabEffect(t, o, fx);
      // 烈火の突撃：特攻が当たった敵を炎上
      const burn = def.burnOnLeap;
      if (burn && o.hp > 0) {
        o.poison = { turns: this.gearTurns(t, o, burn.turns, true), damage: Math.round(burn.damage * this.dotMult(t)), sourceId: t.id, burn: true };
        this.emit({ type: 'status', tick: this.tick, unitId: o.id, sourceId: t.id, kind: 'burn', value: burn.turns, x: o.x, y: o.y });
      }
      // 魂喰らい（ヴァルゼス）：特攻が当たった敵に魂の刻印。この一撃で倒れても影になる（DECISIONS 377）
      if (def.soulReap && !od.boss) {
        o.soulMark = { sourceId: t.id, turnsLeft: def.soulReap.turns };
        this.emit({ type: 'status', tick: this.tick, unitId: o.id, sourceId: t.id, kind: 'soulMark', value: def.soulReap.turns, x: o.x, y: o.y });
      }
      if (o.hp <= 0) {
        this.onKill(t);
        this.destroy(o, 'hp');
        if (!route && !this.realtime) this.checkEnd();
      } else this.assistHit(t, o, pounce);
    }
    // 使い魔・召喚した兵も跳び掛かりで斬れる（レン。summonBreaker。DECISIONS 431）
    if (def.summonBreaker && w.leap?.once && this.turrets.length) {
      for (const tur of this.turrets) {
        const key = -1000 - tur.id;
        if (tur.team === t.team || hit.includes(key)) continue;
        if (route ? !iaiHits(route, def, tur, { hitbox: { w: 20, h: 24 } })
          : Math.abs(tur.x - t.x) > def.hitbox.w / 2 + 10 || !(t.y >= tur.y - 24 && t.y - def.hitbox.h <= tur.y)) continue;
        hit.push(key);
        const dmg = Math.round((w.leap.damage ?? 0) * def.summonBreaker * this.firepowerOf(t) * this.skillPower(t, w.id));
        tur.hp = Math.max(0, tur.hp - dmg);
        t.stats.damageDealt += Math.min(dmg, tur.hp + dmg);
        this.emit({ type: 'turret', tick: this.tick, id: tur.id, ownerId: tur.ownerId, x: tur.x, y: tur.y, state: 'hit', hp: tur.hp, maxHp: tur.maxHp });
        if (def.hitRefundMove && !this.realtime) t.moveUsed = Math.max(0, t.moveUsed - def.hitRefundMove);
      }
      this.removeTurrets((tur) => tur.hp <= 0);
    }
  }

  private fireRealtime(t: TankState): void {
    const weapon = this.weaponOf(t);
    this.castHomeZone(t, weapon.id);
    const g = barrelGeometry(t, this.defOf(t));
    const shots = spawnShot(weapon, g.muzzleX, g.muzzleY, t.angle, t.power, t.facing, t.id, this.defOf(t).windScale ?? 1, () => this.projSeq++);
    for (const s of shots) {
      s.ox = g.muzzleX;
      s.oy = g.muzzleY;
    }
    if (weapon.warhead.rekindle) {
      for (const s of shots) s.rekindleLoss = this.rekindleLoss(t);
      t.rekindleLoss = undefined;
    }
    if (weapon.warhead.damage > 0) t.taughtBlast = undefined;
    if (!weapon.smoke && !weapon.breath) this.useAmmoMod(t, shots);
    else if (weapon.smoke && 'damage' in weapon.smoke) {
      shots[0].smokeBoost = t.smokeBoost;
      t.smokeBoost = undefined;
    }
    this.projectiles.push(...shots);
    t.stats.shots++;
    t.lastShot = { angle: t.angle, power: t.power };
    t.cooldowns = { ...t.cooldowns, [weapon.id]: this.weaponCooldown(t, weapon) };
    // 攻撃強化は撃つたびに1回分。使い切っても、放った弾が届くまでの少しの間は残す
    if (t.buff && t.buff.actions > 0 && --t.buff.actions <= 0) t.buffUntil = this.tick + Math.round(2.5 / FIXED_DT);
    t.lastFireTick = this.tick;
    const def = this.defOf(t);
    // 狩人の集中：しばらく歩かずに放った一撃は頭の判定が広い（着弾まで覚えておく）
    t.focusShot = this.tick - (t.lastMoveTick ?? -1e9) >= Math.round(REALTIME.FOCUS_STILL_SECONDS / FIXED_DT);
    const p = shots[0];
    this.emit({ type: 'fire', tick: this.tick, unitId: t.id, weaponId: weapon.id, x: p.x, y: p.y, angle: t.angle, power: t.power, facing: t.facing });
    // 運命のサイコロ（6ならわざの待ち時間が縮む）・仲間投げ・大砲の反動・月の満ち欠け（ターン制と同じ）
    if (weapon.dice) {
      const face = this.rng.int(1, 6);
      const mult = [0, 0, 0.5, 1, 1.5, 2.5, 3.5][face];
      for (const s of shots) s.warhead = { ...s.warhead, damage: Math.round(s.warhead.damage * mult) };
      this.emit({ type: 'status', tick: this.tick, unitId: t.id, sourceId: t.id, kind: 'dice', value: face, x: t.x, y: t.y });
      if (face === 6) this.hasteRealtime(t, t, 150);
    }
    if (weapon.carry) {
      const ally = this.carryTarget(t);
      if (ally) shots[0].carryId = ally.id;
    }
    if (weapon.recoil && t.grounded) startJump(t, (-t.facing) as 1 | -1, 70, weapon.recoil);
    if (def.moonCycle?.reset.includes(weapon.id)) t.moonReset = true;
    for (const s of shots) this.emit({ type: 'projectileSpawn', tick: this.tick, projId: s.id, x: s.x, y: s.y, weaponId: weapon.id, generation: 0 });
  }

  /** フックを (tx, ty) の方向へ撃つ。地形に刺されば引き寄せを始めて true */
  /** フックの行き先（狙う向きへ届く距離まで地形を調べる。予測線と本番で同じ式）。純粋（状態を変えない） */
  hookCast(t: TankState, tx: number, ty: number): { ox: number; oy: number; ax: number; ay: number; dx: number; dy: number; hit: boolean } {
    const def = this.defOf(t);
    const ox = t.x;
    const oy = t.y - def.hitbox.h * 0.6;
    let dx = tx - ox;
    let dy = ty - oy;
    const len = Math.hypot(dx, dy);
    if (len < 1) {
      dx = t.facing;
      dy = -1;
    }
    const n = Math.hypot(dx, dy);
    dx /= n;
    dy /= n;
    let hit = false;
    const range = hookRange(def);
    let ax = ox + dx * range;
    let ay = oy + dy * range;
    for (let d = 2; d <= range; d += 1) {
      const x = ox + dx * d;
      const y = oy + dy * d;
      if (this.terrain.isSolid(Math.floor(x), Math.floor(y))) {
        hit = true;
        ax = ox + dx * Math.max(0, d - 3);
        ay = oy + dy * Math.max(0, d - 3);
        break;
      }
    }
    return { ox, oy, ax, ay, dx, dy, hit };
  }

  private startHook(t: TankState, tx: number, ty: number): boolean {
    const { ox, oy, ax, ay, dx, dy, hit } = this.hookCast(t, tx, ty);
    if (Math.abs(dx) > 0.05) t.facing = dx > 0 ? 1 : -1;
    this.emit({ type: 'hook', tick: this.tick, unitId: t.id, x: ox, y: oy, ax, ay, hit });
    if (!hit) return false;
    t.hook = { ax, ay, dir: Math.abs(dx) > 0.05 ? (dx > 0 ? 1 : -1) : t.facing, down: dy > 0.2 };
    if (this.defOf(t).hookStrike) t.hookStrikeReady = true;
    t.grounded = false;
    t.vy = 0;
    t.vx = 0;
    if (this.realtime) t.moveDir = 0;
    else this.moveInput = 0;
    return true;
  }

  /**
   * フックが刺さった点から、立てる上の面を探す（DECISIONS 672）。純粋（状態を変えない）。
   * 見つかれば足の位置（x, y）と、刺さった点から縁を回ってそこへ着くまでの通り道 path（足の位置）。
   * down：下向きに撃った（地面に刺した）ときは刺さった点のすぐ近くに立つ。それ以外は縁から少し内側に立つ。
   * edge：上の面の縁の外側の x（その外は MARK_MIN_RISE 以上の段差か）。印を出すかの判定に使う
   */
  hookLanding(t: TankState, ax: number, ay: number, dir: -1 | 1, down: boolean): { x: number; y: number; path: { x: number; y: number }[]; ledge: boolean } | null {
    const tr = this.terrain;
    const half = t.halfSpan;
    const h = t.bodyH ?? 20;
    const cy = this.defOf(t).hitbox.h * 0.6;
    const solid = (x: number, y: number) => tr.isSolid(Math.floor(x), Math.floor(y));
    const iay = Math.floor(ay);
    const lim = iay - HOOK.LAND_UP;
    /** 列 x で、刺さった点の高さの近くから上の、最初の面（一番上の地面の行）。無ければ null */
    const topAt = (x: number): number | null => {
      let y = iay + 4;
      if (!solid(x, y)) {
        let d = 0;
        while (d < 8 && !solid(x, y + d)) d++;
        if (d < 8) y += d;
        else {
          while (y > lim && !solid(x, y)) y--;
          if (y <= lim) return null;
        }
      }
      while (y > lim && solid(x, y - 1)) y--;
      return y > lim ? y : null;
    };
    const offs: number[] = [];
    if (down) for (let k = 0; k <= 24; k += 3) offs.push(k, -k);
    else {
      for (let k = half + 3; k <= half + 11; k += 4) offs.push(k);
      for (let k = half; k >= 0; k -= 3) offs.push(k);
      for (let k = half + 15; k <= 44; k += 4) offs.push(k);
      for (let k = 3; k <= 15; k += 3) offs.push(-k);
    }
    for (const o of offs) {
      const x = Math.round(ax + dir * o);
      const y = topAt(x);
      if (y === null || bodyBlocked(tr, x, y, half, h) || !hasSupport(tr, x, y, half)) continue;
      // 縁：上の面のすぐ下の行を、手前（-dir）へたどって最初の空き
      let edge: number | null = null;
      for (let k = 0; k <= 90; k++) {
        const cx = x - dir * k;
        if (!solid(cx, y + 2) && !solid(cx, y + 6)) {
          edge = cx;
          break;
        }
      }
      const feetY = ay + cy;
      let path: { x: number; y: number }[] = [{ x, y }];
      if (!down && edge !== null) {
        const ox = edge - dir * (half + 2);
        path = [{ x: ox, y: feetY }, { x: ox, y: Math.min(feetY, y - 2) }, { x, y }];
      }
      // 段差か（縁の外が MARK_MIN_RISE 以上下まで空いている）
      let ledge = false;
      if (edge !== null && Math.abs(edge - x) <= 60) {
        let free = 0;
        while (free < HOOK.MARK_MIN_RISE && !solid(edge - dir * 2, y + 1 + free)) free++;
        ledge = free >= HOOK.MARK_MIN_RISE;
      }
      return { x, y, path, ledge };
    }
    return null;
  }

  /** フックで引き寄せる（体の中心を刺さった点へ）。着いたら上の面を探して縁を回ってよじ登り、必ず立つ（DECISIONS 672）。無ければ従来の飛び上がり */
  private stepHook(t: TankState): void {
    const h = t.hook!;
    const def = this.defOf(t);
    const cy = def.hitbox.h * 0.6;
    const step = HOOK.SPEED * FIXED_DT;
    t.grounded = false;
    t.vy = 0;
    t.vx = 0;
    if (h.path) {
      // よじ登りの途中：通り道を順にたどる（足の位置）
      let left = step;
      while (left > 0 && h.path.length) {
        const p = h.path[0];
        const dx = p.x - t.x;
        const dy = p.y - t.y;
        const d = Math.hypot(dx, dy);
        if (d > left) {
          t.x += (dx / d) * left;
          t.y += (dy / d) * left;
          return;
        }
        t.x = p.x;
        t.y = p.y;
        left -= d;
        h.path = h.path.slice(1);
      }
      if (h.path.length) return;
      t.hook = null;
      t.grounded = true;
      t.vx = 0;
      t.vy = 0;
      return;
    }
    const dx = h.ax - t.x;
    const dy = h.ay - (t.y - cy);
    const dist = Math.hypot(dx, dy);
    if (dist > step) {
      t.x += (dx / dist) * step;
      t.y += (dy / dist) * step;
      return;
    }
    t.x = h.ax;
    t.y = h.ay + cy;
    const land = this.hookLanding(t, h.ax, h.ay, h.dir ?? t.facing, !!h.down);
    if (land) {
      h.path = land.path;
      return;
    }
    t.hook = null;
    // 足が地形に埋まっていたら、体が入る高さまで持ち上げる
    for (let k = 0; k < 60 && (this.terrain.isSolid(Math.floor(t.x), Math.floor(t.y) - 1) || bodyBlocked(this.terrain, t.x, t.y, t.halfSpan, t.bodyH ?? 20)); k++) t.y -= 1;
    startJump(t, t.facing, HOOK.MANTLE_VY, HOOK.MANTLE_VX);
  }

  private fire(t: TankState): void {
    const weapon = this.weaponOf(t);
    this.castHomeZone(t, weapon.id);
    const g = barrelGeometry(t);
    const shots = spawnShot(weapon, g.muzzleX, g.muzzleY, t.angle, t.power, t.facing, t.id, this.defOf(t).windScale ?? 1, () => this.projSeq++);
    for (const s of shots) {
      s.ox = g.muzzleX;
      s.oy = g.muzzleY;
    }
    if (weapon.warhead.rekindle) {
      for (const s of shots) s.rekindleLoss = this.rekindleLoss(t);
      t.rekindleLoss = undefined;
    }
    if (weapon.warhead.damage > 0) t.taughtBlast = undefined;
    if (!weapon.smoke && !weapon.breath) this.useAmmoMod(t, shots);
    else if (weapon.smoke && 'damage' in weapon.smoke) {
      shots[0].smokeBoost = t.smokeBoost;
      t.smokeBoost = undefined;
    }
    this.projectiles.push(...shots);
    const p = shots[0];
    t.stats.shots++;
    t.lastShot = { angle: t.angle, power: t.power };
    this.moveInput = 0;
    this.actionFired = true;
    this.actionHitEnemy = false;
    // 連続ヘッドショット：前の一撃がどの敵にも当たらなかったら途切れる
    if (t.streakPending && t.headStreak) t.headStreak = 0;
    t.streakPending = !!this.defOf(t).gearFx?.uHeadStreak;
    this.actionKillHealed = false;
    this.actionKillCut = false;
    this.actionHeadCut = false;
    this.actionStreakCounted = false;
    this.phase = 'flight';
    this.emit({ type: 'fire', tick: this.tick, unitId: t.id, weaponId: weapon.id, x: p.x, y: p.y, angle: t.angle, power: t.power, facing: t.facing });
    // 運命のサイコロ：ダメージの倍率を目で決める（6なら次の手番が早まる）
    if (weapon.dice) {
      const face = this.rng.int(1, 6);
      const mult = [0, 0, 0.5, 1, 1.5, 2.5, 3.5][face];
      for (const s of shots) s.warhead = { ...s.warhead, damage: Math.round(s.warhead.damage * mult) };
      this.emit({ type: 'status', tick: this.tick, unitId: t.id, sourceId: t.id, kind: 'dice', value: face, x: t.x, y: t.y });
      if (face === 6) {
        t.nextTime -= 150;
        this.emit({ type: 'status', tick: this.tick, unitId: t.id, sourceId: t.id, kind: 'haste', value: 150, x: t.x, y: t.y });
      }
    }
    // 仲間投げ：運ぶ仲間を弾に乗せる
    if (weapon.carry) {
      const ally = this.carryTarget(t);
      if (ally) shots[0].carryId = ally.id;
    }
    // 大砲の反動：撃った向きと反対へ跳ねる
    if (weapon.recoil && t.grounded) startJump(t, (-t.facing) as 1 | -1, 70, weapon.recoil);
    for (const s of shots) this.emit({ type: 'projectileSpawn', tick: this.tick, projId: s.id, x: s.x, y: s.y, weaponId: weapon.id, generation: 0 });
  }

  /** 紅月一閃は着弾時に相手と強化を確定。同じ刻みに複数の煙玉が届いても順番を保つ。 */
  private flashLeft = 0;
  private readonly flashHits: { owner: TankState; target: TankState; weapon: WeaponId; damage: number }[] = [];
  get flashProgress(): number | null {
    return this.flashLeft > 0 ? 1 - this.flashLeft / FLASH_TICKS : null;
  }

  private bossTurns = new Map<number, number>();
  private warning?: { stage: string; owner: TankState; target: TankState; aim: { x: number; y: number }; zones: StrikeZone[]; taken: number; ready: boolean };

  get bossWarning() {
    const w = this.warning;
    if (!w?.owner.alive || this.result) return;
    const mode = bossAimMode(w.stage);
    const tracking = mode !== '固定' && w.target.alive && (!w.target.hidden || mode === '必中');
    const center = (t: TankState) => ({ x: t.x, y: t.y - this.defOf(t).hitbox.h / 2 });
    const aim = tracking ? center(w.target) : w.aim;
    const zones = tracking ? strikeZones(w.stage, center(w.owner), aim) : w.zones;
    return { ...w, aim, zones, mode, weakened: w.owner.stats.damageTaken > w.taken };
  }

  bossStrike?: { stage: string; power: number; zones: StrikeZone[]; ticks: number; owner: TankState; wave: number[]; hits: { target: TankState; tick: number }[] };

  private startBossStrike(owner: TankState) {
    if (this.warning && owner.team !== this.warning.owner.team && !owner.sleepSkip && this.phase === 'aiming') {
      this.warning.ready = true;
    }
    const stage = this.setup.units[owner.id]?.bossStage;
    if (!stage || !bossArt(stage, owner.defId) || owner.controller !== 'ai' || !owner.alive || owner.sleepSkip || this.phase !== 'aiming') return;
    const n = (this.bossTurns.get(owner.id) ?? 0) + 1;
    this.bossTurns.set(owner.id, n);
    const art = BOSS_ARTS[stage];
    const warning = this.bossWarning;
    if (warning && !warning.ready) {
      this.bossTurns.set(owner.id, n - 1);
      return;
    }
    if (!warning && (n - 1) % art.interval !== 0) return;
    const enemies = this.tanks.filter(t => t.alive && !t.dormant && !t.hidden && t.team !== owner.team);
    const hitsFor = (zones: StrikeZone[]) => enemies.map(target => {
      const box = hitboxOf(target, this.defOf(target));
      const seconds = Math.min(...zones.map(z => strikeAt(stage, z, box)));
      return { target, tick: Math.ceil(seconds / FIXED_DT) };
    }).filter(h => Number.isFinite(h.tick));
    if (!warning) {
      const center = (t: TankState) => ({ x: t.x, y: t.y - this.defOf(t).hitbox.h / 2 });
      const options = enemies.map(t => {
        const aim = center(t);
        const zones = strikeZones(stage, center(owner), aim);
        const distance = Math.hypot(t.x - owner.x, t.y - owner.y);
        const priority = art.aim === 'nearest' ? -distance : art.aim === 'farthest' ? distance
          : art.aim === 'highest' ? -t.y : art.aim === 'weakest' ? -t.hp / t.maxHp : 0;
        return { target: t, aim, zones, count: hitsFor(zones).length, priority };
      });
      const best = options.sort((a,b) => b.priority - a.priority || b.count - a.count)[0];
      if (best) this.warning = { ...best, owner, stage, taken: owner.stats.damageTaken, ready: false };
      else this.bossTurns.set(owner.id, n - 1);
      return;
    }
    this.warning = undefined;
    // 全員が逃げ切った場合も予告位置に空振りする。新たな標的は探さない。
    if (warning.mode === '必中' && warning.target.alive && !enemies.includes(warning.target)) enemies.push(warning.target);
    owner.facing = warning.aim.x < owner.x ? -1 : 1;
    const power = Math.round(art.base * (warning.weakened ? .5 : 1));
    this.bossStrike = { stage, power, zones: warning.zones, ticks: 0, owner, wave: [], hits: hitsFor(warning.zones) };
    this.phase = 'settling';
    this.actionFired = this.endRequested = true;
    this.settleTicks = 0;
    owner.stats.shots++;
    this.emit({ type: 'bossStrike', stage, tick: this.tick, unitId: owner.id, ...warning.aim });
  }

  // ---------- 進行 ----------
  step(): void {
    if (this.phase === 'over') return;
    if (this.bossStrike) {
      const s = this.bossStrike;
      this.tick++;
      s.ticks++;
      for (const { target, tick } of s.hits) {
        if (tick !== s.ticks || !target.alive || !s.owner.alive || (bossAimMode(s.stage) !== '必中' && this.dodgeByDecoy(s.owner, target))) continue;
        this.blastHit(s.owner, target, this.teamAttack(s.owner, target, s.power), s.wave, true);
      }
      if (s.ticks * FIXED_DT >= 1.69 + Math.max(...s.zones.map(z => z.delay))) this.bossStrike = undefined;
      return;
    }
    if (this.flashLeft > 0) {
      this.tick++;
      if (--this.flashLeft === 0) {
        for (const h of this.flashHits) {
          if (h.owner.alive && h.target.alive) this.iaiStrike(h.owner, h.target, h.weapon, h.damage);
        }
        this.flashHits.length = 0;
      }
      return;
    }
    if (this.hail) {
      this.tick++;
      const storm = this.hail;
      if (++storm.ticks % HAIL_INTERVAL === 0) {
        const last = storm.ticks === HAIL.waves * HAIL_INTERVAL;
        this.dropHail(storm.owner, storm.weapon, last);
        if (last) this.hail = undefined;
      }
      return;
    }
    if (this.openingFlower) {
      this.tick++;
      const cast = this.openingFlower;
      if (--cast.left <= 0) {
        this.openingFlower = undefined;
        this.applyBloom(this.tanks[cast.id]);
      }
      return;
    }
    if (this.gates.length) this.unitGates();
    if (this.realtime) {
      this.stepRealtime();
      return;
    }
    if (this.phase === 'charging') {
      this.stepCharging();
      return;
    }
    // ATB：誰かが動いている間は時計を止め、ほかの敵味方のゲージは溜まらない（ウェイト。DECISIONS 243）
    this.tick++;
    const a = this.active;
    // 眠り：この手番は何もせずに終わる
    if (this.phase === 'aiming' && a?.sleepSkip) {
      a.sleepSkip = false;
      this.emit({ type: 'status', tick: this.tick, unitId: a.id, sourceId: a.id, kind: 'sleep', value: 0, x: a.x, y: a.y });
      this.moveInput = 0;
      this.endRequested = true;
      this.actionFired = false;
      this.phase = 'settling';
      this.settleTicks = MIN_SETTLE_TICKS;
      return;
    }
    // 剣士の連続攻撃の間合い（ターン制でも振りの間を空ける）
    if (a?.cooldowns) for (const k of Object.keys(a.cooldowns) as WeaponId[]) a.cooldowns[k] = Math.max(0, (a.cooldowns[k] ?? 0) - FIXED_DT);
    // スタミナ制（DECISIONS 407）：攻撃したあとにスタミナがほぼ尽き、着地して振りも終わったら手番を終える
    if (this.phase === 'aiming' && a && a.alive && this.attackedThisTurn && !this.mustShoot && !this.gateResume && a.grounded && !a.hook && !a.charging?.length
      && this.staminaLeft(a) < STAMINA.minLeft && !this.guardReady(a)
      && !Object.entries(a.cooldowns ?? {}).some(([k, v]) => (v ?? 0) > 0 && !this.weaponFor(a, k as WeaponId).guard)) {
      this.moveInput = 0;
      this.endRequested = true;
      this.actionFired = true;
      this.phase = 'settling';
      this.settleTicks = MIN_SETTLE_TICKS;
    }
    if (this.phase === 'aiming' && a && a.alive && this.moveInput !== 0) {
      const def = this.defOf(a);
      const remaining = this.moveLeft(a);
      if (remaining > 0) {
        const speed = Math.min(def.moveSpeed, remaining / FIXED_DT);
        // 飛翔（DECISIONS 391）：空中では入力の向きへ進む（落下の処理が動かす。進んだ分だけ移動力を使う）
        if (def.flight && !a.grounded && !a.charging && !a.hook) {
          a.vx = this.moveInput * speed;
          a.moveUsed += speed * FIXED_DT;
        } else
        a.moveUsed += def.flying
          ? hoverMove(a, this.terrain, this.moveInput, speed, FIXED_DT)
          : moveStep(a, this.terrain, this.moveInput, { speed, climbMaxDeg: def.climbMaxDeg }, FIXED_DT);
      }
    }
    for (const t of this.tanks) {
      const def = this.defOf(t);
      // 撃墜された飛行ユニットは墜落する（撃破済みなので落下撃破にはしない）
      if (!t.alive) {
        if (def.flying && !t.fellOut) settleStep(t, this.terrain, FIXED_DT);
        continue;
      }
      if (def.flying) {
        if (!t.mob) hoverStep(t, this.terrain, def.hoverHeight ?? 60, FIXED_DT);
        continue;
      }
      if (t.hook) {
        this.stepHook(t);
        continue;
      }
      if (this.zones.length && this.onIce(t)) iceSlideStep(t, this.terrain, FIXED_DT);
      const wasGrounded = t.grounded;
      const vy = t.vy;
      if (this.settleUnit(t, FIXED_DT)) this.destroy(t, 'fall');
      else if (!wasGrounded && t.grounded) {
        this.emit({ type: 'land', tick: this.tick, unitId: t.id, x: t.x, y: t.y, impact: vy });
        if (t.shockArmed) this.landShock(t);
      }
      this.chargeContact(t);
    }
    if ((this.phase as string) === 'over') return;
    if (this.phase === 'flight') {
      const env = this.env();
      const res = advanceProjectiles(this.projectiles, env, () => this.projSeq++);
      this.drillTunnels();
      for (const s of res.spawned) {
        this.emit({ type: 'split', tick: this.tick, projId: s.parent.id, x: s.parent.x, y: s.parent.y, weaponId: s.parent.weaponId });
        for (const c of s.children) {
          this.emit({ type: 'projectileSpawn', tick: this.tick, projId: c.id, parentId: s.parent.id, x: c.x, y: c.y, weaponId: c.weaponId, generation: c.generation });
        }
      }
      for (const b of res.bounces) this.emit({ type: 'bounce', tick: this.tick, projId: b.projectile.id, x: b.x, y: b.y, weaponId: b.projectile.weaponId });
      for (const r of res.reflects) {
        const m = this.props.find((q) => q.id === r.propId);
        if (m) this.emit({ type: 'prop', tick: this.tick, id: m.id, kind: m.kind, x: r.x, y: r.y, w: m.w, h: m.h, state: 'reflect' });
      }
      for (const lk of res.links) this.emitLink(lk.projectile, lk.x, lk.y, lk.tankId);
      for (const ps of res.passes) {
        this.curModBy = ps.projectile.modBy;
        this.resolvePass(ps.projectile, ps.x, ps.y, ps.tankId, ps.vx, ps.vy);
      }
      for (const im of res.impacts) {
        this.curModBy = im.projectile.modBy;
        this.resolveImpact(im.projectile, im.collision);
      }
      this.curModBy = undefined;
      if (this.props.length && res.impacts.length) this.settleProps();
      if (this.projectiles.length === 0 && this.gateResume && this.active?.alive && (this.phase as string) !== 'over') {
        // 星門の1つ目が開いた：同じ手番のうちに次の弾を撃てる（その弾の着いた所に2つ目が開く）
        this.gateResume = false;
        this.phase = 'aiming';
        this.resumeSeq++;
        // 2発目は必ず撃つ（DECISIONS 383）。選んでいるわざが撃てなければ撃てる弾に持ち替える
        this.mustShoot = true;
        const a = this.active;
        if (!this.canForceShot(a, a.weaponId)) {
          const alt = this.defOf(a).weapons.find((w) => this.canForceShot(a, w));
          if (alt) a.weaponId = alt;
          else this.mustShoot = false;
        }
      } else if (this.projectiles.length === 0) {
        this.gateResume = false;
        this.phase = 'settling';
        this.settleTicks = 0;
      }
    } else if (this.phase === 'aiming' && a && !a.alive) {
      // 移動中に落下撃破された
      this.phase = 'settling';
      this.settleTicks = 0;
    }
    if (this.phase === 'settling') {
      this.settleTicks++;
      const settled = this.tanks.every((t) => !t.alive || t.grounded) || this.settleTicks >= MAX_SETTLE_TICKS;
      if (settled && this.settleTicks >= MIN_SETTLE_TICKS) {
        // スタミナ制（DECISIONS 407）：攻撃のあともスタミナが残っていれば、同じ手番のうちに続けて動ける
        const c = this.active;
        if (this.afterVolley) {
          // 手番の終わりの使い魔の弾が着いた（DECISIONS 441）
          this.afterVolley = false;
          this.finishActionTail(c);
        } else if (this.actionFired && !this.endRequested && c?.alive && (this.staminaLeft(c) >= STAMINA.minLeft || this.guardReady(c)) && !this.checkEnd()) {
          this.attackedThisTurn = true;
          this.phase = 'aiming';
          this.resumeSeq++;
          this.moveInput = 0;
        } else if ((this.phase as string) !== 'over') this.finishAction();
      }
    }
  }

  /**
   * ATB：誰も動いていない間の1ステップ。時計を進め、いちばん早いキャラのゲージが満ちたら手番を始める。
   * 同時に満ちたら pickNext の順（時刻 → 前に動いたのが古い方 → id）に1人ずつ。手番の間は時計は止まる。
   */
  private stepCharging(): void {
    this.tick++;
    this.advanceClock();
    if ((this.phase as string) === 'over') return;
    const next = pickNext(this.turnUnits());
    if (!next) return;
    this.activeId = next.id;
    if (this.clock >= next.nextTime) this.startTurn(false);
  }
  /** ATB：時計を1ステップ進める（落ちて戻ってくる途中のキャラの秒読みも） */
  private advanceClock(): void {
    this.clock += ATB_RATE * FIXED_DT;
    if (this.swarm) this.stepMobs(FIXED_DT);
    // 落ちて戻ってくる途中のキャラ
    for (const t of this.tanks) {
      if (t.alive || (t.respawnIn ?? 0) <= 0) continue;
      t.respawnIn = (t.respawnIn ?? 0) - FIXED_DT;
      if (t.respawnIn <= 0) {
        this.respawn(t);
        t.gaugeFrom = this.clock;
        t.nextTime = this.clock + this.delayFor(t, false);
      }
    }
  }

  /** リアルタイムの1ステップ：全員の移動・タイマー・弾を同時に進める */
  /** リアルタイムの場の時計（次に効く tick・消える tick） */
  private fieldClock = new Map<number, { next: number; end: number }>();
  private stepRealtime(): void {
    this.tick++;
    const dt = FIXED_DT;
    if (this.swarm) this.stepMobs(dt);
    if (this.fields.length) {
      for (const f of this.fields) {
        const c = this.fieldClock.get(f.id);
        if (!c) continue;
        const owner = this.tanks[f.ownerId];
        if (this.tick >= c.next && owner?.alive) {
          this.fieldPulse(owner, f, REALTIME.PULSE_SHARE);
          c.next += Math.round(4 / FIXED_DT);
        }
        if (this.tick >= c.end || !owner?.alive) {
          f.turnsLeft = 0;
          this.emit({ type: 'field', tick: this.tick, id: f.id, ownerId: f.ownerId, kind: f.kind, x: f.x, y: f.y, radius: f.radius, turns: 0, state: 'gone' });
        }
      }
      this.fields = this.fields.filter((f) => f.turnsLeft > 0);
    }
    for (const t of this.tanks) {
      if (!t.alive && (t.respawnIn ?? 0) > 0) {
        t.respawnIn = (t.respawnIn ?? 0) - dt;
        if (t.respawnIn <= 0) this.respawn(t);
      }
      if (!t.alive) continue;
      const def = this.defOf(t);
      // クールタイム・スロウ・攻撃強化の期限
      // スロウ：クールタイムの戻りが遅い
      const slowK = t.slow && t.slow.sec > 0 ? 1 - t.slow.rate : 1;
      if (t.slow && t.slow.sec > 0 && (t.slow.sec -= dt) <= 0) {
        t.slow = undefined;
        t.frozen = undefined;
      }
      if (t.cooldowns) for (const k of Object.keys(t.cooldowns) as WeaponId[]) t.cooldowns[k] = Math.max(0, (t.cooldowns[k] ?? 0) - dt * slowK);
      t.hookCd = Math.max(0, (t.hookCd ?? 0) - dt);
      if (t.guarding) t.guarding = Math.max(0, t.guarding - dt);
      // 構えは押している間だけ。いちばん長く構えられる秒数を過ぎたら自然に解く
      if (t.guardHold && !t.guarding) this.endGuardHold(t);
      if (t.hidden) t.hidden = Math.max(0, t.hidden - dt);
      this.tickStatusTimers(t, dt);
      t.stun = Math.max(0, (t.stun ?? 0) - dt);
      if (t.buff && t.buff.actions <= 0 && t.buffUntil !== undefined && this.tick >= t.buffUntil) {
        t.buff = undefined;
        t.buffUntil = undefined;
      }
      // 毒・祈り・号令は一定の間隔で働く
      t.pulse = (t.pulse ?? REALTIME.PULSE_SECONDS) - dt;
      if (t.pulse <= 0) {
        t.pulse += REALTIME.PULSE_SECONDS;
        this.pulseEffects(t);
      }
      // 移動
      const dir = t.moveDir ?? 0;
      if (dir !== 0 && !t.hook && (t.stun ?? 0) <= 0 && !t.rooted && !t.asleep) {
        t.lastMoveTick = this.tick;
        // スロウ：歩く速さも遅い
        const sp = def.moveSpeed * (t.slow && t.slow.sec > 0 ? 1 - t.slow.rate : 1);
        if (def.flying) hoverMove(t, this.terrain, dir, sp, dt);
        else if (t.grounded) moveStep(t, this.terrain, dir, { speed: sp, climbMaxDeg: def.climbMaxDeg }, dt);
        else if (t.vx === 0 || t.vx === undefined) t.facing = dir;
      }
    }
    for (const t of this.tanks) {
      const def = this.defOf(t);
      if (!t.alive) {
        if (def.flying && !t.fellOut) settleStep(t, this.terrain, dt);
        continue;
      }
      if (def.flying) {
        if (!t.mob) hoverStep(t, this.terrain, def.hoverHeight ?? 60, dt);
        continue;
      }
      if (t.hook) {
        this.stepHook(t);
        continue;
      }
      if (this.zones.length && this.onIce(t)) iceSlideStep(t, this.terrain, dt);
      const wasGrounded = t.grounded;
      const vy = t.vy;
      if (this.settleUnit(t, dt)) this.destroy(t, 'fall');
      else if (!wasGrounded && t.grounded) {
        this.emit({ type: 'land', tick: this.tick, unitId: t.id, x: t.x, y: t.y, impact: vy });
        if (t.shockArmed) this.landShock(t);
      }
      this.chargeContact(t);
    }
    // 弾
    if (this.projectiles.length > 0) {
      const env = this.env();
      const res = advanceProjectiles(this.projectiles, env, () => this.projSeq++);
      this.drillTunnels();
      for (const s of res.spawned) {
        this.emit({ type: 'split', tick: this.tick, projId: s.parent.id, x: s.parent.x, y: s.parent.y, weaponId: s.parent.weaponId });
        for (const c of s.children) this.emit({ type: 'projectileSpawn', tick: this.tick, projId: c.id, parentId: s.parent.id, x: c.x, y: c.y, weaponId: c.weaponId, generation: c.generation });
      }
      for (const b of res.bounces) this.emit({ type: 'bounce', tick: this.tick, projId: b.projectile.id, x: b.x, y: b.y, weaponId: b.projectile.weaponId });
      for (const lk of res.links) this.emitLink(lk.projectile, lk.x, lk.y, lk.tankId);
      for (const ps of res.passes) {
        this.curModBy = ps.projectile.modBy;
        this.resolvePass(ps.projectile, ps.x, ps.y, ps.tankId, ps.vx, ps.vy);
      }
      for (const im of res.impacts) {
        this.curModBy = im.projectile.modBy;
        this.resolveImpact(im.projectile, im.collision);
      }
      this.curModBy = undefined;
    }
    // 風
    if (this.zones.length) this.driftMiasma(MIASMA.driftPerSec * dt);
    this.windTimer -= dt;
    if (this.windTimer <= 0) {
      this.windTimer = REALTIME.WIND_SECONDS;
      if (this.rng.next() < 0.15) this.wind = this.rng.int(-WIND_MAX, WIND_MAX);
      else this.wind = Math.max(-WIND_MAX, Math.min(WIND_MAX, this.wind + this.rng.int(-WIND_MAX_CHANGE, WIND_MAX_CHANGE)));
      if (this.fixedWind !== undefined) this.wind = this.fixedWind;
    }
    this.checkEnd();
  }

  /** 撃った位置から当たった所までの距離に応じた倍率（近いと1、遠いほど上がり最大 ×1.5）（DECISIONS 215） */
  rangeBonusOf(p: Projectile, x: number, y: number): number {
    if (p.ox === undefined || p.oy === undefined) return 1;
    const rb = rangeBonusFor(Math.hypot(x - p.ox, y - p.oy));
    // 装備の「遠距離ダメージ」：距離ボーナスの伸びを大きくする（DECISIONS 308）
    const far = this.tanks[p.ownerId] ? (this.defOf(this.tanks[p.ownerId]).gearFx?.far ?? 0) : 0;
    return far > 0 && rb > 1 ? 1 + (rb - 1) * (1 + far) : rb;
  }
  /** 弾の情報（装備の近距離・連鎖時の判定用） */
  private shotInfo(p: Projectile, x: number, y: number): { dist?: number; linked?: boolean; prey?: boolean; familiar?: boolean; dir: { x: number; y: number } } {
    // dir：頭の判定は弾の進む向きで見る（DECISIONS 508）
    return { dist: p.ox === undefined || p.oy === undefined ? undefined : Math.hypot(x - p.ox, y - p.oy), linked: !!p.links?.length, prey: p.prey !== undefined, familiar: !!p.familiar, dir: { x: p.vx, y: p.vy } };
  }

  /** 敵を貫く弾が敵の体を通り抜けた：その敵にだけ直撃ダメージ（爆発・地形の穴なし） */
  private resolvePass(p: Projectile, x: number, y: number, tankId: number, vx = p.vx, vy = p.vy): void {
    const owner = this.tanks[p.ownerId];
    let t = this.tanks[tankId];
    if (!owner || !t || !t.alive) return;
    const r = this.hitFor(owner, t, x, y, tankId, p.warhead, p.weaponId, { ...this.shotInfo(p, x, y), dir: { x: vx, y: vy } });
    this.emit({ type: 'bounce', tick: this.tick, projId: p.id, x, y, weaponId: p.weaponId });
    if (!r) return;
    if (this.dodgeByDecoy(owner, t)) return;
    if (r.shielded) this.emit({ type: 'status', tick: this.tick, unitId: t.id, sourceId: owner.id, kind: 'shieldBlock', value: 1, x: t.x, y: t.y });
    // 連鎖で貫通になった弾は 0.85 倍
    const rb = r.damage < t.hp ? this.rangeBonusOf(p, x, y) : 1;
    const raw = Math.max(1, Math.round(r.damage * rb * (((p.weapon ?? WEAPONS[p.weaponId]).pierceUnits?.damageMult ?? 0.85) + (this.defOf(owner).pierceBonus ?? 0))));
    const { recipient, damage } = this.coverHit(owner, t, raw);
    if (!damage) return;
    const covered = recipient !== t;
    t = recipient;
    this.consumeOnHit(owner, t);
    t.hp = Math.max(0, t.hp - damage);
    t.stats.damageTaken += damage;
    owner.stats.damageDealt += damage;
    if (r.hitType === 'weak') owner.stats.perfectHits++;
    if (!this.actionHitEnemy) {
      this.actionHitEnemy = true;
      owner.stats.hits++;
    }
    this.gearOnHit(owner, r.hitType === 'weak');
    this.emit({ type: 'damage', tick: this.tick, unitId: t.id, sourceId: owner.id, amount: damage, hitType: r.hitType, x, y, hpAfter: t.hp, range: rb > 1.001 ? rb : undefined, linkedBy: p.links });
    if (covered) this.afterCover(owner, t, damage);
    if (t.hp <= 0) {
      this.onKill(owner);
      this.destroy(t, 'hp');
    } else if (!p.familiar) this.assistHit(owner, t);
  }

  private teleport(t: TankState, at: { x: number; y: number }): void {
    t.x = at.x;
    t.y = at.y;
    t.vx = t.vy = 0;
    t.hook = null;
    t.moveDir = 0;
    if (!this.realtime) this.moveInput = 0;
    t.grounded = hasSupport(this.terrain, t.x, t.y, t.halfSpan);
  }

  /** 居合い・一閃は直接斬る。爆風、地形破壊、頭への判定は発生しない。 */
  private iaiStrike(t: TankState, o: TankState, id: WeaponId, base: number, power = this.firepowerOf(t)): void {
    if (this.dodgeByDecoy(t, o)) return;
    const def = this.defOf(o);
    let amount = Math.max(1, Math.round(base * power * this.skillPower(t, id) * def.armor *
      this.guardFactor(o) * this.guardingFactor(o) * this.markMult(t, o) * this.incomingMult(t, o)));
    const actual = this.coverHit(t, o, amount, 'external');
    const covered = actual.recipient !== o;
    o = actual.recipient;
    amount = actual.damage;
    this.noteFactors(t, o);
    if (o.shield) {
      const absorb = Math.min(o.shield, amount);
      o.shield -= absorb;
      amount -= absorb;
      this.emit({ type: 'status', tick: this.tick, unitId: o.id, sourceId: t.id, kind: 'shield', value: -absorb, x: o.x, y: o.y });
    }
    if (amount <= 0) return;
    this.consumeOnHit(t, o);
    this.gearOnHit(t, false);
    o.hp = Math.max(0, o.hp - amount);
    o.stats.damageTaken += amount;
    t.stats.damageDealt += amount;
    if (!this.actionHitEnemy) {
      this.actionHitEnemy = true;
      t.stats.hits++;
    }
    this.emit({ type: 'damage', tick: this.tick, unitId: o.id, sourceId: t.id, amount, hitType: 'direct', x: o.x, y: o.y - this.defOf(o).hitbox.h / 2, hpAfter: o.hp });
    if (covered) this.afterCover(t, o, amount);
    if (o.hp <= 0) {
      this.onKill(t);
      this.destroy(o, 'hp');
    } else this.assistHit(t, o, true);
  }

  // 覚醒の追撃は連鎖した本人に記録。追撃そのものの弾の性能は変えない。
  private resolveImpact(p: Projectile, col: Collision, linkedBy: readonly number[] | undefined = p.links): void {
    if (col.kind === 'out') {
      this.emit({ type: 'projectileLost', tick: this.tick, projId: p.id, x: col.x, y: col.y, ...(col.spent ? { spent: true } : {}) });
      return;
    }
    const owner = this.tanks[p.ownerId];
    const ownerDef = this.defOf(owner);
    const smoke = (p.weapon ?? WEAPONS[p.weaponId]).smoke;
    if (smoke) {
      this.emit({ type: 'projectileLost', tick: this.tick, projId: p.id, x: col.x, y: col.y });
      if (p.generation !== 0 || !owner.alive) return;
      const at = smokeLanding(this.terrain, owner, col);
      if (!at) return;
      const from = { fromX: owner.x, fromY: owner.y };
      this.teleport(owner, at);
      const event = { tick: this.tick, unitId: owner.id, ...from, ...at };
      if ('boost' in smoke) {
        if (!this.realtime) this.smokeLanded = true;
        owner.decoy = true;
        this.emit({ type: 'status', tick: this.tick, unitId: owner.id, sourceId: owner.id, kind: 'decoy', value: 1, x: owner.x, y: owner.y });
        owner.smokeBoost = lvBonus(smoke.boost, this.skillLevel(owner, p.weaponId), this.starSkillMult(owner));
        this.emit({ type: 'smoke', ...event, boost: owner.smokeBoost });
      } else {
        const o = flashTarget(at, owner, this.tanks, smoke.radius, (t) => this.defOf(t));
        const target = o && { x: o.x, y: o.y - this.defOf(o).hitbox.h / 2 };
        this.emit({ type: 'smoke', ...event, target });
        this.flashLeft = FLASH_TICKS;
        if (o) this.flashHits.push({ owner, target: o, weapon: p.weaponId, damage: smoke.damage * (p.smokeBoost ?? 1) });
      }
      return;
    }
    // 月夜：仲間の弾は威力 +15%、連鎖の乗った弾は +40%（DECISIONS 266）
    const night = this.fields.length ? this.nightMult(owner.team, !!p.links?.length) : 1;
    const wh = night !== 1 && p.warhead.damage > 0 ? { ...p.warhead, damage: Math.round(p.warhead.damage * night) } : p.warhead;
    // 仲間投げ：運んだ仲間を着いた所へ移す
    if (p.carryId !== undefined) {
      const a = this.tanks[p.carryId];
      if (a?.alive) {
        a.x = Math.max(4, Math.min(this.terrain.width - 4, col.x));
        a.y = col.y;
        a.vx = 0;
        a.vy = 0;
        dropToGround(a, this.terrain);
        this.emit({ type: 'status', tick: this.tick, unitId: a.id, sourceId: owner.id, kind: 'thrown', value: 1, x: a.x, y: a.y });
        // 投げた仲間は次の1回の攻撃が強い（スキルLvで伸びる。DECISIONS 355）
        const atk = lvBonus(THROW_BUFF, this.skillLevel(owner, 'ally_throw'), this.starSkillMult(owner));
        a.buff = { attack: Math.max(a.buff?.attack ?? 1, atk), actions: Math.max(1, a.buff?.actions ?? 0) };
        this.emit({ type: 'buff', tick: this.tick, unitId: a.id, sourceId: owner.id, attack: a.buff.attack, actions: a.buff.actions });
        // 投げた仲間に、自分の最大HPで盾（DECISIONS 439。今は鼓舞に付けている）
        const ts = this.statSkillFor(owner, 'ally_throw', 'allyShield');
        if (ts) {
          a.shield = Math.max(a.shield ?? 0, Math.round(this.statSkillFlat(owner, ts) * this.skillPower(owner, 'ally_throw')));
          a.shieldTurns = this.gearTurns(owner, a, 2, false);
          this.emit({ type: 'status', tick: this.tick, unitId: a.id, sourceId: owner.id, kind: 'shield', value: a.shield, x: a.x, y: a.y });
        }
      }
      return;
    }
    // 星門（DECISIONS 380/382）：1つ目の門を開く（爆発しない）。手番は続き、同じ手番で次に撃った弾の着いた所に2つ目
    if (wh.gate) {
      this.openGate(owner, col.x, col.kind === 'tank' ? this.tanks[col.tankId].y - this.defOf(this.tanks[col.tankId]).hitbox.h / 2 : col.y);
      return;
    }
    if (owner.gatePending !== undefined && p.id > 0) this.linkGate(owner, col.x, col.kind === 'tank' ? this.tanks[col.tankId].y - this.defOf(this.tanks[col.tankId]).hitbox.h / 2 : col.y);
    // からくり砲台：その場に置くだけ（爆発しない）
    if (wh.turret) {
      this.placeTurret(owner, col.x, col.kind === 'tank' ? this.tanks[col.tankId].y : col.y, wh.turret, p.weaponId);
      return;
    }
    // 爆薬樽：その場に置くだけ（爆発しない）
    if (wh.keg) {
      const k = { id: this.kegSeq++, x: col.x, y: col.kind === 'tank' ? this.tanks[col.tankId].y : col.y, ownerId: owner.id, blast: wh.keg };
      this.kegs.push(k);
      this.emit({ type: 'keg', tick: this.tick, id: k.id, x: k.x, y: k.y, ownerId: k.ownerId, state: 'placed' });
      return;
    }
    // 敵の爆風に巻き込まれた砲台は壊れていく
    if (wh.blastRadius > 0 && wh.damage > 0 && this.turrets.length) {
      for (const tur of this.turrets) {
        if (tur.team === owner.team || Math.hypot(tur.x - col.x, tur.y - 8 - col.y) > wh.blastRadius + 12) continue;
        tur.hp = Math.max(0, tur.hp - wh.damage);
        this.emit({ type: 'turret', tick: this.tick, id: tur.id, ownerId: tur.ownerId, x: tur.x, y: tur.y, state: 'hit', hp: tur.hp, maxHp: tur.maxHp });
      }
      this.removeTurrets((tur) => tur.hp <= 0);
    }
    // 爆風に巻き込まれた爆薬樽は大爆発する（置いた本人の攻撃として）
    if (wh.blastRadius > 0) {
      const hitKegs = this.kegs.filter((k) => Math.hypot(k.x - col.x, k.y - 6 - col.y) <= wh.blastRadius + 12);
      if (hitKegs.length) {
        this.kegs = this.kegs.filter((k) => !hitKegs.includes(k));
        for (const k of hitKegs) {
          this.emit({ type: 'keg', tick: this.tick, id: k.id, x: k.x, y: k.y, ownerId: k.ownerId, state: 'blown' });
          const blast = triggeredKeg(k.blast, this.tanks[k.ownerId].team === owner.team);
          const kp: Projectile = { id: -k.id, ownerId: k.ownerId, weaponId: 'powder_keg', generation: 1, x: k.x, y: k.y - 4, vx: 0, vy: 0, t: 1, prevVy: 0, warhead: blast, alive: false };
          this.resolveImpact(kp, { kind: 'terrain', x: k.x, y: k.y - 4, prevX: k.x, prevY: k.y - 5 });
        }
      }
    }
    // 戦場の仕掛け（DECISIONS 477）：樽は大爆発、岩棚は崩れる
    if (!wh.directOnly && this.props.length && (wh.damage > 0 || wh.craterRadius > 0)) this.hitProps(owner, col, wh);
    // 時の砂：範囲の仲間の手番を早め、敵を遅らせる
    if (wh.timeWarp && !this.realtime) {
      const slowed = new Set<number>();
      for (const t of this.tanks) {
        if (!t.alive || Math.hypot(t.x - col.x, t.y - 10 - col.y) > wh.timeWarp.radius) continue;
        if (t.team === owner.team) {
          if (t.id !== owner.id) this.hasteAlly(t, owner, wh.timeWarp.haste * this.skillPower(owner, p.weaponId));
        } else {
          const receiver = this.defOf(t).intercept ? t : this.interceptorFor(t) ?? t;
          if (!slowed.has(receiver.id)) this.applySlow(receiver, wh.timeWarp.slow, owner);
          slowed.add(receiver.id);
        }
      }
    }
    const craterR = wh.craterRadius * ownerDef.craterMult;
    const carve = this.terrain.carve(col.x, col.y, craterR, wh.craterShape, ownerDef.rockBreaker ? 1 : wh.rockPower);
    owner.stats.terrainDestroyed += carve.removed;
    const directTankId = col.kind === 'tank' ? col.tankId : undefined;
    this.emit({
      type: 'explosion',
      tick: this.tick,
      projId: p.id,
      ownerId: owner.id,
      x: col.x,
      y: col.y,
      weaponId: p.weaponId,
      generation: p.generation,
      blastRadius: wh.blastRadius,
      craterRadius: craterR,
      removed: carve.removed,
      removedByMaterial: [...carve.removedByMaterial],
      directTankId,
    });
    const hits: { t: TankState; damage: number; hitType: HitResult['hitType']; range?: number; covered?: boolean }[] = [];
    let dealtToFoes = 0;
    const rangeBonus = this.rangeBonusOf(p, col.x, col.y);
    const shot = this.shotInfo(p, col.x, col.y);
    for (const t of this.tanks) {
      if (!t.alive) continue;
      const r = this.hitFor(owner, t, col.x, col.y, directTankId, wh, p.weaponId, shot);
      if (!r) continue;
      // 遠くから当てるほど強い（敵にだけ。最大 ×1.5。一撃必殺はそのまま）（DECISIONS 215）
      const rb = t.team !== owner.team && r.damage < t.hp ? rangeBonus : 1;
      if (r.shielded) this.emit({ type: 'status', tick: this.tick, unitId: t.id, sourceId: owner.id, kind: 'shieldBlock', value: 1, x: t.x, y: t.y });
      hits.push({ t, damage: Math.round(r.damage * rb), hitType: r.hitType, range: rb > 1.001 ? rb : undefined });
    }
    // 雷撃：最も近い敵へ連鎖
    // 雷撃：敵から敵へ連鎖（count 回まで。同じ敵には1回）
    let cx0 = col.x;
    let cy0 = col.y;
    for (const ct of this.chainTargets(owner, col.x, col.y, wh)) {
      this.emit({ type: 'chain', tick: this.tick, sourceId: owner.id, targetId: ct.id, x: cx0, y: cy0, tx: ct.x, ty: ct.y - 8 });
      // 感電（状態の反応）：印・脆弱の付いた敵への連鎖は ×1.5
      const shock = REACTIONS.on && (ct.mark || (ct.vuln ?? 0) > 0) && ct.team !== owner.team;
      if (shock) this.emitReact(ct, owner, REACT.shock);
      hits.push({ t: ct, damage: Math.round(this.chainDamage(owner, ct, wh) * this.skillPower(owner, p.weaponId) * (shock ? REACTIONS.shock + (this.defOf(owner).reactBoost ?? 0) : 1)), hitType: 'chain' });
      cx0 = ct.x;
      cy0 = ct.y - 8;
    }
    // 爆風内の全員の受け手を先に確定。守護に重なった分は最も強い一発だけ残す。
    const redirects = new Map<number, TankState>();
    const wave = p.breath ? (p.areaRecipients ??= []) : p.areaRecipients;
    const area = !!wave || hits.length > 1;
    for (const r of [...hits]) {
      const actual = this.coverHit(owner, r.t, r.damage, 'projectile', wave, area);
      if (actual.recipient !== r.t) {
        redirects.set(r.t.id, actual.recipient);
        r.covered = true;
        r.t = actual.recipient;
        r.damage = actual.damage;
      }
      if (actual.duplicate) hits.splice(hits.indexOf(r), 1);
    }
    if (redirects.size) {
      for (const guard of new Set(redirects.values())) {
        const group = hits.filter(h => h.t === guard);
        if (!group.length) continue;
        const best = group.reduce((a, b) => a.damage >= b.damage ? a : b);
        best.covered = true;
        for (const other of group) if (other !== best) hits.splice(hits.indexOf(other), 1);
      }
    }
    // 状態の反応（DECISIONS 462）：火の攻撃が毒の敵に当たると引火、凍った敵に当たると溶解。ボルカの火薬師
    const fire = isFireHit(this.defOf(owner).id, wh, p.weaponId);
    const pyro = this.defOf(owner).pyro;
    for (const r of hits) {
      if (r.hitType === 'chain' || r.hitType === 'poison' || r.t.team === owner.team || r.damage <= 0) continue;
      if (pyro && this.inOwnFire(r.t, owner.team)) r.damage = Math.round(r.damage * pyro);
      if (fire) r.damage += this.fireReact(owner, r.t, r.damage);
    }
    // 大輪の花火（ヒバナ）・くっつき（磁力の印）（DECISIONS 480）：1つの爆発で巻き込んだ敵の数
    if (wh.blastRadius > 0) {
      const caught = hits.filter((r) => r.hitType !== 'chain' && r.hitType !== 'poison' && r.t.team !== owner.team && r.damage > 0);
      const n = new Set(caught.map((r) => r.t.id)).size;
      if (n >= 2) {
        const cb = ownerDef.crowdBlast;
        const cm = cb ? cb[Math.min(n, 4) - 2] : 1;
        for (const r of caught) r.damage = Math.round(r.damage * cm * (r.t.magnet ? MAGNET.blastMult : 1));
        if (cb) this.emit({ type: 'status', tick: this.tick, unitId: owner.id, sourceId: owner.id, kind: 'crowd', value: Math.round(cm * 100), x: col.x, y: col.y });
        if (wh.crowdHaste && n >= 4) owner.selfHaste = Math.max(owner.selfHaste ?? 0, wh.crowdHaste);
      }
      // 磁力崩し（マグナ。DECISIONS 497）：巻き込んだ磁力の印の敵の数で威力が上がり、印は消える
      if (wh.magnetCrush) {
        const marked = [...new Map(caught.filter((r) => r.t.magnet).map((r) => [r.t.id, r.t])).values()];
        if (marked.length > 0) {
          const m = crushMult(wh.magnetCrush, marked.length);
          for (const r of caught) r.damage = Math.round(r.damage * m);
          for (const t of marked) t.magnet = undefined;
          this.emit({ type: 'status', tick: this.tick, unitId: owner.id, sourceId: owner.id, kind: 'magnetCrush', value: Math.round(m * 100), x: col.x, y: col.y });
        }
      }
    }
    // 再燃（イグニス。DECISIONS 506）：撃った本人の減ったHPの割合で、敵へのダメージが上がる
    if (wh.rekindle) {
      const rm = 1 + wh.rekindle * (p.rekindleLoss ?? this.rekindleLoss(owner));
      const foes = hits.filter((r) => r.t.team !== owner.team && r.damage > 0);
      if (rm > 1.001 && foes.length > 0) {
        for (const r of foes) r.damage = Math.round(r.damage * rm);
        this.emit({ type: 'status', tick: this.tick, unitId: owner.id, sourceId: owner.id, kind: 'rekindle', value: Math.round(rm * 100), x: col.x, y: col.y });
      }
    }
    for (const r of hits) {
      if (!r.t.alive) continue;
      const { t, covered } = r;
      if (this.dodgeByDecoy(owner, t)) continue;
      if (r.hitType !== 'chain' && r.hitType !== 'poison' && r.damage > 0) r.damage += this.takeWrath(owner, t);
      if (covered) r.damage = this.coveredDamage(r.damage);
      // 黄金の盾：先に盾が肩代わりする
      if (t.shield && t.team !== owner.team && r.damage > 0) {
        const ab = Math.min(t.shield, r.damage);
        t.shield -= ab;
        r.damage -= ab;
        if (t.shield <= 0) {
          t.shield = undefined;
          t.shieldTurns = undefined;
        }
        this.emit({ type: 'status', tick: this.tick, unitId: t.id, sourceId: owner.id, kind: 'shield', value: -ab, x: t.x, y: t.y });
        if (r.damage <= 0) continue;
      }
      t.hp = Math.max(0, t.hp - r.damage);
      t.stats.damageTaken += r.damage;
      if (r.hitType !== 'chain' && r.hitType !== 'poison') this.consumeOnHit(owner, t);
      if (t.team !== owner.team) {
        owner.stats.damageDealt += r.damage;
        dealtToFoes += r.damage;
        if (wh.drain && this.defOf(owner).healCurse) t.healBlock = this.defOf(owner).healCurse;
        if (r.hitType === 'weak') owner.stats.perfectHits++;
        if (r.hitType !== 'chain' && r.hitType !== 'poison') this.gearOnHit(owner, r.hitType === 'weak');
        if (!this.actionHitEnemy) {
          this.actionHitEnemy = true;
          owner.stats.hits++;
        }
      }
      this.emit({ type: 'damage', tick: this.tick, unitId: t.id, sourceId: owner.id, amount: r.damage, hitType: r.hitType, x: col.x, y: col.y, hpAfter: t.hp, range: r.range, linkedBy });
      if (covered) this.afterCover(owner, t, r.damage);
      if (t.hp > 0 && t.team !== owner.team && r.hitType !== 'chain' && r.hitType !== 'poison') this.markPrey(owner, t);
      // 反撃の構え：攻撃してきた敵へ、受けたダメージの一部を返す
      if (t.team !== owner.team && (t.guarding ?? 0) > 0 && t.counter && owner.alive && r.hitType !== 'chain') this.counterHit(t, owner, Math.round(r.damage * t.counter));
      if (t.hp <= 0) {
        if (t.team !== owner.team) this.onKill(owner);
        this.destroy(t, 'hp');
        if (wh.rekindle && !t.alive && t.team !== owner.team) this.healUnit(owner, owner, owner.maxHp * TEAM_PLAY.rekindleHeal);
        continue;
      }
      // 状態異常（敵にだけ）
      if (t.team !== owner.team && r.hitType !== 'chain') {
        const mk = this.defOf(owner).markOnHit;
        if (mk) {
          t.mark = { bonus: mk.bonus, sourceId: owner.id, team: owner.team, uses: this.defOf(owner).markUses ?? 1 };
          this.emit({ type: 'status', tick: this.tick, unitId: t.id, sourceId: owner.id, kind: 'mark', value: Math.round(mk.bonus * 100), x: t.x, y: t.y });
        }
        if (wh.duel && owner.alive) this.startDuel(owner, t, wh.duel);
        if (wh.magnetize) this.magnetize(t, owner, wh.magnetize);
        if (wh.root) {
          t.rooted = true;
          this.emit({ type: 'status', tick: this.tick, unitId: t.id, sourceId: owner.id, kind: 'root', value: 1, x: t.x, y: t.y });
        }
        if (wh.vuln) {
          t.vuln = Math.max(t.vuln ?? 0, wh.vuln);
          this.emit({ type: 'status', tick: this.tick, unitId: t.id, sourceId: owner.id, kind: 'vuln', value: Math.round(wh.vuln * 100), x: t.x, y: t.y });
        }
        if (wh.sleep && !this.tanks[t.id].asleep && !this.defOf(t).boss) {
          t.asleep = true;
          t.sleptBy = owner.id;
          this.emit({ type: 'status', tick: this.tick, unitId: t.id, sourceId: owner.id, kind: 'sleep', value: 1, x: t.x, y: t.y });
        }
        if (wh.poison) {
          t.poison = { turns: this.gearTurns(owner, t, wh.poison.turns, true), damage: Math.round(wh.poison.damage * this.dotMult(owner)), sourceId: owner.id };
          this.emit({ type: 'status', tick: this.tick, unitId: t.id, sourceId: owner.id, kind: 'poison', value: wh.poison.turns, x: t.x, y: t.y });
        }
        if (wh.snare) {
          // スロウ：しばらく行動ゲージの溜まりが遅くなる
          this.applySlow(t, wh.snare.delay, owner);
        }
        // 凍結（DECISIONS 362）：スロウと一緒に付く（スロウが消えると消える）
        if (wh.freeze && t.slow) this.freezeUnit(t, owner.id);
        // 吹き飛ばし：着弾点から外へ跳ね飛ばす（飛行・ボスは動かない）
        if (wh.knockback && this.canShove(t)) {
          const dir: 1 | -1 = p.breath ? (p.vx < 0 ? -1 : 1) : t.x === col.x ? owner.facing : t.x > col.x ? 1 : -1;
          this.shove(t, dir, 120, wh.knockback);
        }
      }
    }
    for (const r of hits) {
      if (!p.familiar && r.damage > 0 && r.hitType !== 'poison') this.assistHit(owner, r.t);
      else if (r.t.wakeSeed) {
        r.t.wakeSeed = false;
        this.flowerWake(r.t);
      }
      // 前の眠りからの目覚めを先に精算。毒などで既に3個なら減らさない。
      if (owner.defId === 'flower_fairy' && p.weaponId === 'sleep_pollen' && !p.familiar &&
          r.hitType !== 'chain' && r.t.alive && r.t.team !== owner.team) {
        const seeds = r.t.flowerSeeds ??= {};
        seeds[owner.team] = Math.max(seeds[owner.team] ?? 0, TEAM_PLAY.flower.pollenSeeds);
      }
    }
    // 操り糸（DECISIONS 385）：当たった敵へ、本人のからくり騎士がすぐ追撃する（騎士が2体なら2回）
    if (wh.puppetChase && p.generation === 0 && owner.alive) {
      const direct = directTankId !== undefined ? redirects.get(directTankId) ?? this.tanks[directTankId] : undefined;
      const tg = direct?.alive && direct.team !== owner.team ? direct : hits.find((h) => h.t.alive && h.t.team !== owner.team && h.damage > 0)?.t;
      if (tg) for (const q of this.turrets.filter((u) => u.ownerId === owner.id && u.kind === 'knight')) if (tg.alive) this.turretShoot(q, wh.puppetChase, tg);
    }
    // 吸命：敵に与えたダメージの一部で回復
    if (wh.drain && owner.alive && dealtToFoes > 0) {
      this.healUnit(owner, owner, dealtToFoes * wh.drain);
      if (wh.allyDrain) {
        const gift = this.drainGift(owner, dealtToFoes, wh.allyDrain);
        if (gift) this.healUnit(gift.ally, owner, gift.amount);
      }
      this.emit({ type: 'status', tick: this.tick, unitId: owner.id, sourceId: owner.id, kind: 'drain', value: Math.round(dealtToFoes * wh.drain), x: owner.x, y: owner.y });
    }
    // 燃え上がる命の真（イグニス。DECISIONS 480）：強化の間に与えたダメージで回復
    if (owner.flameDrain && owner.alive && dealtToFoes > 0 && p.id > 0) {
      this.healUnit(owner, owner, dealtToFoes * owner.flameDrain);
      this.emit({ type: 'status', tick: this.tick, unitId: owner.id, sourceId: owner.id, kind: 'drain', value: Math.round(dealtToFoes * owner.flameDrain), x: owner.x, y: owner.y });
    }
    // 引き寄せ：周りの敵を着弾点の方へ。磁力の印の敵は2倍の距離から届く（DECISIONS 480）
    if (wh.pull) {
      const pulled = new Set<number>();
      for (const target of this.tanks) {
        if (!target.alive || target.team === owner.team) continue;
        const reach = wh.pull.radius * (target.magnet ? MAGNET.pullMult : 1);
        if (Math.hypot(col.x - target.x, target.y - 8 - col.y) > reach) continue;
        const t = redirects.get(target.id) ?? (this.defOf(target).intercept ? target : this.interceptorFor(target) ?? target);
        const dx = col.x - t.x;
        if (!t.alive || !this.canShove(t) || Math.abs(dx) < 8 || pulled.has(t.id)) continue;
        pulled.add(t.id);
        this.shove(t, dx > 0 ? 1 : -1, 100, Math.min(wh.pull.strength * (t.magnet ? 1.3 : 1), Math.max(30, Math.abs(dx) * 1.1)));
        if (wh.magnetize) this.magnetize(t, owner, wh.magnetize);
        if (wh.pullRoot) {
          t.rooted = true;
          this.emit({ type: 'status', tick: this.tick, unitId: t.id, sourceId: owner.id, kind: 'root', value: 1, x: t.x, y: t.y });
        }
      }
    }
    const wdef = p.weapon ?? WEAPONS[p.weaponId];
    // 入れ替わり：直撃した敵と居場所を入れ替える
    if (wdef?.swap && p.generation === 0 && directTankId !== undefined && owner.alive) {
      const tg = redirects.get(directTankId) ?? this.tanks[directTankId];
      if (tg?.alive && tg.team !== owner.team && this.canShove(tg)) {
        const [ox, oy] = [owner.x, owner.y];
        owner.x = tg.x;
        owner.y = tg.y;
        tg.x = ox;
        tg.y = oy;
        for (const u of [owner, tg]) {
          u.vx = 0;
          u.vy = 0;
          dropToGround(u, this.terrain);
          this.emit({ type: 'status', tick: this.tick, unitId: u.id, sourceId: owner.id, kind: 'swap', value: 1, x: u.x, y: u.y });
        }
      }
    }
    // 影渡り：撃った本人が着弾点へ移る（下に地面がある所だけ）
    if (wdef?.blink && p.generation === 0 && owner.alive && this.terrain.firstSolidBelow(Math.floor(col.x), 0) >= 0) {
      const from = { x: owner.x, y: owner.y };
      owner.x = Math.max(4, Math.min(this.terrain.width - 4, col.x));
      owner.vx = 0;
      owner.vy = 0;
      dropToGround(owner, this.terrain);
      this.emit({ type: 'status', tick: this.tick, unitId: owner.id, sourceId: owner.id, kind: 'blink', value: Math.round(Math.hypot(owner.x - from.x, owner.y - from.y)), x: from.x, y: from.y });
    }
    // 残る場：着弾点に置く
    if (wh.zone) this.placeZone(owner, p.weaponId, wh.zone, col.x, col.y);
    // 小花火（ヒバナ。DECISIONS 480）：まわりの地面に小さな爆発
    if (wh.cluster && p.id > 0) this.clusterBurst(owner, wh.cluster, col.x, p.weaponId);
    this.applySupport(owner, wh, col.x, col.y, p.weaponId);
    if (wh.island) {
      const k = this.skillPower(owner, p.weaponId);
      const w = Math.round(wh.island.w * k);
      const avoid = this.tanks.filter((t) => t.alive).map((t) => {
        const d = this.defOf(t);
        return { x: Math.floor(t.x - d.hitbox.w / 2) - 2, y: Math.floor(t.y - d.hitbox.h) - 2, w: d.hitbox.w + 4, h: d.hitbox.h + 3 };
      });
      const cells = this.terrain.addIsland(col.x, col.y, w, wh.island.h, avoid);
      this.emit({ type: 'island', tick: this.tick, x: col.x, y: col.y, w, cells });
    }
    // 蔓の矢（リーフェ。DECISIONS 391）：着弾点から上へ蔓の壁・飛んだ道に蔓の橋。体のある所には伸びない
    if (wh.vineWall || (wh.vineBridge && p.vinePath && p.vinePath.length >= 4)) {
      const avoid = this.tanks.filter((t) => t.alive).map((t) => {
        const d = this.defOf(t);
        return { x: Math.floor(t.x - d.hitbox.w / 2) - 2, y: Math.floor(t.y - d.hitbox.h) - 2, w: d.hitbox.w + 4, h: d.hitbox.h + 3 };
      });
      if (wh.vineWall) {
        const k = this.skillPower(owner, p.weaponId);
        const h = Math.round(wh.vineWall.h * Math.min(1.4, k));
        // 地面に刺さったら、刺さった所の少し下（埋まった根元）から伸ばす
        const added: number[] = [];
        const cells = this.terrain.addPillar(col.x, col.y + 4, wh.vineWall.w, h, avoid, REACTIONS.on ? added : undefined);
        for (const c of added) this.vineCells.set(c, owner.id);
        if (cells > 0) this.emit({ type: 'island', tick: this.tick, x: col.x, y: col.y - h / 2, w: wh.vineWall.w, cells });
      }
      if (wh.vineBridge && p.vinePath) {
        // 着弾点のすぐ手前（刺さった所）は空けない。最後の点を着弾点にそろえる
        const pts = [...p.vinePath, col.x, col.y];
        const cells = this.terrain.addPath(pts, wh.vineBridge.thick, avoid);
        if (cells > 0) this.emit({ type: 'island', tick: this.tick, x: col.x, y: col.y, w: 40, cells });
      }
    }
    // 覚醒（SSR の連鎖）：その弾が着弾した瞬間に戦場が変わる（その1発の間だけ。分裂した子弾・覚醒で起きた爆発では起きない）
    if (p.generation === 0 && p.id >= 0 && p.linkDefs?.length) {
      p.linkDefs.forEach((l, i) => {
        if (l.awaken) this.awaken(owner, l.awaken, p.links?.[i] ?? owner.id, col.x, col.y);
      });
    }
  }

  /** 押すだけの固有スキル（DECISIONS 161）：場を置き、すぐに1回効かせる。同じ人の同じ場は置き直す */
  private castField(t: TankState, w: WeaponDef): void {
    const kind = w.instant!.kind;
    for (const old of this.fields.filter((f) => f.ownerId === t.id && f.kind === kind)) this.emit({ type: 'field', tick: this.tick, id: old.id, ownerId: old.ownerId, kind: old.kind, x: old.x, y: old.y, radius: old.radius, turns: 0, state: 'gone' });
    this.fields = this.fields.filter((f) => !(f.ownerId === t.id && f.kind === kind));
    const f = { id: this.fieldSeq++, ownerId: t.id, team: t.team, kind, x: t.x, y: t.y - 10, radius: kind === 'sanctuary' ? 130 : 9999, turnsLeft: this.gearTurns(t, t, w.instant!.turns, false) };
    this.fields.push(f);
    this.emit({ type: 'field', tick: this.tick, id: f.id, ownerId: t.id, kind, x: f.x, y: f.y, radius: f.radius, turns: f.turnsLeft, state: 'placed' });
    // 不死の聖域（DECISIONS 480）：張ったとき中にいた仲間に「不死の加護」。場が消えても、倒れる一撃を受けるまで残る（1戦に1回）
    if (kind === 'sanctuary') {
      for (const a of this.tanks) {
        if (!a.alive || a.mob || a.team !== t.team || a.sanctuarySaved || !this.inSanctuary(a)) continue;
        a.undyingBy = t.id;
        this.emit({ type: 'status', tick: this.tick, unitId: a.id, sourceId: t.id, kind: 'ward', value: 1, x: a.x, y: a.y });
      }
    }
    this.fieldPulse(t, f, this.realtime ? REALTIME.PULSE_SHARE : 1);
  }

  /** 場が効く：雷雲＝敵2体へ雷、聖域＝中の仲間を回復（月夜は着弾のときに効くので何もしない） */
  private fieldPulse(owner: TankState, f: { id: number; kind: 'night' | 'storm' | 'sanctuary'; x: number; y: number; radius: number; turnsLeft: number }, mult = 1): void {
    if (f.kind === 'storm') {
      const foes = this.tanks.filter((o) => o.alive && o.team !== owner.team);
      const picks: TankState[] = [];
      while (picks.length < FIELD_PULSE.stormTargets && foes.length) picks.push(foes.splice(this.rng.int(0, foes.length - 1), 1)[0]);
      const points = picks.map((o) => ({ x: o.x, y: o.y - this.defOf(o).hitbox.h / 2 }));
      // 雷の出来事を先に出す（画面では雷が落ちてからダメージが出るように。DECISIONS 280）
      this.emit({ type: 'field', tick: this.tick, id: f.id, ownerId: owner.id, kind: f.kind, x: f.x, y: f.y, radius: f.radius, turns: f.turnsLeft, state: 'pulse', points });
      picks.forEach((o, i) => {
        const pt = points[i];
        const kp: Projectile = { id: -(200000 + this.fieldSeq * 10 + i + 1), ownerId: owner.id, weaponId: 'storm_cloud', generation: 1, x: pt.x, y: pt.y, vx: 0, vy: 0, t: 1, prevVy: 0, warhead: { ...WEAPONS.normal.warhead, damage: Math.round(FIELD_PULSE.stormDamage * mult), blastRadius: 12, craterRadius: 0 }, alive: false };
        this.resolveImpact(kp, { kind: 'tank', x: pt.x, y: pt.y, tankId: o.id });
      });
    } else if (f.kind === 'sanctuary') {
      this.turnEffect('sanctuary', owner, owner.id, f.x, f.y - 20);
      for (const a of this.tanks) if (a.alive && a.team === owner.team && this.inSanctuary(a)) this.healUnit(a, owner, Math.round(FIELD_PULSE.sanctuaryHeal * mult * this.skillPower(owner, 'sanctuary')));
      // 中にいる敵は聖なる光に焼かれる（DECISIONS 294）
      const foes = this.tanks.filter((o) => o.alive && o.team !== owner.team && Math.abs(o.x - f.x) <= f.radius && Math.abs(o.y - f.y) <= f.radius);
      const points = foes.map((o) => ({ x: o.x, y: o.y - this.defOf(o).hitbox.h / 2 }));
      this.emit({ type: 'field', tick: this.tick, id: f.id, ownerId: owner.id, kind: f.kind, x: f.x, y: f.y, radius: f.radius, turns: f.turnsLeft, state: 'pulse', points });
      foes.forEach((o, i) => {
        const pt = points[i];
        const kp: Projectile = { id: -(250000 + this.fieldSeq * 10 + i + 1), ownerId: owner.id, weaponId: 'sanctuary', generation: 1, x: pt.x, y: pt.y, vx: 0, vy: 0, t: 1, prevVy: 0, warhead: { ...WEAPONS.normal.warhead, damage: Math.round(FIELD_PULSE.sanctuarySmite * mult), blastRadius: 12, craterRadius: 0 }, alive: false };
        this.resolveImpact(kp, { kind: 'tank', x: pt.x, y: pt.y, tankId: o.id });
      });
    }
  }

  /** 覚醒の効果（DECISIONS 160）。爆発は「その場で起きた弾の着弾」として同じ処理を通す（爆薬樽の誘爆と同じ） */
  private awakenSeq = 1;
  private awaken(owner: TankState, aw: AwakenDef, ssrId: number, x: number, y: number): void {
    const foes = (r = Infinity) =>
      this.tanks
        .filter((t) => t.alive && t.team !== owner.team && Math.hypot(t.x - x, t.y - 8 - y) <= r)
        .sort((a, b) => Math.hypot(a.x - x, a.y - y) - Math.hypot(b.x - x, b.y - y));
    const ground = (gx: number) => {
      const cx = Math.max(2, Math.min(this.terrain.width - 2, gx));
      const g = this.terrain.firstSolidBelow(Math.floor(cx), 0);
      return { x: cx, y: g >= 0 ? g : this.terrain.height - 20 };
    };
    const base = WEAPONS.normal.warhead;
    const wh = (o: Partial<WarheadDef>): WarheadDef => ({ damage: 0, blastRadius: 0, craterRadius: 0, craterShape: base.craterShape, rockPower: base.rockPower, ...o });
    const points: { x: number; y: number }[] = [];
    // 先に知らせる（画面の色が変わり、カットイン）。そのあとで効果
    const ev = { type: 'awaken' as const, tick: this.tick, unitId: ssrId, sourceId: owner.id, kind: aw.kind, name: aw.name, color: aw.color, x, y, points };
    this.emit(ev);
    const boom = (w: WarheadDef, weaponId: WeaponId, px: number, py: number, tankId?: number) => {
      points.push({ x: px, y: py });
      const kp: Projectile = { id: -(100000 + this.awakenSeq++), ownerId: owner.id, weaponId, generation: 1, x: px, y: py, vx: 0, vy: 0, t: 1, prevVy: 0, warhead: w, alive: false };
      this.resolveImpact(kp, tankId !== undefined ? { kind: 'tank', x: px, y: py, tankId } : { kind: 'terrain', x: px, y: py, prevX: px, prevY: py - 1 }, [ssrId]);
    };
    const status = (t: TankState, kind: 'vuln' | 'sleep', value: number) => this.emit({ type: 'status', tick: this.tick, unitId: t.id, sourceId: owner.id, kind, value, x: t.x, y: t.y });
    const hit = (t: TankState) => ({ x: t.x, y: t.y - (this.defOf(t).hitbox.h ?? 14) / 2 });
    switch (aw.kind) {
      case 'starfall': {
        const ts = foes(340).slice(0, 5);
        for (let i = 0; ts.length < 5 && i < 5; i++) ts.push(undefined as unknown as TankState);
        ts.forEach((t, i) => {
          if (t?.alive) boom(wh({ damage: 130, blastRadius: 30, craterRadius: 12 }), 'meteor', hit(t).x, hit(t).y, t.id);
          else {
            const g = ground(x + (i - 2) * 46 + this.rng.int(-10, 10));
            boom(wh({ damage: 130, blastRadius: 30, craterRadius: 12 }), 'meteor', g.x, g.y);
          }
        });
        break;
      }
      case 'moonArrows':
        for (const t of foes(420).slice(0, 3)) if (t.alive) boom(wh({ damage: 150, blastRadius: 16, craterRadius: 4 }), 'moon_triple', hit(t).x, hit(t).y, t.id);
        break;
      case 'barrage':
        for (const dx of [-70, 0, 70]) {
          const g = ground(x + dx + this.rng.int(-12, 12));
          boom(wh({ damage: 150, blastRadius: 44, craterRadius: 22 }), 'cannon', g.x, g.y);
        }
        break;
      case 'abyssRift':
        boom(wh({ damage: 120, blastRadius: 70, craterRadius: 48, pull: { radius: 220, strength: 170 } }), 'quake', x, y);
        break;
      case 'goldPlatform': {
        boom(wh({ island: { w: 110, h: 10 } }), 'gold_flask', x, y + 4);
        for (const t of foes(180)) {
          t.vuln = Math.max(t.vuln ?? 0, 0.3);
          status(t, 'vuln', 30);
        }
        break;
      }
      case 'stormBolts':
        for (const t of foes().slice(0, 4)) if (t.alive) boom(wh({ damage: 170, blastRadius: 12 }), 'thunder', hit(t).x, hit(t).y, t.id);
        break;
      case 'moonBolts': {
        const ts = this.chainTargets(owner, x, y, wh({ chain: { range: 320, damage: 160, count: 3 } }));
        for (const t of ts) {
          if (!t.alive) continue;
          boom(wh({ damage: 160, blastRadius: 10 }), 'moon_thunder', hit(t).x, hit(t).y, t.id);
          if (t.alive) {
            this.applySlow(t, 80, owner);
          }
        }
        break;
      }
      case 'seraphLight':
        boom(wh({ heal: { radius: 260, amount: 260 }, cleanse: true }), 'holy', x, y);
        break;
      case 'encoreSong':
        boom(wh({ heal: { radius: 5000, amount: 120 }, buff: { radius: 5000, attack: 1.3, actions: 1 } }), 'holy', x, y);
        break;
      case 'saintMiracle':
        boom(wh({ heal: { radius: 5000, amount: 220 }, cleanse: true }), 'holy', x, y);
        break;
      case 'execute':
        for (const t of foes(220)) {
          if (!t.alive || this.defOf(t).boss || t.hp > t.maxHp * 0.3) continue;
          points.push(hit(t));
          const dmg = t.hp;
          t.hp = 0;
          t.stats.damageTaken += dmg;
          owner.stats.damageDealt += dmg;
          this.emit({ type: 'damage', tick: this.tick, unitId: t.id, sourceId: owner.id, amount: dmg, hitType: 'weak', x: t.x, y: t.y - 10, hpAfter: 0, linkedBy: [ssrId] });
          this.onKill(owner);
          this.destroy(t, 'hp');
        }
        break;
      case 'crimsonSlash':
        for (const t of this.tanks.filter((t) => t.alive && t.team !== owner.team && Math.abs(t.y - 8 - y) < 60 && Math.abs(t.x - x) < 280))
          boom(wh({ damage: 170, blastRadius: 10 }), 'crimson_dash', hit(t).x, hit(t).y, t.id);
        if (!points.length) points.push({ x, y });
        break;
      case 'petalSleep':
        for (const t of foes(230)) {
          if (this.defOf(t).boss || t.asleep) continue;
          t.asleep = true;
          t.sleptBy = owner.id;
          status(t, 'sleep', 1);
          points.push(hit(t));
        }
        break;
      case 'timeStop':
        for (const t of foes()) {
          this.applySlow(t, 110, owner);
        }
        for (const t of this.tanks) if (t.alive && t.team === owner.team && t.id !== owner.id) this.hasteAlly(t, owner, 60);
        break;
      case 'curseAll':
        for (const t of foes()) {
          t.vuln = Math.max(t.vuln ?? 0, 0.4);
          status(t, 'vuln', 40);
          points.push(hit(t));
        }
        break;
      case 'dragonBreath': {
        const dir = owner.facing;
        for (const k of [1, 2, 3]) {
          const g = ground(x + dir * k * 58);
          boom(wh({ damage: 120, blastRadius: 34, craterRadius: 10 }), 'flame_wave', g.x, g.y);
        }
        const g = ground(x + dir * 116);
        const z = { id: this.zoneSeq++, ownerId: owner.id, team: owner.team, kind: 'fire' as const, x: g.x, y: g.y, radius: 90, amount: 60, turnsLeft: 1 };
        this.zones.push(z);
        this.emit({ type: 'zone', tick: this.tick, id: z.id, ownerId: owner.id, kind: z.kind, x: z.x, y: z.y, radius: z.radius, turns: z.turnsLeft, state: 'placed' });
        break;
      }
    }
  }

  /** 同じ攻撃の多段ヒット・散弾・反撃からの再発動を防ぐ。リアルタイムは1秒区切り。 */
  private readonly assisted = new Map<number, number>();
  private readyAssist(a: TankState): boolean {
    if (!a.alive || a.asleep || a.sleepSkip || (a.stun ?? 0) > 0 || a.hp <= 0) return false;
    const window = this.realtime ? Math.floor(this.tick * FIXED_DT) : this.turn;
    if (this.assisted.get(a.id) === window) return false;
    this.assisted.set(a.id, window);
    return true;
  }

  /** 追撃・花の種は追加の1ヒット。盾で防げる。再度の追撃・頭判定・地形破壊は起こさない。 */
  private teamHit(a: TankState, enemy: TankState, raw: number, effect: number, wave?: number[]): void {
    if (!a.alive || !enemy.alive || a.team === enemy.team || enemy.hp <= 0) return;
    const actual = this.coverHit(a, enemy, raw, 'external', wave);
    const covered = actual.recipient !== enemy;
    enemy = actual.recipient;
    raw = actual.damage;
    const shield = Math.min(enemy.shield ?? 0, raw);
    if (shield > 0) {
      enemy.shield = (enemy.shield ?? 0) - shield;
      this.emit({ type: 'status', tick: this.tick, unitId: enemy.id, sourceId: a.id, kind: 'shield', value: -shield, x: enemy.x, y: enemy.y });
    }
    const amount = Math.min(enemy.hp, raw - shield);
    if (amount <= 0) return;
    this.emitReact(enemy, a, effect);
    enemy.hp -= amount;
    enemy.stats.damageTaken += amount;
    a.stats.damageDealt += amount;
    this.emit({ type: 'damage', tick: this.tick, unitId: enemy.id, sourceId: a.id, amount, hitType: 'counter', x: enemy.x, y: enemy.y - 10, hpAfter: enemy.hp });
    if (covered) this.afterCover(a, enemy, amount);
    if (enemy.hp <= 0) {
      this.onKill(a);
      this.destroy(enemy, 'hp');
    }
  }

  private teamAttack(a: TankState, enemy: TankState, base: number): number {
    return Math.max(1, Math.round(base * this.firepowerOf(a) * this.defOf(enemy).armor * this.guardFactor(enemy) * this.guardingFactor(enemy) * this.incomingMult(a, enemy)));
  }

  private assistHit(owner: TankState, enemy: TankState, ninja = false): void {
    if (enemy.wakeSeed) {
      enemy.wakeSeed = false;
      this.flowerWake(enemy);
    }
    if (enemy.team === owner.team || !enemy.alive || !owner.alive || enemy.hp <= 0) return;
    const wing = owner.ward && owner.wingBy !== undefined ? this.tanks[owner.wingBy] : undefined;
    if (wing && wing.team === owner.team && wing !== owner && this.readyAssist(wing)) {
      this.teamHit(wing, enemy, this.teamAttack(wing, enemy, TEAM_PLAY.wing.assist), REACT.wing);
    }
    if (ninja && NINJAS.includes(owner.defId)) {
      for (const a of this.tanks) {
        if (!enemy.alive) return;
        if (a !== owner && a.team === owner.team && NINJAS.includes(a.defId) && this.readyAssist(a)) {
          this.emit({ type: 'slash', tick: this.tick, unitId: a.id, weaponId: a.defId === 'shino' ? 'iai' : 'stab', x: enemy.x, y: enemy.y, facing: a.facing, hits: 1, backstabs: 0 });
          this.teamHit(a, enemy, this.teamAttack(a, enemy, TEAM_PLAY.ninja.assist), REACT.ninja);
        }
      }
    }
    const mark = enemy.soulMark;
    if (!enemy.alive || !mark || mark.sourceId === owner.id) return;
    const lord = this.tanks[mark.sourceId];
    if (!lord?.alive || lord.team !== owner.team) return;
    const q = this.turrets.find((q) => q.kind === 'shadow' && q.ownerId === lord.id && q.hp > 0);
    if (q && this.readyAssist(lord)) {
      this.emitReact(enemy, lord, REACT.shadow);
      this.turretShoot(q, TEAM_PLAY.shadow.assist, enemy);
    }
  }

  private recordFlowerSeed(e: Extract<BattleEvent, { type: 'status' }>): void {
    const t = this.tanks[e.unitId];
    if (!t?.alive) return;
    if (e.kind === 'cleanse') t.flowerSeeds = undefined;
    if (!['sleep', 'poison', 'burn', 'freeze', 'snare', 'mark', 'vuln', 'root'].includes(e.kind)) return;
    const a = this.tanks[e.sourceId];
    if (!a || a.team === t.team || !this.tanks.some((f) => f.alive && f.team === a.team && f.defId === 'flower_fairy')) return;
    const seeds = t.flowerSeeds ??= {};
    seeds[a.team] = Math.min(TEAM_PLAY.flower.maxSeeds, (seeds[a.team] ?? 0) + 1);
  }

  private flowerWake(t: TankState): void {
    const f = t.sleptBy === undefined ? undefined : this.tanks[t.sleptBy];
    if (!f?.alive || f.defId !== 'flower_fairy' || !t.flowerSeeds?.[f.team]) return;
    t.flowerSeeds[f.team]--;
    this.teamHit(f, t, this.teamAttack(f, t, TEAM_PLAY.flower.wake), REACT.bloom);
  }

  /** 癒しの花に加わる回復量の割合。実際の回復と手番中の表示で共有。 */
  flowerHealBonus(owner: TankState): number {
    if (owner.defId !== 'flower_fairy') return 0;
    const seeds = this.tanks.reduce((n, foe) => n + (foe.alive ? foe.flowerSeeds?.[owner.team] ?? 0 : 0), 0);
    return Math.min(seeds, TEAM_PLAY.flower.maxSeeds) * TEAM_PLAY.flower.healPerStatus;
  }

  /** 開花1回につき全対象で合計3個分まで。回復阻害や装備の補正はほかの回復と共通。 */
  bloomRecovery(owner: TankState, seeds: number): number {
    const f = TEAM_PLAY.flower;
    if (!owner.alive || owner.defId !== 'flower_fairy' || (owner.healBlock ?? 0) > 0) return 0;
    return owner.maxHp * Math.min(seeds, f.maxSeeds) * f.healPerSeed;
  }

  /** 付与した人・残りターン数・種の個数にかかわらず、現在有効な弱体を1つずつ数える。 */
  bloomDebuffs(t: TankState): number {
    return [
      (t.poison?.turns ?? 0) > 0, t.asleep, t.slow && (this.realtime ? t.slow.sec > 0 : t.slow.turns > 0),
      t.frozen, t.rooted || t.rootedTurn, t.mark, (t.vuln ?? 0) > 0, (t.stun ?? 0) > 0,
      (t.magnet ?? 0) > 0, (t.soulMark?.turnsLeft ?? 0) > 0, (t.healBlock ?? 0) > 0, (t.wingCut ?? 0) > 0,
      this.tanks.some(a => a.alive && a.team !== t.team && a.preyId === t.id),
    ].filter(Boolean).length;
  }

  bloomDamage(a: TankState, t: TankState): number {
    const f = this.weaponFor(a, 'bloom').warhead.bloom!;
    return this.teamAttack(a, t, bloomPower(f, this.bloomDebuffs(t)) * this.skillPower(a, 'bloom'));
  }

  bloomTargets(owner: TankState): TankState[] {
    return this.tanks.filter(t => t.alive && t.team !== owner.team && !t.dormant && (t.hidden ?? 0) <= 0);
  }

  private placeZone(owner: TankState, weaponId: WeaponId, zone: NonNullable<WarheadDef['zone']>, x: number, y: number) {
    const k = this.skillPower(owner, weaponId) * (zone.kind === 'heal' ? this.defOf(owner).supportMult ?? 1 : 1);
    const z = { id: this.zoneSeq++, ownerId: owner.id, team: owner.team, kind: zone.kind, x, y,
      radius: zone.kind === 'ice' ? Math.round(zone.radius * k) : zone.radius,
      amount: Math.round(zone.amount * k), turnsLeft: this.gearTurns(owner, owner, zone.turns, false) };
    this.zones.push(z);
    this.emit({ type: 'zone', tick: this.tick, id: z.id, ownerId: owner.id, kind: z.kind, x, y, radius: z.radius, turns: z.turnsLeft, state: 'placed' });
  }

  private hail?: { owner: TankState; weapon: WeaponDef; ticks: number };
  get hailSeconds(): number | null { return this.hail ? this.hail.ticks * FIXED_DT : null; }

  /** 表示・AI・実際の降ひょうで同じ足元の円を使う。 */
  hailTargets(owner: TankState, w = this.weaponFor(owner, 'blizzard')) {
    const radius = w.warhead.zone!.radius;
    return this.tanks.filter(o => o.alive && !o.dormant && !o.hidden && o.team !== owner.team &&
      Math.hypot(o.x - owner.x, o.y - owner.y) <= radius);
  }

  /** 氷片の数は演出だけ。3回の落下ごとに各敵へ1回、最後に進化効果と吹雪を一度だけ適用。 */
  private dropHail(owner: TankState, w: WeaponDef, last: boolean) {
    const h = w.warhead;
    const per = Math.floor(h.damage / HAIL.waves);
    const warhead = { ...h, damage: last ? h.damage - (HAIL.waves - 1) * per : per, zone: undefined,
      root: last ? h.root : undefined, vuln: last ? h.vuln : undefined };
    const areaRecipients: number[] = [];
    for (const t of this.hailTargets(owner, w)) {
      const x = t.x, y = t.y - this.defOf(t).hitbox.h / 2;
      const p: Projectile = { id: this.projSeq++, ownerId: owner.id, weaponId: w.id, weapon: w, warhead, generation: 0, areaRecipients,
        x, y, vx: 0, vy: 1, prevVy: 1, t: 0, alive: false };
      this.resolveImpact(p, { kind: 'tank', tankId: t.id, x, y });
    }
    if (last) this.placeZone(owner, w.id, h.zone!, owner.x, owner.y - 8);
  }

  private openingFlower?: { id: number; left: number };
  /** 演出は戦闘の進み具合を読むだけ。手番のゲージを動かさず、開き切った次の刻みにダメージ。 */
  get bloomProgress(): number | null {
    return this.openingFlower ? 1 - this.openingFlower.left / BLOOM_TICKS : null;
  }

  private applyBloom(owner: TankState): void {
    let used = 0;
    // 撃破や増援で後の敵の条件が変わらないよう、全員分を先に決める。
    const hits = this.bloomTargets(owner).map(t => ({ t, damage: this.bloomDamage(owner, t) }));
    const wave: number[] = [];
    for (const { t, damage } of hits.sort((a,b) => b.damage - a.damage)) {
      used += t.flowerSeeds?.[owner.team] ?? 0;
      if (t.flowerSeeds) delete t.flowerSeeds[owner.team];
      this.teamHit(owner, t, damage, REACT.bloom, wave);
    }
    const recover = this.bloomRecovery(owner, used);
    if (recover > 0 && owner.hp < owner.maxHp) this.healUnit(owner, owner, recover);
  }

  /** 祓い返しで祓える状態を持つ仲間（撃った人から radius 内。DECISIONS 364） */
  purgeable(owner: TankState, radius: number): TankState[] {
    return this.tanks.filter((a) => a.alive && a.team === owner.team && Math.hypot(a.x - owner.x, a.y - owner.y) <= radius && !!(a.poison || a.slow || a.frozen || a.rooted || a.asleep));
  }

  /** 祓い返し：仲間の状態異常を祓い、着弾点にいちばん近い敵へ移す（DECISIONS 364） */
  private applyPurgeReturn(owner: TankState, x: number, y: number, radius: number, heal: number): void {
    const allies = this.purgeable(owner, radius);
    if (!allies.length) return;
    let poison: TankState['poison'];
    let slow: TankState['slow'];
    let frozen = false;
    let rooted = false;
    let asleep = false;
    for (const a of allies) {
      // 祓った毒の残り（その仲間の HP まで）は、受けずに済んだダメージ
      const saved = a.poison ? Math.min(a.hp - 1, a.poison.damage * a.poison.turns) : 0;
      if (a.poison && (!poison || a.poison.damage * a.poison.turns > poison.damage * poison.turns)) poison = { ...a.poison };
      if (a.slow && (!slow || a.slow.rate > slow.rate)) slow = { ...a.slow };
      frozen ||= !!a.frozen;
      rooted ||= !!a.rooted;
      asleep ||= !!a.asleep;
      a.poison = undefined;
      a.slow = undefined;
      a.frozen = undefined;
      a.rooted = false;
      a.asleep = false;
      this.emit({ type: 'status', tick: this.tick, unitId: a.id, sourceId: owner.id, kind: 'purge', value: Math.max(0, saved), x: a.x, y: a.y });
      if (heal > 0) this.healUnit(a, owner, heal * this.skillPower(owner, 'purge_return'));
    }
    // 着弾点にいちばん近い敵（隠れている敵は除く）
    let foe: TankState | null = null;
    let best = Infinity;
    for (const t of this.tanks) {
      if (!t.alive || t.team === owner.team || (t.hidden ?? 0) > 0) continue;
      const d = Math.hypot(t.x - x, t.y - 8 - y);
      if (d < best) {
        best = d;
        foe = t;
      }
    }
    if (!foe) return;
    const boss = !!this.defOf(foe).boss;
    const st = (kind: 'poison' | 'snare' | 'freeze' | 'root' | 'sleep' | 'purgeHit', value: number) =>
      this.emit({ type: 'status', tick: this.tick, unitId: foe!.id, sourceId: owner.id, kind, value, x: foe!.x, y: foe!.y });
    st('purgeHit', allies.length);
    if (poison) {
      foe.poison = { ...poison, sourceId: owner.id };
      st('poison', poison.turns);
    }
    if (slow) {
      foe.slow = { ...slow };
      st('snare', Math.round(slow.rate * 100));
      if (frozen) {
        foe.frozen = true;
        st('freeze', 1);
      }
    }
    if (rooted) {
      foe.rooted = true;
      st('root', 1);
    }
    if (asleep && !boss) {
      foe.asleep = true;
      foe.sleptBy = owner.id;
      st('sleep', 1);
    }
  }

  /** 修理・鼓舞・防壁の効果（味方＝発射者と同じチーム） */
  private applySupport(owner: TankState, wh: WarheadDef, x: number, y: number, weaponId?: WeaponId): void {
    // スキルレベルと装備（回復・強化の量）
    const k = this.skillPower(owner, weaponId) * (this.defOf(owner).supportMult ?? 1);
    const near = (t: TankState, r: number) => Math.hypot(t.x - x, t.y - 8 - y) <= r;
    if (wh.purgeReturn) this.applyPurgeReturn(owner, x, y, wh.purgeReturn.radius * this.skillPower(owner, weaponId), wh.purgeReturn.heal ?? 0);
    if (wh.heal) {
      for (const t of this.tanks) {
        if (!t.alive || t.team !== owner.team || !near(t, wh.heal.radius)) continue;
        const od = this.defOf(owner);
        // 黄昏の祈り：HPが半分以下の仲間への回復は多い
        const low = od.lowHpHealMult && t.hp <= t.maxHp / 2 ? od.lowHpHealMult : 1;
        // 桜吹雪の祝福：毒・移動封じ・眠りを祓う（HPが満タンでも）
        if (wh.cleanse && (t.poison || t.rooted || t.rootedTurn || t.asleep || t.slow)) {
          t.poison = undefined;
          t.slow = undefined;
          t.frozen = undefined;
          t.rooted = false;
          t.rootedTurn = false;
          t.asleep = false;
          this.emit({ type: 'status', tick: this.tick, unitId: t.id, sourceId: owner.id, kind: 'cleanse', value: 1, x: t.x, y: t.y });
        }
        // 頭の守り（ノエル。回復で付く。HPが満タンでも。DECISIONS 431）
        if (od.headWard) {
          t.headWard = od.headWard;
          for (const e of this.tanks) if (e.preyId === t.id) e.preyId = undefined;
          if (t.mark && t.mark.team !== t.team) t.mark = undefined;
        }
        if ((t.healBlock ?? 0) > 0) continue;
        const hcut = this.tanks.some((u) => u.alive && u.team !== t.team && this.defOf(u).healCutAura) ? 0.5 : 1;
        // 仲間の最大HPで回復が増える（ノエル。DECISIONS 439）
        const hs = this.statSkillFor(owner, weaponId, 'targetMaxHp');
        const healBase = wh.heal.amount * (1 + this.flowerHealBonus(owner)) + (hs ? this.statSkillFlat(owner, hs, t) : 0);
        if ((t.healBlock ?? 0) <= 0 && t.hp < t.maxHp) this.healInvert(t, Math.min(t.maxHp - t.hp, healBase * k * low));
        const amount = Math.min(t.maxHp - t.hp, Math.round(healBase * k * low * hcut));
        if (amount <= 0) continue;
        t.hp += amount;
        this.emit({ type: 'heal', tick: this.tick, unitId: t.id, sourceId: owner.id, amount, hpAfter: t.hp, x: t.x, y: t.y });
        // 花の加護：回復した仲間に花の再生
        if (od.healRegen && t.id !== owner.id) {
          t.regenBuff = { ...od.healRegen, turns: this.gearTurns(owner, t, od.healRegen.turns, false) };
          this.emit({ type: 'status', tick: this.tick, unitId: t.id, sourceId: owner.id, kind: 'regen', value: od.healRegen.turns, x: t.x, y: t.y });
        }
        // 回復した仲間の手番を早める（聖職者の装備シナジー）
        const hh = this.defOf(owner).healHaste ?? 0;
        if (hh > 0 && t.id !== owner.id) this.hasteAlly(t, owner, hh);
      }
    }
    if (wh.buff) {
      for (const t of this.tanks) {
        if (!t.alive || t.team !== owner.team || !near(t, wh.buff.radius)) continue;
        // 黄昏の祈り（エルド。DECISIONS 462）：HPが半分以下の仲間には攻撃アップが ×lowHpBuff
        const lhb = this.defOf(owner).lowHpBuff;
        const lowK = lhb && t.hp <= t.maxHp * 0.5 ? lhb : 1;
        this.giveBuff(t, owner, 1 + (wh.buff.attack - 1) * k * lowK, wh.buff.actions + (this.defOf(owner).buffActionsAdd ?? 0));
        // 陽光の旗印（レオナ。DECISIONS 497）：鼓舞した仲間に、その仲間の最大HPの割合で盾
        if (wh.buff.shield && !t.mob) {
          t.shield = Math.max(t.shield ?? 0, Math.round(t.maxHp * wh.buff.shield * k));
          t.shieldTurns = Math.max(t.shieldTurns ?? 0, this.gearTurns(owner, t, 2, false));
          this.emit({ type: 'status', tick: this.tick, unitId: t.id, sourceId: owner.id, kind: 'shield', value: t.shield, x: t.x, y: t.y });
        }
        // 鼓舞した仲間に、自分の最大HPで盾（ゴンザ。DECISIONS 439）
        const bs = this.statSkillFor(owner, weaponId, 'allyShield');
        if (bs && !t.mob) {
          t.shield = Math.max(t.shield ?? 0, Math.round(this.statSkillFlat(owner, bs) * this.skillPower(owner, weaponId)));
          t.shieldTurns = this.gearTurns(owner, t, 2, false);
          this.emit({ type: 'status', tick: this.tick, unitId: t.id, sourceId: owner.id, kind: 'shield', value: t.shield, x: t.x, y: t.y });
        }
        // 次の手番を早める（自分以外の、手番を待っている味方）
        if (wh.buff.haste && t.id !== owner.id) this.hasteAlly(t, owner, wh.buff.haste * k);
        // 師の教え（オルガ。DECISIONS 479）：仲間のわざの待ちを縮める
        if (wh.buff.blast) t.taughtBlast = wh.buff.blast;
        if (wh.buff.cdCut && t.id !== owner.id) {
          const cut = wh.buff.cdCut;
          for (const cds of [t.turnCd, t.cooldowns]) {
            if (cds) for (const id of Object.keys(cds) as WeaponId[]) cds[id] = Math.max(0, (cds[id] ?? 0) - cut);
          }
        }
      }
    }
    // 弾の改造（テオ。DECISIONS 396）：近くの仲間（本人以外）の次の一発に効果を乗せる
    if (wh.ammoMod) {
      for (const t of this.tanks) {
        if (!t.alive || t.team !== owner.team || t.id === owner.id || t.mob || !near(t, wh.ammoMod.radius * this.skillPower(owner, weaponId))) continue;
        t.ammoMod = { parts: wh.ammoMod.parts.map((q) => ({ ...q })), sourceId: owner.id };
        this.emit({ type: 'status', tick: this.tick, unitId: t.id, sourceId: owner.id, kind: 'ammoMod', value: wh.ammoMod.parts.length, x: t.x, y: t.y });
      }
    }
    if (wh.shield) {
      for (const t of this.tanks) {
        if (!t.alive || t.team !== owner.team || !near(t, wh.shield.radius)) continue;
        t.shield = Math.max(t.shield ?? 0, Math.round(wh.shield.amount * k));
        t.shieldTurns = this.gearTurns(owner, t, 2, false);
        this.emit({ type: 'status', tick: this.tick, unitId: t.id, sourceId: owner.id, kind: 'shield', value: t.shield, x: t.x, y: t.y });
      }
    }
    if (wh.wall) {
      const avoid = this.tanks.filter((t) => t.alive).map((t) => {
        const d = this.defOf(t);
        return { x: Math.floor(t.x - d.hitbox.w / 2) - 2, y: Math.floor(t.y - d.hitbox.h) - 2, w: d.hitbox.w + 4, h: d.hitbox.h + 3 };
      });
      const cells = this.terrain.addWall(x, Math.round(y), wh.wall.w, wh.wall.h, avoid);
      this.emit({ type: 'wall', tick: this.tick, x, y, w: wh.wall.w, h: wh.wall.h, cells });
    }
  }

  /** 誓いの盾の厚さ（DECISIONS 438）：防御力（装備込み）× 倍率 × わざの強さ */
  teamShieldAmount(t: TankState, w: WeaponDef = this.weaponFor(t, 'oath_shield')): number {
    return (this.defOf(t).defense ?? 0) * (w.teamShield?.mult ?? 1) * this.skillPower(t, w.id);
  }

  /** 狙わずに押すわざ（DECISIONS 195）。使えない時（砲台が無い・直前に動いた仲間がいない）は false */
  private castSkill(t: TankState, w: WeaponDef): boolean {
    if (w.cast === 'hail') {
      if (this.hail) return false;
      this.hail = { owner: t, weapon: w, ticks: 0 };
      return true;
    }
    if (w.cast === 'bloom') {
      if (this.openingFlower || !this.bloomTargets(t).length) return false;
      this.openingFlower = { id: t.id, left: BLOOM_TICKS };
      return true;
    }
    if (w.cast === 'lifeFlame' && w.lifeFlame) {
      // 燃え上がる命（イグニス。DECISIONS 480）：命を燃やして、次の2回の攻撃を強くする
      const lf = w.lifeFlame;
      const amount = Math.min(Math.round(t.maxHp * lf.self), t.hp - 1);
      if (amount > 0) {
        t.hp -= amount;
        t.stats.damageTaken += amount;
        this.emit({ type: 'damage', tick: this.tick, unitId: t.id, sourceId: t.id, amount, hitType: 'zone', x: t.x, y: t.y - 10, hpAfter: t.hp });
      }
      const atk = lvBonus(lf.attack, this.skillLevel(t, w.id), this.starSkillMult(t));
      t.buff = { attack: Math.max(t.buff?.attack ?? 1, atk), actions: Math.max(2, t.buff?.actions ?? 0) };
      if (lf.drain) t.flameDrain = lf.drain;
      t.flameAura = true;
      this.emit({ type: 'status', tick: this.tick, unitId: t.id, sourceId: t.id, kind: 'lifeFlame', value: Math.round(atk * 100), x: t.x, y: t.y });
      this.emit({ type: 'buff', tick: this.tick, unitId: t.id, sourceId: t.id, attack: t.buff.attack, actions: t.buff.actions });
      return true;
    }
    if (w.cast === 'banner' && w.bannerCall) {
      // 軍旗の号令（レオナ。DECISIONS 480）：この手番の終わりの「もう1回」を広げる
      t.bannerCall = { count: w.bannerCall.count, attack: lvBonus(w.bannerCall.attack, this.skillLevel(t, w.id), this.starSkillMult(t)) };
      this.emit({ type: 'status', tick: this.tick, unitId: t.id, sourceId: t.id, kind: 'banner', value: w.bannerCall.count, x: t.x, y: t.y });
      return true;
    }
    if (w.cast === 'volley') {
      const mine = this.turrets.filter((q) => q.ownerId === t.id);
      if (!mine.length) return false;
      for (const q of mine) this.turretShoot(q);
      return true;
    }
    // 逆鱗解放（ガルド。DECISIONS 378）：溜めた逆鱗 ×1.5 を周りへの衝撃波に
    if (w.cast === 'wrathBurst') {
      const stored = Math.round(t.wrath ?? 0);
      if (stored <= 0) return false;
      t.wrath = 0;
      // 減ったHPで威力が上がる（ガルド。DECISIONS 439）
      const ws = this.statSkillFor(t, w.id, 'missingHp');
      const raw = stored * WRATH_BURST_MULT + (ws ? this.statSkillFlat(t, ws) : 0);
      // スキルLvで倍率が伸びる（resolveImpact が skillPower を掛ける）
      const dmg = raw / this.firepowerOf(t);
      this.emit({ type: 'status', tick: this.tick, unitId: t.id, sourceId: t.id, kind: 'wrathBurst', value: Math.round(raw * this.skillPower(t, w.id)), x: t.x, y: t.y });
      const p: Projectile = { id: -(500000 + t.id), ownerId: t.id, weaponId: w.id, generation: 1, x: t.x, y: t.y - 10, vx: 0, vy: 0, t: 1, prevVy: 0, warhead: { ...w.warhead, damage: Math.round(dmg) }, alive: false };
      this.resolveImpact(p, { kind: 'terrain', x: t.x, y: t.y - 10, prevX: t.x, prevY: t.y - 11 });
      return true;
    }
    // 魂の鎖（ヴァルゼス。DECISIONS 378）：周りの敵すべてに魂の刻印
    if (w.cast === 'soulChain') {
      const r = this.defOf(t).soulReap;
      const foes = this.soulChainTargets(t, w);
      if (!r || !foes.length) return false;
      for (const o of foes) {
        o.soulMark = { sourceId: t.id, turnsLeft: r.turns };
        this.emit({ type: 'status', tick: this.tick, unitId: o.id, sourceId: t.id, kind: 'soulMark', value: r.turns, x: o.x, y: o.y });
      }
      // 鎖の傷：刻印を付けてから小さく傷つける（倒せば影の兵が立つ）
      if (w.warhead.damage > 0) {
        foes.forEach((o, i) => {
          if (!o.alive) return;
          const kp: Projectile = { id: -(510000 + t.id * 10 + i), ownerId: t.id, weaponId: w.id, generation: 1, x: o.x, y: o.y - 10, vx: 0, vy: 0, t: 1, prevVy: 0, warhead: { ...w.warhead, blastRadius: 12, craterRadius: 0 }, alive: false };
          this.resolveImpact(kp, { kind: 'terrain', x: o.x, y: o.y - 10, prevX: o.x, prevY: o.y - 11 });
        });
      }
      return true;
    }
    // 天翼の救援（セラフィナ。DECISIONS 378）：いちばん危ない仲間のそばへ降り、周りの敵を押し返す
    if (w.cast === 'rescue') {
      const a = this.rescueTarget(t);
      if (!a) return false;
      this.healUnit(a, t, a.maxHp * TEAM_PLAY.wing.rescue);
      const from = { x: t.x, y: t.y };
      const near = this.tanks.filter((o) => o.alive && o.team !== t.team);
      const foeSide = near.length ? Math.sign(near.reduce((s2, o) => s2 + (o.x - a.x), 0)) || 1 : 1;
      t.x = Math.max(6, Math.min(this.terrain.width - 6, a.x + foeSide * RESCUE_OFFSET));
      t.y = Math.min(t.y, a.y) - 40;
      t.vx = 0;
      t.vy = 0;
      t.charging = null;
      dropToGround(t, this.terrain);
      t.facing = foeSide < 0 ? -1 : 1;
      this.emit({ type: 'status', tick: this.tick, unitId: t.id, sourceId: t.id, kind: 'rescue', value: a.id, x: from.x, y: from.y });
      const p: Projectile = { id: -(510000 + t.id), ownerId: t.id, weaponId: w.id, generation: 1, x: t.x, y: t.y - 8, vx: 0, vy: 0, t: 1, prevVy: 0, warhead: w.warhead, alive: false };
      this.resolveImpact(p, { kind: 'terrain', x: t.x, y: t.y - 8, prevX: t.x, prevY: t.y - 9 });
      return true;
    }
    // 深淵の号令（ヴァルゼス）：自分の影の兵が一斉に撃ち、撃ち終えた影は爆ぜる（DECISIONS 377）
    if (w.cast === 'abyss') {
      const mine = this.turrets.filter((q) => q.ownerId === t.id && q.kind === 'shadow');
      // 深淵の軍勢（DECISIONS 480）：影がいなければ、深淵から影の騎士を呼ぶ（そばに2体。この手番の終了時から撃つ）
      if (!mine.length) {
        const r = this.defOf(t).soulReap;
        if (!r) return false;
        const sd = TANKS[ABYSS_ARMY.src];
        const n = Math.min(ABYSS_ARMY.count, r.max);
        for (let i = 0; i < n; i++) {
          const dx = (i % 2 ? 1 : -1) * ABYSS_ARMY.spread * (1 + Math.floor(i / 2));
          const x = Math.max(10, Math.min(this.terrain.width - 10, t.x + dx));
          this.placeShadow(t, x, t.y, ABYSS_ARMY.src, Math.round(t.maxHp * ABYSS_ARMY.hpRate), this.shadowDamage(sd, t));
        }
        // 最初の号令から味方の攻撃で追撃を狙えるように。別陣営の印は奪わない。
        const target = this.turretTarget({ team: t.team, x: t.x, y: t.y, range: SHADOW.range });
        if (target && !target.soulMark && !this.defOf(target).boss) {
          target.soulMark = { sourceId: t.id, turnsLeft: r.turns };
          this.emit({ type: 'status', tick: this.tick, unitId: target.id, sourceId: t.id, kind: 'soulMark', value: r.turns, x: target.x, y: target.y });
        }
        return true;
      }
      // 最大HPで影の爆発が強い（ヴァルゼス。DECISIONS 439）
      const as = this.statSkillFor(t, w.id, 'maxHp');
      const boomWh = as ? { ...w.warhead, damage: Math.round(w.warhead.damage + this.statSkillFlat(t, as) / this.firepowerOf(t)) } : w.warhead;
      // 深淵の軍勢（DECISIONS 480）：影が撃つ前に、爆発に巻き込まれる敵へ魂の刻印を付ける。爆発で倒れた敵も影の兵になる（ボス・落下は今までどおりならない）
      if (this.defOf(t).soulReap) {
        for (const o of this.tanks) {
          if (!o.alive || o.team === t.team || o.soulMark) continue;
          const near = mine.some((q) => Math.hypot(o.x - q.x, o.y - this.defOf(o).hitbox.h / 2 - (q.y - 12)) <= boomWh.blastRadius + this.defOf(o).hitbox.w / 2);
          if (near) o.soulMark = { sourceId: t.id, turnsLeft: 1 };
        }
      }
      for (const q of mine) this.turretShoot(q);
      this.removeTurrets((q) => mine.includes(q));
      for (const q of mine) {
        const p: Projectile = { id: -(400000 + q.id), ownerId: t.id, weaponId: w.id, generation: 1, x: q.x, y: q.y - 12, vx: 0, vy: 0, t: 1, prevVy: 0, warhead: boomWh, alive: false };
        this.resolveImpact(p, { kind: 'terrain', x: q.x, y: q.y - 12, prevX: q.x, prevY: q.y - 13 });
      }
      return true;
    }
    // 大一斉射撃（マリオネッタ）：味方全員の使い魔が撃つ（DECISIONS 264）
    if (w.cast === 'grandVolley') {
      const ours = this.turrets.filter((q) => q.team === t.team);
      if (!ours.length) return false;
      for (const q of ours) this.turretShoot(q, w.volleyMult ?? 1);
      return true;
    }
    // 糸の守り（アネモネ）：自分に盾（自分の手番2回で消える。DECISIONS 286）
    if (w.cast === 'selfShield') {
      const k = this.skillPower(t, w.id);
      t.shield = Math.max(t.shield ?? 0, Math.round((w.selfShield ?? 0) * k));
      t.shieldTurns = this.gearTurns(t, t, 2, false);
      this.emit({ type: 'status', tick: this.tick, unitId: t.id, sourceId: t.id, kind: 'shield', value: t.shield, x: t.x, y: t.y });
      this.fireCommandVolley(t, w);
      return true;
    }
    // 誓いの盾（アルト。DECISIONS 438）：味方全員に、自分の防御力（装備込み）× わざの強さ の盾（その味方の手番2回で消える）
    if (w.cast === 'teamShield' && w.teamShield) {
      const amount = Math.round(this.teamShieldAmount(t, w));
      if (amount <= 0) return false;
      for (const a of this.tanks) {
        if (!a.alive || a.team !== t.team || a.mob || a.dormant) continue;
        a.shield = Math.max(a.shield ?? 0, amount);
        a.shieldTurns = this.gearTurns(t, a, 2, false);
        this.emit({ type: 'status', tick: this.tick, unitId: a.id, sourceId: t.id, kind: 'shield', value: a.shield, x: a.x, y: a.y });
      }
      return true;
    }
    // 千の糸の号令（マリオネッタ）：味方全員の使い魔の攻撃を上げる（自分の手番 turns 回のあいだ。DECISIONS 286）
    if (w.cast === 'familiarBoost' && w.familiarBoost) {
      const ours = this.turrets.filter((q) => q.team === t.team);
      if (!ours.length) return false;
      this.turretBoosts = this.turretBoosts.filter((b) => b.ownerId !== t.id);
      this.turretBoosts.push({ ownerId: t.id, team: t.team, mult: lvBonus(w.familiarBoost.mult, this.skillLevel(t, w.id), this.starSkillMult(t)), turnsLeft: w.familiarBoost.turns });
      this.fireCommandVolley(t, w);
      for (const q of ours) this.emit({ type: 'turret', tick: this.tick, id: q.id, ownerId: q.ownerId, x: q.x, y: q.y, state: 'tuned', hp: q.hp, maxHp: q.maxHp, kind: q.kind });
      return true;
    }
    // からくり整備（ネジ）：味方全員の使い魔を全回復・1ターン延ばす
    if (w.cast === 'tune') {
      const ours = this.turrets.filter((q) => q.team === t.team);
      if (!ours.length) return false;
      for (const q of ours) {
        q.hp = q.maxHp;
        q.turnsLeft += 1;
        this.emit({ type: 'turret', tick: this.tick, id: q.id, ownerId: q.ownerId, x: q.x, y: q.y, state: 'tuned', hp: q.hp, maxHp: q.maxHp, kind: q.kind });
      }
      const guarded = this.rescueTarget(t) ?? t;
      this.giveShield(guarded, t, Math.round(guarded.maxHp * TEAM_PLAY.tuneShield));
      // 整備した使い魔は、自分の手番1回のあいだ攻撃が上がる（スキルLvで伸びる。DECISIONS 355）
      this.turretBoosts.push({ ownerId: t.id, team: t.team, mult: lvBonus(TUNE_BOOST, this.skillLevel(t, w.id), this.starSkillMult(t)), turnsLeft: 1 });
      this.fireCommandVolley(t, w);
      return true;
    }
    const ally = this.encoreTarget(t);
    if (!ally) return false;
    if (this.realtime) ally.cooldowns = {};
    // 今の手番の時刻より前にする＝次は必ずこの仲間
    else ally.nextTime = Math.min(ally.nextTime, t.nextTime - 1);
    this.emit({ type: 'status', tick: this.tick, unitId: ally.id, sourceId: t.id, kind: 'encore', value: 1, x: ally.x, y: ally.y });
    if (w.encoreBuff) {
      ally.buff = { attack: Math.max(ally.buff?.attack ?? 1, lvBonus(w.encoreBuff, this.skillLevel(t, w.id), this.starSkillMult(t))), actions: Math.max(1, ally.buff?.actions ?? 0) };
      this.emit({ type: 'buff', tick: this.tick, unitId: ally.id, sourceId: t.id, attack: ally.buff.attack, actions: ally.buff.actions });
    }
    return true;
  }

  /** アンコールの相手：直前に動いた仲間（自分以外・生きている）。リアルタイムは待ち時間がいちばん残っている仲間 */
  encoreTarget(t: TankState): TankState | null {
    const allies = this.tanks.filter((o) => o.alive && o.team === t.team && o.id !== t.id);
    if (this.realtime) {
      const left = (o: TankState) => Object.values(o.cooldowns ?? {}).reduce((a, b) => a + (b ?? 0), 0);
      const best = allies.sort((a, b) => left(b) - left(a))[0];
      return best && left(best) > 0 ? best : null;
    }
    const best = allies.filter((o) => o.lastActSeq > 0).sort((a, b) => b.lastActSeq - a.lastActSeq)[0];
    return best ?? null;
  }

  /** 置ける使い魔の数（覚醒していれば2体） */
  turretMax(owner: TankState): number {
    return (this.awakenCount[owner.id] ?? 0) > 0 ? TURRET.maxAwakened : TURRET.max;
  }

  /** 置いたときの使い魔の HP・攻撃（スキルLvで伸びる）。攻撃は当たるときに skillPower（+10%/Lv）も掛かるので、その分を割っておく */
  turretStats(owner: TankState, d: { hp: number; damage: number }, weaponId: WeaponId = 'puppet_turret'): { hp: number; damage: number } {
    const lv = this.skillLevel(owner, weaponId) - 1;
    // 自分の最大HPで使い魔が硬い（アネモネ。DECISIONS 439）
    const ss = this.statSkillFor(owner, weaponId, 'summonHp');
    const hp = Math.round((d.hp + (ss ? this.statSkillFlat(owner, ss) : 0)) * (1 + TURRET.lvHp * lv));
    const damage = Math.round((d.damage * (1 + TURRET.lvDamage * lv)) / (1 + SKILL_STEP * lv));
    return { hp, damage };
  }

  /** 使い魔を置く（置ける数を超えたら古いものが消える） */
  private placeTurret(owner: TankState, x: number, y: number, d: { hp: number; turns: number; damage: number; range: number; kind?: TurretKind }, weaponId: WeaponId = 'puppet_turret'): void {
    const cx = Math.max(6, Math.min(this.terrain.width - 6, x));
    const g = this.terrain.firstSolidBelow(Math.floor(cx), Math.max(0, Math.floor(y) - 30));
    const gy = g >= 0 ? g : y;
    const mine = this.turrets.filter((q) => q.ownerId === owner.id);
    const max = this.turretMax(owner);
    if (mine.length >= max) {
      const old = mine.slice(0, mine.length - max + 1);
      this.removeTurrets((q) => old.includes(q));
    }
    const st = this.turretStats(owner, d, weaponId);
    const tur = { id: this.turretSeq++, ownerId: owner.id, team: owner.team, x: cx, y: gy, hp: st.hp, maxHp: st.hp, turnsLeft: d.turns, damage: st.damage, range: d.range, kind: d.kind ?? 'cannon' };
    this.turrets.push(tur);
    this.emit({ type: 'turret', tick: this.tick, id: tur.id, ownerId: owner.id, x: tur.x, y: tur.y, state: 'placed', hp: tur.hp, maxHp: tur.maxHp, kind: tur.kind });
    // 置いたその場で1発撃つ（置く手番がむだにならないように。DECISIONS 266）
    // リアルタイムは置いた瞬間に1発。ターン制は手番の終わりから撃つ（DECISIONS 288）
    if (this.realtime) this.turretShoot(tur, REALTIME.PULSE_SHARE);
  }

  private removeTurrets(pred: (q: Battle['turrets'][number]) => boolean): void {
    const gone = this.turrets.filter(pred);
    if (!gone.length) return;
    this.turrets = this.turrets.filter((q) => !gone.includes(q));
    // 撃破のみ。自爆・置き換え・時間切れ・主人の戦闘不能では回復させない。
    for (const q of gone) if (q.hp <= 0) {
      for (const a of this.tanks) if (a.alive && a.team === q.team && this.defOf(a).soulReap) this.healUnit(a, a, a.maxHp * TEAM_PLAY.shadow.heal);
    }
    for (const q of gone) this.emit({ type: 'turret', tick: this.tick, id: q.id, ownerId: q.ownerId, x: q.x, y: q.y, state: 'gone' });
  }

  /** 影の兵の攻撃：元の敵の通常攻撃（最初のわざ）の威力。撃つときに刻んだ本人の攻撃力が掛かるので、その分を割っておく */
  shadowDamage(fallen: TankState | TankDef, owner: TankState): number {
    const d = 'weapons' in fallen ? fallen : this.defOf(fallen);
    const w = WEAPONS[d.weapons[0]];
    const base = w ? Math.max(w.warhead.damage, w.leap?.damage ?? 0) : 0;
    const raw = (base > 0 ? base : SHADOW.fallbackDamage) * (d.firepower ?? 1);
    return Math.round(Math.min(SHADOW.maxDamage, Math.max(SHADOW.minDamage, raw)) / this.firepowerOf(owner));
  }

  /** 魂喰らい（ヴァルゼス）：刻印のある敵が HP で倒れた所に影の兵が立つ（ボス・刻んだ本人が倒れている時は立たない。DECISIONS 377） */
  private raiseShadow(fallen: TankState, sourceId: number): void {
    const owner = this.tanks[sourceId];
    const r = owner ? this.defOf(owner).soulReap : undefined;
    if (!owner?.alive || !r || this.defOf(fallen).boss || fallen.team === owner.team) return;
    this.placeShadow(owner, fallen.x, fallen.y, fallen.defId, Math.round(fallen.maxHp * r.hpRate), this.shadowDamage(fallen, owner), fallen.id);
  }

  /** 影の兵が撃つ元の敵の攻撃（DECISIONS 480）：最初の飛ぶ弾のわざ。剣・跳びかかり・押すだけのわざしか無ければ undefined（今までどおり必中の闇の一撃） */
  shadowWeapon(d: TankDef): WeaponId | undefined {
    return d.weapons.find((id) => {
      const w = WEAPONS[id];
      return w && !isSwordMove(w) && !w.leap && !w.instant && !w.cast && w.muzzleSpeed > 0;
    });
  }

  /** 影の兵を1体置く（同時の上限を超えたら古い影から消える。DECISIONS 377・480） */
  private placeShadow(owner: TankState, x: number, y: number, src: TankId, maxHp: number, damage: number, srcUnit = -1): void {
    const r = this.defOf(owner).soulReap!;
    const mine = this.turrets.filter((q) => q.ownerId === owner.id && q.kind === 'shadow');
    if (mine.length >= r.max) {
      const old = mine.slice(0, mine.length - r.max + 1);
      this.removeTurrets((q) => old.includes(q));
    }
    const g = this.terrain.firstSolidBelow(Math.floor(x), Math.max(0, Math.floor(y) - 30));
    const hp = Math.max(1, maxHp);
    const q = { id: this.turretSeq++, ownerId: owner.id, team: owner.team, x, y: g >= 0 ? g : y, hp, maxHp: hp, turnsLeft: r.life ?? Infinity, damage, range: SHADOW.range, kind: 'shadow' as TurretKind, src, srcWeapon: this.shadowWeapon(TANKS[src]) };
    this.turrets.push(q);
    this.emit({ type: 'turret', tick: this.tick, id: q.id, ownerId: owner.id, x: q.x, y: q.y, state: 'placed', hp, maxHp: hp, kind: 'shadow', src: q.src, srcUnit });
    this.emit({ type: 'status', tick: this.tick, unitId: srcUnit >= 0 ? srcUnit : owner.id, sourceId: owner.id, kind: 'shadowRise', value: hp, x: q.x, y: q.y });
  }

  /** 魂の鎖が届く敵（周り blastRadius の、ボス以外。隠れている敵も含む） */
  /** 門を通った本人の弾の威力の倍率（スキルLv・真化で伸びる） */
  gateMeteor(t: TankState): number {
    return lvBonus(GATE_METEOR.damage, this.skillLevel(t, 'star_gate'), this.starSkillMult(t)) + (this.weaponFor(t, 'star_gate').gateBoost ?? 0);
  }
  /** 門の位置：着いた所から少し浮かせる（ユニットが出てきても地面に埋まらない高さ） */
  private gatePoint(x: number, y: number): { x: number; y: number } {
    const gx = Math.max(GATE.radius, Math.min(this.terrain.width - GATE.radius, x));
    return { x: gx, y: Math.max(GATE.radius, y - GATE.lift) };
  }
  /** 星門の1つ目を開く。前の組は閉じる（門は1組だけ） */
  private openGate(t: TankState, x: number, y: number): void {
    for (const g of this.gates.filter((q) => q.ownerId === t.id)) this.closeGate(g);
    const pt = this.gatePoint(x, y);
    const g = { id: this.gateSeq++, ownerId: t.id, team: t.team, ax: pt.x, ay: pt.y, turnsLeft: this.gearTurns(t, t, GATE.turns, false) };
    this.gates.push(g);
    t.gatePending = g.id;
    if (!this.realtime && t.id === this.activeId && this.phase === 'flight') this.gateResume = true;
    this.emit({ type: 'gate', tick: this.tick, id: g.id, ownerId: t.id, state: 'opened', ax: g.ax, ay: g.ay, turns: g.turnsLeft });
  }
  /** 星門の2つ目を開いて組にする（近すぎる所には開かない） */
  private linkGate(t: TankState, x: number, y: number): void {
    const g = this.gates.find((q) => q.id === t.gatePending);
    t.gatePending = undefined;
    if (!g) return;
    const pt = this.gatePoint(x, y);
    if (Math.hypot(pt.x - g.ax, pt.y - g.ay) < GATE.radius * 3) {
      this.closeGate(g);
      return;
    }
    g.bx = pt.x;
    g.by = pt.y;
    this.emit({ type: 'gate', tick: this.tick, id: g.id, ownerId: t.id, state: 'linked', ax: g.ax, ay: g.ay, bx: g.bx, by: g.by, turns: g.turnsLeft });
  }
  /** 星門の2発目に使えるわざ：弾を撃つもので、クールダウン中でない（DECISIONS 383） */
  canForceShot(t: TankState, weaponId: WeaponId): boolean {
    const w = this.weaponFor(t, weaponId);
    if (w.melee || w.leap || w.guard || w.instant || w.cast) return false;
    if (w.warhead.gate) return false;
    if (w.carry && !this.carryTarget(t)) return false;
    return !this.fieldLock(t, weaponId) && this.turnCdLeft(t, weaponId) <= 0;
  }

  private closeGate(g: Battle['gates'][number]): void {
    this.gates = this.gates.filter((q) => q !== g);
    const o = this.tanks[g.ownerId];
    if (o?.gatePending === g.id) o.gatePending = undefined;
    this.emit({ type: 'gate', tick: this.tick, id: g.id, ownerId: g.ownerId, state: 'gone', ax: g.ax, ay: g.ay, bx: g.bx, by: g.by, turns: 0 });
  }
  /** 門に入ったユニットを、もう一方の門から同じ向き・速さで出す（敵味方とも。ボスと群れの雑魚は通れない） */
  private unitGates(): void {
    const views = this.gateViews();
    if (!views.length) return;
    for (const t of this.tanks) {
      if (!t.alive || t.dormant || t.mob) continue;
      const d = this.defOf(t);
      if (d.boss) continue;
      const cx = t.x;
      const cy = t.y - d.hitbox.h / 2;
      if (t.gateLock) {
        const [gid, end] = t.gateLock.split(':');
        const g = views.find((q) => String(q.id) === gid);
        if (g && Math.hypot(cx - (end === 'a' ? g.ax : g.bx), cy - (end === 'a' ? g.ay : g.by)) <= g.r + d.hitbox.h / 2) continue;
        t.gateLock = undefined;
      }
      for (const g of views) {
        const end = Math.hypot(cx - g.ax, cy - g.ay) <= g.r ? 'a' : Math.hypot(cx - g.bx, cy - g.by) <= g.r ? 'b' : null;
        if (!end) continue;
        const [ex, ey, ox, oy] = end === 'a' ? [g.ax, g.ay, g.bx, g.by] : [g.bx, g.by, g.ax, g.ay];
        t.x = Math.max(4, Math.min(this.terrain.width - 4, ox + (cx - ex)));
        t.y = oy + (cy - ey) + d.hitbox.h / 2;
        // 出た所が地面の中なら、上へ押し出す
        for (let k = 0; k < 80 && this.terrain.isSolid(Math.floor(t.x), Math.floor(t.y) - 2); k++) t.y -= 1;
        t.grounded = false;
        t.gateLock = `${g.id}:${end === 'a' ? 'b' : 'a'}`;
        this.emit({ type: 'gate', tick: this.tick, id: g.id, ownerId: g.ownerId, state: 'pass', ax: g.ax, ay: g.ay, bx: g.bx, by: g.by, turns: 0, unitId: t.id });
        break;
      }
    }
  }

  soulChainTargets(t: TankState, w: WeaponDef = WEAPONS.soul_chain): TankState[] {
    const r = w.warhead.blastRadius;
    return this.tanks.filter((o) => o.alive && o.team !== t.team && !this.defOf(o).boss && Math.hypot(o.x - t.x, o.y - t.y) <= r);
  }

  /** 黄昏の吸命。回復できる仲間だけを候補にし、予測と実戦で同じ相手と回復量を使う。 */
  drainGift(owner: TankState, damage: number, ratio: number) {
    const ally = this.rescueTarget(owner, true);
    if (!ally || damage <= 0) return;
    const low = ally.hp <= ally.maxHp / 2 ? this.defOf(owner).lowHpHealMult ?? 1 : 1;
    return { ally, amount: Math.min(ally.maxHp - ally.hp, damage * ratio * low) };
  }

  /** HP割合がいちばん低い仲間。天翼の救援はHP満タン・回復封じでも着地点にできる。 */
  rescueTarget(t: TankState, healableOnly = false): TankState | null {
    let best: TankState | null = null;
    for (const o of this.tanks) {
      if (!o.alive || o.team !== t.team || o.id === t.id || o.mob) continue;
      if (healableOnly && (o.hp >= o.maxHp || (o.healBlock ?? 0) > 0)) continue;
      if (!best || o.hp / o.maxHp < best.hp / best.maxHp) best = o;
    }
    return best;
  }

  /** 紅蓮の剣閃（カイエン。DECISIONS 378）：駆け抜けた地面に火の場を並べる */
  private fireTrail(t: TankState, fromX: number, f: { radius: number; amount: number; turns: number; step: number }): void {
    const n = Math.max(1, Math.floor(Math.abs(t.x - fromX) / f.step) + 1);
    const k = this.skillPower(t, 'crimson_slash');
    for (let i = 0; i < n; i++) {
      const x = n === 1 ? t.x : fromX + ((t.x - fromX) * i) / (n - 1);
      const gy = this.terrain.firstSolidBelow(Math.floor(x), Math.max(0, Math.floor(t.y) - 60));
      if (gy < 0) continue;
      const z = { id: this.zoneSeq++, ownerId: t.id, team: t.team, kind: 'fire' as const, x, y: gy, radius: f.radius, amount: Math.round(f.amount * k), turnsLeft: this.gearTurns(t, t, f.turns, false) };
      this.zones.push(z);
      this.emit({ type: 'zone', tick: this.tick, id: z.id, ownerId: t.id, kind: z.kind, x: z.x, y: z.y, radius: z.radius, turns: z.turnsLeft, state: 'placed' });
    }
  }

  /** 砲台の目標：射程の中の、いちばん近い敵（山なりに撃つので地形は越える。隠れている敵は狙わない） */
  turretTarget(q: { team: number; x: number; y: number; range: number }): TankState | null {
    const mx = q.x;
    const my = q.y - 14;
    let best: TankState | null = null;
    let bd = q.range;
    for (const o of this.tanks) {
      if (!o.alive || o.team === q.team || (o.hidden ?? 0) > 0) continue;
      const ty = o.y - this.defOf(o).hitbox.h / 2;
      const d = Math.hypot(o.x - mx, ty - my);
      if (d > bd) continue;
      best = o;
      bd = d;
    }
    return best;
  }

  /** 発動時の一斉射撃。射程内に敵がいる味方だけを数え、手番終了時の通常射撃には上乗せしない。 */
  commandVolley(t: TankState, w: WeaponDef) {
    const team = w.cast === 'familiarBoost';
    const shooters = this.turrets.filter(q => (team ? q.team === t.team : q.ownerId === t.id)
      && q.hp > 0 && q.turnsLeft > 0 && this.tanks[q.ownerId]?.alive && this.turretTarget(q));
    const peak = w.volleyMult ?? 1;
    // 号令は2体で最大倍率。3体以上では2体分の追加威力を全員で分ける。
    const base = TEAM_PLAY.shadow.volley;
    const mult = !team ? peak : shooters.length < 2 ? base : base + (peak - base) * 2 / shooters.length;
    const extra = w.mastery?.effect === 'extraShot' ? mult * .5 : 0;
    return { shooters, mult, extra };
  }

  private fireCommandVolley(t: TankState, w: WeaponDef): void {
    if (!w.volleyMult) return;
    const { shooters, mult, extra } = this.commandVolley(t, w);
    for (const q of shooters) {
      if (!this.turrets.includes(q) || !this.tanks[q.ownerId]?.alive) continue;
      this.turretShoot(q, mult);
      if (extra) this.turretShoot(q, extra);
    }
  }

  /** 千の糸の号令（マリオネッタ）：使い魔の攻撃の倍率（陣営ごと・いちばん高いもの） */
  turretBoosts: { ownerId: number; team: number; mult: number; turnsLeft: number }[] = [];
  turretBoost(team: number): number {
    let m = 1;
    for (const b of this.turretBoosts) if (b.team === team && this.tanks[b.ownerId]?.alive) m = Math.max(m, b.mult);
    return m;
  }

  /**
   * 使い魔・場が、置いた本人の1手番のあいだに働く回数の目安（AI の見積もり用。DECISIONS 284）。
   * ターン制は誰の手番でも働くので生きている人数、リアルタイムは本人の脈だけ（そのぶん1回が強い）
   */
  /** 使い魔が置いた本人の1手番のあいだに撃つ回数の目安：味方の手番の終わりだけ撃つので、生きている味方の数（DECISIONS 440） */
  turretPulseRate(team: number): number {
    return this.realtime ? REALTIME.PULSE_SHARE : Math.max(1, this.tanks.filter((t) => t.alive && t.team === team && !t.mob).length);
  }
  pulseRate(): number {
    return this.realtime ? REALTIME.PULSE_SHARE : this.tanks.filter((t) => t.alive).length;
  }

  /** からくり整備（ネジ）：その陣営で生きている仲間の、使い魔の攻撃の上乗せ（いちばん高い値。重ならない） */
  turretAura(team: number): number {
    let a = 0;
    for (const t of this.tanks) if (t.alive && t.team === team) a = Math.max(a, this.defOf(t).turretAura ?? 0);
    return a;
  }

  /** 使い魔が1発撃つ（置いた本人の攻撃として当てる）。mult は大一斉射撃の倍率 */
  private turretShoot(q: Battle['turrets'][number], mult = 1, target?: TankState): void {
    const owner = this.tanks[q.ownerId];
    const o = target ?? this.turretTarget(q);
    if (!owner || !o) return;
    const h = this.defOf(o).hitbox.h;
    this.emit({ type: 'turret', tick: this.tick, id: q.id, ownerId: q.ownerId, x: q.x, y: q.y, state: 'shot', tx: o.x, ty: o.y - h / 2, kind: q.kind, ...(!this.realtime && q.kind !== 'shadow' ? { aimed: true } : {}) });
    const cut = this.tanks.some((u) => u.alive && u.team !== q.team) ? Math.max(...this.tanks.filter((u) => u.alive && u.team !== q.team).map((u) => this.defOf(u).antiSummonAura ?? 0)) : 0;
    const damage = Math.round(q.damage * (1 + this.turretAura(q.team)) * this.turretBoost(q.team) * mult * (1 - cut));
    // からくりの使い魔（ターン制）：キャラと同じように弾を狙って撃ち、飛んで当たる（必中ではない。DECISIONS 441）。影の兵は今までどおり
    // 影の兵は必中のまま、元の敵の攻撃の効果と本人の連鎖で当てる（shadowStrike。DECISIONS 480：飛ばすと外れて弱くなりすぎた）
    if (!this.realtime && q.kind !== 'shadow') {
      this.fireTurretShot(q, o, damage);
      return;
    }
    if (q.kind === 'shadow') return this.shadowStrike(q, o, damage);
    const kp: Projectile = { id: -(300000 + q.id * 100 + (this.tick % 100)), ownerId: owner.id, weaponId: q.kind === 'soldier' ? 'tin_soldier' : q.kind === 'knight' ? 'puppet_knight' : 'puppet_turret', generation: 1, x: o.x, y: o.y - h / 2, vx: 0, vy: 0, t: 1, prevVy: 0, warhead: { ...WEAPONS.normal.warhead, damage, blastRadius: 14, craterRadius: 4, rockPower: 0.1 }, alive: false };
    this.resolveImpact(kp, { kind: 'tank', x: o.x, y: o.y - h / 2, tankId: o.id });
  }

  /** 影の兵の必中の一撃：元の敵の攻撃の効果（毒・火など）で当て、刻んだ本人の連鎖も乗る（DECISIONS 377・480） */
  private shadowStrike(q: Battle['turrets'][number], o: TankState, damage: number): void {
    const owner = this.tanks[q.ownerId];
    if (!owner) return;
    const h = this.defOf(o).hitbox.h;
    const src = q.srcWeapon ? WEAPONS[q.srcWeapon] : undefined;
    const warhead = src ? { ...src.warhead, damage } : { ...WEAPONS.normal.warhead, damage, blastRadius: 14, craterRadius: 4, rockPower: 0.1 };
    const kp: Projectile = { id: -(300000 + q.id * 100 + (this.tick % 100)), ownerId: owner.id, weaponId: q.srcWeapon ?? 'abyss_call', generation: 1, x: o.x, y: o.y - h / 2, vx: 0, vy: 0, t: 1, prevVy: 0, warhead, alive: false, familiar: true };
    const link = tankLink(owner, this.defOf(owner));
    if (link) {
      kp.links = [owner.id];
      kp.linkDefs = [link];
      applyLinkToProjectile(kp, link);
    }
    this.resolveImpact(kp, { kind: 'tank', x: o.x, y: o.y - h / 2, tankId: o.id });
  }

  /** からくりの使い魔の弾（DECISIONS 441）：キャラの通常弾と同じ飛び方・爆風。ダメージだけ使い魔のもの */
  private turretShotWeapon(q: Battle['turrets'][number], damage: number): WeaponDef {
    const id: WeaponId = q.kind === 'soldier' ? 'tin_soldier' : q.kind === 'knight' ? 'puppet_knight' : 'puppet_turret';
    return { ...WEAPONS.normal, id, warhead: { ...WEAPONS.normal.warhead, damage, blastRadius: TURRET_SHOT.blastRadius, craterRadius: TURRET_SHOT.craterRadius, rockPower: TURRET_SHOT.rockPower } };
  }
  /**
   * 使い魔の狙い（DECISIONS 441）：いくつかの角度で、相手に届く強さを弾の飛び方で探す（風・地形も同じ計算）。
   * 狙えなければ null。狙った後に AI（ふつう）と同じだけのぶれを足すので、外れることもある
   */
  turretAim(q: Battle['turrets'][number], o: TankState, damage = 1): { angle: number; power: number; facing: 1 | -1 } | null {
    const facing: 1 | -1 = o.x >= q.x ? 1 : -1;
    const ty = o.y - this.defOf(o).hitbox.h / 2;
    const env = this.env();
    const w = this.turretShotWeapon(q, damage);
    let best: { angle: number; power: number; facing: 1 | -1 } | null = null;
    let bestD = Infinity;
    for (const angle of TURRET_SHOT.angles) {
      let lo = POWER_MIN;
      // 高い角度は強く撃ち上げない（コンピューターと同じ。DECISIONS 451・499）
      let hi = angle > TURRET_SHOT.steepAngle ? Math.min(POWER_MAX, TURRET_SHOT.steepMaxPower) : POWER_MAX;
      for (let i = 0; i < TURRET_SHOT.steps; i++) {
        const pw = (lo + hi) / 2;
        let id = 1;
        const tr = simulateShot(env, spawnShot(w, q.x, q.y - TURRET_SHOT.muzzleY, angle, pw, facing, q.ownerId, 1, () => id++));
        const im = tr.impacts[0];
        if (!im) {
          hi = pw;
          continue;
        }
        const d = im.kind === 'tank' && im.tankId === o.id ? 0 : Math.hypot(im.x - o.x, im.y - ty);
        if (d < bestD) {
          bestD = d;
          best = { angle, power: pw, facing };
        }
        if (d === 0) break;
        if ((im.x - o.x) * facing < 0) lo = pw;
        else hi = pw;
      }
      if (bestD === 0) break;
    }
    return best && bestD <= TURRET_SHOT.giveUp ? best : null;
  }
  private fireTurretShot(q: Battle['turrets'][number], o: TankState, damage: number): void {
    const aim = this.turretAim(q, o, damage);
    if (!aim) return;
    const angle = Math.max(ANGLE_MIN, Math.min(ANGLE_MAX, TURRET_SHOT.maxAngle, aim.angle + this.rng.gaussian() * TURRET_SHOT.errAngle));
    const power = Math.max(POWER_MIN, Math.min(POWER_MAX, angle > TURRET_SHOT.steepAngle ? TURRET_SHOT.steepMaxPower : POWER_MAX, aim.power + this.rng.gaussian() * TURRET_SHOT.errPower));
    const shots = spawnShot(this.turretShotWeapon(q, damage), q.x, q.y - TURRET_SHOT.muzzleY, angle, power, aim.facing, q.ownerId, 1, () => this.projSeq++);
    // 子弾扱い（本人の撃った弾の数・操り糸の追撃には数えない）
    // 使い魔の弾は、置いた本人の連鎖を初めから乗せて飛ぶ（DECISIONS 442）。本人を通り抜けた扱いなので、ほかの味方を通るともう1つ重なる。
    // 着弾の大技は本人の弾（generation 0）だけで起きるので、使い魔の弾では起きない
    const owner = this.tanks[q.ownerId];
    const link = owner ? tankLink(owner, this.defOf(owner)) : undefined;
    for (const p of shots) {
      p.generation = 1;
      p.familiar = true; // 置いた本人もすり抜ける（DECISIONS 449）
      if (link) {
        p.links = [owner.id];
        p.linkDefs = [link];
        applyLinkToProjectile(p, link);
      }
    }
    this.projectiles.push(...shots);
  }

  /** 仲間の次の手番を amount 早める（ターン制のみ。今の時刻より前にはしない） */
  private hasteAlly(t: TankState, owner: TankState, amount: number): void {
    if (this.realtime) return this.hasteRealtime(t, owner, amount);
    const now = owner.nextTime; // 今の手番の時刻（撃った本人はまだディレイが足されていない）
    const cut = Math.min(Math.round(amount), Math.max(0, t.nextTime - now));
    if (cut <= 0) return;
    t.nextTime -= cut;
    this.emit({ type: 'status', tick: this.tick, unitId: t.id, sourceId: owner.id, kind: 'haste', value: cut, x: t.x, y: t.y });
  }

  /** 弱点の印の倍率：印を付けた本人以外の、同じ陣営の味方の攻撃だけ */
  markMult(owner: TankState, target: TankState): number {
    const m = target.mark;
    return m && m.team === owner.team && m.sourceId !== owner.id ? 1 + m.bonus : 1;
  }
  private consumeMark(owner: TankState, target: TankState): void {
    if (this.markMult(owner, target) <= 1 || !target.mark) return;
    // 錬成の印：2回まで効く
    if ((target.mark.uses ?? 1) > 1) target.mark.uses = (target.mark.uses ?? 1) - 1;
    else target.mark = undefined;
  }

  /** 受け手の状態による一撃の倍率：脆弱（氷結）・守りの羽・腐食の毒（毒を付けた側の陣営の攻撃だけ） */
  /** 弾の改造（DECISIONS 396）：撃った弾に、もらった効果を乗せて使い切る */
  private useAmmoMod(t: TankState, shots: Projectile[]): void {
    const am = t.ammoMod;
    if (!am || shots.length === 0) return;
    t.ammoMod = undefined;
    const [first, ...rest] = am.parts;
    const link: LinkDef = { name: '弾の改造', kind: first.kind, value: first.value, ...(rest.length ? { also: rest } : {}) };
    for (const s of shots) {
      applyLinkToProjectile(s, link);
      s.modBy = am.sourceId;
    }
    this.emit({ type: 'status', tick: this.tick, unitId: t.id, sourceId: am.sourceId, kind: 'ammoUsed', value: 0, x: t.x, y: t.y });
  }
  /** 決闘（DECISIONS 396）：撃った本人と当てた敵を組にする（前の相手との決闘は終わる） */
  private startDuel(owner: TankState, foe: TankState, d: { mult: number; others: number; turns: number }): void {
    this.endDuel(owner);
    this.endDuel(foe);
    owner.duel = { withId: foe.id, lead: true, turns: d.turns, mult: d.mult, others: d.others };
    foe.duel = { withId: owner.id, lead: false, turns: d.turns, mult: d.mult, others: d.others };
    this.emit({ type: 'status', tick: this.tick, unitId: foe.id, sourceId: owner.id, kind: 'duel', value: d.turns, x: foe.x, y: foe.y });
  }
  private endDuel(t: TankState): void {
    const d = t.duel;
    if (!d) return;
    t.duel = undefined;
    const o = this.tanks[d.withId];
    if (o?.duel?.withId === t.id) o.duel = undefined;
    this.emit({ type: 'status', tick: this.tick, unitId: t.id, sourceId: t.id, kind: 'duelEnd', value: 0, x: t.x, y: t.y });
  }
  /** 状態の反応の表示 */
  private emitReact(t: TankState, owner: TankState, code: number): void {
    this.emit({ type: 'status', tick: this.tick, unitId: t.id, sourceId: owner.id, kind: 'react', value: code, x: t.x, y: t.y });
  }
  /** 火の攻撃が当たった：毒なら引火（残りをまとめて・燃焼は除く）、凍結なら溶解（base の ×1.5 ぶん）。上乗せするダメージを返す */
  private fireReact(owner: TankState, t: TankState, base = 0, melt = true): number {
    let add = 0;
    if (t.poison && !t.poison.burn && t.poison.turns > 0) {
      add += Math.round(t.poison.damage * t.poison.turns * REACTIONS.ignite * (1 + (this.defOf(owner).reactBoost ?? 0)) * Math.min(1, this.defOf(t).armor));
      t.poison = undefined;
      this.emitReact(t, owner, REACT.ignite);
    }
    if (melt && t.frozen) {
      t.frozen = undefined;
      this.emitReact(t, owner, REACT.melt);
      add += Math.round(base * (REACTIONS.melt + (this.defOf(owner).reactBoost ?? 0) - 1));
    }
    return add;
  }
  /** 同じチームの火の海の中にいるか（ボルカの火薬師） */
  private inOwnFire(t: TankState, team: number): boolean {
    return this.zones.some((z) => z.kind === 'fire' && z.team === team && Math.hypot(t.x - z.x, t.y - 8 - z.y) <= z.radius);
  }
  incomingMult(owner: TankState, target: TankState): number {
    if (target.team === owner.team) return 1;
    let m = this.fieldFormOf(target)?.taken ?? 1;
    // レア敵の殻（DECISIONS 478）：頭以外はほとんど効かない（頭への直撃は hitFor で殻を外す）
    const shell = target.mob ? MOBS[target.mob.kind].rare?.shell : undefined;
    if (shell) m *= shell;
    if (target.soulMark?.sourceId === owner.id) m *= TEAM_PLAY.shadow.mark;
    if (target.vuln) m *= 1 + target.vuln;
    if (target.ward) m *= target.ward;
    // 子守歌（ハルモニア。DECISIONS 462）：眠らせた本人が子守歌持ちなら、起こす一撃は誰のでも ×lullaby
    if (target.asleep && target.sleptBy !== undefined) {
      const sl = this.tanks[target.sleptBy];
      const lb = sl ? this.defOf(sl).lullaby : undefined;
      if (lb && sl!.team === owner.team) m *= lb;
    }
    if (this.fields.length && this.inSanctuary(target)) m *= 0.75;
    // 決闘（DECISIONS 396）：本人から相手へ ×mult、相手からそれ以外へは ×others（本人の他への攻撃は等倍）
    const d = owner.duel;
    if (d && this.tanks[d.withId]?.alive) m *= d.withId === target.id ? (d.lead ? d.mult : 1) : d.lead ? 1 : d.others;
    const src = target.poison ? this.tanks[target.poison.sourceId] : undefined;
    const corrode = src ? this.defOf(src).corrode ?? 0 : 0;
    if (corrode > 0 && src!.team === owner.team) m *= 1 + corrode;
    // 十年の門番（バルド。DECISIONS 479）：HPが半分以下のとき受けるダメージ ×lowHpGuard
    const lg = this.defOf(target).lowHpGuard;
    if (lg && target.hp <= target.maxHp * 0.5) m *= lg;
    // 竜狩り（ドラクス。DECISIONS 479）：ボス・大きな魔物へ ×big、移動封じの敵へ ×bound
    const hunt = this.defOf(owner).hunter;
    if (hunt) {
      if (isBigPrey(this.defOf(target))) m *= hunt.big;
      if (target.rooted || target.rootedTurn) m *= hunt.bound;
    }
    return m;
  }

  /** 貢献度：この一撃に掛かった、ほかの人の倍率を掛かった順に記録する（DECISIONS 361） */
  /** いま解決している弾を改造した人（貢献度の取り分用。DECISIONS 396） */
  private curModBy: number | undefined;
  private noteFactors(owner: TankState, target: TankState): void {
    if (target.team === owner.team) return;
    const c = this.contrib;
    const f: HitFactor[] = [];
    const ba = owner.buff?.attack ?? 1;
    if (ba > 1) f.push({ id: c.sourceOf(owner.id, 'buff'), m: ba });
    const mk = this.markMult(owner, target);
    if (mk > 1 && target.mark) f.push({ id: target.mark.sourceId, m: mk });
    if (target.vuln) f.push({ id: c.sourceOf(target.id, 'vuln'), m: 1 + target.vuln });
    const ps = target.poison ? this.tanks[target.poison.sourceId] : undefined;
    const corrode = ps ? this.defOf(ps).corrode ?? 0 : 0;
    if (corrode > 0 && ps!.team === owner.team) f.push({ id: ps!.id, m: 1 + corrode });
    if (target.ward) f.push({ id: c.sourceOf(target.id, 'ward'), m: target.ward });
    const sanc = this.fields.find((x) => x.kind === 'sanctuary' && x.team === target.team && Math.abs(target.x - x.x) <= x.radius && Math.abs(target.y - x.y) <= x.radius);
    const attackZone = this.fields.find((x) => x.kind === 'sanctuary' && x.team === owner.team && Math.abs(owner.x - x.x) <= x.radius && Math.abs(owner.y - x.y) <= x.radius);
    if (attackZone) f.push({ id: attackZone.ownerId, m: TEAM_PLAY.wing.attack });
    if (sanc) f.push({ id: sanc.ownerId, m: 0.75 });
    const aura = this.guardAuraOf(target);
    if (aura) f.push({ id: aura.id, m: this.defOf(aura).auraGuard!.mult });
    // 弾の改造（DECISIONS 396）：改造した弾の一撃は、改造した人に 1/3 の取り分（×1.5 と見る）
    if (this.curModBy !== undefined && this.tanks[this.curModBy]?.team === owner.team && this.curModBy !== owner.id) f.push({ id: this.curModBy, m: MOD_CREDIT });
    // 決闘（DECISIONS 396）：決闘の相手がほかの人へ撃った一撃が半分になった分は、仕掛けた本人が防いだ
    const du = owner.duel;
    if (du && !du.lead && du.withId !== target.id && this.tanks[du.withId]?.alive) f.push({ id: du.withId, m: du.others });
    const gf = this.guardingFactor(target);
    if (gf < 1) f.push({ id: target.id, m: gf });
    c.noteFactors(target.id, f);
  }

  /** 一撃が当たった後：弱点の印・脆弱・守りの羽は消え、眠っていれば起きる */
  private consumeOnHit(owner: TankState, target: TankState): void {
    this.noteFactors(owner, target);
    this.consumeMark(owner, target);
    if (target.team === owner.team) return;
    target.vuln = undefined;
    target.ward = undefined;
    target.wingBy = undefined;
    if (target.asleep) {
      target.asleep = false;
      target.wakeSeed = !!target.flowerSeeds;
      this.emit({ type: 'status', tick: this.tick, unitId: target.id, sourceId: owner.id, kind: 'wake', value: 0, x: target.x, y: target.y });
    }
  }

  /** 影分身：敵の一撃を分身が引き受けた（true ならダメージを与えない） */
  private dodgeByDecoy(owner: TankState, target: TankState): boolean {
    if (!target.decoy || target.team === owner.team) return false;
    target.decoy = false;
    this.emit({ type: 'status', tick: this.tick, unitId: target.id, sourceId: owner.id, kind: 'decoy', value: 0, x: target.x, y: target.y });
    return true;
  }

  /** HPを回復（最大HPまで）して回復の出来事を出す */
  /** 吹き飛ばし・引き寄せ・入れ替わりで動かせるか（飛行ユニット・ボスは動かない） */
  private canShove(t: TankState): boolean {
    const d = this.defOf(t);
    return !d.flying && !d.boss;
  }

  /** 跳ね飛ばす：足元の斜面に引っかからないよう少し浮かせてから、横へ飛ばす */
  /** 磁力の印を付ける（DECISIONS 480） */
  private magnetize(t: TankState, owner: TankState, turns: number): void {
    if (!t.alive || t.team === owner.team) return;
    const had = !!t.magnet;
    t.magnet = Math.max(t.magnet ?? 0, turns);
    if (!had) this.emit({ type: 'status', tick: this.tick, unitId: t.id, sourceId: owner.id, kind: 'magnet', value: t.magnet, x: t.x, y: t.y });
  }
  /** 小花火：着いた所の左右の地面に、少しずつ間をあけて小さな爆発（同じ処理を通す） */
  private clusterSeq = 1;
  private clusterBurst(owner: TankState, c: NonNullable<WarheadDef['cluster']>, x: number, weaponId: WeaponId): void {
    const k = this.skillPower(owner, weaponId);
    for (let i = 0; i < c.count; i++) {
      const off = c.count === 1 ? 0 : -c.spread + (2 * c.spread * i) / (c.count - 1);
      const gx = Math.max(2, Math.min(this.terrain.width - 2, x + off + this.rng.int(-8, 8)));
      const g = this.terrain.firstSolidBelow(Math.floor(gx), 0);
      const gy = (g >= 0 ? g : this.terrain.height - 20) - 6;
      const w: WarheadDef = { damage: Math.round(c.damage * k), blastRadius: c.blastRadius, craterRadius: c.craterRadius, craterShape: 'circle', rockPower: 0.4 };
      const kp: Projectile = { id: -(300000 + this.clusterSeq++), ownerId: owner.id, weaponId, generation: 1, x: gx, y: gy, vx: 0, vy: 0, t: 1, prevVy: 0, warhead: w, alive: false };
      this.resolveImpact(kp, { kind: 'terrain', x: gx, y: gy, prevX: gx, prevY: gy - 1 });
    }
  }
  private shove(t: TankState, dir: 1 | -1, vy: number, vx: number): void {
    // 進む先（横に2px）が地面で塞がっていれば、塞がらない高さまで（最大16px）持ち上げる（斜面では体が少し地面にかかっているため）
    const h = t.bodyH ?? 14;
    for (let k = 0; k < 16 && bodyBlocked(this.terrain, t.x + dir * 2, t.y, t.halfSpan, h); k++) t.y -= 1;
    startJump(t, dir, vy, vx);
  }

  /** 連鎖：弾が味方（allyId）を通り抜けて、その味方の効果が乗った */
  private emitLink(p: Projectile, x: number, y: number, allyId: number): void {
    const def = this.defOf(this.tanks[allyId]);
    const l = tankLink(this.tanks[allyId], def);
    if (!l) return;
    this.tanks[p.ownerId].stats.links++;
    this.emit({ type: 'link', tick: this.tick, projId: p.id, unitId: allyId, sourceId: p.ownerId, x, y, name: l.name, kind: l.kind, count: p.links?.length ?? 1 });
  }

  /** 反撃：構えていたユニット（from）から攻撃してきた敵（to）へ */
  private counterHit(from: TankState, to: TankState, amount: number): void {
    if (amount <= 0 || !to.alive) return;
    to.hp = Math.max(0, to.hp - amount);
    to.stats.damageTaken += amount;
    from.stats.damageDealt += amount;
    this.emit({ type: 'status', tick: this.tick, unitId: from.id, sourceId: from.id, kind: 'counter', value: amount, x: from.x, y: from.y });
    this.emit({ type: 'damage', tick: this.tick, unitId: to.id, sourceId: from.id, amount, hitType: 'counter', x: to.x, y: to.y - 10, hpAfter: to.hp });
    if (to.hp <= 0) {
      this.onKill(from);
      this.destroy(to, 'hp');
    }
  }

  /** 装備の「継続ダメージ」：毒・燃焼の1回のダメージの倍率 */
  dotMult(t: TankState): number {
    return 1 + (this.defOf(t).gearFx?.dot ?? 0);
  }
  private healUnit(t: TankState, source: TankState, amount: number): void {
    const hc = this.tanks.some((u) => u.alive && u.team !== t.team && this.defOf(u).healCutAura) ? 0.5 : 1;
    this.healInvert(t, amount);
    amount *= hc;
    // 装備の「受ける回復量」（DECISIONS 308）
    const a = Math.min(t.maxHp - t.hp, Math.round(amount * (1 + (this.defOf(t).gearFx?.healRecv ?? 0))));
    if (a <= 0 || !t.alive || (t.healBlock ?? 0) > 0) return;
    t.hp += a;
    this.emit({ type: 'heal', tick: this.tick, unitId: t.id, sourceId: source.id, amount: a, hpAfter: t.hp, x: t.x, y: t.y });
  }

  /** 敵を倒した：魔剣の渇き（HPが戻り、次の手番が早まる） */
  private onKill(owner: TankState): void {
    owner.stats.kills++;
    const d = this.defOf(owner);
    if (d.killHeal && owner.alive) this.healUnit(owner, owner, owner.maxHp * d.killHeal);
    // 装備の「撃破時の回復」：1回の行動で1回まで（DECISIONS 308）
    if (d.gearFx?.killHeal && owner.alive && !this.actionKillHealed) {
      this.actionKillHealed = true;
      this.healUnit(owner, owner, owner.maxHp * d.gearFx.killHeal);
    }
    if (d.gearFx?.uKillCd && owner.alive && !this.actionKillCut) {
      this.actionKillCut = true;
      this.gearCdCut(owner, d.gearFx.uKillCd);
    }
    if (d.killHaste && this.realtime) this.hasteRealtime(owner, owner, d.killHaste);
    else if (d.killHaste) {
      owner.nextTime -= d.killHaste;
      this.emit({ type: 'status', tick: this.tick, unitId: owner.id, sourceId: owner.id, kind: 'haste', value: d.killHaste, x: owner.x, y: owner.y });
    }
  }

  /** 竜騎の跳躍：跳んで着地した衝撃で、周りの敵にダメージ */
  private blastHit(owner: TankState, target: TankState, raw: number, wave: number[], consume = false): void {
    const hit = this.coverHit(owner, target, raw, 'internal', wave);
    const t = hit.recipient;
    let damage = hit.damage;
    // 守護役の肩代わり分は coverHit 内で吸収済み。大技の直撃にも本人の盾を適用する。
    if (this.bossStrike && damage && t === target && t.shield) {
      const absorbed = Math.min(damage, t.shield);
      t.shield -= absorbed;
      damage -= absorbed;
      this.emit({ type: 'status', tick: this.tick, unitId: t.id, sourceId: owner.id, kind: 'shield', value: -absorbed, x: t.x, y: t.y });
    }
    if (!damage) return;
    if (consume) this.consumeOnHit(owner, t);
    t.hp = Math.max(0, t.hp - damage);
    t.stats.damageTaken += damage;
    owner.stats.damageDealt += damage;
    this.emit({ type: 'damage', tick: this.tick, unitId: t.id, sourceId: owner.id, amount: damage, hitType: 'blast', x: t.x, y: t.y - this.defOf(t).hitbox.h / 2, hpAfter: t.hp });
    if (t !== target) this.afterCover(owner, t, damage);
    if (t.hp <= 0) {
      this.onKill(owner);
      this.destroy(t, 'hp');
    }
  }

  private landShock(t: TankState): void {
    t.shockArmed = false;
    const s = this.defOf(t).landShock;
    if (!s || !t.alive) return;
    this.emit({ type: 'bounce', tick: this.tick, projId: -1, x: t.x, y: t.y - 2, weaponId: 'thunder_spear' });
    const wave: number[] = [];
    for (const o of this.tanks) {
      if (!o.alive || o.team === t.team || (o.hidden ?? 0) > 0) continue;
      if (Math.abs(o.x - t.x) > s.radius || Math.abs(o.y - t.y) > s.radius) continue;
      if (this.dodgeByDecoy(t, o)) continue;
      const od = this.defOf(o);
      const damage = Math.max(1, Math.round(s.damage * this.firepowerOf(t) * od.armor * this.guardFactor(o) * this.guardingFactor(o) * this.incomingMult(t, o)));
      this.blastHit(t, o, damage, wave, true);
    }
  }

  /** 不死の聖域（DECISIONS 480）：耐えた仲間のまわりで光の羽が爆ぜる。威力には聖域を張った本人の攻撃力が掛かる */
  private sanctuaryBurst(saved: TankState, by?: number): void {
    const f = this.fields.find((x) => x.kind === 'sanctuary' && x.team === saved.team && Math.abs(saved.x - x.x) <= x.radius && Math.abs(saved.y - x.y) <= x.radius);
    const owner = (by !== undefined ? this.tanks[by] : f ? this.tanks[f.ownerId] : undefined) ?? saved;
    this.emit({ type: 'bounce', tick: this.tick, projId: -1, x: saved.x, y: saved.y - 10, weaponId: 'sanctuary' });
    const wave: number[] = [];
    for (const o of [...this.tanks]) {
      if (!o.alive || o.team === saved.team || (o.hidden ?? 0) > 0) continue;
      const od = this.defOf(o);
      const cy = o.y - od.hitbox.h / 2;
      if (Math.hypot(o.x - saved.x, cy - (saved.y - 10)) > SANCTUARY_SAVE.radius + od.hitbox.w / 2) continue;
      const damage = Math.max(1, Math.round(SANCTUARY_SAVE.damage * this.firepowerOf(owner) * this.skillPower(owner, 'sanctuary') * od.armor * this.guardFactor(o) * this.guardingFactor(o) * this.incomingMult(owner, o)));
      this.blastHit(owner, o, damage, wave);
    }
  }

  /** 竜爪の大地割り：着地点の前の地面を大きく割る（乗っていた敵は落ちる） */
  private landCrater(t: TankState, r: number): void {
    const x = t.x + t.facing * (r + 14);
    const y = t.y + 4;
    const carve = this.terrain.carve(x, y, r, 'circle', 0.8);
    t.stats.terrainDestroyed += carve.removed;
    this.emit({
      type: 'explosion', tick: this.tick, projId: -1, ownerId: t.id, x, y, weaponId: 'dragon_leap', generation: 0,
      blastRadius: r, craterRadius: r, removed: carve.removed, removedByMaterial: [...carve.removedByMaterial],
    });
  }

  /**
   * 伝説の装備（DECISIONS 316）：かけた側の「効果の持続 +N」と、かかった側の「状態異常の短縮 −N（最低1）」。
   * 状態異常（harmful）は敵からかけられた物だけ短くなる。ターン制・ATB だけ（リアルタイムは秒なので変えない）。
   */
  private gearTurns(src: TankState | undefined, tgt: TankState, turns: number, harmful: boolean): number {
    if (this.realtime || turns <= 0) return turns;
    const add = src ? (this.defOf(src).gearFx?.uDuration ?? 0) : 0;
    const cut = harmful && src && src.team !== tgt.team ? (this.defOf(tgt).gearFx?.uCleanse ?? 0) : 0;
    return add || cut ? Math.max(1, turns + add - cut) : turns;
  }
  /**
   * 伝説の装備：待ち中のわざ全部の待ちを n 手番縮める（撃破・ヘッドショット。1回の行動でそれぞれ1回まで）。
   * リアルタイムは、そのわざのクールタイムの 1/3 を1手番として縮める。
   */
  private gearCdCut(t: TankState, n: number): void {
    let any = false;
    if (this.realtime) {
      const cds = { ...t.cooldowns };
      for (const k of Object.keys(cds) as WeaponId[]) {
        if ((cds[k] ?? 0) <= 0) continue;
        any = true;
        cds[k] = Math.max(0, (cds[k] ?? 0) - (this.weaponCooldown(t, WEAPONS[k]) * n) / 3);
      }
      t.cooldowns = cds;
    } else if (t.turnCd) {
      for (const k of Object.keys(t.turnCd) as WeaponId[]) {
        if ((t.turnCd[k] ?? 0) <= 0) continue;
        any = true;
        t.turnCd[k] = Math.max(0, (t.turnCd[k] ?? 0) - n);
      }
    }
    if (any) this.emit({ type: 'status', tick: this.tick, unitId: t.id, sourceId: t.id, kind: 'cdCut', value: n, x: t.x, y: t.y });
  }
  /** 伝説の装備：ヘッドショットの記録（待ち短縮と、連続ヘッドショット） */
  private gearOnHit(owner: TankState, weak: boolean): void {
    const fx = this.defOf(owner).gearFx;
    if (!fx) return;
    if (weak && fx.uHeadCd && !this.actionHeadCut) {
      this.actionHeadCut = true;
      this.gearCdCut(owner, fx.uHeadCd);
    }
    if (fx.uHeadStreak && !this.actionStreakCounted) {
      this.actionStreakCounted = true;
      owner.streakPending = false;
      const before = owner.headStreak ?? 0;
      owner.headStreak = weak ? before + 1 : 0;
      if (weak && before > 0) this.emit({ type: 'status', tick: this.tick, unitId: owner.id, sourceId: owner.id, kind: 'streak', value: Math.round(Math.min(HEAD_STREAK_MAX, fx.uHeadStreak * before) * 100), x: owner.x, y: owner.y });
    }
  }

  private giveShield(t: TankState, source: TankState, amount: number): void {
    if ((t.shield ?? 0) >= amount) return;
    t.shield = amount;
    t.shieldTurns = Math.max(t.shieldTurns ?? 0, this.gearTurns(source, t, 2, false));
    this.emit({ type: 'status', tick: this.tick, unitId: t.id, sourceId: source.id, kind: 'shield', value: amount, x: t.x, y: t.y });
  }

  private giveBuff(t: TankState, source: TankState, attack: number, actions: number): void {
    // 強い方を残し、回数は長い方
    const cur = t.buff;
    t.buff = { attack: Math.max(attack, cur?.attack ?? 1), actions: Math.max(this.gearTurns(source, t, actions, false), cur?.actions ?? 0) };
    this.emit({ type: 'buff', tick: this.tick, unitId: t.id, sourceId: source.id, attack: t.buff.attack, actions: t.buff.actions });
  }

  private destroy(t: TankState, cause: 'hp' | 'fall'): void {
    if (!t.alive) return;
    if (t.duel) this.endDuel(t);
    // 不死の聖域（セラフィナ。DECISIONS 480）：不死の加護を受けた仲間（または聖域の中の仲間）は1戦に1回、倒れる一撃を HP1 で耐え、光の羽が爆ぜて周りの敵を焼く（落下では耐えない）
    if (cause === 'hp' && !t.sanctuarySaved && !t.mob && (t.undyingBy !== undefined || (this.fields.length && this.inSanctuary(t)))) {
      const by = t.undyingBy;
      t.sanctuarySaved = true;
      t.undyingBy = undefined;
      t.hp = 1;
      this.emit({ type: 'status', tick: this.tick, unitId: t.id, sourceId: t.id, kind: 'endure', value: 1, x: t.x, y: t.y });
      const caster = this.tanks[by ?? this.fields.find((f) => f.kind === 'sanctuary' && f.team === t.team && Math.abs(f.x - t.x) <= f.radius && Math.abs(f.y - t.y) <= f.radius)?.ownerId ?? -1];
      t.shield = Math.max(t.shield ?? 0, Math.round(t.maxHp * TEAM_PLAY.wing.shield));
      t.shieldTurns = Math.max(t.shieldTurns ?? 0, 2);
      this.emit({ type: 'status', tick: this.tick, unitId: t.id, sourceId: caster?.id ?? t.id, kind: 'shield', value: t.shield, x: t.x, y: t.y });
      if (caster && caster !== t) this.healUnit(caster, caster, caster.maxHp * TEAM_PLAY.wing.selfHeal);
      this.sanctuaryBurst(t, by);
      return;
    }
    // 背水（カイエン）：1戦に1回、倒れる一撃を HP1 で耐える（落下では耐えない。DECISIONS 388）
    if (this.defOf(t).lastStand && cause === 'hp' && !t.enduredOnce) {
      t.enduredOnce = true;
      t.hp = 1;
      this.emit({ type: 'status', tick: this.tick, unitId: t.id, sourceId: t.id, kind: 'endure', value: 1, x: t.x, y: t.y });
      return;
    }
    t.flowerSeeds = undefined;
    t.wakeSeed = false;
    t.rekindleLoss = undefined;
    t.taughtBlast = undefined;
    t.alive = false;
    t.deathCause = cause;
    // 骸骨戦士・竜骨兵と群れの骸骨兵は倒れたまま手番を待つ。全滅判定では通常の戦闘不能と同じ。
    const def = this.defOf(t);
    if (cause === 'hp' && def.reviveOnce && def.reviveTurns && !t.revivedOnce) {
      t.revivedOnce = true;
      t.hp = 0;
      t.reviveTurn = this.turn + def.reviveTurns;
      this.emit({ type: 'destroyed', tick: this.tick, unitId: t.id, cause, x: t.x, y: t.y });
      return;
    }
    // 陣取り：倒れても（落ちても）決まった手番のあと出撃位置へ戻る（DECISIONS 496）
    if (this.setup.conquest && !t.mob) {
      t.backTurn = this.turn + CONQUEST.respawnTurns;
      t.respawnIn = undefined;
    }
    // リアルタイム・ATB：落ちても HP はそのまま、少し後に出撃位置へ戻ってくる（撃破にはならない）
    if (cause === 'fall' && (this.realtime || this.atb) && !this.defOf(t).flying && !t.mob && !this.setup.conquest) {
      // ATB：落ちたキャラ自身の手番2回ぶん（素早いキャラほど早く戻る。DECISIONS 381）。リアルタイムは秒数のまま
      if (this.atb) {
        const per = this.delayFor(t, true) / ATB_RATE;
        t.respawnTurnSec = per;
        t.respawnIn = per * ATB.FALL_RESPAWN_TURNS;
      } else t.respawnIn = REALTIME.FALL_RESPAWN_SECONDS;
      t.hook = null;
      t.moveDir = 0;
      this.emit({ type: 'destroyed', tick: this.tick, unitId: t.id, cause, x: t.x, y: t.y });
      return;
    }
    if (cause === 'fall') {
      t.hp = 0;
      // 落下撃破は直前の攻撃者（行動中ユニット）の撃破として扱う
      const a = this.active;
      if (a && a.team !== t.team) a.stats.kills++;
    }
    this.emit({ type: 'destroyed', tick: this.tick, unitId: t.id, cause, x: t.x, y: t.y });
    if (t.mob && MOBS[t.mob.kind].split) this.splitOnDeath(t, cause);
    if (this.turrets.length) this.removeTurrets((q) => q.ownerId === t.id);
    for (const g of this.gates.filter((q) => q.ownerId === t.id)) this.closeGate(g);
    const sm = t.soulMark;
    t.soulMark = undefined;
    if (sm && cause === 'hp') this.raiseShadow(t, sm.sourceId);
    // 捨て身の覚悟：HPで倒れると、その場で大爆発（倒した後の爆風で敵を巻き込む）
    const sd = this.defOf(t).selfDestruct;
    if (cause === 'hp' && sd) {
      this.emit({ type: 'status', tick: this.tick, unitId: t.id, sourceId: t.id, kind: 'selfDestruct', value: sd.damage, x: t.x, y: t.y });
      const p: Projectile = { id: -1000 - t.id, ownerId: t.id, weaponId: 'powder_keg', generation: 1, x: t.x, y: t.y - 8, vx: 0, vy: 0, t: 1, prevVy: 0, warhead: sd, alive: false };
      this.resolveImpact(p, { kind: 'terrain', x: t.x, y: t.y - 8, prevX: t.x, prevY: t.y - 9 });
    }
  }

  /** 落ちたユニットを出撃位置へ戻す（HP は落ちた時のまま）。出撃位置の下が崩れていたら、近くの地面を探す */
  private respawn(t: TankState): void {
    t.respawnIn = undefined;
    const W = this.terrain.width;
    const home = t.homeX ?? W / 2;
    let x = home;
    for (let d = 0; d < W; d += 8) {
      const c = [home - d, home + d].find((v) => v > 20 && v < W - 20 && this.terrain.firstSolidBelow(Math.floor(v), 0) >= 0);
      if (c !== undefined) {
        x = c;
        break;
      }
    }
    t.x = x;
    t.alive = true;
    t.deathCause = undefined;
    t.fellOut = false;
    t.hook = null;
    t.vx = 0;
    t.moveDir = 0;
    dropToGround(t, this.terrain);
    this.emit({ type: 'revive', tick: this.tick, unitId: t.id, sourceId: t.id, hp: t.hp, x: t.x, y: t.y });
  }

  /** 仲間投げで運べる仲間（近く 150 以内の、生きている仲間。いちばん近い1人） */
  carryTarget(t: TankState): TankState | null {
    let best: TankState | null = null;
    let bd = 150;
    for (const o of this.tanks) {
      if (!o.alive || o.team !== t.team || o.id === t.id) continue;
      const d = Math.hypot(o.x - t.x, o.y - t.y);
      if (d <= bd) {
        bd = d;
        best = o;
      }
    }
    return best;
  }

  /**
   * 手番の終わりの「もう1回」（DECISIONS 480）。
   *  - 隊長の旗でもらった手番なら、本来の順番（もらう前の時刻）に戻す
   *  - 命の灯火（イグニス）：2回の組の1回目なら、すぐ2回目
   *  - 隊長の旗（レオナ）：すぐ隣の仲間（軍旗の号令なら最大 count 人）が、すぐにもう1回手番を得る
   */
  private comboTurnEnd(t: TankState): void {
    if (t.selfHaste) {
      t.nextTime -= t.selfHaste;
      t.selfHaste = undefined;
    }
    const def = this.defOf(t);
    if (t.flagRestore !== undefined) {
      t.nextTime = t.flagRestore;
      t.flagRestore = undefined;
    } else if (def.twinTurn) {
      if (!t.twinSecond && t.alive) {
        t.twinSecond = true;
        t.nextTime = Math.min(t.nextTime, (this.atb ? this.turnClock : t.nextTime - this.delayFor(t, true)) - 1);
        return;
      }
      t.twinSecond = false;
    }
    const fb = def.flagBearer;
    if (!fb || !t.alive) return;
    const bc = t.bannerCall;
    t.bannerCall = undefined;
    const count = bc?.count ?? 1;
    const near = this.flagTargets(t);
    const base = this.atb ? this.turnClock : t.nextTime - this.delayFor(t, true);
    near.slice(0, count).forEach((a, i) => {
      a.flagRestore = a.nextTime;
      a.nextTime = base - 2 - (count - i);
      // 2回の組の途中には入らない（旗の手番は1回きり）
      a.twinSecond = false;
      if (bc) this.giveBuff(a, t, bc.attack, 1);
      this.emit({ type: 'status', tick: this.tick, unitId: a.id, sourceId: t.id, kind: 'flag', value: 1, x: a.x, y: a.y });
    });
  }
  /** 隊長の旗が届く仲間（すぐ隣・生きている・いま旗の手番の最中でない）。近い順 */
  flagTargets(t: TankState, x = t.x, y = t.y): TankState[] {
    const fb = this.defOf(t).flagBearer;
    if (!fb) return [];
    return this.tanks
      .filter((a) => a.alive && !a.dormant && !a.mob && a.team === t.team && a.id !== t.id && a.flagRestore === undefined && Math.abs(a.x - x) <= fb.radius && Math.abs(a.y - y) <= Math.max(70, fb.radius * 0.6))
      .sort((a, b) => Math.abs(a.x - x) - Math.abs(b.x - x));
  }

  private finishAction(): void {
    const t = this.active;
    if (t) {
      let delay = this.delayFor(t, this.actionFired);
      if (this.smokeLanded) delay = Math.round(delay / 2);
      // スロウ：次のゲージも遅く溜まる
      if (!this.realtime && t.slow && t.slow.turns > 0) {
        const slowed = Math.round(delay / (1 - t.slow.rate));
        this.contrib.slowed(t.id, (slowed - delay) / Math.max(1, delay));
        delay = slowed;
        t.slow.turns--;
      }
      // ATB：動いていた間に時計が進んだ分も足す（次のゲージは動き終えてから溜まり始める。長く狙っても得をしない）
      if (this.atb) t.nextTime += Math.max(0, this.clock - this.turnClock);
      t.nextTime += delay;
      if (!this.realtime) this.comboTurnEnd(t);
      // 溜め魔法：撃てば元に戻り、撃たずに終えると溜まる
      const cm = this.defOf(t).chargeMagic;
      if (cm) {
        if (this.actionFired) t.charge = 0;
        else if ((t.charge ?? 0) < cm.max) {
          t.charge = (t.charge ?? 0) + 1;
          this.emit({ type: 'status', tick: this.tick, unitId: t.id, sourceId: t.id, kind: 'charge', value: t.charge, x: t.x, y: t.y });
        }
      }
      // 攻撃強化は射撃するたびに1回分消費
      if (this.actionFired && t.buff && --t.buff.actions <= 0) t.buff = undefined;
      t.lastActSeq = ++this.actSeq;
      this.emit({ type: 'turnEnd', tick: this.tick, unitId: t.id, delay, nextTime: t.nextTime, fired: this.actionFired });
      this.turretsAtTurnEnd(t);
      // 使い魔の弾が飛んでいる：着くまで待ってから次の手番へ（DECISIONS 441）
      if (this.projectiles.length > 0 && (this.phase as string) !== 'over') {
        this.afterVolley = true;
        this.phase = 'flight';
        return;
      }
    }
    this.finishActionTail(t);
  }
  /** 手番の終わりの後半：勝ち負けを見て、次の手番へ */
  private finishActionTail(t: TankState | undefined): void {
    if (this.checkEnd()) return;
    // 手番制：行動のあとに群れが少し進む（ATB は時計が進む間に動く）
    if (this.swarm && !this.atb) {
      for (let k = 0; k < Math.round(SWARM.TURN_MARCH_SECONDS / FIXED_DT) && this.phase !== 'over'; k++) this.stepMobs(FIXED_DT);
      if ((this.phase as string) === 'over') return;
    }
    if (this.atb) {
      // ATB：動いたキャラのゲージは 0 から。次に満ちるキャラまで時計を進める
      if (t) t.gaugeFrom = this.clock;
      this.phase = 'charging';
      this.stepChargingNow();
      return;
    }
    this.startTurn(false);
  }
  /** ATB：もう満ちているキャラがいれば、時計を進めずにすぐ手番を始める（同時に満ちた2人目以降） */
  private stepChargingNow(): void {
    const next = pickNext(this.turnUnits());
    if (!next) return;
    this.activeId = next.id;
    if (this.clock >= next.nextTime) this.startTurn(false);
  }

  /** 大きな魔物（ヒュドラ）の頭の上に、小さな浮島を1つ置く（DECISIONS 255） */
  private addPerch(boss: TankState): void {
    const def = this.defOf(boss);
    const avoid = this.tanks.map((t) => {
      const d = this.defOf(t);
      return { x: Math.floor(t.x - d.hitbox.w / 2) - 4, y: Math.floor(t.y - d.hitbox.h) - 6, w: d.hitbox.w + 8, h: d.hitbox.h + 8 };
    });
    this.terrain.addIsland(boss.x, Math.round(boss.y - def.hitbox.h - PERCH.above), PERCH.w, PERCH.h, avoid);
  }

  /** 決着の判定（どちらかの陣営が全滅。大ボスを倒しても勝ち） */
  private checkEnd(): boolean {
    // 落ちて戻ってくる途中のユニットは、同じ陣営に立っている仲間がいる間だけ戦っている扱い。
    // 立っている者がいなくなれば、戻ってくるのを待たずに全滅とする（DECISIONS 379）
    const standing = (u: TankState) => u.alive || !!u.dormant;
    const teamStanding = (team: number) => this.tanks.some((u) => standing(u) && u.team === team && !this.isTreasure(u));
    const inPlay = (u: TankState) => standing(u) || ((u.respawnIn ?? 0) > 0 && teamStanding(u.team));
    // 混戦（DECISIONS 495）：全滅した陣営から順位を付ける。自分の陣営が全滅したら（順位が決まったら）そこで終わる
    if (this.setup.conquest) {
      if (this.turn < (this.setup.ffaTurns ?? CONQUEST.turns)) return false;
      const teams = Object.keys(this.scores).map(Number);
      const ratio = (tm: number) => {
        const us = this.tanks.filter((u) => u.team === tm && !u.mob);
        return us.reduce((a, u) => a + (u.alive ? u.hp : 0), 0) / Math.max(1, us.reduce((a, u) => a + u.maxHp, 0));
      };
      teams.sort((a, b) => this.scores[b] - this.scores[a] || ratio(b) - ratio(a) || a - b).forEach((tm, i) => (this.placements[tm] = i + 1));
      this.result = this.placements[PLAYER_TEAM] === 1 ? 'victory' : 'defeat';
      this.phase = 'over';
      this.emit({ type: 'battleEnd', tick: this.tick, result: this.result, placements: { ...this.placements } });
      return true;
    }
    if (this.setup.ffa) {
      const teams = [...new Set(this.tanks.filter((u) => !u.mob && !this.isTreasure(u)).map((u) => u.team))];
      const alive = teams.filter((tm) => this.tanks.some((u) => inPlay(u) && u.team === tm && !this.isTreasure(u)));
      for (const tm of teams) if (!alive.includes(tm) && this.placements[tm] === undefined) this.placements[tm] = alive.length + 1;
      if (alive.length === 1) this.placements[alive[0]] = 1;
      // 手番の上限：残った陣営は、残りHPの割合が多い順に順位を付けて終わる（長引きすぎないように）
      const ratio = (tm: number) => {
        const us = this.tanks.filter((u) => u.team === tm && !u.mob && !this.isTreasure(u));
        return us.reduce((a, u) => a + (u.alive ? u.hp : 0), 0) / Math.max(1, us.reduce((a, u) => a + u.maxHp, 0));
      };
      const byHp = () => [...alive].sort((a, b) => ratio(b) - ratio(a) || a - b).forEach((tm, i) => (this.placements[tm] ??= i + 1));
      const cap = this.setup.ffaTurns;
      if (cap && this.turn >= cap && alive.length > 1) byHp();
      if (alive.length > 1 && this.placements[PLAYER_TEAM] === undefined) return false;
      // 自分が先に全滅したら、残った陣営も残りHPの割合で順位を付ける（結果の画面に出す）
      byHp();
      this.result = this.placements[PLAYER_TEAM] === 1 ? 'victory' : 'defeat';
      this.phase = 'over';
      this.emit({ type: 'battleEnd', tick: this.tick, result: this.result, placements: { ...this.placements } });
      return true;
    }
    const playerAlive = this.tanks.some((u) => inPlay(u) && u.team === PLAYER_TEAM);
    const enemyAlive = this.tanks.some((u) => inPlay(u) && u.team !== PLAYER_TEAM && !this.isTreasure(u));
    // 大ボスを倒したら、ほかの敵が残っていてもその時点で勝ち（DECISIONS 255）
    const bosses = this.tanks.filter((u) => u.team !== PLAYER_TEAM && this.defOf(u).boss);
    const bossDown = bosses.length > 0 && !bosses.some(inPlay);
    if (playerAlive && enemyAlive && !bossDown) return false;
    this.result = playerAlive ? 'victory' : 'defeat';
    this.phase = 'over';
    this.emit({ type: 'battleEnd', tick: this.tick, result: this.result });
    return true;
  }

  // ── 戦場の仕掛け（DECISIONS 477） ──
  /** 仕掛けを置く：at（横幅の割合）の地面から高さを決め、出撃したユニットの真上・真横は避ける */
  private placeProps(list: PropSetup[] | undefined): void {
    if (!list?.length || this.realtime) return;
    const W = this.terrain.width;
    const ground = (x: number) => this.terrain.firstSolidBelow(Math.round(x), 0);
    const findX = (at: number, gap: number): number | null => {
      let x = Math.max(30, Math.min(W - 30, at * W));
      for (let k = 0; k < 8 && gap > 0; k++) {
        const u = this.tanks.find((t) => t.alive && !t.mob && Math.abs(t.x - x) < gap);
        if (!u) break;
        x = Math.max(30, Math.min(W - 30, x + (x >= u.x ? gap / 2 : -gap / 2)));
      }
      // 谷（地面の無い所）なら、真ん中へ寄せて地面を探す
      for (let k = 0; k < 24 && ground(x) < 0; k++) x += x < W / 2 ? 8 : -8;
      return ground(x) < 0 ? null : x;
    };
    const empty = (x0: number, y0: number, w: number, h: number) => {
      for (let y = Math.floor(y0); y < y0 + h; y += 2) for (let x = Math.floor(x0); x < x0 + w; x += 2) if (this.terrain.isSolid(x, y)) return false;
      return true;
    };
    const add = (q: Omit<StageProp, 'id' | 'alive'>) => {
      const prop: StageProp = { ...q, id: this.propSeq++, alive: true, x: Math.round(q.x), y: Math.round(q.y) };
      this.props.push(prop);
      this.emit({ type: 'prop', tick: this.tick, id: prop.id, kind: prop.kind, x: prop.x, y: prop.y, w: prop.w, h: prop.h, state: 'placed', dir: prop.dir });
      return prop;
    };
    for (const ps of list) {
      const P = PROPS;
      switch (ps.kind) {
        case 'barrel': {
          const x = findX(ps.at, 30);
          if (x === null) break;
          add({ kind: 'barrel', x: x - P.barrel.w / 2, y: ground(x) - P.barrel.h, w: P.barrel.w, h: P.barrel.h });
          break;
        }
        case 'ledge': {
          const fx = findX(ps.at, 50);
          if (fx === null) break;
          // 空いている所を探す（少し上・少し横へずらして試す）
          let x = fx;
          let y = Math.max(24, ground(x) - P.ledge.above - P.ledge.h);
          let x0 = Math.round(x - P.ledge.w / 2);
          for (let k = 1; k < 10 && !empty(x0, y - 2, P.ledge.w, P.ledge.h + 4); k++) {
            x = Math.max(P.ledge.w, Math.min(W - P.ledge.w, fx + (k % 2 ? 1 : -1) * Math.ceil(k / 2) * 36));
            y = Math.max(24, (ground(x) < 0 ? y : ground(x)) - P.ledge.above - P.ledge.h - (k > 5 ? 24 : 0));
            x0 = Math.round(x - P.ledge.w / 2);
          }
          if (!empty(x0, y - 2, P.ledge.w, P.ledge.h + 4)) break;
          for (let yy = y; yy < y + P.ledge.h; yy++) for (let xx = x0; xx < x0 + P.ledge.w; xx++) if (!this.terrain.isSolid(xx, yy)) this.terrain.set(xx, yy, Material.Sand);
          this.terrain.markDirty({ x: x0 - 1, y: y - 1, w: P.ledge.w + 2, h: P.ledge.h + 2 });
          add({ kind: 'ledge', x: x0, y, w: P.ledge.w, h: P.ledge.h });
          break;
        }
        case 'mirror': {
          const x = findX(ps.at, 40);
          if (x === null) break;
          add({ kind: 'mirror', x: x - P.mirror.w / 2, y: Math.max(10, ground(x) - P.mirror.above - P.mirror.h), w: P.mirror.w, h: P.mirror.h });
          break;
        }
        case 'gust': {
          const x = Math.max(P.gust.w / 2, Math.min(W - P.gust.w / 2, ps.at * W));
          add({ kind: 'gust', x: x - P.gust.w / 2, y: 0, w: P.gust.w, h: this.terrain.height, dir: ps.dir ?? 1 });
          break;
        }
        case 'spring': {
          const x = findX(ps.at, 0);
          if (x === null) break;
          add({ kind: 'spring', x: x - P.spring.w / 2, y: ground(x) - P.spring.h, w: P.spring.w, h: P.spring.h });
          break;
        }
        case 'drift': {
          const x = findX(ps.at, 0);
          if (x === null) break;
          // 動く道筋に地形が無い高さを探す（無ければ置かない）
          let y = ground(x) - P.drift.above;
          const span = P.drift.range * 2 + P.drift.w;
          for (let k = 0; k < 5 && !empty(x - span / 2, y - 4, span, P.drift.h + 8); k++) y -= 22;
          if (y < 30 || !empty(x - span / 2, y - 4, span, P.drift.h + 8)) break;
          this.terrain.addIsland(x, y, P.drift.w, P.drift.h, []);
          add({ kind: 'drift', x: x - P.drift.w / 2, y, w: P.drift.w, h: P.drift.h, dir: 1, home: x });
          break;
        }
        case 'tower': {
          const x = findX(ps.at, 60);
          if (x === null) break;
          add({ kind: 'tower', x: x - P.tower.w / 2, y: ground(x) - P.tower.h, w: P.tower.w, h: P.tower.h, count: 0 });
          break;
        }
      }
    }
  }

  /** 着弾が仕掛けに届いた：樽は大爆発（巻き込んだ人の攻撃として。樽どうしで誘爆）、岩棚は一度に崩れる */
  private hitProps(owner: TankState, col: Collision, wh: WarheadDef): void {
    const distTo = (q: StageProp) => Math.hypot(Math.max(q.x - col.x, 0, col.x - (q.x + q.w)), Math.max(q.y - col.y, 0, col.y - (q.y + q.h)));
    for (const q of this.props) {
      if (q.alive && q.kind === 'ledge' && distTo(q) <= Math.max(PROPS.ledge.hit, wh.craterRadius)) this.crumbleLedge(q);
    }
    const blown = this.props.filter((q) => q.alive && q.kind === 'barrel' && distTo(q) <= wh.blastRadius + 6);
    if (!blown.length) return;
    for (const q of blown) q.alive = false;
    for (const q of blown) {
      const cx = q.x + q.w / 2;
      const cy = q.y + q.h - 4;
      this.emit({ type: 'prop', tick: this.tick, id: q.id, kind: 'barrel', x: q.x, y: q.y, w: q.w, h: q.h, state: 'blown' });
      const kp: Projectile = { id: -5000 - q.id, ownerId: owner.id, weaponId: 'powder_keg', generation: 1, x: cx, y: cy, vx: 0, vy: 0, t: 1, prevVy: 0, warhead: PROPS.barrel.blast, alive: false };
      this.resolveImpact(kp, { kind: 'terrain', x: cx, y: cy, prevX: cx, prevY: cy - 1 });
    }
  }

  private crumbleLedge(q: StageProp): void {
    q.alive = false;
    for (let y = q.y - 1; y <= q.y + q.h; y++) for (let x = q.x - 1; x <= q.x + q.w; x++) if (this.terrain.get(x, y) === Material.Sand) this.terrain.set(x, y, Material.Empty);
    this.terrain.markDirty({ x: q.x - 2, y: q.y - 2, w: q.w + 4, h: q.h + 4 });
    this.emit({ type: 'prop', tick: this.tick, id: q.id, kind: 'ledge', x: q.x, y: q.y, w: q.w, h: q.h, state: 'crumble' });
  }

  /** 足もとの地面が削れた樽・泉は下の地面へ落ちる（戦場の外へ落ちたら消える） */
  private settleProps(): void {
    for (const q of this.props) {
      if (!q.alive || (q.kind !== 'barrel' && q.kind !== 'spring' && q.kind !== 'tower')) continue;
      const cx = Math.round(q.x + q.w / 2);
      const foot = q.y + q.h;
      if (this.terrain.isSolid(cx, foot) || this.terrain.isSolid(cx, foot + 1)) continue;
      const g = this.terrain.firstSolidBelow(cx, foot);
      if (g < 0) {
        q.alive = false;
        this.emit({ type: 'prop', tick: this.tick, id: q.id, kind: q.kind, x: q.x, y: q.y, w: q.w, h: q.h, state: 'crumble' });
        continue;
      }
      q.y = g - q.h;
      this.emit({ type: 'prop', tick: this.tick, id: q.id, kind: q.kind, x: q.x, y: q.y, w: q.w, h: q.h, state: 'move' });
    }
  }

  /** 手番の始め：泉で回復・浮島が動く・塔に雷 */
  private propsAtTurnStart(t: TankState): void {
    for (const q of this.props) {
      if (!q.alive) continue;
      if (q.kind === 'spring') {
        const cx = q.x + q.w / 2;
        if (t.alive && Math.abs(t.x - cx) <= PROPS.spring.r && Math.abs(t.y - (q.y + q.h)) <= 26 && t.hp < t.maxHp) {
          const before = t.hp;
          this.healUnit(t, t, t.maxHp * PROPS.spring.heal);
          if (t.hp > before) this.emit({ type: 'prop', tick: this.tick, id: q.id, kind: 'spring', x: q.x, y: q.y, w: q.w, h: q.h, state: 'heal', value: t.hp - before });
        }
      } else if (q.kind === 'drift') this.moveDrift(q);
      else if (q.kind === 'tower') {
        q.count = (q.count ?? 0) + 1;
        const P = PROPS.tower;
        if (q.count % P.period === P.period - 1) this.emit({ type: 'prop', tick: this.tick, id: q.id, kind: 'tower', x: q.x, y: q.y, w: q.w, h: q.h, state: 'warn', value: P.r });
        else if (q.count % P.period === 0) this.towerStrike(q);
      }
    }
  }

  private moveDrift(q: StageProp): void {
    const P = PROPS.drift;
    let step = P.step * (q.dir ?? 1);
    const home = q.home ?? q.x + q.w / 2;
    const c = q.x + q.w / 2 + step;
    if (c > home + P.range || c < home - P.range) {
      q.dir = (q.dir === -1 ? 1 : -1) as 1 | -1;
      step = -step;
    }
    const x0 = q.x - 2, x1 = q.x + q.w + 2, y0 = q.y - 1, y1 = q.y + P.h + 3;
    const cells: number[] = [];
    for (let y = y0; y <= y1; y++) {
      for (let x = x0; x <= x1; x++) {
        const m = this.terrain.get(x, y);
        if (m !== Material.Empty) {
          cells.push(x, y, m);
          this.terrain.set(x, y, Material.Empty);
        }
      }
    }
    // 上に立っている者も一緒に動く
    const riders = this.tanks.filter((u) => u.alive && u.grounded && Math.abs(u.y - q.y) <= 3 && u.x >= q.x - 3 && u.x <= q.x + q.w + 3);
    for (let i = 0; i < cells.length; i += 3) {
      const nx = cells[i] + step;
      if (this.terrain.get(nx, cells[i + 1]) === Material.Empty) this.terrain.set(nx, cells[i + 1], cells[i + 2]);
    }
    for (const u of riders) u.x = Math.max(4, Math.min(this.terrain.width - 4, u.x + step));
    this.terrain.markDirty({ x: Math.min(x0, x0 + step) - 1, y: y0 - 1, w: x1 - x0 + Math.abs(step) + 3, h: y1 - y0 + 3 });
    q.x += step;
    this.emit({ type: 'prop', tick: this.tick, id: q.id, kind: 'drift', x: q.x, y: q.y, w: q.w, h: q.h, state: 'move', dir: q.dir });
  }

  private towerStrike(q: StageProp): void {
    const P = PROPS.tower;
    const cx = q.x + q.w / 2;
    this.emit({ type: 'prop', tick: this.tick, id: q.id, kind: 'tower', x: q.x, y: q.y, w: q.w, h: q.h, state: 'strike', value: P.r });
    for (const u of this.tanks) {
      if (!u.alive || u.dormant || Math.abs(u.x - cx) > P.r) continue;
      const dmg = Math.round(u.maxHp * P.damage);
      if (dmg <= 0) continue;
      u.hp = Math.max(0, u.hp - dmg);
      u.stats.damageTaken += dmg;
      this.emit({ type: 'damage', tick: this.tick, unitId: u.id, sourceId: u.id, amount: dmg, hitType: 'direct', x: u.x, y: u.y - 10, hpAfter: u.hp });
      if (u.hp <= 0) this.destroy(u, 'hp');
    }
    this.checkEnd();
  }

  /**
   * 陣取りの手番ごとの処理（DECISIONS 496）：戻る時が来たキャラを出撃位置へ（HP満タン）、
   * 拠点の近くに立っている組が1つだけならその組の拠点に、持っている拠点1つにつき1点。
   */
  /** 拠点の地面：上から見て、厚い地面（40px 以上続く）の表面。浮いている小島や薄い足場の上には置かない。無ければ -1 */
  private baseGround(x: number): number {
    const X = Math.round(x);
    const H = this.terrain.height;
    for (let y = this.terrain.firstSolidBelow(X, 0); y >= 0 && y < H; y = this.terrain.firstSolidBelow(X, y + 1)) {
      let thick = true;
      for (let k = 4; k <= 40 && thick; k += 4) if (y + k < H && !this.terrain.isSolid(X, y + k)) thick = false;
      if (thick) return y;
      // 薄い所を飛ばして、その下の空いている所から探し直す
      let yy = y;
      while (yy < H && this.terrain.isSolid(X, yy)) yy++;
      y = yy;
    }
    return -1;
  }

  private conquestTick(): void {
    const now = this.atb ? this.clock : Math.min(...this.tanks.filter((u) => u.alive).map((u) => u.nextTime ?? 0), Infinity);
    for (const t of this.tanks) {
      if (t.alive || t.backTurn === undefined || this.turn < t.backTurn) continue;
      t.backTurn = undefined;
      t.hp = t.maxHp;
      t.poison = undefined;
      t.slow = undefined;
      t.frozen = undefined;
      this.respawn(t);
      t.gaugeFrom = now;
      t.nextTime = (Number.isFinite(now) ? now : 0) + this.delayFor(t, false);
    }
    this.bases.forEach((b, i) => {
      const g = this.baseGround(b.x);
      if (g >= 0) b.y = g;
      // 近くに立っている人数が一番多い組（同じ人数の組が並べば持ち主は変わらない）
      const count = new Map<number, number>();
      for (const u of this.tanks) if (u.alive && !u.mob && !this.isTreasure(u) && Math.abs(u.x - b.x) <= CONQUEST.radius && Math.abs(u.y - b.y) <= CONQUEST.height) count.set(u.team, (count.get(u.team) ?? 0) + 1);
      const top = Math.max(0, ...count.values());
      const leaders = [...count].filter(([, n]) => n === top && n > 0).map(([tm]) => tm);
      if (leaders.length === 1) {
        const tm = leaders[0];
        if (b.owner !== tm) {
          const prev = b.owner;
          b.owner = tm;
          this.emit({ type: 'baseCaptured', tick: this.tick, base: i, team: tm, prev, x: b.x, y: b.y });
        }
      }
      if (b.owner !== null) this.scores[b.owner] = (this.scores[b.owner] ?? 0) + 1;
    });
  }

  private startTurn(first: boolean): void {
    this.mustShoot = false;
    const next = pickNext(this.turnUnits());
    if (!next) return;
    this.activeId = next.id;
    this.turn++;
    this.reviveFallen(this.atb ? this.clock : next.nextTime);
    // 最初の手番は数えない（出撃しただけで拠点を取らないように）
    if (this.setup.conquest && !first) this.conquestTick();
    if (!first) {
      // 行動開始時に風を更新（射撃中は変化しない）
      if (this.rng.next() < 0.15) this.wind = this.rng.int(-WIND_MAX, WIND_MAX);
      else this.wind = Math.max(-WIND_MAX, Math.min(WIND_MAX, this.wind + this.rng.int(-WIND_MAX_CHANGE, WIND_MAX_CHANGE)));
      if (this.fixedWind !== undefined) this.wind = this.fixedWind;
    }
    const t = this.tanks[next.id];
    // スロウ：遅く溜まったゲージを使い切ったら解ける
    if (t.slow && t.slow.turns <= 0) {
      t.slow = undefined;
      t.frozen = undefined;
    }
    // ATB：時計を手番の時刻にそろえる（速める効果で時刻が時計より前になっていても、そこから次のディレイを数える）
    if (this.atb) {
      t.nextTime = this.clock;
      this.turnClock = this.clock;
    }
    t.moveUsed = 0;
    t.leapsThisTurn = 0;
    // クールダウンを1つ進める。選んでいたわざがまだ使えなければ、使えるわざ（基本の攻撃）へ
    if (t.turnCd) {
      // まだ一度も手番を終えていない本人は、初手の開始時に1回分を引かない。
      if (t.lastActSeq > 0) {
        for (const k of Object.keys(t.turnCd) as WeaponId[]) t.turnCd[k] = Math.max(0, (t.turnCd[k] ?? 0) - 1);
      }
    }
    if (this.turnCdLeft(t, t.weaponId) > 0 || this.fieldLock(t, t.weaponId)) {
      t.weaponId = this.defOf(t).weapons.find(w => !this.fieldLock(t, w) && this.turnCdLeft(t, w) === 0) ?? t.weaponId;
    }
    t.cooldowns = {};
    // 盾の構え・隠れ身は自分の次の手番で解ける
    t.guarding = 0;
    t.counter = 0;
    // 黄金の盾：自分の手番2回で消える
    if (t.shield) {
      t.shieldTurns = (t.shieldTurns ?? 1) - 1;
      if (t.shieldTurns <= 0) {
        t.shield = undefined;
        t.shieldTurns = undefined;
      }
    }
    t.hidden = 0;
    t.hiddenUsed = false;
    if (t.wingCut) t.wingCut--;
    if (t.healBlock) t.healBlock--;
    if (t.headWard) t.headWard--;
    t.stabUsed = false;
    t.actSpent = 0;
    this.endRequested = false;
    this.attackedThisTurn = false;
    this.guardedThisTurn = false;
    // 磁力の印（DECISIONS 480）：自分の手番で1つ減る
    if (t.magnet && --t.magnet <= 0) t.magnet = undefined;
    // 命の灯火（イグニス。DECISIONS 480）：2回の組のはじめに命を燃やす。旗でもらった「もう1回」では燃やさない
    const tw = this.defOf(t).twinTurn;
    if (tw && !this.realtime && !t.twinSecond && t.flagRestore === undefined) {
      const amount = Math.min(Math.round(t.maxHp * tw.self), t.hp - 1);
      if (amount > 0) {
        t.hp -= amount;
        t.stats.damageTaken += amount;
        this.emit({ type: 'damage', tick: this.tick, unitId: t.id, sourceId: t.id, amount, hitType: 'zone', x: t.x, y: t.y - 10, hpAfter: t.hp });
      }
      this.emit({ type: 'status', tick: this.tick, unitId: t.id, sourceId: t.id, kind: 'twin', value: 1, x: t.x, y: t.y });
    }
    if (tw && t.twinSecond) this.emit({ type: 'status', tick: this.tick, unitId: t.id, sourceId: t.id, kind: 'twin', value: 2, x: t.x, y: t.y });
    // 燃え上がる命の吸命は、攻撃の強化が切れたら消える
    if (t.flameDrain && !t.buff) t.flameDrain = undefined;
    if (t.flameAura && !t.buff) t.flameAura = undefined;
    // 固有スキルの状態：分身は自分の手番で消える。月は満ちる（大技の後は新月へ）
    this.smokeLanded = false;
    t.decoy = false;
    const mc = this.defOf(t).moonCycle;
    if (mc) {
      t.moon = t.moonReset ? 0 : Math.min(mc.max, (t.moon ?? -1) + 1);
      t.moonReset = false;
    }
    // 移動封じ：この手番は歩けない
    t.rootedTurn = !!t.rooted;
    t.rooted = false;
    if (t.rootedTurn) {
      t.moveUsed = this.defOf(t).moveRange;
      this.contrib.rooted(t.id);
    }
    // 眠り：この手番を飛ばす（step で手番を終える）
    t.sleepSkip = !!t.asleep;
    if (t.asleep) this.flowerWake(t);
    t.asleep = false;
    // 自分が付けた弱点の印は、自分の次の手番で消える
    for (const o of this.tanks) if (o.mark?.sourceId === t.id) o.mark = undefined;
    // 決闘（DECISIONS 396）：仕掛けた本人の手番で数える
    if (t.duel?.lead && --t.duel.turns <= 0) this.endDuel(t);
    this.moveInput = 0;
    this.actionFired = false;
    this.phase = 'aiming';
    if (this.props.length) this.propsAtTurnStart(t);
    if (this.hasMobs && t.team === PLAYER_TEAM && !first) this.rareTick();
    this.pulseEffects(t);
    this.emit({ type: 'turnStart', tick: this.tick, unitId: t.id, wind: this.wind, turn: this.turn });
    this.startBossStrike(t);
  }

  /** 手番の開始時（リアルタイムでは一定間隔）に働く効果：毒・祈り（回復）・号令 */
  /**
   * からくりの使い魔（ターン制）：味方（置いた本人の陣営）の手番の終わりに撃つ。敵の手番では撃たない（DECISIONS 440。前は誰の手番でも）。
   * 置いたその手番の終わりから撃ち始める（DECISIONS 288）。
   * 残りは置いた本人の手番の終わりで減らす。
   */
  private turretsAtTurnEnd(t: TankState): void {
    if (this.realtime || !this.turrets.length) return;
    for (const q of [...this.turrets]) {
      if (!this.turrets.includes(q)) continue;
      // 影の兵（ヴァルゼス）は自分の手番の終わりにだけ撃つ（DECISIONS 377）
      if (this.tanks[q.ownerId]?.alive && (q.kind === 'shadow' ? q.ownerId === t.id : q.team === t.team)) this.turretShoot(q);
      if (q.ownerId === t.id) q.turnsLeft--;
    }
    this.burstExpiredFamiliars();
    this.removeTurrets((r) => r.turnsLeft <= 0 || !this.tanks[r.ownerId]?.alive);
  }

  /**
   * 冥府の契約（ザカール。DECISIONS 479）：時間切れで消える使い魔が、その場で爆ぜる。
   * 置いた本人が生きていて familiarBurst を持つときだけ。倒された使い魔・本人が倒れて消える使い魔は爆ぜない
   */
  private burstExpiredFamiliars(): void {
    for (const q of this.turrets) {
      if (q.turnsLeft > 0 || q.hp <= 0) continue;
      const owner = this.tanks[q.ownerId];
      const fb = owner?.alive ? this.defOf(owner).familiarBurst : undefined;
      if (!owner || !fb) continue;
      this.emit({ type: 'bounce', tick: this.tick, projId: -1, x: q.x, y: q.y - 6, weaponId: 'meteor' });
      const wave: number[] = [];
      for (const o of this.tanks) {
        if (!o.alive || o.team === owner.team || (o.hidden ?? 0) > 0) continue;
        const od = this.defOf(o);
        const cy = o.y - od.hitbox.h / 2;
        if (Math.hypot(o.x - q.x, cy - (q.y - 6)) > fb.radius + od.hitbox.w / 2) continue;
        const damage = Math.max(1, Math.round(fb.damage * this.firepowerOf(owner) * od.armor * this.guardFactor(o) * this.guardingFactor(o) * this.incomingMult(owner, o)));
        this.blastHit(owner, o, damage, wave);
      }
    }
  }

  private pulseEffects(t: TankState): void {
    // リアルタイム：「手番ごと」に変わる特性は一定の間隔で（月が満ちる・撃たずにいると魔力が溜まる）
    if (this.realtime) {
      const d = this.defOf(t);
      if (d.moonCycle) {
        t.moon = t.moonReset ? 0 : Math.min(d.moonCycle.max, (t.moon ?? -1) + 1);
        t.moonReset = false;
      }
      const cm = d.chargeMagic;
      if (cm) {
        const fired = t.lastFireTick !== undefined && this.tick - t.lastFireTick < Math.round(REALTIME.PULSE_SECONDS / FIXED_DT);
        if (fired) t.charge = 0;
        else if ((t.charge ?? 0) < cm.max) {
          t.charge = (t.charge ?? 0) + 1;
          this.emit({ type: 'status', tick: this.tick, unitId: t.id, sourceId: t.id, kind: 'charge', value: t.charge, x: t.x, y: t.y });
        }
      }
    }
    // 爆薬樽：置いた本人の次の手番の始めに、まだ残っている樽は自分で爆発する（DECISIONS 266）
    if (this.kegs.length) {
      const mine = this.kegs.filter((k) => k.ownerId === t.id);
      if (mine.length) {
        this.kegs = this.kegs.filter((k) => k.ownerId !== t.id);
        for (const k of mine) {
          this.turnEffect('keg', t, t.id, k.x, k.y - 8);
          this.emit({ type: 'keg', tick: this.tick, id: k.id, x: k.x, y: k.y, ownerId: k.ownerId, state: 'blown' });
          const kp: Projectile = { id: -k.id, ownerId: k.ownerId, weaponId: 'powder_keg', generation: 1, x: k.x, y: k.y - 4, vx: 0, vy: 0, t: 1, prevVy: 0, warhead: k.blast, alive: false };
          this.resolveImpact(kp, { kind: 'terrain', x: k.x, y: k.y - 4, prevX: k.x, prevY: k.y - 5 });
        }
      }
    }
    // 魂の刻印：刻んだ本人の手番で残りを減らす
    for (const o of this.tanks) {
      if (o.soulMark?.sourceId === t.id && --o.soulMark.turnsLeft <= 0) o.soulMark = undefined;
    }
    // 千の糸の号令：かけた本人の手番で残りを減らす
    if (this.turretBoosts.length) {
      for (const b of this.turretBoosts) if (b.ownerId === t.id) b.turnsLeft--;
      this.turretBoosts = this.turretBoosts.filter((b) => b.turnsLeft > 0);
    }
    // からくりの使い魔（リアルタイム）：手番が無いので、置いた本人の脈でだけ（そのぶん強く）撃つ。ターン制は手番の終わりに（turretsAtTurnEnd）
    if (this.realtime && this.turrets.length) {
      for (const q of [...this.turrets]) {
        if (!this.turrets.includes(q) || q.ownerId !== t.id) continue;
        this.turretShoot(q, REALTIME.PULSE_SHARE);
        q.turnsLeft--;
      }
      this.burstExpiredFamiliars();
      this.removeTurrets((r) => r.turnsLeft <= 0 || !this.tanks[r.ownerId]?.alive);
    }
    // 押すだけの固有スキルの場：誰の手番でも、手番の始めに効く（DECISIONS 284）。残りは置いた本人（いなければ誰か）の手番で減らす
    if (this.fields.length) {
      for (const f of this.fields) {
        if (this.tanks[f.ownerId]?.alive && (!this.realtime || f.ownerId === t.id)) this.fieldPulse(this.tanks[f.ownerId], f, this.realtime ? REALTIME.PULSE_SHARE : 1);
        if (f.ownerId !== t.id && this.tanks[f.ownerId]?.alive) continue;
        f.turnsLeft--;
        if (f.turnsLeft <= 0) this.emit({ type: 'field', tick: this.tick, id: f.id, ownerId: f.ownerId, kind: f.kind, x: f.x, y: f.y, radius: f.radius, turns: 0, state: 'gone' });
      }
      this.fields = this.fields.filter((f) => f.turnsLeft > 0);
    }
    // 星門：開いた本人の手番で残りを減らす（2つ目を待っている門は減らない）
    if (this.gates.length) {
      for (const g of this.gates) if (g.ownerId === t.id && g.bx !== undefined) g.turnsLeft--;
      for (const g of this.gates.filter((q) => q.turnsLeft <= 0)) this.closeGate(g);
    }
    // 残る場：置いた本人（いなければ誰か）の手番で残りを減らし、中で手番を始めたユニットに効く
    if (this.zones.length) {
      for (const z of this.zones) if (z.ownerId === t.id || !this.tanks[z.ownerId]?.alive) z.turnsLeft--;
      for (const z of this.zones.filter((q) => q.turnsLeft <= 0)) this.emit({ type: 'zone', tick: this.tick, id: z.id, ownerId: z.ownerId, kind: z.kind, x: z.x, y: z.y, radius: z.radius, turns: 0, state: 'gone' });
      this.zones = this.zones.filter((q) => q.turnsLeft > 0);
      if (!this.realtime) this.driftMiasma(MIASMA.driftPerTurn);
      for (const z of this.zones) {
        // 大磁石（マグナ。DECISIONS 480）：そばで手番を始めた敵をもう一度引き寄せる（印の敵は2倍の距離から）
        if (z.kind === 'magnet') {
          const dx = z.x - t.x;
          if (t.team !== z.team && this.canShove(t) && Math.abs(dx) >= 8 && Math.hypot(dx, t.y - 8 - z.y) <= z.radius * (t.magnet ? MAGNET.pullMult : 1)) {
            this.shove(t, dx > 0 ? 1 : -1, 100, Math.min(z.amount, Math.max(30, Math.abs(dx) * 1.1)));
            const src = this.tanks[z.ownerId];
            if (src) this.magnetize(t, src, 1);
          }
          continue;
        }
        if (Math.hypot(t.x - z.x, t.y - 8 - z.y) > z.radius) continue;
        // 変身できる属性の場からは害を受けない。着弾そのもののダメージは受ける。
        const element = this.defOf(t).fieldForm?.element;
        if (element === z.kind || (element === 'ice' && z.kind === 'frost')) continue;
        if (z.kind === 'miasma') {
          // 瘴気の雲（DECISIONS 372）：雲の中で手番を始めた敵は毒（ミアズマの毒＝腐食で仲間からのダメージ +15%）
          const src = this.tanks[z.ownerId];
          if (t.team !== z.team && src && !(t.poison && t.poison.damage * t.poison.turns >= z.amount * MIASMA.turns)) {
            this.turnEffect('poison', t, z.ownerId);
            t.poison = { turns: this.gearTurns(src, t, MIASMA.turns, true), damage: Math.round(z.amount * this.dotMult(src)), sourceId: src.id };
            this.emit({ type: 'status', tick: this.tick, unitId: t.id, sourceId: src.id, kind: 'poison', value: MIASMA.turns, x: t.x, y: t.y });
          }
          continue;
        }
        if (z.kind === 'ice') {
          // 凍る大地（DECISIONS 369）：凍った地面で手番を始めた敵は凍える（スロウ＋凍結）。ボス・飛ぶものは除く
          const src = this.tanks[z.ownerId];
          const td = this.defOf(t);
          if (t.team !== z.team && src && !td.boss && !td.flying && !t.frozen) {
            this.turnEffect('frostZone', t, z.ownerId);
            this.applySlow(t, ICE_FREEZE_SLOW, src);
            if (t.slow) {
              this.freezeUnit(t, z.ownerId);
              // 手番の始めに凍ったので、この手番から歩けない（次の手番までは持ち越さない）
              if (!this.realtime) {
                t.rooted = false;
                t.rootedTurn = true;
                t.moveUsed = td.moveRange;
                this.contrib.rooted(t.id);
              }
            }
          }
          continue;
        }
        if (z.kind === 'heal') {
          if (t.team === z.team) {
            this.turnEffect('healZone', t, z.ownerId);
            this.healUnit(t, this.tanks[z.ownerId] ?? t, z.amount);
            // 守りの羽（次に受けるダメージ -30%）
            if (!t.ward || t.ward > 0.7) {
              t.ward = 0.7;
              t.wingBy = undefined;
              this.emit({ type: 'status', tick: this.tick, unitId: t.id, sourceId: z.ownerId, kind: 'ward', value: 30, x: t.x, y: t.y });
            }
          }
          continue;
        }
        if (t.team === z.team) continue;
        this.turnEffect(z.kind === 'frost' ? 'frostZone' : 'fireZone', t, z.ownerId);
        // 引火・溶解（状態の反応）：火の海の中で手番を始めた毒・凍結の敵（HP1 は残す）
        const zsrc = this.tanks[z.ownerId];
        if (z.kind === 'fire' && REACTIONS.on && zsrc) {
          const add = Math.min(this.fireReact(zsrc, t, 0, false), t.hp - 1);
          if (add > 0) {
            t.hp -= add;
            t.stats.damageTaken += add;
            zsrc.stats.damageDealt += add;
            this.emit({ type: 'damage', tick: this.tick, unitId: t.id, sourceId: z.ownerId, amount: add, hitType: 'zone', x: t.x, y: t.y - 10, hpAfter: t.hp });
          }
        }
        // 火・吹雪：ダメージ（場ではHP1未満にならない）。吹雪は歩ける距離が半分
        const amount = Math.min(Math.round(z.amount * Math.min(1, this.defOf(t).armor)), t.hp - 1);
        if (amount > 0) {
          t.hp -= amount;
          t.stats.damageTaken += amount;
          const src = this.tanks[z.ownerId];
          if (src) src.stats.damageDealt += amount;
          this.emit({ type: 'damage', tick: this.tick, unitId: t.id, sourceId: z.ownerId, amount, hitType: 'zone', x: t.x, y: t.y - 10, hpAfter: t.hp });
        }
        if (z.kind === 'frost' && !this.realtime) {
          t.moveUsed = Math.max(t.moveUsed, this.defOf(t).moveRange * 0.5);
          this.emit({ type: 'status', tick: this.tick, unitId: t.id, sourceId: z.ownerId, kind: 'chill', value: 50, x: t.x, y: t.y });
        }
      }
    }
    // 毒：ダメージ（毒ではHP1未満にならない）
    if (t.poison) {
      const amount = Math.min(Math.round(t.poison.damage * Math.min(1, this.defOf(t).armor)), t.hp - 1);
      if (amount > 0) {
        this.turnEffect('poison', t, t.poison.sourceId);
        t.hp -= amount;
        t.stats.damageTaken += amount;
        const src = this.tanks[t.poison.sourceId];
        if (src && src.team !== t.team) src.stats.damageDealt += amount;
        this.emit({ type: 'damage', tick: this.tick, unitId: t.id, sourceId: t.poison.sourceId, amount, hitType: 'poison', x: t.x, y: t.y - 10, hpAfter: t.hp });
      }
      if (--t.poison.turns <= 0) t.poison = undefined;
    }
    // 花の再生
    if (t.regenBuff) {
      const amount = Math.min(t.maxHp - t.hp, Math.round(t.maxHp * t.regenBuff.pct));
      if (amount > 0) {
        this.turnEffect('bloom', t, t.id);
        t.hp += amount;
        this.emit({ type: 'heal', tick: this.tick, unitId: t.id, sourceId: t.id, regen: true, amount, hpAfter: t.hp, x: t.x, y: t.y });
      }
      if (--t.regenBuff.turns <= 0) t.regenBuff = undefined;
    }
    // 手番開始時の特性：応急修理・号令
    const def = this.defOf(t);
    if (def.regen && t.hp < t.maxHp) {
      const amount = Math.min(t.maxHp - t.hp, Math.round(t.maxHp * def.regen));
      this.turnEffect('regen', t, t.id);
      t.hp += amount;
      this.emit({ type: 'heal', tick: this.tick, unitId: t.id, sourceId: t.id, amount, hpAfter: t.hp, x: t.x, y: t.y });
    }
    if (def.rallyAura) {
      const r = def.rallyAura.radius;
      const near = this.tanks.filter((o) => o.alive && o.team === t.team && o.id !== t.id && Math.abs(o.x - t.x) <= r && Math.abs(o.y - t.y) <= r);
      if (near.length) this.turnEffect('rally', t, t.id);
      for (const o of near) this.giveBuff(o, t, def.rallyAura.attack, 1);
    }
  }

  /** ターンの始めに働く効果の合図を出す（この後に、その効果の出来事が続く）。DECISIONS 282 */
  private turnEffect(kind: TurnEffectKind, unit: TankState, sourceId: number, x = unit.x, y = unit.y - 20): void {
    this.emit({ type: 'turnEffect', tick: this.tick, kind, unitId: unit.id, sourceId, x, y });
  }

  private emit(e: BattleEvent): void {
    this.eventLog.push(e);
    this.pending.push(e);
    this.contrib.onEvent(e, this.tanks);
    // 回復の全経路で実際に戻ったHPだけを参照。吸命・自己回復では更新しない。
    if (e.type === 'heal' && e.sourceId !== e.unitId && e.amount > 0) {
      const t = this.tanks[e.unitId];
      if (t?.defId === 'life_mage' && this.tanks[e.sourceId]?.team === t.team) {
        t.rekindleLoss = Math.max(t.rekindleLoss ?? 0, 1 - (e.hpAfter - e.amount) / t.maxHp);
      }
    }
    if (e.type === 'status') this.recordFlowerSeed(e);
    if (e.type === 'damage' && e.amount > 0) this.storeWrath(e.unitId, e.amount);
  }

  /** 逆鱗：受けたダメージを溜める（DECISIONS 366） */
  private storeWrath(unitId: number, amount: number): void {
    const u = this.tanks.find((o) => o.id === unitId);
    const w = u && this.defOf(u).wrath;
    if (!u || !w) return;
    const gain = amount * w.rate;
    u.wrath = Math.min(u.maxHp * w.cap, (u.wrath ?? 0) + gain);
  }

  /** 逆鱗：溜めたぶんを、敵に当てた攻撃に上乗せして使い切る */
  private takeWrath(owner: TankState, target: TankState): number {
    const amt = Math.round(owner.wrath ?? 0);
    if (amt <= 0 || target.team === owner.team) return 0;
    owner.wrath = 0;
    this.emit({ type: 'status', tick: this.tick, unitId: target.id, sourceId: owner.id, kind: 'wrath', value: amt, x: target.x, y: target.y });
    return amt;
  }

  /** 前回呼び出し以降の新しいイベント（描画・演出用） */
  drainEvents(): BattleEvent[] {
    const out = this.pending;
    this.pending = [];
    return out;
  }

  /** 状態の同一性チェック用ハッシュ */
  stateHash(): string {
    const parts: (string | number)[] = [this.tick, this.turn, this.wind, this.phase, this.terrain.hash()];
    for (const t of this.tanks) {
      parts.push(t.x.toFixed(3), t.y.toFixed(3), t.hp, t.alive ? 1 : 0, t.nextTime, t.poison ? `${t.poison.turns}` : '-');
    }
    return parts.join('|');
  }

  /** シード・入力・状態の記録（将来のリプレイ/オンライン同期用） */
  record() {
    return {
      setup: this.setup,
      commands: [...this.commandLog],
      events: [...this.eventLog],
      finalHash: this.stateHash(),
      terrain: this.terrain.serialize(),
    };
  }

  /** 記録されたコマンド列から戦闘を再現する */
  static replay(setup: BattleSetup, commands: readonly RecordedCommand[], untilTick: number): Battle {
    const b = new Battle(setup);
    let ci = 0;
    while (b.tick < untilTick && b.phase !== 'over') {
      while (ci < commands.length && commands[ci].tick === b.tick) {
        b.apply(commands[ci].cmd, commands[ci].unitId);
        ci++;
      }
      b.step();
    }
    return b;
  }
}
