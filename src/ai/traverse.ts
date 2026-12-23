import type { Battle } from '../core/battle';
import type { TankState } from '../core/types';
import { HOOK } from '../data/realtime';

/**
 * 段差・壁を越える手助け（DECISIONS 221）。プレイヤーが歩くパッドを倒したまま、または AI が歩いているときに、
 * 進めなくなったら、その向きへ自動で跳ぶ。跳んでも越えられない高い壁は、前の上の方へフックを撃って登る。
 * 物理・命令はプレイヤーと同じ（apply）で、特別な動きはしない。
 */

/** フックを撃てる所：狙う点（x, y）と刺さる点（ax, ay） */
export interface HookSpot {
  x: number;
  y: number;
  ax: number;
  ay: number;
}

/** 越えられない壁：前の上の方へフックを撃つ（刺さって前へ・上へ進める向きを探す）。撃てたら true */
export function hookOverWall(b: Battle, id: number, dir: -1 | 1): boolean {
  const s = findWallHook(b, id, dir);
  return !!s && b.apply({ type: 'hook', x: s.x, y: s.y }, id);
}
/** 壁を越えるフックの狙い（撃たずに探すだけ） */
export function findWallHook(b: Battle, id: number, dir: -1 | 1): HookSpot | null {
  const t = b.tanks[id];
  let best: { x: number; y: number; gain: number; ax: number; ay: number } | null = null;
  for (let deg = -35; deg <= 85; deg += 5) {
    const r = (deg * Math.PI) / 180;
    const x = t.x + dir * Math.cos(r) * 100;
    const y = t.y - 12 - Math.sin(r) * 100;
    const c = b.hookCast(t, x, y);
    if (!c.hit) continue;
    const gain = (c.ax - t.x) * dir + (t.y - c.ay) * 0.3;
    if (gain > 12 && (!best || gain > best.gain)) best = { x, y, gain, ax: c.ax, ay: c.ay };
  }
  return best && { x: best.x, y: best.y, ax: best.ax, ay: best.ay };
}

/**
 * 進む先の上に浮島（下に隙間のある足場）があれば、その縁へフックを撃つ（DECISIONS 224）。撃てたら true。
 * 跳んで届く高さ（56 ドット未満）は狙わない。刺さる点から上の足場の厚みが薄い所（縁の近く）だけを選ぶ（登り切れるように）
 */
export function hookToIsland(b: Battle, id: number, dir: -1 | 1): boolean {
  const s = findIslandHook(b, id, dir);
  return !!s && b.apply({ type: 'hook', x: s.x, y: s.y }, id);
}
/** 浮島へのフックの狙い（撃たずに探すだけ） */
export function findIslandHook(b: Battle, id: number, dir: -1 | 1): HookSpot | null {
  const t = b.tanks[id];
  const tr = b.terrain;
  const solid = (x: number, y: number) => tr.isSolid(x, y);
  let best: { x: number; y: number; score: number; ax: number; ay: number } | null = null;
  for (let deg = 30; deg <= 82; deg += 4) {
    const r = (deg * Math.PI) / 180;
    const x = t.x + dir * Math.cos(r) * 100;
    const y = t.y - 12 - Math.sin(r) * 100;
    const c = b.hookCast(t, x, y);
    if (!c.hit) continue;
    const sx = Math.floor(c.ax + c.dx * 4);
    const sy = Math.floor(c.ay + c.dy * 4);
    const ahead = (sx - t.x) * dir;
    if (ahead < 16 || t.y - sy < 56) continue;
    // 上の面までの厚み（薄いほど縁に近い）と、その上に体が入る空き
    let top = sy;
    while (top > 0 && solid(sx, top - 1) && sy - top < 80) top--;
    if (sy - top > 44) continue;
    let room = 0;
    while (room < 30 && top - 1 - room > 0 && !solid(sx, top - 1 - room)) room++;
    if (room < 30) continue;
    // 上の面に立てる広さがある（縁からその先へ 40 ドットのうち 30 以上が足場）
    let wide = 0;
    for (let k = 0; k < 40; k++) {
      const xx = sx + dir * k;
      if (solid(xx, top) || solid(xx, top + 3) || solid(xx, top + 6)) wide++;
    }
    if (wide < 30) continue;
    // 下に隙間がある（地続きの坂・崖ではない）
    let y2 = sy;
    while (y2 < t.y && solid(sx, y2)) y2++;
    let gap = 0;
    while (y2 + gap < t.y + 40 && !solid(sx, y2 + gap)) gap++;
    if (gap < 36) continue;
    const score = ahead - (sy - top) * 2;
    if (!best || score > best.score) best = { x, y, score, ax: c.ax, ay: c.ay };
  }
  return best && { x: best.x, y: best.y, ax: best.ax, ay: best.ay };
}

/**
 * プレイヤーにフックの印を出す所（DECISIONS 249・672）：左右へ扇状にフックの行き先を調べ、
 * 刺さった後に上の面へ必ず立てる所（battle.hookLanding）で、足元より MARK_MIN_RISE 以上高い段差・壁・浮島の上を選ぶ。
 * 同じ面は1つにまとめ、向きごとに近い順で最大2つ。自動では撃たない。印をタップすると撃つ
 */
