import { TEAM_PLAY } from '../data/synergies';
import { crushMult, triggeredKeg } from '../data/control';
import { CONQUEST } from '../data/conquest';
import { flashTarget, smokeLanding } from '../combat/iai';
import { simulateShot, spawnShot } from '../combat/shot';
import type { TracedImpact } from '../combat/shot';
import { MIASMA, barrelGeometry, TURRET, TUNE_BOOST, WRATH_BURST_MULT, lvBonus } from '../core/battle';
import type { Battle } from '../core/battle';
import type { Rng } from '../core/rng';
import type { Difficulty, TankState } from '../core/types';
import { FIXED_DT } from '../data/balance';
import { moveLeftPx, staminaToPx } from '../combat/stamina';
import { TANKS } from '../data/tanks';
import { ABYSS_ARMY, FIELD_PULSE, isSwordMove, WEAPONS } from '../data/weapons';
import { REALTIME } from '../data/realtime';
import type { CastKind, WeaponId } from '../data/weapons';
import type { TankDef } from '../data/tanks';
import type { PhysicsEnv, Projectile } from '../physics/projectile';
import { PROPS } from '../data/props';
import { BOUNCE_HOP_RANGE, isStraightShot } from '../physics/projectile';
import { hoverMove, hoverStep, iceSlideStep, moveStep, settleStep } from '../physics/tankBody';
import type { Terrain } from '../terrain/terrain';

export interface AiProfile {
  angleStep: number;
  powerStep: number;
  aimErrorAngle: number; // 標準偏差(度)
  aimErrorPower: number;
  /** 移動候補（移動力に対する割合） */
  moveOptions: number[];
  moveOnlyIfBlocked: boolean;
  delayWeight: number; // 次回行動順（ディレイ）をどれだけ重視するか
  safetyWeight: number;
  fallKillCheck: boolean;
  robustness: boolean; // 命中可能性（近傍の安定性）を評価
  pickFromTop: number;
}

/** わざの散らし：直前と同じわざの倍率・基本のわざ以外の倍率（DECISIONS 259） */
export const AI_VARIETY = { repeat: 0.88, special: 1.12 };

/** 難易度ごとのAI設定（データ駆動で調整可能） */
export const AI_PROFILES: Record<Difficulty, AiProfile> = {
  easy: {
    angleStep: 6,
    powerStep: 6,
    aimErrorAngle: 7,
    aimErrorPower: 10,
    moveOptions: [],
    moveOnlyIfBlocked: true,
    delayWeight: 0,
    safetyWeight: 0,
    fallKillCheck: false,
    robustness: false,
    pickFromTop: 6,
  },
  normal: {
    angleStep: 4,
    powerStep: 4,
    aimErrorAngle: 3.2,
    aimErrorPower: 4.5,
    moveOptions: [-0.6, 0.6],
    moveOnlyIfBlocked: true,
    delayWeight: 0.25,
    safetyWeight: 0.5,
    fallKillCheck: true,
    robustness: true,
    pickFromTop: 2,
  },
  hard: {
    angleStep: 3,
    powerStep: 3,
    aimErrorAngle: 1.3,
    aimErrorPower: 1.8,
    moveOptions: [-1, -0.5, 0.5, 1],
    moveOnlyIfBlocked: false,
    delayWeight: 0.6,
    safetyWeight: 1,
    fallKillCheck: true,
    robustness: true,
    pickFromTop: 1,
  },
};

export interface ShotCandidate {
  weaponId: WeaponId;
  facing: 1 | -1;
  angle: number;
  power: number;
  score: number;
  expectedDamage: number;
  selfDamage: number;
  fallKill: boolean;
}

export interface AiPlan {
  moveTargetX: number | null;
  shot: ShotCandidate | null;
  thinkMs: number;
}

/** 戦車ステートの軽量コピー（読み取り専用の評価用） */
function cloneTank(t: TankState): TankState {
  return { ...t, stats: { ...t.stats } };
}

/** 移動をシミュレーション（戦闘本体と同じ moveStep / settleStep を使用） */
export function simulateMove(terrain: Terrain, tank: TankState, targetDx: number, def: TankDef = TANKS[tank.defId]): { x: number; y: number; ok: boolean; moved: number } {
  const b = cloneTank(tank);
  const dir: 1 | -1 = targetDx >= 0 ? 1 : -1;
  const limit = Math.min(Math.abs(targetDx), moveLeftPx(tank, def));
  let moved = 0;
  let stuck = 0;
  if (def.flying) {
    // 飛行ユニット：浮遊移動（落下しない）
    for (let i = 0; i < 4000 && moved < limit - 0.01; i++) {
      const d = hoverMove(b, terrain, dir, Math.min(def.moveSpeed, (limit - moved) / FIXED_DT), FIXED_DT);
      hoverStep(b, terrain, def.hoverHeight ?? 60, FIXED_DT);
      moved += d;
      if (d === 0 && ++stuck > 10) break;
    }
    return { x: b.x, y: b.y, ok: true, moved };
  }
  for (let i = 0; i < 4000 && moved < limit - 0.01; i++) {
    const speed = Math.min(def.moveSpeed, (limit - moved) / FIXED_DT);
    const d = moveStep(b, terrain, dir, { speed, climbMaxDeg: def.climbMaxDeg }, FIXED_DT);
    moved += d;
    if (settleStep(b, terrain, FIXED_DT)) return { x: b.x, y: b.y, ok: false, moved };
    if (d === 0 && b.grounded) {
      if (++stuck > 10) break;
    } else stuck = 0;
  }
  for (let i = 0; i < 600 && !b.grounded; i++) {
    if (settleStep(b, terrain, FIXED_DT)) return { x: b.x, y: b.y, ok: false, moved };
  }
  return { x: b.x, y: b.y, ok: b.grounded, moved };
}

/** 位置の安全性：近くに奈落（下に地面の無い列）や薄い足場があるほど低い */
export function positionSafety(terrain: Terrain, x: number, y: number): number {
  let danger = 0;
  for (let dx = -60; dx <= 60; dx += 3) {
    const c = Math.floor(x + dx);
    if (c < 0 || c >= terrain.width) continue;
    const g = terrain.firstSolidBelow(c, y - 16);
    let thickness = 0;
    if (g >= 0) {
      for (let yy = g; yy < terrain.height && terrain.isSolid(c, yy); yy++) thickness++;
    }
    const w = 1 - Math.abs(dx) / 66;
    if (g < 0 || g > y + 60) danger += 1.2 * w;
    else if (thickness < 18) danger += 0.4 * w;
  }
  return -danger;
}

/** 戦闘本体と同じ spawnShot で射撃を生成（一斉射・貫通・跳弾も同条件） */
function makeProjectile(battle: Battle, t: TankState, weaponId: WeaponId, angle: number, power: number, facing: 1 | -1, windScale = 1): Projectile[] {
  const weapon = battle.weaponFor(t, weaponId);
  const g = barrelGeometry({ ...t, angle, facing });
  let id = 1;
  return spawnShot(weapon, g.muzzleX, g.muzzleY, angle, power, facing, t.id, windScale, () => id++);
}

/**
 * 連鎖を狙う（DECISIONS 157）：敵に当たる弾が味方を通り抜けて連鎖するなら、連鎖1人ごとに上乗せ。
 * 連鎖の効果（威力・爆発など）は物理と同じ計算でダメージに入っているが、それだけでは味方の後ろから撃つ形を選びにくいので後押しする
 */
/** monsterLinkMult：魔物が連鎖を狙う強さの倍率（3 にすると連鎖を追って狙いが甘くなり、かえって弱くなった。DECISIONS 181） */
export const AI_TUNING = { linkBonus: 35, monsterLinkMult: 1, noBehind: false };
/**
 * 考える時間を短くする設定（DECISIONS 433）。
 * - step：射撃の探索の角度・強さの刻みの下限（細かい profile でもここまで粗く調べ、選んだ一手をその刻みの半分の幅で細かく調べ直す）
 * - moveStep：歩いた先の候補は、さらに粗く調べる（歩いた後は、着いた所でもう一度考え直す）
 * - maxSpots：歩く先の候補の数の上限（近い候補はまとめる）
 * - refineTop：粗く調べたとき、細かく調べ直す上位の候補の数
 */
/**
 * コンピューターが選ばない撃ち方（DECISIONS 451）：真上に近い向き（80度より上）と、70度より上を強さ85より強く撃つこと。
 * 真上へ全力で撃ち上げて追尾・風任せで落とす手は、見ていて不自然。壁越しの山なり（80度まで・強さ控えめ）は残す
 */
/**
 * まっすぐ飛ぶ弾（銃・狙撃など、重さ straightGravity 未満。DECISIONS 501）は straightMaxAngle までしか上に向けない。
 * 真上へ撃ち上げて頭の上から降らせる手（頭への一撃が強くなって選ばれやすくなった）を止める
 */
export const AI_LOB_LIMIT = { maxAngle: 80, steepAngle: 70, steepMaxPower: 85, straightGravity: 0.5, straightMaxAngle: 55 };
const aiFlatShot = (weaponId?: WeaponId) => !!weaponId && (WEAPONS[weaponId].gravityScale ?? 1) < AI_LOB_LIMIT.straightGravity;
export function aiShotOk(angle: number, power: number, weaponId?: WeaponId): boolean {
  if (weaponId && WEAPONS[weaponId].carry) return true; // 仲間投げは高く放り上げる投げ方も使う
  if (aiFlatShot(weaponId) && angle > AI_LOB_LIMIT.straightMaxAngle) return false;
  return angle <= AI_LOB_LIMIT.maxAngle && !(angle > AI_LOB_LIMIT.steepAngle && power > AI_LOB_LIMIT.steepMaxPower);
}
/** 狙いのぶれを足した後も、選ばない撃ち方にはしない（DECISIONS 501：ぶれで 80度を超えて真上に近く撃つことがあった） */
export function aiShotClamp(angle: number, power: number, weaponId?: WeaponId): { angle: number; power: number } {
  if (weaponId && WEAPONS[weaponId].carry) return { angle, power };
  const a = Math.min(angle, aiFlatShot(weaponId) ? AI_LOB_LIMIT.straightMaxAngle : AI_LOB_LIMIT.maxAngle);
  const p = a > AI_LOB_LIMIT.steepAngle ? Math.min(power, AI_LOB_LIMIT.steepMaxPower) : power;
  return { angle: a, power: p };
}
/**
 * 狙いのぶれの上限（DECISIONS 674）：敵（とくに「やさしい」）がときどき明後日の方向に撃つのを止める。外れる手は残す。
 * - maxSigma：ぶれは標準偏差のこの倍までで切る（やさしい＝角度 ±約11度・強さ ±16 まで。正規分布の裾の 20度超えのぶれが無くなる）
 * - poolRatio：上位から選ぶとき、いちばん良い手の点のこの割合以上の手だけから選ぶ。
 *   これまでは当たる見込みの無い手（点が 0 以下。回復・強化のわざの後ろ向きの手も含む）まで選ぶことがあった
 * - groundGuard：上向き（0度以上）に狙った手は、ぶれでこの角度より下（目の前の地面）へは向けない
 * どれも仮の数値（有輝さんの実機での確認待ち）
 */
