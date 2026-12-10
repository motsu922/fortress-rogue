import {
  OUT_OF_STAGE_MARGIN,
  SLOPE_PROBE_PX,
  SNAP_DOWN_PX,
  STEP_UP_PX,
  TANK_FALL_GRAVITY,
  TANK_FALL_MAX_SPEED,
} from '../data/balance';
import type { Terrain } from '../terrain/terrain';

/** 戦車の物理状態（接地・落下・移動）。ロジック専用で描画には依存しない。 */
export interface TankBody {
  x: number; // 接地点の中心x
  y: number; // 接地点のy（このyの行が地面）
  vy: number;
  grounded: boolean;
  slope: number; // 地面の傾き（ラジアン、描画用）
  halfSpan: number; // 支持判定に使う半幅
  fellOut: boolean;
  /** 空中での水平速度（ジャンプ中のみ） */
  vx?: number;
  /** 胴体の高さ（ジャンプ時の天井・壁判定用） */
  bodyH?: number;
}

/** 胴体（足元より上の範囲）が地形に食い込むか */
export function bodyBlocked(terrain: Terrain, x: number, y: number, half: number, h: number): boolean {
  const ix = Math.floor(x);
  const iy = Math.floor(y);
  for (let r = iy - h + 2; r <= iy - 3; r += 2) {
    for (let c = ix - half; c <= ix + half; c++) if (terrain.isSolid(c, r)) return true;
  }
  return false;
}

/** ジャンプ開始（向いている方向へ放物線） */
export function startJump(body: TankBody, facing: 1 | -1, vy: number, vx: number): void {
  body.vy = -vy;
  body.vx = facing * vx;
  body.grounded = false;
}

const CLIMB_SCAN = 14;

export function hasSupport(terrain: Terrain, x: number, y: number, half: number): boolean {
  const ix = Math.floor(x);
  const iy = Math.floor(y);
  for (let c = ix - half; c <= ix + half; c++) {
    if (terrain.isSolid(c, iy)) return true;
  }
  return false;
}

/** 支持範囲内の各列について、yRef-CLIMB_SCAN から下向きに最初の地面を探し、最も高い位置を返す。無ければ Infinity */
export function groundAt(terrain: Terrain, x: number, yRef: number, half: number): number {
  const ix = Math.floor(x);
  const from = Math.floor(yRef) - CLIMB_SCAN;
  let best = Infinity;
  for (let c = ix - half; c <= ix + half; c++) {
    const g = terrain.firstSolidBelow(c, from);
    if (g >= 0 && g < best) best = g;
  }
  return best;
}

/** 点の地表（描画用の傾き計算） */
function surfaceAt(terrain: Terrain, x: number, yRef: number): number {
  const g = terrain.firstSolidBelow(x, Math.floor(yRef) - CLIMB_SCAN);
  return g < 0 ? yRef + 8 : Math.min(g, yRef + 8);
}

export function updateSlope(body: TankBody, terrain: Terrain): void {
  if (!body.grounded) return;
  const l = surfaceAt(terrain, body.x - body.halfSpan, body.y);
  const r = surfaceAt(terrain, body.x + body.halfSpan, body.y);
  const s = Math.atan2(r - l, body.halfSpan * 2);
  body.slope = Math.max(-0.6, Math.min(0.6, s));
}

/** 凍った地面で滑り始める傾き（これより緩い坂では滑らない）と、滑る速さ（px/秒。傾き 0.35 で最大） */
export const ICE_SLIDE = { minSlope: 0.15, fullSlope: 0.35, speed: 120 };

/**
 * 凍る大地（DECISIONS 367）：凍った坂の上で、低い方へ1ステップ滑る。
 * 地面に沿って下り、足元が無くなったら（崖の縁）勢いのまま落ちる。滑ったら true
 */
