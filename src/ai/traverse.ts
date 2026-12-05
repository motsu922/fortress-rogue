import type { Battle } from '../core/battle';

/**
 * 段差・壁を越える手助け（DECISIONS 221）。プレイヤーが歩くパッドを倒したまま、または AI が歩いているときに、
 * 進めなくなったら、その向きへ自動で跳ぶ。跳んでも越えられない高い壁は、前の上の方へフックを撃って登る。
 * 物理・命令はプレイヤーと同じ（apply）で、特別な動きはしない。
 */

/** 越えられない壁：前の上の方へフックを撃つ（刺さって前へ・上へ進める向きを探す）。撃てたら true */
export function hookOverWall(b: Battle, id: number, dir: -1 | 1): boolean {
  const t = b.tanks[id];
  let best: { x: number; y: number; gain: number } | null = null;
  for (let deg = -35; deg <= 85; deg += 5) {
    const r = (deg * Math.PI) / 180;
    const x = t.x + dir * Math.cos(r) * 100;
    const y = t.y - 12 - Math.sin(r) * 100;
    const c = b.hookCast(t, x, y);
    if (!c.hit) continue;
    const gain = (c.ax - t.x) * dir + (t.y - c.ay) * 0.3;
    if (gain > 12 && (!best || gain > best.gain)) best = { x, y, gain };
  }
  if (!best) return false;
  return b.apply({ type: 'hook', x: best.x, y: best.y }, id);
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
      this.lastX = t.x;
      this.stuck = 0;
      return null;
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