export const AI_AIM_NOISE = { maxSigma: 1.6, poolRatio: 0.4, groundGuard: -4 };
/** 上位から選ぶ候補（AI_AIM_NOISE.poolRatio）。候補は点の高い順に並んでいること */
export function aiPickPool<T extends { score: number }>(sorted: readonly T[], pickFromTop: number): T[] {
  const top = sorted.slice(0, Math.max(1, pickFromTop));
  const best = top[0]?.score ?? 0;
  if (best <= 0) return top.slice(0, 1);
  return top.filter((c) => c.score >= best * AI_AIM_NOISE.poolRatio);
}
/** 選んだ手に狙いのぶれを足す（ぶれの大きさは AI_AIM_NOISE.maxSigma で切る。乱数は今まで通り2回引く） */
export function aiAimWithError(angle0: number, power0: number, profile: AiProfile, rng: Rng): { angle: number; power: number } {
  const cut = (g: number) => Math.max(-AI_AIM_NOISE.maxSigma, Math.min(AI_AIM_NOISE.maxSigma, g));
  let angle = angle0 + cut(rng.gaussian()) * profile.aimErrorAngle;
  if (angle0 >= 0) angle = Math.max(angle, Math.min(angle0, AI_AIM_NOISE.groundGuard));
  angle = Math.round(Math.max(-45, Math.min(90, angle)) * 10) / 10;
  const power = Math.round(Math.max(5, Math.min(100, power0 + cut(rng.gaussian()) * profile.aimErrorPower)) * 10) / 10;
  return { angle, power };
}
export const AI_SPEED = { step: 6, moveStep: 9, maxSpots: 5, refineTop: 3 };
const AI_SPEED_NORMAL = { ...AI_SPEED };
/** 省電力「強」（DECISIONS 445）：弾の角度・強さの刻みを粗くして、考える計算をおよそ3分の1減らす（歩く先の候補を減らす案は軽くならなかった） */
export const AI_SPEED_LIGHT = { step: 8, moveStep: 12, maxSpots: 5, refineTop: 3 };
/** 画面（BattleScene）が戦闘の始めに呼ぶ。シミュレーション・テストは呼ばない（いつも通常） */
export function setAiLight(on: boolean): void {
  Object.assign(AI_SPEED, on ? AI_SPEED_LIGHT : AI_SPEED_NORMAL);
}
export function linkBonus(links: number, ev: { expectedDamage: number }, monster = false): number {
  return links > 0 && ev.expectedDamage > 0 ? links * AI_TUNING.linkBonus * (monster ? AI_TUNING.monsterLinkMult : 1) : 0;
}

interface Evaluation {
  score: number;
  expectedDamage: number;
  selfDamage: number;
  impacts: TracedImpact[];
}

/** 仲間投げで運ぶ仲間（戦闘本体の carryTarget と同じ：150 以内でいちばん近い仲間） */
function carryAlly(shooter: TankState, tanks: TankState[]): TankState | null {
  let best: TankState | null = null;
  let bd = 150;
  for (const o of tanks) {
    if (!o.alive || o.team !== shooter.team || o.id === shooter.id) continue;
    const d = Math.hypot(o.x - shooter.x, o.y - shooter.y);
    if (d <= bd) {
      bd = d;
      best = o;
    }
  }
  return best;
}

/** 近接職か（刺突・特攻・盾のどれかを持つ） */
const isMeleeDef = (d: TankDef) => d.weapons.some((w) => !!(WEAPONS[w].melee || WEAPONS[w].leap || (WEAPONS[w].guard && !WEAPONS[w].revive)));