export function iceSlideStep(body: TankBody, terrain: Terrain, dt: number): boolean {
  if (!body.grounded || body.fellOut) return false;
  const reach = body.halfSpan + 3;
  const l = surfaceAt(terrain, body.x - reach, body.y);
  const r = surfaceAt(terrain, body.x + reach, body.y);
  const slope = (r - l) / (reach * 2);
  if (Math.abs(slope) < ICE_SLIDE.minSlope) return false;
  const dir = Math.sign(slope);
  const speed = ICE_SLIDE.speed * Math.min(1, Math.abs(slope) / ICE_SLIDE.fullSlope);
  const h = body.bodyH ?? 14;
  let rem = speed * dt;
  let moved = false;
  while (rem > 0) {
    const stepPx = Math.min(1, rem);
    rem -= stepPx;
    const nx = Math.max(body.halfSpan + 1, Math.min(terrain.width - body.halfSpan - 2, body.x + dir * stepPx));
    if (nx === body.x || bodyBlocked(terrain, nx, body.y, body.halfSpan, h)) break;
    body.x = nx;
    moved = true;
    const g = groundAt(terrain, body.x, body.y, body.halfSpan);
    if (g !== Infinity && g >= body.y - 2 && g - body.y <= 4) {
      body.y = g;
      continue;
    }
    // 足元が無くなった：滑った勢いのまま落ちる
    body.grounded = false;
    body.vy = 0;
    body.vx = dir * speed;
    break;
  }
  return moved;
}

/**
 * 落下処理を1ステップ進める。足場が無ければ重力で落下し、1pxずつ接地判定（すり抜け防止）。
 * @returns 落下でステージ外へ出た場合 true
 */
export function settleStep(body: TankBody, terrain: Terrain, dt: number): boolean {
  if (body.fellOut) return false;
  const vx = body.vx ?? 0;
  const airborne = body.vy < 0 || vx !== 0 || !hasSupport(terrain, body.x, body.y, body.halfSpan);
  if (!airborne) {
    if (!body.grounded) {
      body.grounded = true;
      body.vy = 0;
    }
    updateSlope(body, terrain);
    return false;
  }
  body.grounded = false;
  const h = body.bodyH ?? 14;
  body.vy = Math.min(TANK_FALL_MAX_SPEED, body.vy + TANK_FALL_GRAVITY * dt);
  // 水平移動（ジャンプ中）：壁に当たったら水平速度を失う。
  // ただし上昇中は勢いを残す（低い壁・岩の柱に体が触れたまま跳んでも、壁の上まで上がれば越えられる）（DECISIONS 214）
  if (vx !== 0) {
    let rem = Math.abs(vx * dt);
    const dir = Math.sign(vx);
    while (rem > 0) {
      const stepPx = Math.min(1, rem);
      const nx = Math.max(body.halfSpan + 1, Math.min(terrain.width - body.halfSpan - 2, body.x + dir * stepPx));
      if (nx === body.x || bodyBlocked(terrain, nx, body.y, body.halfSpan, h)) {
        if (body.vy >= 0 || nx === body.x) body.vx = 0;
        break;
      }
      body.x = nx;
      rem -= stepPx;
    }
  }
  if (body.vy < 0) {
    // 上昇：天井に当たったら止まる
    let rem = -body.vy * dt;
    while (rem > 0) {
      const stepPx = Math.min(1, rem);
      const ceil = Math.floor(body.y - stepPx) - h;
      let hit = false;
      for (let c = Math.floor(body.x) - body.halfSpan; c <= Math.floor(body.x) + body.halfSpan; c++) {
        if (terrain.isSolid(c, ceil)) {
          hit = true;
          break;
        }
      }
      if (hit) {
        body.vy = 0;
        break;
      }
      body.y -= stepPx;
      rem -= stepPx;
    }
  } else {
    let remaining = body.vy * dt;
    while (remaining > 0) {
      const stepPx = Math.min(1, remaining);
      body.y += stepPx;
      remaining -= stepPx;
      if (hasSupport(terrain, body.x, body.y, body.halfSpan)) {
        body.y = Math.floor(body.y);
        body.grounded = true;
        body.vy = 0;
        body.vx = 0;
        updateSlope(body, terrain);
        break;
      }
    }
  }
  if (body.y > terrain.height + OUT_OF_STAGE_MARGIN) {
    body.fellOut = true;
    return true;
  }
  return false;
}

