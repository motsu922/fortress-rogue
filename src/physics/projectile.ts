import {
  COLLISION_SUBSTEP,
  GRAVITY,
  PROJECTILE_MAX_TIME,
  PROJECTILE_SIDE_MARGIN,
  SELF_HIT_ARM_TIME,
  WIND_ACCEL_PER_UNIT,
} from '../data/balance';
import { LINK_MAX, LINK_PAD, LINK_STACK_POWER, applyLink, linkParts } from '../data/links';
import type { LinkDef } from '../data/links';
import type { WarheadDef, WeaponDef } from '../data/weapons';
import type { Terrain } from '../terrain/terrain';

export interface Projectile {
  id: number;
  ownerId: number;
  weaponId: WeaponDef['id'];
  generation: number; // 0 = 発射弾, 1 = 分裂子弾
  x: number;
  y: number;
  vx: number;
  vy: number;
  t: number;
  prevVy: number;
  warhead: WarheadDef;
  /** 連射：撃つまでの待ち（秒）。待っている間は銃口に止まったまま、見えない */
  hold?: number;
  /** 赤星で進化したわざ（無ければ WEAPONS[weaponId]） */
  weapon?: WeaponDef;
  alive: boolean;
  /** 撃った位置（距離ボーナス用。分裂した弾は親から受け継ぐ）（DECISIONS 215） */
  ox?: number;
  oy?: number;
  /** 発射者（パイロット）による風の影響倍率。既定1 */
  windScale?: number;
  /** 貫通弾：残りの地形貫通距離(px) */
  pierceLeft?: number;
  /** 跳弾：残りの跳ね返り回数 */
  bouncesLeft?: number;
  /** 跳弾：いま跳ね返ったばかりの敵（壁で跳ねるまで同じ敵には当たらない。DECISIONS 300） */
  bounceFrom?: number;
  /** メテオ弾：急降下済み */
  dived?: boolean;
  /** 敵を貫く弾：もう貫いた敵（同じ敵には1回だけ） */
  passed?: number[];
  /** このステップで貫いた敵（advanceProjectiles が取り出して空にする） */
  passHits?: { x: number; y: number; tankId: number }[];
  /** 仲間投げ：運んでいる仲間 */
  carryId?: number;
  /** 連鎖：通り抜けた味方（同じ味方は1回だけ）と、乗った効果 */
  links?: number[];
  linkDefs?: LinkDef[];
  /** このステップで起きた連鎖（advanceProjectiles が取り出して空にする） */
  linkHits?: { x: number; y: number; tankId: number }[];
  /** 連鎖で変わった弾：当たり判定の太さの上乗せ・追尾・敵を貫ける数・散弾に分かれる数（advanceProjectiles が分ける） */
  linkPad?: number;
  linkHoming?: { range: number; turnDeg: number };
  linkPierce?: number;
  scatterPending?: number;
}

/** 衝突判定に必要な戦車の矩形情報（読み取り専用ビュー） */
export interface HitboxView {
  id: number;
  x: number; // 接地中心
  y: number; // 接地y
  w: number;
  h: number;
  alive: boolean;
  /** 陣営（同じ陣営の弾はすり抜ける）。無ければ全員に当たる */
  team?: number;
  /** この機体が撃った弾の当たり判定の太さ（px） */
  shotPad?: number;
  /** この機体が撃った弾が敵へ曲がる（ホーミング） */
  homing?: { range: number; turnDeg: number; head?: boolean };
  /** この機体の貫通弾が貫いた敵へのダメージ倍率に足す */
  pierceBonus?: number;
  /** 人が操作している（その弾に、ゆるいエイムアシストがかかる。DECISIONS 237） */
  assist?: boolean;
  /** この機体の貫通弾が貫ける敵の数に足す */
  pierceMaxAdd?: number;
  /** 連鎖：味方の弾がこの体を通り抜けると乗る効果 */
  link?: LinkDef;
  /** 連鎖の判定をこの分だけ太く（魔物：近くを通るだけで連鎖する。DECISIONS 181） */
  linkPad?: number;
}

export interface PhysicsEnv {
  terrain: Terrain;
  tanks: readonly HitboxView[];
  wind: number;
}