/** 着弾リストを評価（ダメージ計算は戦闘本体と同じ computeHit） */
function evaluateImpacts(battle: Battle, shooter: TankState, tanks: TankState[], impacts: TracedImpact[], weaponId?: WeaponId): Evaluation {
  let enemyDmg = 0;
  let selfDmg = 0;
  let killBonus = 0;
  const dmgByTank = new Map<number, number>();
  // 状態異常の価値：毒は今後のダメージの6割、スロウは遅らせた分（まだ毒でない敵・倒しきれない敵だけ）
  let statusValue = 0;
  let blinkValue = 0;
  const weapon = weaponId ? battle.weaponFor(shooter, weaponId) : null;
  // 仲間投げ：近接の仲間を敵のそばへ送り込めるほど価値がある（落ちる場所・届かない場所は無価値）
  if (weapon?.carry) {
    const ally = carryAlly(shooter, tanks);
    const land = impacts.find((im) => im.kind !== 'out');
    let v = 0;
    if (ally && land) {
      const ad = battle.defOf(ally);
      const foes = tanks.filter((t) => t.alive && t.team !== shooter.team);
      const dNow = Math.min(...foes.map((f) => Math.hypot(f.x - ally.x, f.y - ally.y)));
      const dNew = Math.min(...foes.map((f) => Math.hypot(f.x - land.x, f.y - land.y)));
      const safe = positionSafety(battle.terrain, land.x, land.y);
      if (isMeleeDef(ad)) {
        // 刺せる距離・跳び込める距離に送れれば大きい
        if (dNew < 70) v = 300;
        else if (dNew < 160) v = 180;
        v *= Math.max(0, 1 - Math.max(0, dNew - dNow + 60) / 400);
        if (dNow < 70) v = 0; // もう届いている
      } else if (ally.hp < ally.maxHp * 0.4 && dNew > dNow + 120) v = 140; // 弱った射手を逃がす
      v += safe * 60;
    }
    return { score: v, expectedDamage: 0, selfDamage: 0, impacts };
  }
  if (weapon?.smoke) {
    const impact = impacts.find((i) => i.kind !== 'out');
    const at = impact && smokeLanding(battle.terrain, shooter, impact);
    const miss = { score: -200, expectedDamage: 0, selfDamage: 0, impacts };
    if (!at) return miss;
    if ('boost' in weapon.smoke) {
      const d = Math.min(...tanks.filter((o) => o.alive && o.team !== shooter.team && !o.hidden).map((o) => Math.hypot(o.x - at.x, o.y - at.y)));
      return { ...miss, score: shooter.smokeBoost ? 0 : Math.max(0, 240 - d * 0.65) };
    }
    const o = flashTarget(at, shooter, tanks, weapon.smoke.radius, (t) => battle.defOf(t));
    if (!o) return miss;
    const expectedDamage = weapon.smoke.damage * battle.defOf(shooter).firepower * battle.defOf(o).armor * (shooter.smokeBoost ?? 1);
    return { ...miss, score: expectedDamage - Math.hypot(o.x - at.x, o.y - at.y), expectedDamage };
  }
  // 影渡り：撃った本人が着弾点へ移る。高い所・安全な所へ、弱っていれば敵から離れる所へ
  if (weapon?.blink) {
    const land = impacts.find((im) => im.kind !== 'out');
    if (land && battle.terrain.firstSolidBelow(Math.floor(land.x), 0) >= 0) {
      const foes = tanks.filter((t) => t.alive && t.team !== shooter.team);
      const dNow = Math.min(...foes.map((f) => Math.hypot(f.x - shooter.x, f.y - shooter.y)));
      const dNew = Math.min(...foes.map((f) => Math.hypot(f.x - land.x, f.y - land.y)));
      const safe = positionSafety(battle.terrain, land.x, land.y);
      let v = safe < -0.5 ? -300 : safe * 40;
      if (shooter.hp < shooter.maxHp * 0.45) v += Math.max(-80, Math.min(160, (dNew - dNow) * 0.6));
      else {
        v += Math.max(0, Math.min(120, (shooter.y - land.y) * 0.8)); // 高台へ
        if (dNew < 120) v -= 80; // 敵の目の前は危ない
        else if (dNew < 480) v += 40;
      }
      blinkValue = v;
    }
  }
  const kegs = battle.kegs;
  for (const im of impacts) {
    if (im.kind === 'out') continue;
    // 爆薬樽：敵のそばに置けるなら、後で起爆したときの見込みの9割の価値（次の一撃で巻き込める）（すでに樽がある所は低い）
    if (im.warhead.keg) {
      const kb = im.warhead.keg;
      if (kegs.some((k) => Math.hypot(k.x - im.x, k.y - im.y) < kb.blastRadius)) continue;
      let pot = 0;
      for (const t of tanks) {
        if (!t.alive || t.team === shooter.team) continue;
        // すでに樽で狙っている敵には重ねて置かない（先に起爆する）
        if (kegs.some((k) => Math.hypot(k.x - t.x, k.y - t.y) < k.blast.blastRadius)) continue;
        const r = battle.hitFor(shooter, t, im.x, im.y - 4, undefined, kb);
        if (r) pot += Math.min(r.damage, t.hp);
      }
      statusValue += pot * 1.25; // （待ち時間が無くなったので、後で起爆できる価値を少し高く見る）
      continue;
    }
    // 操り糸（DECISIONS 385）：当たる敵がいれば、自分のからくり騎士の追撃ぶんを足す
    if (im.warhead.puppetChase) {
      const tg = tanks.find((t) => t.alive && t.team !== shooter.team && battle.hitFor(shooter, t, im.x, im.y, undefined, im.warhead));
      if (tg) {
        for (const q of battle.turrets) {
          if (q.ownerId !== shooter.id || q.kind !== 'knight') continue;
          statusValue += Math.min(tg.hp, q.damage * im.warhead.puppetChase * (1 + battle.turretAura(q.team)) * battle.turretBoost(q.team));
        }
      }
    }
    // 星門（DECISIONS 380）：1つ目は自分のそば（敵から遠い所）に開く。次に敵へ撃った弾で2つ目が敵のそばに開き、
    // それからは自分のそばの門へ撃てば、敵のそばの門から流星（威力 +50%）が出る。組になっている間・待っている間は開かない
    if (im.warhead.gate) {
      if (battle.gates.some((g) => g.ownerId === shooter.id)) continue;
      const foes = tanks.filter((t) => t.alive && t.team !== shooter.team);
      if (!foes.length) continue;
      const dSelf = Math.hypot(im.x - shooter.x, im.y - shooter.y);
      const dFoe = Math.min(...foes.map((f) => Math.hypot(f.x - im.x, f.y - im.y)));
      const far = Math.min(...foes.map((f) => Math.abs(f.x - shooter.x)));
      // 1ターンでつながる（DECISIONS 382）：門の弾は手番を使わないので、敵から離れていれば遠近を問わず開く
      if (dSelf >= 30 && dSelf <= 160 && dFoe > 160 && far > 160) statusValue += GATE_AI_VALUE * WEAPONS.normal.warhead.damage * (battle.defOf(shooter).firepower ?? 1);
      continue;
    }
    // 使い魔（からくり砲台）：置いた所から狙える敵がいれば、続くターンに撃つ分の価値。
    // 置ける数（覚醒で2体）がいっぱいなら古いものが消えるので、その残りぶんを引く（毎ターン置けるので、置き直しは得な時だけ。DECISIONS 263）
    if (im.warhead.turret) {
      const tu = im.warhead.turret;
      const mine = battle.turrets.filter((q) => q.ownerId === shooter.id);
      if (mine.some((q) => Math.abs(q.x - im.x) < 40)) continue;
      const g = battle.terrain.firstSolidBelow(Math.max(0, Math.min(battle.terrain.width - 1, Math.floor(im.x))), Math.max(0, Math.floor(im.y) - 30));
      const tgt = battle.turretTarget({ team: shooter.team, x: im.x, y: g >= 0 ? g : im.y, range: tu.range });
      if (!tgt) continue;
      const dmg = battle.turretStats(shooter, tu, weaponId).damage * (1 + battle.turretAura(shooter.team));
      const full = mine.length >= battle.turretMax(shooter);
      const lost = full ? mine[0].turnsLeft * (battle.turretTarget(mine[0]) ? 1 : 0.3) : 0;
      // 1体目は一斉射撃（puppet_volley）の土台にもなるので高め（DECISIONS 259）
      // 使い魔は味方の手番の終わりに撃つ（DECISIONS 440）：本人の1手番に味方の数ほど。先のことなので少し割り引く
      const gain = Math.min(3, tu.turns) - lost;
      if (gain > 0) statusValue += dmg * battle.turretBoost(shooter.team) * (1 + gain * battle.turretPulseRate(shooter.team) * 0.45) * (mine.length === 0 ? 1.1 : 0.75);
      continue;
    }
    // 置いてある爆薬樽を爆風で起爆する（巻き込める敵へのダメージを加える。自分たちの被害も）
    if (im.warhead.blastRadius > 0 && im.passMult === undefined) {
      for (const k of kegs) {
        if (Math.hypot(k.x - im.x, k.y - 6 - im.y) > im.warhead.blastRadius + 12) continue;
        const kOwner = tanks[k.ownerId] ?? shooter;
        const blast = triggeredKeg(k.blast, kOwner.team === shooter.team);
        for (const t of tanks) {
          if (!t.alive) continue;
          const r = battle.hitFor(kOwner, t, k.x, k.y - 4, undefined, blast, 'powder_keg');
          if (r) dmgByTank.set(t.id, (dmgByTank.get(t.id) ?? 0) + r.damage);
        }
      }
    }
    // 壁（竜鱗の壁・蔓の壁など）：自分と射手の間、自分のすぐ前に建つなら守りの価値（DECISIONS 259・395）
    if (im.warhead.wall || im.warhead.vineWall) {
      const shooters = tanks.filter((t) => t.alive && t.team !== shooter.team && !isMeleeDef(battle.defOf(t)));
      const tgt = shooters.length ? shooters.reduce((a, c) => (Math.abs(a.x - shooter.x) < Math.abs(c.x - shooter.x) ? a : c)) : null;
      if (tgt) {
        const dir = Math.sign(tgt.x - shooter.x);
        const ahead = (im.x - shooter.x) * dir;
        if (ahead >= 25 && ahead <= 120 && Math.abs(im.y - shooter.y) < 60 && !battle.terrain.isSolid(Math.round(im.x), Math.round(im.y) - 40)) {
          statusValue += 180 + (shooter.hp < shooter.maxHp * 0.5 ? 80 : 0);
        }
      }
    }
    // 引き寄せ：寄せられる敵が多いほど（まとめて狙える）
    if (im.warhead.pull) {
      for (const t of tanks) {
        if (!t.alive || t.team === shooter.team || battle.defOf(t).flying || battle.defOf(t).boss) continue;
        if (Math.hypot(t.x - im.x, t.y - 8 - im.y) <= im.warhead.pull.radius) statusValue += 55;
      }
    }
    // 残る場：火・吹雪は中の敵、結界は中の仲間（場は次の手番から効く）（同じ場がすでにある所には重ねない）
    if (im.warhead.zone && !battle.zones.some((q) => q.team === shooter.team && q.kind === im.warhead.zone!.kind && Math.hypot(q.x - im.x, q.y - im.y) < q.radius)) {
      const z = im.warhead.zone;
      // 瘴気の雲は風に流される：だいたい一巡りぶん流れた先の真ん中で見る（DECISIONS 372）
      const zx = z.kind === 'miasma' && !battle.realtime ? im.x + (battle.wind * MIASMA.driftPerTurn * Math.min(6, tanks.filter((q) => q.alive).length)) / 2 : im.x;
      for (const t of tanks) {
        if (!t.alive || Math.hypot(t.x - zx, t.y - 8 - im.y) > z.radius) continue;
        const element = battle.defOf(t).fieldForm?.element;
        if (element === z.kind || (element === 'ice' && z.kind === 'frost')) {
          if (!battle.fieldFormOf(t) && t !== shooter) statusValue += t.team === shooter.team ? 110 : -110;
          continue; // 対応する場では凍結・滑落・継続ダメージを見込まない
        }
        if (z.kind === 'heal') {
          // 結界：数手番の回復（減ったHPの分まで）＋守りの羽
          if (t.team === shooter.team) statusValue += Math.min(t.maxHp - t.hp, z.amount * z.turns) * 0.9 + 90;
        } else if (z.kind === 'ice') {
          // 凍る大地：坂・崖の縁で滑り落ちる敵ほど価値が高い。味方が落ちる所には置かない
          const r = iceOutcome(battle, t);
          const v = r.fell ? 700 : Math.min(160, r.moved * 1.2) + 30 + (battle.defOf(t).boss ? 0 : 60); // 凍結のぶん +60
          statusValue += t.team === shooter.team ? -(r.fell ? 900 : r.moved * 1.5) : v;
        } else if (t.team !== shooter.team) statusValue += z.amount * Math.min(2, z.turns) * 0.6 + (z.kind === 'frost' ? 90 : 0);
      }
    }
    // 時の砂：範囲の仲間の手番を早め、敵を遅らせる
    if (im.warhead.timeWarp) {
      const tw = im.warhead.timeWarp;
      for (const t of tanks) {
        if (!t.alive || t.id === shooter.id || Math.hypot(t.x - im.x, t.y - 10 - im.y) > tw.radius) continue;
        statusValue += t.team === shooter.team ? tw.haste * 1.4 : tw.slow * 1.4;
      }
    }
    if (im.passMult !== undefined) {
      // 敵を貫いた当たり：その敵にだけ直撃
      const t = tanks[im.tankId!];
      const r = t?.alive ? battle.hitFor(shooter, t, im.x, im.y, im.tankId, im.warhead, weaponId, { dir: im.dir, preview: true }) : null;
      if (r) dmgByTank.set(t.id, (dmgByTank.get(t.id) ?? 0) + Math.round(r.damage * im.passMult));
      continue;
    }
    for (const t of tanks) {
      if (!t.alive) continue;
      const r = battle.hitFor(shooter, t, im.x, im.y, im.tankId, im.warhead, weaponId, { dir: im.dir, preview: true });
      if (!r) continue;
      dmgByTank.set(t.id, (dmgByTank.get(t.id) ?? 0) + r.damage);
      if (t.team !== shooter.team && r.damage < t.hp) {
        if (im.warhead.poison && !t.poison) statusValue += im.warhead.poison.turns * Math.min(im.warhead.poison.damage, t.hp - r.damage) * 0.6;
        if (im.warhead.snare) statusValue += im.warhead.snare.delay * 1.2;
        // 固有スキルの状態：眠り（手番を1回飛ばす）・移動封じ・脆弱
        if (im.warhead.sleep && !t.asleep && !battle.defOf(t).boss) {
          // 子守歌持ち（ハルモニア）は、眠らせた敵が飛ばす1手番の重さ（その敵の基本の一撃）と、起こす一撃の上乗せで見る。
          // 一律 220 では通常弾のダメージに負けて、子守歌をほとんど使わなかった（DECISIONS 687）
          const lb = battle.defOf(shooter).lullaby;
          const base = WEAPONS.normal.warhead.damage;
          statusValue += lb ? Math.max(220, base * battle.firepowerOf(t) * battle.defOf(shooter).armor * 0.8 + (lb - 1) * base * battle.firepowerOf(shooter)) : 220;
        }
        if (im.warhead.root && !t.rooted) statusValue += 60;
        // 凍結：動けなくなり、次の一撃 ×1.3（DECISIONS 370）
        if (im.warhead.freeze && im.warhead.snare && !t.frozen) statusValue += 60 + 40;
        if (im.warhead.vuln && !t.vuln) statusValue += 50;
        // 吹き飛ばし：足場の危ない所にいる敵ほど（落ちれば撃破）
        if (im.warhead.knockback && !battle.defOf(t).flying && !battle.defOf(t).boss) statusValue += positionSafety(battle.terrain, t.x, t.y) < -0.8 ? 160 : 40;
      }
    }
    for (const ct of battle.chainTargets(shooter, im.x, im.y, im.warhead, tanks)) dmgByTank.set(ct.id, (dmgByTank.get(ct.id) ?? 0) + battle.chainDamage(shooter, ct, im.warhead));
  }
  // 使い魔の挑発（DECISIONS 288）：敵の使い魔は爆風で壊れる。敵のAIは使い魔を優先して狙う（味方を守る盾役）
  let tauntValue = 0;
  if (battle.turrets.length) {
    for (const q of battle.turrets) {
      if (q.team === shooter.team) continue;
      // 深淵の軍勢（DECISIONS 480）：影の兵は狙われにくい（挑発の重みを下げる）
      const tk = q.kind === 'shadow' ? TURRET.shadowTaunt : 1;
      let hp = q.hp;
      for (const im of impacts) {
        if (im.kind === 'out' || !(im.warhead.blastRadius > 0 && im.warhead.damage > 0)) continue;
        if (Math.hypot(q.x - im.x, q.y - 8 - im.y) > im.warhead.blastRadius + 12) continue;
        const d = Math.min(hp, im.warhead.damage);
        hp -= d;
        tauntValue += d * TURRET.taunt * tk;
      }
      if (hp <= 0) tauntValue += TURRET.tauntKill * tk;
    }
  }
  // 運命のサイコロ：目の倍率の期待値は 1.5 倍
  const diceMult = weapon?.dice ? 1.5 : 1;
  for (const [id, d0] of dmgByTank) {
    const t = tanks[id];
    const d = d0 * diceMult;
    if (t.team === shooter.team) selfDmg += d;
    else {
      enemyDmg += Math.min(d, t.hp);
      if (d >= t.hp) killBonus += 500;
    }
  }
  // 当たる場合だけ、次の一撃の強化と守れるHPも考慮。変身中は場の再設置を急がない。
  const form = battle.defOf(shooter).fieldForm;
  if (form && weaponId === form.cast && enemyDmg > 0 && !battle.fieldFormOf(shooter)) {
    statusValue += enemyDmg * (form.attack - 1) * .5 + shooter.hp * (1 - form.taken) * .6;
  }
  // 大輪の花火（ヒバナ。DECISIONS 480）：1発で敵を何体も巻き込むほど強くなる分（戦闘と同じ倍率を、見込みのダメージに掛ける）
  const cb = battle.defOf(shooter).crowdBlast;
  if (cb) {
    const caught = [...dmgByTank.entries()].filter(([id, d]) => d > 0 && tanks[id]?.team !== shooter.team).length;
    if (caught >= 2) enemyDmg *= cb[Math.min(caught, 4) - 2];
  }
  // 磁力崩し（マグナ。DECISIONS 497）：巻き込む磁力の印の敵の数で威力が上がる分
  const mc = impacts.find((im) => im.warhead.magnetCrush)?.warhead.magnetCrush;
  if (mc) {
    const marked = [...dmgByTank.entries()].filter(([id, d]) => d > 0 && tanks[id]?.team !== shooter.team && tanks[id]?.magnet).length;
    if (marked > 0) enemyDmg *= crushMult(mc, marked);
  }
  // 再燃（イグニス。DECISIONS 506）：自分の減ったHPの割合で威力が上がる分
  const rk = impacts.find((im) => im.warhead.rekindle)?.warhead.rekindle;
  if (rk && shooter.maxHp > 0) enemyDmg *= 1 + rk * battle.rekindleLoss(shooter);
  // 支援の価値：回復量（瀕死の味方ほど重視）と攻撃強化
  let support = 0;
  // 吸命：自分の減ったHPを、与えるダメージの一部で取り戻す
  const drain = impacts.find((im) => im.warhead.drain)?.warhead;
  if (drain?.drain) {
    support += Math.min(shooter.maxHp - shooter.hp, enemyDmg * drain.drain) * 0.9;
    if (drain.allyDrain) support += (battle.drainGift(shooter, enemyDmg, drain.allyDrain)?.amount ?? 0) * 0.9;
  }
  for (const im of impacts) {
    const wh = im.warhead;
    // 盾：まだ盾の無い仲間に
    if (wh.shield) {
      for (const t of tanks) {
        if (!t.alive || t.team !== shooter.team || (t.shield ?? 0) > 0) continue;
        if (Math.hypot(t.x - im.x, t.y - 8 - im.y) <= wh.shield.radius) support += wh.shield.amount * (t.hp < t.maxHp * 0.4 ? 1.2 : t.hp < t.maxHp * 0.7 ? 0.9 : 0.5);
      }
    }
    // 祓い返し（DECISIONS 364）：祓える仲間の状態の重さ（移した先の敵にも同じだけ効く）
    if (wh.purgeReturn) {
      for (const a of battle.purgeable(shooter, wh.purgeReturn.radius)) {
        const v = (a.poison ? Math.min(a.hp, a.poison.damage * a.poison.turns) : 0) + (a.asleep ? 200 : 0) + (a.slow ? 70 : 0) + (a.frozen ? 40 : 0) + (a.rooted ? 50 : 0);
        support += v * 1.6;
      }
    }
    // 弾の改造（テオ。DECISIONS 396）：近くの撃つ仲間（本人以外）の次の一発が強くなる
    if (wh.ammoMod) {
      for (const t of tanks) {
        if (!t.alive || t.team !== shooter.team || t.id === shooter.id || t.mob || t.ammoMod || isMeleeDef(battle.defOf(t))) continue;
        if (Math.hypot(t.x - im.x, t.y - 8 - im.y) <= wh.ammoMod.radius) support += 170 * battle.defOf(t).firepower;
      }
    }
    // 決闘（ロッテ。DECISIONS 396）：直撃した敵（決闘していない）を相手にする。相手の移動を封じ、ほかの仲間への攻撃を軽減する
    if (wh.duel && im.kind === 'tank' && im.tankId !== undefined) {
      const f = tanks[im.tankId];
      if (f?.alive && f.team !== shooter.team && !f.duel && !f.mob) support += 90 + 110 * battle.defOf(f).firepower;
    }
    if (!wh.heal && !wh.buff) continue;
    for (const t of tanks) {
      if (!t.alive || t.team !== shooter.team) continue;
      const dist = Math.hypot(t.x - im.x, t.y - 8 - im.y);
      if (wh.heal && dist <= wh.heal.radius) {
        const amount = Math.min(t.maxHp - t.hp, wh.heal.amount);
        support += amount * (t.hp < t.maxHp * 0.4 ? 1.6 : 1.1);
        // 状態異常を消す（桜吹雪の祝福など）：毒・移動封じ・眠りのどれかがあれば（戦闘本体の cleanse と同じ）
        if (wh.cleanse && (t.poison || t.rooted || t.rootedTurn || t.asleep)) support += 120;
      }
      // 号令などの強化：次の数回の攻撃の上乗せ分＋手番が早まる分（DECISIONS 259：以前は一律70で、ほとんど使われなかった）
      if (wh.buff && dist <= wh.buff.radius && !(t.buff && t.buff.attack >= wh.buff.attack)) {
        // 師の教えを自分だけに使い続けず、味方の大技と再使用を優先。
        if (wh.buff.blast && t.id === shooter.id) continue;
        if (wh.buff.cdCut) support += 90 * Math.min(wh.buff.cdCut, Math.max(0, ...Object.values(t.turnCd ?? {})));
        if (wh.buff.blast) support += 160;
        const acts = wh.buff.actions + (battle.defOf(shooter).buffActionsAdd ?? 0);
        support += 180 * battle.defOf(t).firepower * (wh.buff.attack - 1) * acts + (wh.buff.haste ?? 0);
      }
    }
  }
  return { score: enemyDmg + killBonus + support + statusValue + blinkValue + tauntValue - selfDmg * 1.6, expectedDamage: enemyDmg + tauntValue * 0.5, selfDamage: selfDmg, impacts };
}