export interface MoveParams {
  speed: number;
  climbMaxDeg: number;
}

/**
 * 地形に沿って水平移動を1ステップ行う。登坂角を超える斜面・壁では停止。
 * 崖の外へ進むと支持を失い、settleStep で落下する（移動による落下リスク）。
 * @returns 実際に移動した水平距離
 */
export function moveStep(body: TankBody, terrain: Terrain, dir: -1 | 1, params: MoveParams, dt: number): number {
  if (!body.grounded || body.fellOut) return 0;
  const half = body.halfSpan;
  const minX = half + 1;
  const maxX = terrain.width - half - 2;
  let nx = body.x + dir * params.speed * dt;
  nx = Math.max(minX, Math.min(maxX, nx));
  if (nx === body.x) return 0;
  const maxRise = Math.tan((params.climbMaxDeg * Math.PI) / 180);
  // 進行方向の少し先の地面で傾斜をチェック
  const probe = groundAt(terrain, body.x + dir * SLOPE_PROBE_PX, body.y, half);
  if (probe !== Infinity && (body.y - probe - STEP_UP_PX) / SLOPE_PROBE_PX > maxRise) return 0;
  const g = groundAt(terrain, nx, body.y, half);
  if (g !== Infinity && body.y - g > maxRise * Math.abs(nx - body.x) + STEP_UP_PX + 0.01) return 0;
  const moved = Math.abs(nx - body.x);
  body.x = nx;
  if (g !== Infinity && g <= body.y + SNAP_DOWN_PX) {
    body.y = g;
  }
  // 支持が無ければ次の settleStep で落下が始まる
  if (!hasSupport(terrain, body.x, body.y, half)) body.grounded = false;
  else updateSlope(body, terrain);
  return moved;
}

/** 現在位置から地面へ落として配置する（初期配置用） */
export function dropToGround(body: TankBody, terrain: Terrain): void {
  const g = groundAt(terrain, body.x, -1000, body.halfSpan);
  body.y = g === Infinity ? terrain.height + OUT_OF_STAGE_MARGIN + 1 : g;
  body.grounded = g !== Infinity;
  body.vy = 0;
  updateSlope(body, terrain);
}

/** 飛行ユニット：真下の地表から hover の高さを保つ目標高度 */
function hoverTarget(terrain: Terrain, x: number, half: number, hover: number, cur: number): number {
  let top = Infinity;
  for (let c = Math.floor(x) - half; c <= Math.floor(x) + half; c += 2) {
    const g = terrain.firstSolidBelow(c, 0);
    if (g >= 0) top = Math.min(top, g);
  }
  if (top === Infinity) return cur; // 奈落の上：高度を維持
  return Math.max(30, top - hover);
}

/** 飛行ユニットの浮遊（落下しない）。常に「接地」扱いで射撃・移動ができる */
export function hoverStep(body: TankBody, terrain: Terrain, hover: number, dt: number): void {
  const target = hoverTarget(terrain, body.x, body.halfSpan, hover, body.y);
  const d = target - body.y;
  const maxStep = 70 * dt;
  const step = Math.max(-maxStep, Math.min(maxStep, d));
  // 上昇・下降中に地形へめり込むなら止まる
  if (step !== 0 && !bodyBlocked(terrain, body.x, body.y + step, body.halfSpan, body.bodyH ?? 12)) body.y += step;
  body.vy = 0;
  body.vx = 0;
  body.grounded = true;
  body.slope = 0;
}

/** 飛行ユニットの水平移動：地形に当たると止まる */
export function hoverMove(body: TankBody, terrain: Terrain, dir: -1 | 1, speed: number, dt: number): number {
  const nx = Math.max(body.halfSpan + 1, Math.min(terrain.width - body.halfSpan - 2, body.x + dir * speed * dt));
  if (nx === body.x || bodyBlocked(terrain, nx, body.y, body.halfSpan, body.bodyH ?? 12)) return 0;
  const moved = Math.abs(nx - body.x);
  body.x = nx;
  return moved;
}