export type Collision =
  | { kind: 'terrain'; x: number; y: number; prevX: number; prevY: number }
  | { kind: 'tank'; x: number; y: number; tankId: number }
  | { kind: 'out'; x: number; y: number }
  /** 空中で炸裂（頂点炸裂の弾） */
  | { kind: 'air'; x: number; y: number };

/** 連鎖を弾に乗せる：弾頭の効果と、弾そのもの（大きさ・追尾・貫通・散弾）の変化 */
export function applyLinkToProjectile(p: Projectile, link: LinkDef, spawnScatter = true): void {
  // 複合効果（SSR）は、含まれる効果を全部乗せる
  for (const l of linkParts(link)) {
    p.warhead = applyLink(p.warhead, l);
    if (l.kind === 'size') p.linkPad = (p.linkPad ?? 0) + l.value;
    if (l.kind === 'homing') p.linkHoming = { range: Math.max(p.linkHoming?.range ?? 0, l.value), turnDeg: 140 };
    if (l.kind === 'pierce') p.linkPierce = (p.linkPierce ?? 0) + l.value;
    if (l.kind === 'scatter' && spawnScatter) p.scatterPending = Math.max(p.scatterPending ?? 0, l.value);
  }
}

export function pointInHitbox(t: HitboxView, px: number, py: number, pad = 0): boolean {
  return px >= t.x - t.w / 2 - pad && px <= t.x + t.w / 2 + pad && py >= t.y - t.h - pad && py <= t.y;
}

export function accelerationOf(weapon: WeaponDef, wind: number, windScale = 1): { ax: number; ay: number } {
  return {
    ax: (wind * WIND_ACCEL_PER_UNIT * weapon.windFactor * windScale) / weapon.mass,
    ay: GRAVITY * weapon.gravityScale,
  };
}

/**
 * 銃弾（重力がほとんど効かない真っ直ぐな弾：銃撃・貫通弾・呪いの魔弾など）。
 * 追尾・エイムアシスト・連鎖の追尾で曲げず、強さに関係なくいつも全速で飛ぶ（弱く撃って垂れることもない）。DECISIONS 254
 */
export function isStraightShot(weapon: WeaponDef): boolean {
  return weapon.gravityScale <= 0.1 && !weapon.meteor;
}
/** 発射初速。角度は水平からの仰角(度)、facingで左右。 */
export function launchVelocity(weapon: WeaponDef, angleDeg: number, power: number, facing: 1 | -1) {
  const speed = (weapon.muzzleSpeed * (isStraightShot(weapon) ? 100 : power)) / 100;
  const a = (angleDeg * Math.PI) / 180;
  return { vx: Math.cos(a) * speed * facing, vy: -Math.sin(a) * speed };
}

/** 敵の体の中心（HitboxView の中心） */
export function nearestFoe(env: PhysicsEnv, team: number | undefined, pick: (t: HitboxView, cx: number, cy: number) => number): { t: HitboxView; cx: number; cy: number } | null {
  let best: { t: HitboxView; cx: number; cy: number } | null = null;
  let bestD = Infinity;
  for (const t of env.tanks) {
    if (!t.alive || t.team === undefined || t.team === team) continue;
    const cx = t.x;
    const cy = t.y - t.h / 2;
    const d = pick(t, cx, cy);
    if (d < bestD) {
      bestD = d;
      best = { t, cx, cy };
    }
  }
  return best;
}

/**
 * ホーミング：敵の体の中心まで range 以内なら、速さを保ったまま向きを敵へ寄せる（1ステップ最大 turnDeg×dt 度）。
 * 敵が進行方向の前（90°以内）にいる時だけ曲がる（通り過ぎた敵の周りを回らない）。
 */
function steerToward(p: Projectile, env: PhysicsEnv, h: { range: number; turnDeg: number; head?: boolean }, team: number | undefined, dt: number) {
  const f = nearestFoe(env, team, (_t, cx, cy) => Math.hypot(cx - p.x, cy - p.y));
  if (!f) return;
  // 星の導き：体の中心ではなく頭（上の方）を狙う
  const ty = h.head ? f.t.y - f.t.h + 4 : f.cy;
  const dx = f.cx - p.x;
  const dy = ty - p.y;
  if (Math.hypot(dx, dy) > h.range) return;
  const speed = Math.hypot(p.vx, p.vy);
  if (speed < 1) return;
  const cur = Math.atan2(p.vy, p.vx);
  let diff = Math.atan2(dy, dx) - cur;
  while (diff > Math.PI) diff -= Math.PI * 2;
  while (diff < -Math.PI) diff += Math.PI * 2;
  if (Math.abs(diff) > Math.PI / 2) return;
  const maxTurn = (h.turnDeg * Math.PI / 180) * dt;
  const a = cur + Math.max(-maxTurn, Math.min(maxTurn, diff));
  p.vx = Math.cos(a) * speed;
  p.vy = Math.sin(a) * speed;
}