/** 着弾後に敵が奈落へ落ちるか（地形を複製して実際に削り、落下をシミュレーション） */
function checkFallKill(battle: Battle, shooter: TankState, impacts: TracedImpact[]): { kills: number; undermined: number } {
  const def = battle.defOf(shooter);
  const terrain = battle.terrain.clone();
  for (const im of impacts) {
    if (im.kind === 'out') continue;
    terrain.carve(im.x, im.y, im.warhead.craterRadius * def.craterMult, im.warhead.craterShape, def.rockBreaker ? 1 : im.warhead.rockPower);
  }
  let kills = 0;
  let undermined = 0;
  for (const e of battle.enemiesOf(shooter)) {
    if (battle.defOf(e).flying) continue; // 飛行ユニットは落ちない
    const b = cloneTank(e);
    const y0 = b.y;
    for (let i = 0; i < 480; i++) {
      if (settleStep(b, terrain, FIXED_DT)) {
        kills++;
        break;
      }
      if (b.grounded && i > 2) break;
    }
    if (!b.fellOut) undermined += Math.max(0, b.y - y0);
  }
  return { kills, undermined };
}

/** 生成器を最後まで回す（同じ計算を一度に済ませる。シミュレーション・テスト用） */
function drain<T>(g: Generator<void, T>): T {
  let r = g.next();
  while (!r.done) r = g.next();
  return r.value;
}

export function searchShots(battle: Battle, shooter: TankState, profile: AiProfile, rng: Rng): ShotCandidate[] {
  return drain(searchShotsGen(battle, shooter, profile, rng));
}

/**
 * 戦場の仕掛けを使う狙い（DECISIONS 477）：樽を撃てば、樽の近くの敵に大爆発が届く。岩棚を崩せば、上の敵が落ちる。
 * 自分が爆発に入るなら引く。AIも同じ物理で弾道を予測している（樽に当たって止まる・結晶で跳ね返る・突風で流れる）。
 */
function propBonus(battle: Battle, me: TankState, tanks: TankState[], impacts: readonly TracedImpact[]): number {
  let bonus = 0;
  const used = new Set<number>();
  for (const im of impacts) {
    for (const q of battle.props) {
      if (!q.alive || used.has(q.id)) continue;
      const d = Math.hypot(Math.max(q.x - im.x, 0, im.x - (q.x + q.w)), Math.max(q.y - im.y, 0, im.y - (q.y + q.h)));
      if (q.kind === 'barrel' && d <= im.warhead.blastRadius + 6) {
        used.add(q.id);
        const cx = q.x + q.w / 2;
        const cy = q.y + q.h - 4;
        const R = PROPS.barrel.blast.blastRadius;
        for (const t of tanks) {
          if (!t.alive) continue;
          const dd = Math.hypot(t.x - cx, t.y - 10 - cy);
          if (dd > R + 8) continue;
          const v = PROPS.barrel.blast.damage * (1 - (dd / (R + 8)) * 0.5);
          if (t.team !== me.team) bonus += v;
          else if (t.id === me.id) bonus -= v * 1.6;
        }
      } else if (q.kind === 'ledge' && d <= Math.max(PROPS.ledge.hit, im.warhead.craterRadius)) {
        used.add(q.id);
        for (const t of tanks) {
          if (!t.alive || Math.abs(t.y - q.y) > 4 || t.x < q.x - 4 || t.x > q.x + q.w + 4) continue;
          bonus += t.team !== me.team ? 260 : t.id === me.id ? -400 : -150;
        }
      }
    }
  }
  return bonus;
}