export function hookSpots(b: Battle, id: number): HookSpot[] {
  const t = b.tanks[id];
  if (!t?.alive || !t.grounded || t.hook) return [];
  const out: HookSpot[] = [];
  const cy = b.defOf(t).hitbox.h * 0.6;
  for (const dir of [-1, 1] as const) {
    const groups: { spot: HookSpot; lx: number; ly: number; climb: number }[] = [];
    for (let deg = -20; deg <= 86; deg += 3) {
      const r = (deg * Math.PI) / 180;
      const x = t.x + dir * Math.cos(r) * 100;
      const y = t.y - 12 - Math.sin(r) * 100;
      const c = b.hookCast(t, x, y);
      if (!c.hit) continue;
      const land = b.hookLanding(t, c.ax, c.ay, dir, c.dy > 0.2);
      if (!land || !land.ledge) continue;
      if (t.y - land.y < HOOK.MARK_MIN_RISE || (land.x - t.x) * dir < 12) continue;
      const climb = Math.abs(c.ay + cy - land.y);
      const spot = { x, y, ax: c.ax, ay: c.ay };
      const g = groups.find((q) => Math.abs(q.ly - land.y) < 10 && Math.abs(q.lx - land.x) < 40);
      if (!g) groups.push({ spot, lx: land.x, ly: land.y, climb });
      else if (climb < g.climb) Object.assign(g, { spot, climb });
    }
    groups.sort((p, q) => (p.lx - t.x) * dir - (q.lx - t.x) * dir);
    for (const g of groups.slice(0, 2)) out.push(g.spot);
  }
  return out;
}

/**
 * 飛翔（DECISIONS 391・395）：空中で羽ばたくべきか。跳んで落ち始めたとき、進む先が壁（越えきれていない）
 * または真下に地面が無い（奈落を渡っている途中）なら羽ばたく。羽ばたける回数が残っているときだけ
 */
export function wantsFlap(b: Battle, t: TankState, dir: -1 | 0 | 1): boolean {
  const fl = b.defOf(t).flight;
  if (!fl || dir === 0 || t.grounded || t.hook || t.charging || t.vy <= 0 || (t.flaps ?? 0) >= fl.flaps) return false;
  const fx = Math.round(t.x + dir * 12);
  const y = Math.round(t.y);
  if (b.terrain.isSolid(fx, y - 6) || b.terrain.isSolid(fx, y - 18)) return true;
  return b.terrain.firstSolidBelow(Math.round(t.x), Math.max(0, y)) < 0;
}

/** 止まったと見なす時間（秒）。歩き出しや坂の引っかかりで跳ばないよう少し待つ */
const STUCK_SEC = 0.18;

export class AutoTraverse {
  private lastX = NaN;
  private stuck = 0;
  /** 跳んだ位置（着地して進んでいなければ、跳んでも越えられなかった） */
  private jumpX: number | null = null;
  private fails = 0;
  private wait = 0;
  /** 浮島を探す間隔 */
  private scan = 0;

  reset() {
    this.lastX = NaN;
    this.stuck = 0;
    this.jumpX = null;
    this.fails = 0;
    this.wait = 0;
  }

  /**
   * 毎フレーム呼ぶ。dir＝進みたい向き（0 なら何もしない）。canJump / canHook はいま使えるか（ターン制の移動力など）。
   * 跳んだ・フックを撃ったら 'jump' / 'hook' を返す
   */
  update(b: Battle, id: number, dir: -1 | 0 | 1, dt: number, canJump: boolean, canHook: boolean): 'jump' | 'hook' | null {
    const t = b.tanks[id];
    if (!t?.alive || dir === 0) {
      this.reset();
      return null;
    }
    if (this.wait > 0) this.wait -= dt;
    // 戦場の端へ向かって押しているだけなら何もしない
    if ((dir < 0 && t.x < 14) || (dir > 0 && t.x > b.terrain.width - 14)) return null;
    if (!t.grounded || t.hook) {
      // 飛翔（DECISIONS 391・395）：跳んで落ち始めても前が壁・下が奈落なら、空中でもう一度羽ばたく
      if (canJump && this.jumpX !== null && this.wait <= 0 && wantsFlap(b, t, dir) && b.apply({ type: 'jump', dir }, id)) {
        this.wait = 0.2;
        return 'jump';
      }
      this.lastX = t.x;
      this.stuck = 0;
      return null;
    }
    // 進む先の上に浮島があれば、自動でフックを撃って乗る
    this.scan -= dt;
    if (canHook && this.wait <= 0 && this.scan <= 0) {
      this.scan = 0.12;
      if (hookToIsland(b, id, dir)) {
        this.wait = 0.6;
        this.stuck = 0;
        this.jumpX = null;
        return 'hook';
      }
    }
    // 着地した：跳んだのに進めていなければ失敗を数える
    if (this.jumpX !== null) {
      if ((t.x - this.jumpX) * dir < 8) this.fails++;
      else this.fails = 0;
      this.jumpX = null;
    }
    if (Number.isNaN(this.lastX) || (t.x - this.lastX) * dir > 0.05) {
      this.stuck = 0;
      if (!Number.isNaN(this.lastX) && (t.x - this.lastX) * dir > 0.5) this.fails = 0;
    } else this.stuck += dt;
    this.lastX = t.x;
    if (this.stuck < STUCK_SEC || this.wait > 0) return null;
    // 跳んでもフックでも越えられない所（洞窟の天井の下など）では、何度も跳び続けない
    if (this.fails >= 3) return null;
    this.stuck = 0;
    // 1回跳んで越えられなかった高い壁は、フックで登る
    if (this.fails >= 1 && canHook && hookOverWall(b, id, dir)) {
      this.fails = 0;
      this.wait = 0.5;
      return 'hook';
    }
    if (canJump && b.apply({ type: 'jump', dir }, id)) {
      this.jumpX = t.x;
      this.wait = 0.25;
      return 'jump';
    }
    return null;
  }
}