/**
 * エイムアシスト：人が撃った弾は、敵の近くを通ると少しだけ敵へ曲がる（FPS のエイムアシストのように「うまく狙えた」感じに）。
 * 近いほど強く曲がり、遠くでは曲がらない。真横や後ろの敵へは曲がらない。範囲（px）と、いちばん近いときの曲がる速さ（度/秒）
 */
export const AIM_ASSIST = { range: 220, turnDeg: 110 };
function assistToward(p: Projectile, env: PhysicsEnv, team: number | undefined, dt: number) {
  const f = nearestFoe(env, team, (_t, cx, cy) => Math.hypot(cx - p.x, cy - p.y));
  if (!f) return;
  const dx = f.cx - p.x;
  const dy = f.cy - p.y;
  const d = Math.hypot(dx, dy);
  if (d > AIM_ASSIST.range) return;
  const speed = Math.hypot(p.vx, p.vy);
  if (speed < 1) return;
  const cur = Math.atan2(p.vy, p.vx);
  let diff = Math.atan2(dy, dx) - cur;
  while (diff > Math.PI) diff -= Math.PI * 2;
  while (diff < -Math.PI) diff += Math.PI * 2;
  // 進む向きから 70 度より外の敵（もう通り過ぎた・真横）には曲げない
  if (Math.abs(diff) > (70 * Math.PI) / 180) return;
  const k = 1 - d / AIM_ASSIST.range;
  const maxTurn = ((AIM_ASSIST.turnDeg * Math.PI) / 180) * k * dt;
  const a = cur + Math.max(-maxTurn, Math.min(maxTurn, diff));
  p.vx = Math.cos(a) * speed;
  p.vy = Math.sin(a) * speed;
}

/**
 * 弾を固定タイムステップ dt だけ進める（半陰的オイラー法）。
 * 1ステップの移動線分を COLLISION_SUBSTEP 以下に分割して判定するため、高速弾でもすり抜けない。
 */