/** 射撃の探索。弾を1発試すごとに yield する（画面を止めないよう、数フレームに分けて考えられる。DECISIONS 322） */
function* searchShotsGen(battle: Battle, shooter: TankState, profile: AiProfile, rng: Rng, mult = 1): Generator<void, ShotCandidate[]> {
  const aStep = profile.angleStep * mult;
  const pStep = profile.powerStep * mult;
  const def = battle.defOf(shooter);
  const ws = def.windScale ?? 1;
  const tanks = battle.tanks.map(cloneTank);
  const me = tanks[shooter.id];
  me.x = shooter.x;
  me.y = shooter.y;
  me.slope = shooter.slope;
  const env: PhysicsEnv = battle.env(tanks);
  const enemies = tanks.filter((t) => t.alive && t.team !== shooter.team);
  if (enemies.length === 0) return [];
  const nearest = enemies.reduce((a, b) => (Math.abs(a.x - me.x) < Math.abs(b.x - me.x) ? a : b));
  const facing: 1 | -1 = nearest.x >= me.x ? 1 : -1;
  const all: (ShotCandidate & { impacts: TracedImpact[] })[] = [];
  const angleJitter = rng.range(0, aStep);
  // 敵が自分より下にいるときは、斜め下（-40°まで）も探す
  const below = enemies.some((e) => e.y > me.y + 30);
  const angleFrom = below ? -40 : 8;
  for (const weaponId of def.weapons) {
    const actual = battle.weaponFor(me, weaponId);
    if (isSwordMove(actual) || actual.instant || actual.cast) continue;
    // クールダウン中のわざは使えない（ターン制）
    if (battle.fieldLock(shooter, weaponId) || (!battle.realtime && battle.turnCdLeft(shooter, weaponId) > 0)) continue;
    // スタミナが足りないわざは使えない（DECISIONS 407。二度撃ち・星門の2発目は使わない）
    if (!battle.mustShoot && !battle.canAfford(shooter, weaponId)) continue;
    if (WEAPONS[weaponId].carry && !carryAlly(me, tanks)) continue;
    // 星門の2発目：門の弾はもう撃てない（DECISIONS 383）
    if (battle.mustShoot && WEAPONS[weaponId].warhead.gate) continue;
    // 回復・強化弾は後ろの味方にも撃てるよう、両方向を探索する
    const wh = actual.warhead;
    const facings: (1 | -1)[] = actual.breath || wh.heal || wh.buff || wh.ammoMod || wh.shield || wh.zone?.kind === 'heal' ? [1, -1] : [facing];
    // 真っ直ぐな弾は強さに関係なく全速で飛ぶ（DECISIONS 254）。強さは届く距離だけに効き、100 ならどこまでも届く（DECISIONS 503）ので 100 だけ調べる（DECISIONS 322）
    const pFrom = isStraightShot(actual) ? 100 : 25;
    for (const fc of facings)
    for (let angle = (actual.breath ? -40 : angleFrom) + angleJitter; angle <= 88; angle += aStep) {
      for (let power = pFrom; power <= 100; power += pStep) {
        if (!aiShotOk(angle, power, weaponId)) continue;
        const tr = simulateShot(env, makeProjectile(battle, me, weaponId, angle, power, fc, ws));
        const ev = evaluateImpacts(battle, me, tanks, tr.impacts, weaponId);
        ev.score += linkBonus(new Set(tr.links.map((l) => l.tankId)).size, ev, !!battle.defOf(shooter).monster);
        if (battle.props.length) ev.score += propBonus(battle, me, tanks, tr.impacts);
        all.push({ weaponId, facing: fc, angle, power, score: ev.score, expectedDamage: ev.expectedDamage, selfDamage: ev.selfDamage, fallKill: false, impacts: tr.impacts });
        yield;
      }
    }
  }
  // 着弾点が敵に近いものを優先して上位候補を詳細評価
  const proximity = (c: { impacts: TracedImpact[] }) => {
    let best = Infinity;
    for (const im of c.impacts) for (const e of enemies) best = Math.min(best, Math.hypot(im.x - e.x, im.y - (e.y - 6)));
    return best;
  };
  for (const c of all) if (c.score <= 0) c.score = -proximity(c) * 0.05 - c.selfDamage * 1.6;
  // 詳しく調べる候補：次回行動順の重みを掛けた点で並べ、わざごとに上位3つは必ず残す（安いわざが埋もれないように）
  const dwCache = new Map<WeaponId, number>();
  const dw = (id: WeaponId) => {
    let v = dwCache.get(id);
    if (v === undefined) dwCache.set(id, (v = Math.pow(200 / battle.delayFor(me, true, battle.weaponFor(me, id)), profile.delayWeight)));
    return v;
  };
  const weighted = (c: { score: number; weaponId: WeaponId }) => (c.score > 0 ? c.score * dw(c.weaponId) : c.score);
  all.sort((a, b) => weighted(b) - weighted(a));
  const top = all.slice(0, 14);
  for (const wid of new Set(all.map((c) => c.weaponId))) {
    for (const c of all.filter((x) => x.weaponId === wid && x.score > 0).slice(0, 3)) if (!top.includes(c)) top.push(c);
  }
  for (const c of top) {
    const weapon = battle.weaponFor(me, c.weaponId);
    if (profile.fallKillCheck) {
      const fk = checkFallKill(battle, me, c.impacts);
      if (fk.kills > 0) {
        c.fallKill = true;
        c.score += 900 * fk.kills;
      }
      c.score += Math.min(60, fk.undermined) * 2; // 地形破壊効果（敵の足場を崩す）
    }
    if (profile.robustness) {
      // 命中可能性：角度・パワーの微小なズレに対する期待値の安定性
      let sum = 0;
      let n = 0;
      for (const [da, dp] of [[-1, 0], [1, 0], [0, -1.5], [0, 1.5]] as const) {
        const tr = simulateShot(env, makeProjectile(battle, me, c.weaponId, c.angle + da, c.power + dp, c.facing, ws));
        const e2 = evaluateImpacts(battle, me, tanks, tr.impacts, c.weaponId);
        sum += e2.score + linkBonus(new Set(tr.links.map((l) => l.tankId)).size, e2, !!battle.defOf(shooter).monster);
        n++;
        yield;
      }
      c.score = c.score * 0.55 + (sum / n) * 0.45;
    }
    // 次回行動順：ディレイが大きい武器ほど割り引く
    const delay = battle.delayFor(me, true, weapon);
    c.score *= Math.pow(200 / delay, profile.delayWeight);
    // クールダウンの長いわざは、使うと次の手番から使えなくなるので少しだけ割り引く（小さな当たりに大技を使わない）
    if (!battle.realtime) c.score *= 1 - 0.06 * battle.turnCooldown(weapon);
  }
  // 押すだけの固有スキル（月夜・雷雲・聖域）：狙わないので、効きそうな量を見積もって候補に入れる
  for (const wid of def.weapons) {
    const w = battle.weaponFor(shooter, wid);
    if (!w.instant || (!battle.realtime && !battle.usable(shooter, wid))) continue;
    const v = instantValue(battle, shooter, w.instant.kind) * (battle.realtime ? 1 : 1 - 0.06 * battle.turnCooldown(w));
    if (v > 0) top.push({ weaponId: wid, facing, angle: shooter.angle, power: shooter.power, score: v, expectedDamage: 0, selfDamage: 0, fallKill: false, impacts: [] });
  }
  // 押すだけのわざ（一斉射撃・アンコール。DECISIONS 195）
  for (const wid of def.weapons) {
    const w = battle.weaponFor(shooter, wid);
    if (!w.cast || (!battle.realtime && !battle.usable(shooter, wid))) continue;
    let v = castValue(battle, shooter, w.cast) * (battle.realtime ? 1 : 1 - 0.06 * battle.turnCooldown(w));
    // 燃え上がる命は攻撃権を使わない。強化後に撃てる弾まで含めて、今すぐ撃つ場合と比べる。
    if (!battle.realtime && w.cast === 'lifeFlame' && w.freeAction && v > 0) {
      const shot = top.reduce((best,c) => c.expectedDamage > 0 ? Math.max(best,c.score) : best, 0);
      if (shot > 0) v += shot;
    }
    if (v > 0) top.push({ weaponId: wid, facing, angle: shooter.angle, power: shooter.power, score: v, expectedDamage: w.cast === 'hail' ? v : 0, selfDamage: 0, fallKill: false, impacts: [] });
  }
  // わざの散らし（DECISIONS 259）：直前に使ったわざは少し下げ、基本のわざ以外は少し上げる。
  // 点が近ければ（8割くらいまで）固有のわざも使う。大きく劣るわざは選ばない
  if (def.weapons.length > 1) {
    for (const c of top) {
      if (c.score <= 0) continue;
      if (c.weaponId === shooter.lastWeaponId) c.score *= AI_VARIETY.repeat;
      else if (c.weaponId !== def.weapons[0]) c.score *= AI_VARIETY.special;
    }
  }
  top.sort((a, b) => b.score - a.score);
  return top.map(({ impacts: _i, ...rest }) => rest);
}

