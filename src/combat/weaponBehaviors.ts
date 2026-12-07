import type { BehaviorId, WeaponDef } from '../data/weapons';
import { hopToward, nearestFoe, pitTarget } from '../physics/projectile';
import type { Collision, PhysicsEnv, Projectile } from '../physics/projectile';

/**
 * 弾の振る舞い拡張ポイント。
 * 将来の貫通弾・跳弾・電撃弾・重力弾・メテオ弾は、ここに BehaviorId と処理を追加し、
 * WeaponDef.behavior で参照するだけで追加できる。
 */
export interface BehaviorContext {
  weapon: WeaponDef;
  allocId: () => number;
  /** 地形・機体（隕石が落ちる先の敵を探す） */
  env?: PhysicsEnv;
}

export interface WeaponBehavior {
  /** 物理ステップ後（衝突なし時）に呼ばれる。返した配列で弾を置き換える（分裂など）。null なら変化なし */
  afterStep?(p: Projectile, ctx: BehaviorContext): Projectile[] | null;
  /** 地形・戦車に衝突した時。true を返すと爆発せず飛び続ける（跳弾など） */
  onCollide?(p: Projectile, col: Collision, env: PhysicsEnv, ctx: BehaviorContext): boolean;
  /** 着弾時に爆発の代わりに新しい弾を生む（空爆など）。null なら通常の爆発 */
  onImpact?(p: Projectile, col: Collision, ctx: BehaviorContext): Projectile[] | null;
  /** 物理ステップ後に true を返すと、その場（空中）で炸裂する */
  detonate?(p: Projectile): boolean;
}

/** 空爆：信号弾の着弾点の上空から、少しずつ時間差をつけて爆弾を落とす */
const airstrike: WeaponBehavior = {
  onImpact(p, col, { weapon, allocId }) {
    const a = weapon.airstrike;
    if (!a || p.generation !== 0 || col.kind === 'out') return null;
    const out: Projectile[] = [];
    for (let i = 0; i < a.bombs; i++) {
      const x = col.x + (i - (a.bombs - 1) / 2) * a.spacing;
      const y = -40 - i * 26;
      out.push({ id: allocId(), ownerId: p.ownerId, weaponId: p.weaponId, generation: 1, x, y, vx: 0, vy: 160, t: 1, prevVy: 160, warhead: a.bomb, weapon: p.weapon, alive: true, windScale: p.windScale });
    }
    return out;
  },
};

/** 地形の法線（空いている方向）を周囲のセルから推定 */
export function terrainNormal(env: PhysicsEnv, x: number, y: number): { nx: number; ny: number } {
  let sx = 0;
  let sy = 0;
  for (let dy = -4; dy <= 4; dy++)
    for (let dx = -4; dx <= 4; dx++) {
      if (dx * dx + dy * dy > 16) continue;
      if (env.terrain.isSolid(x + dx, y + dy)) {
        sx -= dx;
        sy -= dy;
      }
    }
  const l = Math.hypot(sx, sy);
  return l < 1e-6 ? { nx: 0, ny: -1 } : { nx: sx / l, ny: sy / l };
}

const bounce: WeaponBehavior = {
  onCollide(p, col, env, { weapon }) {
    if (col.kind !== 'terrain' || (p.bouncesLeft ?? 0) <= 0) return false;
    const { nx, ny } = terrainNormal(env, col.x, col.y);
    const dot = p.vx * nx + p.vy * ny;
    if (dot >= 0) return false;
    const e = weapon.bounce?.restitution ?? 0.7;
    p.vx = (p.vx - 2 * dot * nx) * e;
    p.vy = (p.vy - 2 * dot * ny) * e;
    p.x = col.prevX + nx;
    p.y = col.prevY + ny;
    // 穴（クレーター）・壁際の敵がすぐそばにいれば、そちらへ跳ね戻る（DECISIONS 302）。
    // 敵に当たった直後の穴の壁での跳ね返りは数えない（穴の中では、跳ね返りの数だけ敵に当たる）
    const pit = pitTarget(env, p, p.x, p.y);
    if (pit) hopToward(p, p.x, p.y, pit.cx, pit.cy, Math.hypot(p.vx, p.vy), weapon.gravityScale);
    if (!(pit && p.bounceFrom !== undefined)) p.bouncesLeft = (p.bouncesLeft ?? 0) - 1;
    // 壁で跳ねたら、さっき跳ね返った敵にもまた当たる（狭い所で何度も当たる。DECISIONS 300）
    p.bounceFrom = undefined;
    return true;
  },
};

const pierce: WeaponBehavior = {};

const meteor: WeaponBehavior = {
  afterStep(p, { weapon, env }) {
    if (p.dived || !weapon.meteor) return null;
    if (p.prevVy < 0 && p.vy >= 0) {
      p.dived = true;
      const m = weapon.meteor;
      // 最高点の真下に近い敵（横の距離が lockRange 以内で、下にいる）へ一直線に落ちる。いなければ真下
      const ownerTeam = env?.tanks.find((t) => t.id === p.ownerId)?.team;
      const f = env ? nearestFoe(env, ownerTeam, (_t, cx, cy) => (cy > p.y && Math.abs(cx - p.x) <= m.lockRange ? Math.abs(cx - p.x) : Infinity)) : null;
      if (f && Math.abs(f.cx - p.x) <= m.lockRange && f.cy > p.y) {
        const dx = f.cx - p.x;
        const dy = f.cy - p.y;
        const l = Math.hypot(dx, dy);
        p.vx = (dx / l) * m.dropSpeed;
        p.vy = (dy / l) * m.dropSpeed;
      } else {
        p.vx = 0;
        p.vy = m.dropSpeed;
      }
      p.prevVy = p.vy;
    }
    return null;
  },
};

const standard: WeaponBehavior = {};

const split: WeaponBehavior = {
  afterStep(p, { weapon, allocId }) {
    const s = weapon.split;
    if (!s || p.generation !== 0) return null;
    const trigger = s.trigger === 'apex' ? p.prevVy < 0 && p.vy >= 0 : p.t >= s.triggerTime;
    if (!trigger) return null;
    const base = Math.atan2(p.vy, p.vx);
    const speed = Math.hypot(p.vx, p.vy) * s.speedScale;
    const spread = (s.spreadDeg * Math.PI) / 180;
    const children: Projectile[] = [];
    for (let i = 0; i < s.count; i++) {
      const f = s.count === 1 ? 0 : i / (s.count - 1) - 0.5;
      const a = base + f * spread;
      children.push({
        id: allocId(),
        ownerId: p.ownerId,
        weaponId: p.weaponId,
        generation: 1,
        x: p.x,
        y: p.y,
        vx: Math.cos(a) * speed,
        vy: Math.sin(a) * speed,
        t: p.t,
        prevVy: Math.sin(a) * speed,
        warhead: s.child,
        weapon: p.weapon,
        alive: true,
        windScale: p.windScale,
      });
    }
    return children;
  },
};

/** 頂点炸裂：放物線のいちばん高い所で、空中で弾ける（浮島生成など） */
const apex: WeaponBehavior = {
  detonate(p) {
    return p.prevVy < 0 && p.vy >= 0;
  },
};

export const BEHAVIORS: Record<BehaviorId, WeaponBehavior> = { standard, split, bounce, pierce, meteor, airstrike, apex };
