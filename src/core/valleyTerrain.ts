/**
 * 見下ろし戦闘の岩・壁・高台（DECISIONS 717）。描画に依存しない。数値はすべて仮。
 * DECISIONS 719 で戦場は平らに戻し、今はどのステージにも置かない（仕組みだけ残す）。
 * - 直進の弾（弾丸系・敵の石・連射の風）は岩の上端より低いと止まる。山なりは越える。
 * - 高台の上は地面が高い。高い所から撃つ山なりは遠くまで届き、直進の弾は低い岩を越える。
 * - 体は岩に入れず、外へ押し出す。空を飛ぶ敵は岩を無視する。
 */
import type { ValleyTerrain, Wall } from '../data/scroll';
import { VALLEY } from '../data/scroll';

type Spot = { x: number; depth?: number };
export const HILL_TOP = .55;
export const EMPTY_TERRAIN: ValleyTerrain = { walls: [], hills: [] };

/** 高台の高さ。中心の平らな所は h、縁へ向かってなめらかに下がる坂。 */
export function liftAt(t: ValleyTerrain, p: Spot): number {
  let best = 0;
  for (const h of t.hills) {
    const d = Math.hypot(p.x - h.x, (p.depth ?? 0) - h.depth) / h.r;
    if (d >= 1) continue;
    const u = d <= HILL_TOP ? 1 : 1 - (d - HILL_TOP) / (1 - HILL_TOP);
    best = Math.max(best, h.h * u * u * (3 - 2 * u));
  }
  return best;
}

/** 高さ z（地面からではなく絶対の高さ）の点が岩の中にあるか。 */
export function wallAt(t: ValleyTerrain, p: Spot, z: number, pad = 0): Wall | undefined {
  for (const w of t.walls) {
    if (Math.hypot(p.x - w.x, (p.depth ?? 0) - w.depth) > w.r + pad) continue;
    if (z < liftAt(t, w) + w.h) return w;
  }
  return undefined;
}

/** a から b へまっすぐ飛ぶとき、途中で岩に止められるか（高さは線形に変わる）。 */
export function lineBlocked(t: ValleyTerrain, a: Spot & { z: number }, b: Spot & { z: number }, pad = 0) {
  const length = Math.hypot(b.x - a.x, (b.depth ?? 0) - (a.depth ?? 0));
  const steps = Math.max(1, Math.ceil(length / 18));
  for (let i = 1; i < steps; i++) {
    const f = i / steps;
    const p = { x: a.x + (b.x - a.x) * f, depth: (a.depth ?? 0) + ((b.depth ?? 0) - (a.depth ?? 0)) * f };
    if (wallAt(t, p, a.z + (b.z - a.z) * f, pad)) return true;
  }
  return false;
}

/** 体を岩の外へ押し出す。返り値は押し出したかどうか。 */
export function pushOut(t: ValleyTerrain, b: { x: number; depth: number }, radius: number) {
  let moved = false;
  for (const w of t.walls) {
    const dx = b.x - w.x, dd = b.depth - w.depth;
    const d = Math.hypot(dx, dd), min = w.r + radius;
    if (d >= min) continue;
    const ux = d ? dx / d : 1, ud = d ? dd / d : 0;
    b.x = w.x + ux * min;
    b.depth = Math.min(VALLEY.back, Math.max(VALLEY.front, w.depth + ud * min));
    moved = true;
  }
  return moved;
}

/** 進みたい向き (dx, dd) が岩に当たるなら、岩の脇を回る向きに曲げる。 */
export function steer(t: ValleyTerrain, b: { x: number; depth: number }, dx: number, dd: number, radius: number) {
  // 横の向きは主な進む向き（左右か奥手前）に直角にとる。並びに引かれる小さな斜めで左右が入れ替わらないように。
  const horizontal = Math.abs(dx) >= Math.abs(dd);
  const px = horizontal ? 0 : -Math.sign(dd), pd = horizontal ? Math.sign(dx) : 0;
  let ax = 0, ad = 0;
  for (const w of t.walls) {
    const ox = w.x - b.x, od = w.depth - b.depth;
    const ahead = ox * dx + od * dd;
    const d = Math.hypot(ox, od);
    const lateral = ox * px + od * pd;
    if (ahead <= 0 || d > w.r + radius + 70 || Math.abs(lateral) > w.r + radius + 4) continue;
    // 岩が横にずれている側の反対へ回る。ほぼ正面なら、いる側（奥・手前）を保って揺れない。
    let sign = Math.abs(lateral) > 4 ? (lateral > 0 ? -1 : 1) : (b.depth >= w.depth ? 1 : -1) * Math.sign(pd || 1);
    const sideDepth = pd * sign;
    if (sideDepth > .3 && w.depth + w.r + 2 * radius > VALLEY.back) sign = -sign;
    else if (sideDepth < -.3 && w.depth - w.r - 2 * radius < VALLEY.front) sign = -sign;
    const weight = Math.min(1.6, (w.r + radius + 70 - d) / 40);
    ax += px * sign * weight; ad += pd * sign * weight;
  }
  dx += ax; dd += ad;
  const n = Math.hypot(dx, dd) || 1;
  return { dx: dx / n, dd: dd / n };
}