/** 一斉射撃・アンコールの見積もり（点はダメージと同じくらいの大きさ） */
export function castValue(battle: Battle, me: TankState, cast: CastKind): number {
  if (cast === 'hail') {
    if (battle.fieldLock(me, 'blizzard')) return 0;
    const w = battle.weaponFor(me, 'blizzard');
    return battle.hailTargets(me, w).reduce((sum, o) => {
      const hit = battle.hitFor(me, o, o.x, o.y - 8, o.id, w.warhead, w.id, { preview: true });
      const damage = Math.max(0, (hit?.damage ?? 0) - (o.shield ?? 0));
      return sum + Math.min(damage, o.hp) + (damage >= o.hp ? 250 : 0) + w.warhead.zone!.amount * .5;
    }, 0);
  }
  if (cast === 'bloom') {
    let value = 0, seeds = 0;
    for (const t of battle.bloomTargets(me)) {
      const hit = Math.max(0, battle.bloomDamage(me, t) - (t.shield ?? 0));
      value += Math.min(t.hp, hit) + (hit >= t.hp ? 250 : 0);
      seeds += t.flowerSeeds?.[me.team] ?? 0;
    }
    return value + Math.min(me.maxHp - me.hp, battle.bloomRecovery(me, seeds)) * 0.9;
  }
  if (cast === 'volley' || cast === 'grandVolley') {
    // 狙える敵がいる使い魔の数×1発のダメージ（大一斉射撃は味方全員の使い魔・1.3倍。DECISIONS 264）
    const k = cast === 'grandVolley' ? (WEAPONS.grand_finale.volleyMult ?? 1) : 1;
    const aura = 1 + battle.turretAura(me.team);
    let v = 0;
    for (const q of battle.turrets) {
      if ((cast === 'volley' ? q.ownerId !== me.id : q.team !== me.team) || !battle.turretTarget(q)) continue;
      v += q.damage * aura * k * 1.1;
    }
    return v;
  }
  if (cast === 'wrathBurst') {
    // 逆鱗解放（DECISIONS 378）：周りの敵に溜めた量 ×1.5。使わなければ次の一撃1体に乗るので、その分を引く
    const stored = me.wrath ?? 0;
    if (stored <= 0) return 0;
    const r = WEAPONS.wrath_burst.warhead.blastRadius;
    // 減ったHPの上乗せ（ガルド。DECISIONS 439）
    const ws = battle.statSkillFor(me, 'wrath_burst', 'missingHp');
    const burst = stored * WRATH_BURST_MULT + (ws ? battle.statSkillFlat(me, ws) : 0);
    let v = 0;
    for (const o of battle.tanks) {
      if (!o.alive || o.team === me.team || Math.hypot(o.x - me.x, o.y - me.y) > r) continue;
      v += Math.min(o.hp, burst) * (o.hp <= burst ? 1.4 : 1);
    }
    return Math.max(0, v - stored * 0.5);
  }
  if (cast === 'soulChain') {
    // 魂の鎖（DECISIONS 378）：まだ刻印の無い敵の数。弱った敵（倒れて影になりやすい）ほど高い
    let v = 0;
    const chain = battle.weaponFor(me, 'soul_chain');
    const damage = chain.warhead.damage * battle.firepowerOf(me) * battle.skillPower(me, chain.id);
    for (const o of battle.soulChainTargets(me, chain)) {
      v += Math.min(o.hp, Math.max(0, damage * battle.defOf(o).armor - (o.shield ?? 0)));
      if (o.soulMark?.sourceId !== me.id) v += 90 + (o.hp < o.maxHp * 0.4 ? 140 : 0);
    }
    return v;
  }
  if (cast === 'rescue') {
    // 天翼の救援（DECISIONS 378）：危ない仲間ほど、その近くに敵が多いほど高い。遠くの仲間なら肩代わりも効くようになる
    const a = battle.rescueTarget(me);
    if (!a) return 0;
    const lost = 1 - a.hp / a.maxHp;
    if (lost < 0.35) return 0;
    const foes = battle.tanks.filter((o) => o.alive && o.team !== me.team && Math.hypot(o.x - a.x, o.y - a.y) < 160).length;
    const far = Math.abs(a.x - me.x) > (battle.defOf(me).intercept ?? 0) ? 1 : 0.5;
    return lost * 500 * far + foes * WEAPONS.wing_rescue.warhead.damage;
  }
  if (cast === 'abyss') {
    // 深淵の号令（ヴァルゼス。DECISIONS 377）：影が今撃つ1発＋爆発で巻き込む敵。そのかわり残りの手番で撃てた分を失う
    const wh = battle.weaponFor(me, 'abyss_call').warhead;
    // 最大HPの上乗せ（ヴァルゼス。DECISIONS 439）
    const as = battle.statSkillFor(me, 'abyss_call', 'maxHp');
    const boom = wh.damage * battle.firepowerOf(me) + (as ? battle.statSkillFlat(me, as) : 0);
    let v = 0;
    // 深淵の軍勢（DECISIONS 480）：影がいなければ影の騎士を呼ぶ。呼んだ影が残りの手番で撃つ分＋盾になる分
    const r = battle.defOf(me).soulReap;
    if (r && !battle.turrets.some((q) => q.ownerId === me.id && q.kind === 'shadow')) {
      const per = battle.shadowDamage(TANKS[ABYSS_ARMY.src], me) * battle.firepowerOf(me);
      return Math.min(ABYSS_ARMY.count, r.max) * (per * Math.min(r.life ?? 6, 6) * 0.35 + 150);
    }
    for (const q of battle.turrets) {
      if (q.ownerId !== me.id || q.kind !== 'shadow') continue;
      if (battle.turretTarget(q)) v += q.damage * 1.1;
      for (const o of battle.tanks) {
        if (!o.alive || o.team === me.team || Math.hypot(o.x - q.x, o.y - 8 - (q.y - 12)) > wh.blastRadius) continue;
        v += Math.min(o.hp, boom) * 1.2;
        // 深淵の軍勢（DECISIONS 480）：爆発で倒せば新しい影が立つ（ボスはならない）
        if (o.hp <= boom && !battle.defOf(o).boss) v += 250;
      }
      v -= q.damage * Math.max(0, Math.min(q.turnsLeft, 6) - 1) * 0.3;
    }
    return Math.max(0, v);
  }
  if (cast === 'tune') {
    // からくり整備：減ったHPと、もう1ターン撃てる分（狙える敵がいる使い魔だけ高め）。1ターンに pulseRate 回撃つ
    if (!battle.turrets.some(q => q.team === me.team)) return 0;
    const ally = battle.rescueTarget(me) ?? me;
    let v = Math.max(0, Math.round(ally.maxHp * TEAM_PLAY.tuneShield) - (ally.shield ?? 0)) * 0.6;
    for (const q of battle.turrets) {
      if (q.team !== me.team) continue;
      v += (q.maxHp - q.hp) * 0.4 + q.damage * battle.turretPulseRate(q.team) * (battle.turretTarget(q) ? 0.45 : 0.15);
    }
    const boost = lvBonus(TUNE_BOOST, battle.skillLevel(me, 'tune_up'), battle.starSkillMult(me));
    const { shooters, mult, extra } = battle.commandVolley(me, battle.weaponFor(me, 'tune_up'));
    return v + shooters.reduce((sum, q) => sum + q.damage, 0) * (mult + extra) * (1 + battle.turretAura(me.team)) * Math.max(boost, battle.turretBoost(me.team));
  }
  if (cast === 'familiarBoost') {
    // 号令そのものの初撃と、後の通常射撃で増える分を分けて評価する。
    const w = battle.weaponFor(me, 'grand_finale');
    const fb = w.familiarBoost!;
    const already = battle.turretBoosts.some((b) => b.ownerId === me.id);
    if (already) return 0;
    const aura = 1 + battle.turretAura(me.team);
    const before = battle.turretBoost(me.team);
    const boost = Math.max(before, lvBonus(fb.mult, battle.skillLevel(me, w.id), battle.starSkillMult(me)));
    const { shooters, mult, extra } = battle.commandVolley(me, w);
    let v = 0;
    for (const q of shooters) {
      const rate = q.kind === 'shadow' ? 1 : battle.turretPulseRate(me.team);
      v += q.damage * aura * (boost * (mult + extra) + (boost - before) * Math.min(fb.turns, q.turnsLeft) * rate * 0.5);
    }
    return v;
  }
  if (cast === 'teamShield') {
    // 誓いの盾（DECISIONS 438）：盾がまだない味方ごとに、HPが減っているほど・近くに敵がいるほど高い
    const amount = battle.teamShieldAmount(me);
    let v = 0;
    for (const a of battle.tanks) {
      if (!a.alive || a.team !== me.team || a.mob || a.dormant || (a.shield ?? 0) >= amount * 0.5) continue;
      const near = battle.tanks.filter((t) => t.alive && t.team !== me.team && Math.abs(t.x - a.x) < 420).length;
      const hurt = 1 - a.hp / a.maxHp;
      v += amount * (0.2 + hurt * 0.8 + near * 0.08);
    }
    return v;
  }
  if (cast === 'selfShield') {
    // 糸の守り：もう盾があれば使わない。HPが減っているほど・近くに敵がいるほど高い
    if ((me.shield ?? 0) > 0) return 0;
    const near = battle.tanks.filter((t) => t.alive && t.team !== me.team && Math.abs(t.x - me.x) < 420).length;
    const hurt = 1 - me.hp / me.maxHp;
    const w = battle.weaponFor(me, 'puppet_guard');
    const { shooters, mult, extra } = battle.commandVolley(me, w);
    const shot = shooters.reduce((sum, q) => sum + q.damage, 0) * (mult + extra) * (1 + battle.turretAura(me.team)) * battle.turretBoost(me.team);
    return shot + (w.selfShield ?? 0) * (0.25 + hurt * 0.9 + near * 0.12);
  }
  if (cast === 'lifeFlame') {
    // 燃え上がる命（イグニス。DECISIONS 480）：もう強化中か、HPが少ない（燃やすと危ない）なら使わない。
    // 敵がいて、HPに余裕があるほど高い（このあとの2回の攻撃が強くなる分）
    if ((me.buff?.attack ?? 1) > 1.05) return 0;
    const w = battle.weaponFor(me, 'life_flame');
    const lf = w.lifeFlame;
    if (!lf) return 0;
    const hpRate = me.hp / me.maxHp;
    if (hpRate < lf.self + 0.3) return 0;
    const foes = battle.tanks.filter((t) => t.alive && t.team !== me.team).length;
    if (!foes) return 0;
    return 260 * battle.defOf(me).firepower * (lf.attack - 1) * 2 * Math.min(1, (hpRate - 0.3) * 2.5) + 120;
  }
  if (cast === 'banner') {
    // 軍旗の号令（レオナ。DECISIONS 480）：いま隣にいる仲間の数（1人目は号令なしでももらえるので、2人目からが上乗せ）
    const w = battle.weaponFor(me, 'banner_call');
    const n = battle.flagTargets(me).length;
    if (!w.bannerCall || n === 0) return 0;
    const extra = Math.max(0, Math.min(n, w.bannerCall.count) - 1);
    const mates = battle.flagTargets(me).slice(0, w.bannerCall.count);
    const fp = mates.reduce((a, t) => a + battle.defOf(t).firepower, 0) / Math.max(1, mates.length);
    return (extra * 380 + mates.length * 260 * (w.bannerCall.attack - 1)) * fp + (extra > 0 ? 60 : 0);
  }
  // アンコール：もう一度動ける仲間の1手番の値打ち（攻撃役ほど高い）。仲間が弱っていれば少し下げる
  const a = battle.encoreTarget(me);
  if (!a) return 0;
  // （もう一度動く分＋次の一撃の上乗せ。撃つわざの点と並ぶよう大きめに）
  const w = battle.weaponFor(me, 'encore');
  return 420 * battle.defOf(a).firepower * (w.encoreBuff ?? 1) * (0.6 + 0.4 * (a.hp / a.maxHp));
}

/** 押すだけの固有スキルの見積もり（点はダメージと同じくらいの大きさ） */
export function instantValue(battle: Battle, me: TankState, kind: 'night' | 'storm' | 'sanctuary'): number {
  if (battle.fields.some((f) => f.ownerId === me.id && f.kind === kind)) return 0;
  const foes = battle.tanks.filter((t) => t.alive && t.team !== me.team).length;
  const mates = battle.tanks.filter((t) => t.alive && t.team === me.team && t.id !== me.id);
  // 撃つわざの点（倒せる見込み・地形なども足される）と並べられるよう、続くターンの分も見込んで大きめに
  // 雷雲：すぐの1回＋本人の手番2回のあいだ誰の手番でも落ちる（DECISIONS 284。先の分は割り引く）
  if (kind === 'storm') return Math.min(FIELD_PULSE.stormTargets, foes) * FIELD_PULSE.stormDamage * (battle.realtime ? REALTIME.PULSE_SHARE : 1) * (1 + 2 * (battle.realtime ? 1 : battle.pulseRate()) * 0.45);
  if (kind === 'night') return mates.length * 320;
  // 聖域：まわり130の仲間の減ったHPと、守り
  let v = 0;
  for (const a of [me, ...mates]) if (Math.abs(a.x - me.x) <= 130 && Math.abs(a.y - me.y) <= 130) {
    v += Math.min(330, a.maxHp - a.hp) * 1.2 + 140;
    // 不死の聖域（DECISIONS 480）：まだ耐えていない仲間が弱っているほど、倒れる一撃を耐えられる値打ちが高い
    if (!a.sanctuarySaved && a.undyingBy === undefined) v += 150 + 360 * (1 - a.hp / a.maxHp);
  }
  // 中の敵を焼く分（誰の手番でも。DECISIONS 294）
  const near = battle.tanks.filter((t) => t.alive && t.team !== me.team && Math.abs(t.x - me.x) <= 130 && Math.abs(t.y - me.y) <= 130).length;
  v += near * FIELD_PULSE.sanctuarySmite * (battle.realtime ? 1 : battle.pulseRate()) * 1.5;
  return v;
}