export function stepProjectile(p: Projectile, weapon: WeaponDef, env: PhysicsEnv, dt: number): Collision | null {
  if (p.hold !== undefined && p.hold > 0) {
    p.hold -= dt;
    return null;
  }
  const { ax, ay } = accelerationOf(weapon, env.wind, p.windScale ?? 1);
  p.prevVy = p.vy;
  p.vx += ax * dt;
  p.vy += ay * dt;
  const ownerView = env.tanks.find((t) => t.id === p.ownerId);
  const ownerTeam = ownerView?.team;
  // 追尾：撃ち手の追尾、または連鎖で追尾になった弾
  const homing = p.linkHoming ?? ownerView?.homing;
  const straight = isStraightShot(weapon);
  if (straight) {
    // 銃弾は曲げない
  } else if (homing && !weapon.meteor && !p.dived) steerToward(p, env, homing, ownerTeam, dt);
  else if (ownerView?.assist && !weapon.meteor && !p.dived && p.carryId === undefined) assistToward(p, env, ownerTeam, dt);
  const x0 = p.x;
  const y0 = p.y;
  const dx = p.vx * dt;
  const dy = p.vy * dt;
  const len = Math.hypot(dx, dy);
  const n = Math.max(1, Math.ceil(len / COLLISION_SUBSTEP));
  const shotPad = (ownerView?.shotPad ?? 0) + (weapon.hitPad ?? 0) + (p.linkPad ?? 0);
  const armed = p.t >= SELF_HIT_ARM_TIME;
  p.t += dt;
  const terrain = env.terrain;
  const subLen = len / n;
  let freeX = x0;
  let freeY = y0;
  for (let i = 1; i <= n; i++) {
    const sx = x0 + (dx * i) / n;
    const sy = y0 + (dy * i) / n;
    for (const tank of env.tanks) {
      if (!tank.alive) continue;
      if (!armed && tank.id === p.ownerId) continue;
      // 味方（撃った本人以外の同じ陣営）の体はすり抜ける。通り抜けた味方の連鎖が弾に乗る（1発に LINK_MAX 人まで）
      if (tank.id !== p.ownerId && tank.team !== undefined && tank.team === ownerTeam) {
        if (tank.link && !p.carryId && (p.links?.length ?? 0) < LINK_MAX && !p.links?.includes(tank.id) && pointInHitbox(tank, sx, sy, LINK_PAD + (tank.linkPad ?? 0))) {
          p.links = [...(p.links ?? []), tank.id];
          p.linkDefs = [...(p.linkDefs ?? []), tank.link];
          applyLinkToProjectile(p, tank.link);
          // 重ねがけ：2人目の連鎖が乗った弾はさらに強く
          if (p.links.length === 2) p.warhead = { ...p.warhead, damage: Math.round(p.warhead.damage * (1 + LINK_STACK_POWER)) };
          (p.linkHits ??= []).push({ x: sx, y: sy, tankId: tank.id });
        }
        continue;
      }
      if (p.passed?.includes(tank.id)) continue;
      if (p.bounceFrom === tank.id) continue;
      if (pointInHitbox(tank, sx, sy, shotPad)) {
        // 跳ねる弾（DECISIONS 300）：跳ね返りが残っていれば、敵に当てて（直撃ダメージ）跳ね返り、飛び続ける。
        // 壁際など狭い所では、壁と敵の間を跳ねて何度も当たる
        if (weapon.behavior === 'bounce' && tank.id !== p.ownerId && (p.bouncesLeft ?? 0) > 0) {
          (p.passHits ??= []).push({ x: sx, y: sy, tankId: tank.id });
          const cx = tank.x;
          const cy = tank.y - tank.h / 2;
          let nx = sx - cx;
          let ny = sy - cy;
          // 体の横から当たったら横へ、上下から当たったら上下へ（箱の形に合わせて法線を決める）
          if (Math.abs(nx) / (tank.w / 2 + 1) >= Math.abs(ny) / (tank.h / 2 + 1)) {
            nx = Math.sign(nx || -p.vx || 1);
            ny = 0;
          } else {
            ny = Math.sign(ny || -p.vy || 1);
            nx = 0;
          }
          const dot = p.vx * nx + p.vy * ny;
          const e = weapon.bounce?.restitution ?? 0.7;
          if (dot < 0) {
            p.vx = (p.vx - 2 * dot * nx) * e;
            p.vy = (p.vy - 2 * dot * ny) * e;
          }
          p.bouncesLeft = (p.bouncesLeft ?? 0) - 1;
          p.bounceFrom = tank.id;
          p.x = freeX;
          p.y = freeY;
          return null;
        }
        // 敵を貫く弾：まだ貫ける数が残っていれば、当たりを記録して飛び続ける
        const pierceMax = (weapon.pierceUnits ? weapon.pierceUnits.max + (ownerView?.pierceMaxAdd ?? 0) : 0) + (p.linkPierce ?? 0);
        if (pierceMax > 0 && tank.id !== p.ownerId && (p.passed?.length ?? 0) < pierceMax) {
          p.passed = [...(p.passed ?? []), tank.id];
          (p.passHits ??= []).push({ x: sx, y: sy, tankId: tank.id });
          continue;
        }
        p.x = sx;
        p.y = sy;
        return { kind: 'tank', x: sx, y: sy, tankId: tank.id };
      }
    }
    if (terrain.isSolid(sx, sy)) {
      // 貫通弾は残り距離がある間は地形を通り抜ける
      if ((p.pierceLeft ?? 0) > 0) {
        p.pierceLeft = (p.pierceLeft ?? 0) - subLen;
        continue;
      }
      p.x = sx;
      p.y = sy;
      return { kind: 'terrain', x: sx, y: sy, prevX: freeX, prevY: freeY };
    }
    freeX = sx;
    freeY = sy;
    if (sy > terrain.height + 40 || sx < -PROJECTILE_SIDE_MARGIN || sx > terrain.width + PROJECTILE_SIDE_MARGIN) {
      p.x = sx;
      p.y = sy;
      return { kind: 'out', x: sx, y: sy };
    }
  }
  p.x = x0 + dx;
  p.y = y0 + dy;
  if (p.t > PROJECTILE_MAX_TIME) return { kind: 'out', x: p.x, y: p.y };
  return null;
}