/** 細かい角度・パワーで最良候補の周辺を再探索 */
function* refineGen(battle: Battle, shooter: TankState, c: ShotCandidate, step: number, out?: { gain: number }): Generator<void, ShotCandidate> {
  const tanks = battle.tanks.map(cloneTank);
  const env: PhysicsEnv = battle.env(tanks);
  let best = c;
  let bestScore = -Infinity;
  let base = -Infinity;
  const straight = isStraightShot(battle.weaponFor(shooter, c.weaponId)); // 強さで弾道が変わらない（DECISIONS 322）
  for (let da = -step; da <= step; da += step / 3) {
    for (let dp = straight ? 0 : -step; dp <= (straight ? 0 : step); dp += step / 3) {
      const angle = Math.max(-45, Math.min(90, c.angle + da));
      const power = Math.max(5, Math.min(100, c.power + dp));
      if (!aiShotOk(angle, power, c.weaponId)) continue;
      const tr = simulateShot(env, makeProjectile(battle, shooter, c.weaponId, angle, power, c.facing, battle.defOf(shooter).windScale ?? 1));
      const ev = evaluateImpacts(battle, shooter, tanks, tr.impacts, c.weaponId);
      ev.score += linkBonus(new Set(tr.links.map((l) => l.tankId)).size, ev, !!battle.defOf(shooter).monster);
      if (Math.abs(da) < 1e-9 && Math.abs(dp) < 1e-9) base = ev.score;
      if (ev.score > bestScore) {
        bestScore = ev.score;
        best = { ...c, angle, power, expectedDamage: ev.expectedDamage, selfDamage: ev.selfDamage };
      }
      yield;
    }
  }
  if (out) out.gain = bestScore > 0 && Number.isFinite(base) ? bestScore - base : 0;
  return bestScore > 0 ? best : c;
}

/**
 * AIの行動決定。複数の角度・パワー・武器（・移動位置）を同じ物理でシミュレーションし、
 * 期待ダメージ・命中可能性・地形破壊・落下撃破・自爆リスク・次回行動順・移動後の安全性で評価する。
 */
/** 跳ねる弾を持つ敵の数（DECISIONS 301） */
function bounceFoes(battle: Battle, me: TankState): number {
  let n = 0;
  for (const t of battle.tanks) if (t.alive && t.team !== me.team && battle.defOf(t).weapons.some((w) => WEAPONS[w].behavior === 'bounce')) n++;
  return n;
}

/**
 * 固まる危なさ：敵が跳ねる弾を持つとき、味方と跳ね移りの届く距離にいると、まとめて当てられる（DECISIONS 301）。
 * 近くの味方1人・跳ねる弾を持つ敵1人（2人まで）ごとに CLUSTER_RISK 点引く（連鎖の後押し 35 点より少し小さい）。
 */
export const CLUSTER_RISK = 20;
export function clusterRisk(battle: Battle, me: TankState, x: number, y: number): number {
  const foes = Math.min(2, bounceFoes(battle, me));
  if (!foes) return 0;
  let near = 0;
  for (const al of battle.tanks) {
    if (!al.alive || al.team !== me.team || al.id === me.id) continue;
    if (Math.hypot(al.x - x, al.y - y) <= BOUNCE_HOP_RANGE) near++;
  }
  return near * foes * CLUSTER_RISK;
}

/**
 * 隊長の旗（DECISIONS 480）：隊長の隣に立つ価値。隊長の手番の終わりに隣にいれば、すぐもう1回動ける。
 * 隊長本人は、隣に仲間がいる所（攻撃役ほど高い）。点は撃つわざと同じくらいの大きさ
 */
const FLAG_AI = { gap: 45, value: 230 };
/**
 * 陣取りの拠点の価値（DECISIONS 496）：まだ自分の組のものでない拠点の中に立つ価値が一番高く、
 * 自分の拠点を守って立つのも少し価値がある。拠点の外でも、取りに行く拠点に近いほど少し価値（遠くから歩いて寄るため）。
 */
const BASE_AI = { take: 90, hold: 35, near: 70, nearRange: 800 };
function baseBonus(battle: Battle, me: TankState, x: number, y: number): number {
  if (!battle.bases.length || me.mob) return 0;
  let v = 0;
  for (const b of battle.bases) {
    const inside = Math.abs(x - b.x) <= CONQUEST.radius * 0.8 && Math.abs(y - b.y) <= CONQUEST.height;
    const mine = b.owner === me.team;
    // 自分の組の誰かがもう守っていれば、守りに重ねて立つ価値は低い
    const guarded = mine && battle.tanks.some((u) => u.alive && u.id !== me.id && u.team === me.team && Math.abs(u.x - b.x) <= CONQUEST.radius && Math.abs(u.y - b.y) <= CONQUEST.height);
    if (inside) v = Math.max(v, mine ? (guarded ? 5 : BASE_AI.hold) : BASE_AI.take);
    else if (!mine) v = Math.max(v, BASE_AI.near * Math.max(0, 1 - Math.abs(x - b.x) / BASE_AI.nearRange));
  }
  return v;
}

function flagBonus(battle: Battle, me: TankState, x: number, y: number): number {
  const md = battle.defOf(me);
  let v = 0;
  for (const al of battle.tanks) {
    if (!al.alive || al.team !== me.team || al.id === me.id || al.mob || al.dormant) continue;
    const ad = battle.defOf(al);
    if (ad.flagBearer && Math.abs(al.x - x) <= ad.flagBearer.radius * 0.85 && Math.abs(al.y - y) <= Math.max(60, ad.flagBearer.radius * 0.5)) v = Math.max(v, FLAG_AI.value * md.firepower * (md.twinTurn ? 1.3 : 1));
    if (md.flagBearer && Math.abs(al.x - x) <= md.flagBearer.radius * 0.85 && Math.abs(al.y - y) <= 60) v = Math.max(v, FLAG_AI.value * ad.firepower * (ad.twinTurn ? 1.3 : 1));
  }
  return v;
}

/** 星門を自分のそばに開く価値（基本の弾1発の何倍か。次の手番から流星を撃てる見込み。DECISIONS 380）。
 * 門の弾は手番を終えず同じ手番でもう1発撃てる（DECISIONS 382）ので、ほかの弾より先に選ぶよう高め */
const GATE_AI_VALUE = 3;

export function planAiAction(battle: Battle, unitId: number, difficulty: Difficulty, rng: Rng, allowMove = true): AiPlan {
  return drain(planAiActionGen(battle, unitId, difficulty, rng, allowMove));
}

/**
 * planAiAction を少しずつ進める版（DECISIONS 322）。弾を1発試すごとに yield する。
 * 画面では1フレームに数ミリ秒ずつ進め、考えている間も画面が止まらないようにする。結果は planAiAction と同じ。
 */
export function* planAiActionGen(battle: Battle, unitId: number, difficulty: Difficulty, rng: Rng, allowMove = true): Generator<void, AiPlan> {
  const start = typeof performance !== 'undefined' ? performance.now() : 0;
  const profile = AI_PROFILES[difficulty];
  const me = battle.tanks[unitId];
  const mult = Math.max(1, AI_SPEED.step / profile.angleStep);
  const moveMult = Math.max(1, AI_SPEED.moveStep / profile.angleStep);
  const evalAt = function* (x: number, y: number, m: number) {
    const clone = cloneTank(me);
    clone.x = x;
    clone.y = y;
    const shots = yield* searchShotsGen(battle, clone, profile, rng, m);
    const safety = positionSafety(battle.terrain, x, y) * 40 * profile.safetyWeight - clusterRisk(battle, me, x, y) * profile.safetyWeight + flagBonus(battle, me, x, y) + baseBonus(battle, me, x, y);
    return { shots, safety, bestScore: (shots[0]?.score ?? -100) + safety };
  };
  const here = yield* evalAt(me.x, me.y, mult);
  let bestX: number | null = null;
  let best = here;
  const def = battle.defOf(me);
  const blocked = (here.shots[0]?.expectedDamage ?? 0) < 1;
  // 陣取りは拠点へ歩く必要があるので、どの強さでも動く候補を見る（DECISIONS 496）
  if (allowMove && (profile.moveOptions.length > 0 || battle.bases.length > 0) && (!profile.moveOnlyIfBlocked || blocked || battle.bases.length > 0)) {
    // 移動先の候補：決まった割合の距離に加えて、味方のすぐ後ろ（敵から見て味方の陰。そこから撃つと味方を通って連鎖しやすい）
    // スタミナ制（DECISIONS 407）：歩いたあとに1回攻撃できる分は残す
    const cheapest = Math.min(...def.weapons.filter((w) => !battle.realtime && battle.turnCdLeft(me, w) === 0).map((w) => battle.attackCost(me, w)), 1e9);
    const budget = battle.realtime ? def.moveRange : Math.max(0, battle.moveLeft(me) - staminaToPx(cheapest < 1e9 ? cheapest : 0, def));
    const dxs = profile.moveOptions.map((f) => f * def.moveRange).map((dx) => Math.sign(dx) * Math.min(Math.abs(dx), budget));
    const foes = battle.tanks.filter((t) => t.alive && t.team !== me.team);
    if (foes.length && !AI_TUNING.noBehind) {
      const fx = foes.reduce((n, t) => n + t.x, 0) / foes.length;
      for (const al of battle.tanks) {
        if (!al.alive || al.team !== me.team || al.id === me.id) continue;
        const dir = fx >= al.x ? 1 : -1;
        // 敵が跳ねる弾を持つなら、跳ね移られない少し離れた後ろも（DECISIONS 301）
        for (const back of bounceFoes(battle, me) > 0 ? [55, BOUNCE_HOP_RANGE + 12] : [55]) {
          const dx = al.x - dir * back - me.x;
          if (Math.abs(dx) >= 8 && Math.abs(dx) <= budget) dxs.push(dx);
        }
      }
    }
    // 隊長の旗（DECISIONS 480）：隊長の仲間は隊長の隣へ、隊長は仲間の隣へ寄る候補も
    for (const al of battle.tanks) {
      if (!al.alive || al.team !== me.team || al.id === me.id || al.mob) continue;
      if (!battle.defOf(al).flagBearer && !def.flagBearer) continue;
      for (const side of [-1, 1]) {
        const dx = al.x + side * FLAG_AI.gap - me.x;
        if (Math.abs(dx) >= 8 && Math.abs(dx) <= budget) dxs.unshift(dx);
      }
    }
    // 仲間投げを持つなら、近接の仲間のそばへ寄る候補も（そこから投げられる。DECISIONS 259）
    const carryW = def.weapons.find((w) => WEAPONS[w].carry && (battle.realtime || battle.usable(me, w)));
    if (carryW) {
      for (const al of battle.tanks) {
        if (!al.alive || al.team !== me.team || al.id === me.id || !isMeleeDef(battle.defOf(al))) continue;
        const dx = Math.max(-budget, Math.min(budget, al.x - me.x - Math.sign(al.x - me.x) * 40));
        if (Math.abs(dx) >= 8) dxs.push(dx);
      }
    }
    // 陣取り：拠点の真ん中へ寄る候補（DECISIONS 496）。取りに行く拠点を先に
    for (const b of [...battle.bases].sort((p, q) => Number(p.owner === me.team) - Number(q.owner === me.team) || Math.abs(p.x - me.x) - Math.abs(q.x - me.x))) {
      const dx = Math.max(-budget, Math.min(budget, b.x - me.x));
      if (Math.abs(dx) >= 8) dxs.unshift(dx);
    }
    // 近い候補はまとめ、数を抑える（DECISIONS 433）
    const spots: number[] = [];
    for (const dx of dxs) if (spots.length < AI_SPEED.maxSpots && spots.every((o) => Math.abs(o - dx) >= 15)) spots.push(dx);
    for (const dx of spots) {
      const sim = simulateMove(battle.terrain, me, dx, def);
      if (!sim.ok || sim.moved < 8) continue;
      const r = yield* evalAt(sim.x, sim.y, moveMult);
      // 移動は少しディレイが増えるのでわずかに割り引く
      const adj = r.bestScore - sim.moved * battle.delays.movePerPx * profile.delayWeight * 0.5;
      if (adj > best.bestScore + 15) {
        best = { ...r, bestScore: adj };
        bestX = sim.x;
      }
    }
  }
  let shot: ShotCandidate | null = null;
  if (best.shots.length > 0) {
    const pool = aiPickPool(best.shots, profile.pickFromTop);
    shot = pool[Math.floor(rng.next() * pool.length)];
    const canRefine = (c: ShotCandidate) => {
      const w = battle.weaponFor(me, c.weaponId);
      return !w.instant && !w.cast && !isSwordMove(w);
    };
    if (bestX === null && mult > 1 && profile.pickFromTop <= 1) {
      // 粗く調べたとき（DECISIONS 433）：上位いくつかを細かく調べ直し、伸びた分を足して一番よいものを選ぶ（粗い刻みで取りこぼした当たりを拾う）
      let pick = shot;
      let pickScore = -Infinity;
      for (const c of best.shots.slice(0, AI_SPEED.refineTop)) {
        const g = { gain: 0 };
        const r = canRefine(c) ? yield* refineGen(battle, me, c, (profile.angleStep * mult) / 2, g) : c;
        if (c.score + g.gain > pickScore) {
          pickScore = c.score + g.gain;
          pick = r;
        }
      }
      shot = pick;
    } else if (bestX === null && canRefine(shot)) shot = yield* refineGen(battle, me, shot, (profile.angleStep * mult) / 2);
  }
  if (shot) {
    const { angle, power } = aiAimWithError(shot.angle, shot.power, profile, rng);
    // 真っ直ぐな弾は強さが届く距離だけに効く（DECISIONS 503）：強さのぶれは入れない（乱数は今まで通り引く）
    shot = { ...shot, ...aiShotClamp(angle, isStraightShot(battle.weaponFor(me, shot.weaponId)) ? shot.power : power, shot.weaponId) };
  }
  const end = typeof performance !== 'undefined' ? performance.now() : 0;
  return { moveTargetX: bestX, shot, thinkMs: end - start };
}

/**
 * リアルタイム用：少しずつ進める射撃の探索（1フレームに数ミリ秒だけ計算し、画面が止まらないようにする）。
 * 使えるわざ（クールタイムが明けたもの）だけを、同じ物理で角度・強さを総当たりして評価する。
 * 物理・評価は planAiAction と同じものを使う（AIに特別な物理は与えない）。
 */
export class ShotSearch {
  private queue: { weaponId: WeaponId; facing: 1 | -1; angle: number; power: number }[] = [];
  private best: (ShotCandidate & { impacts: TracedImpact[] })[] = [];
  private tanks: TankState[];
  private env: PhysicsEnv;
  private me: TankState;
  private ws: number;
  private profile: AiProfile;
  done = false;
  result: ShotCandidate | null = null;

  constructor(
    private battle: Battle,
    readonly unitId: number,
    difficulty: Difficulty,
    private rng: Rng,
    weapons: WeaponId[],
  ) {
    const shooter = battle.tanks[unitId];
    this.profile = AI_PROFILES[difficulty];
    this.tanks = battle.tanks.map(cloneTank);
    this.me = this.tanks[unitId];
    this.ws = battle.defOf(shooter).windScale ?? 1;
    this.env = battle.env(this.tanks);
    const enemies = this.tanks.filter((t) => t.alive && t.team !== shooter.team);
    if (enemies.length === 0 || weapons.length === 0) {
      this.done = true;
      return;
    }
    const nearest = enemies.reduce((a, b) => (Math.abs(a.x - shooter.x) < Math.abs(b.x - shooter.x) ? a : b));
    const facing: 1 | -1 = nearest.x >= shooter.x ? 1 : -1;
    const below = enemies.some((e) => e.y > shooter.y + 30);
    // リアルタイムでは探索をやや粗くする（そのぶん何度も考え直す）
    const aStep = this.profile.angleStep * 1.5;
    const pStep = this.profile.powerStep * 1.5;
    const jitter = rng.range(0, aStep);
    for (const weaponId of weapons) {
      if (battle.fieldLock(shooter, weaponId)) continue;
      const actual = battle.weaponFor(shooter, weaponId);
      if (actual.cast === 'hail') {
        const score = castValue(battle, shooter, actual.cast);
        if (score > 0) this.best.push({ weaponId, facing, angle: shooter.angle, power: shooter.power, score,
          expectedDamage: score, selfDamage: 0, fallKill: false, impacts: [] });
      }
      if (isSwordMove(actual) || actual.instant || actual.cast) continue;
      if (actual.carry && !carryAlly(this.me, this.tanks)) continue;
      const wh = actual.warhead;
      const facings: (1 | -1)[] = actual.breath || wh.heal || wh.buff || wh.ammoMod || wh.shield || wh.zone?.kind === 'heal' ? [1, -1] : [facing];
      const pFrom = isStraightShot(actual) ? 100 : 25; // 真っ直ぐな弾は強さで弾道が変わらない（DECISIONS 322）
      for (const fc of facings)
        for (let angle = (actual.breath || below ? -40 : (WEAPONS[weaponId].gravityScale ?? 1) < 0.5 ? -10 : 8) + jitter; angle <= 88; angle += aStep)
          for (let power = pFrom; power <= 100; power += pStep) if (aiShotOk(angle, power, weaponId)) this.queue.push({ weaponId, facing: fc, angle, power });
    }
  }

  /** budgetMs だけ計算を進める。終わったら done=true・result に結果（撃つ価値が無ければ null） */
  run(budgetMs: number): void {
    if (this.done) return;
    const t0 = performance.now();
    while (this.queue.length > 0 && performance.now() - t0 < budgetMs) {
      const c = this.queue.pop()!;
      const tr = simulateShot(this.env, makeProjectile(this.battle, this.me, c.weaponId, c.angle, c.power, c.facing, this.ws));
      const ev = evaluateImpacts(this.battle, this.me, this.tanks, tr.impacts, c.weaponId);
      ev.score += linkBonus(new Set(tr.links.map((l) => l.tankId)).size, ev, !!this.battle.defOf(this.me).monster);
      if (ev.score > 0) {
        this.best.push({ ...c, score: ev.score, expectedDamage: ev.expectedDamage, selfDamage: ev.selfDamage, fallKill: false, impacts: tr.impacts });
        if (this.best.length > 24) {
          this.best.sort((a, b) => b.score - a.score);
          this.best.length = 12;
        }
      }
    }
    if (this.queue.length > 0) return;
    this.done = true;
    if (this.best.length === 0) return;
    this.best.sort((a, b) => b.score - a.score);
    // 上位の候補は、狙いが少しずれても当たるかで評価し直す（ぎりぎりの一発より、外れにくい一発を選ぶ）
    const e = this.profile;
    const offs: [number, number][] = [[0, 0], [e.aimErrorAngle, 0], [-e.aimErrorAngle, 0], [0, e.aimErrorPower], [0, -e.aimErrorPower]];
    for (const c of this.best.slice(0, 8)) {
      if (this.battle.weaponFor(this.me, c.weaponId).cast) continue;
      let sum = 0;
      for (const [da, dp] of offs) {
        const tr = simulateShot(this.env, makeProjectile(this.battle, this.me, c.weaponId, c.angle + da, Math.max(5, Math.min(100, c.power + dp)), c.facing, this.ws));
        sum += Math.max(0, evaluateImpacts(this.battle, this.me, this.tanks, tr.impacts, c.weaponId).score);
      }
      c.score = sum / offs.length;
    }
    this.best.sort((a, b) => b.score - a.score);
    if (this.best[0].score <= 0) return;
    const pool = aiPickPool(this.best, this.profile.pickFromTop);
    const pick = pool[Math.floor(this.rng.next() * pool.length)];
    const { impacts: _i, ...shot } = pick;
    const { angle, power } = aiAimWithError(shot.angle, shot.power, this.profile, this.rng);
    // 真っ直ぐな弾は強さのぶれを入れない（DECISIONS 503）
    this.result = { ...shot, ...aiShotClamp(angle, isStraightShot(this.battle.weaponFor(this.me, shot.weaponId)) ? shot.power : power, shot.weaponId) };
  }
}

/** 凍る大地に乗ったら、どこまで滑るか・場外へ落ちるか（AI の見積もり。地形は変えない）（DECISIONS 367） */
const iceCache = new Map<string, { fell: boolean; moved: number }>();
export function iceOutcome(battle: Battle, t: TankState): { fell: boolean; moved: number } {
  const def = battle.defOf(t);
  if (def.boss || def.flying || !t.grounded) return { fell: false, moved: 0 };
  const key = `${battle.tick}:${t.id}:${t.x}:${t.y}`;
  const hit = iceCache.get(key);
  if (hit) return hit;
  if (iceCache.size > 400) iceCache.clear();
  const body = { x: t.x, y: t.y, vy: 0, vx: 0, grounded: true, slope: 0, halfSpan: t.halfSpan, fellOut: false, bodyH: t.bodyH };
  const dt = 1 / 30;
  let out = { fell: false, moved: 0 };
  for (let i = 0; i < 120; i++) {
    iceSlideStep(body, battle.terrain, dt);
    if (settleStep(body, battle.terrain, dt)) {
      out = { fell: true, moved: Math.abs(body.x - t.x) };
      break;
    }
  }
  if (!out.fell) out = { fell: false, moved: Math.abs(body.x - t.x) + Math.max(0, body.y - t.y) };
  iceCache.set(key, out);
  return out;
}
