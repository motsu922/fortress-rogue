import { ANGLE_MAX, ANGLE_MIN, FIXED_DT } from '../data/balance';
import { WEAPONS } from '../data/weapons';
import type { WarheadDef } from '../data/weapons';
import { launchVelocity, stepProjectile } from '../physics/projectile';
import type { WeaponDef } from '../data/weapons';
import type { Collision, PhysicsEnv, Projectile } from '../physics/projectile';
import { BEHAVIORS } from './weaponBehaviors';
import { applyLink } from '../data/links';

export interface ImpactEvent {
  projectile: Projectile;
  collision: Collision;
}

export interface AdvanceResult {
  impacts: ImpactEvent[];
  spawned: { parent: Projectile; children: Projectile[] }[];
  bounces: { projectile: Projectile; x: number; y: number }[];
  /** 敵を貫いた当たり（爆発せず、その敵にだけ直撃ダメージ） */
  passes: { projectile: Projectile; x: number; y: number; tankId: number }[];
  /** 連鎖：弾が味方（tankId）を通り抜けて、その味方の効果が乗った */
  links: { projectile: Projectile; x: number; y: number; tankId: number }[];
}

/**
 * 飛翔中の全弾を1固定ステップ進める。戦闘本体とAIシミュレーションの双方がこの関数を使う
 * （AIに特別な物理を与えないため）。
 */
export function advanceProjectiles(
  list: Projectile[],
  env: PhysicsEnv,
  allocId: () => number,
  dt = FIXED_DT,
): AdvanceResult {
  const result: AdvanceResult = { impacts: [], spawned: [], bounces: [], passes: [], links: [] };
  const next: Projectile[] = [];
  for (const p of list) {
    if (!p.alive) continue;
    const weapon = WEAPONS[p.weaponId];
    const col = stepProjectile(p, weapon, env, dt);
    if (p.passHits?.length) {
      for (const h of p.passHits) result.passes.push({ projectile: p, ...h });
      p.passHits = [];
    }
    if (p.linkHits?.length) {
      for (const h of p.linkHits) result.links.push({ projectile: p, ...h });
      p.linkHits = [];
    }
    const behavior = BEHAVIORS[weapon.behavior];
    if (col && col.kind !== 'out' && behavior.onCollide?.(p, col, env, { weapon, allocId })) {
      result.bounces.push({ projectile: p, x: col.x, y: col.y });
      next.push(p);
      continue;
    }
    if (col) {
      p.alive = false;
      const spawned = col.kind !== 'out' ? (behavior.onImpact?.(p, col, { weapon, allocId }) ?? null) : null;
      if (spawned) {
        inheritLinks(p, spawned);
        result.spawned.push({ parent: p, children: spawned });
        next.push(...spawned);
      } else result.impacts.push({ projectile: p, collision: col });
      continue;
    }
    if (behavior.detonate?.(p)) {
      p.alive = false;
      result.impacts.push({ projectile: p, collision: { kind: 'air', x: p.x, y: p.y } });
      continue;
    }
    const replaced = behavior.afterStep?.(p, { weapon, allocId, env }) ?? null;
    if (replaced) {
      inheritLinks(p, replaced);
      p.alive = false;
      result.spawned.push({ parent: p, children: replaced });
      next.push(...replaced);
    } else {
      next.push(p);
    }
  }
  list.length = 0;
  list.push(...next);
  return result;
}

/** 分裂した子弾にも、親の弾に乗った連鎖を引き継ぐ */
function inheritLinks(parent: Projectile, children: Projectile[]): void {
  if (!parent.linkDefs?.length) return;
  for (const c of children) {
    if (c.linkDefs === parent.linkDefs) continue;
    c.links = parent.links;
    c.linkDefs = parent.linkDefs;
    for (const l of parent.linkDefs) c.warhead = applyLink(c.warhead, l);
  }
}

export interface TracedImpact {
  x: number;
  y: number;
  kind: Collision['kind'];
  tankId?: number;
  warhead: WarheadDef;
  time: number;
  /** 敵を貫いた当たり：tankId の敵にだけ、直撃ダメージ×passMult（爆風なし） */
  passMult?: number;
}

export interface TraceResult {
  impacts: TracedImpact[];
  /** 各弾の軌跡（練習モードの予測線用）。recordPath=true の時のみ */
  paths: { x: number; y: number }[][];
  apexY: number;
  /** 連鎖：弾が通り抜けて効果が乗った味方 */
  links: { x: number; y: number; tankId: number }[];
}

/**
 * 地形を変更せずに射撃を最後まで予測する（AI評価・練習モードの予測弾道）。
 */
export function simulateShot(env: PhysicsEnv, initial: Projectile | Projectile[], recordPath = false, pathStride = 3): TraceResult {
  let idSeq = 1_000_000;
  const list: Projectile[] = (Array.isArray(initial) ? initial : [initial]).map((p) => ({ ...p }));
  const impacts: TracedImpact[] = [];
  const links: TraceResult['links'] = [];
  const pathById = new Map<number, { x: number; y: number }[]>();
  const paths: { x: number; y: number }[][] = [];
  let apexY = list[0]?.y ?? 0;
  if (recordPath) {
    for (const p of list) {
      const first = [{ x: p.x, y: p.y }];
      pathById.set(p.id, first);
      paths.push(first);
    }
  }
  let step = 0;
  while (list.length > 0 && step < 5000) {
    step++;
    const r = advanceProjectiles(list, env, () => idSeq++);
    for (const l of r.links) links.push({ x: l.x, y: l.y, tankId: l.tankId });
    for (const s of r.spawned) {
      if (recordPath) {
        for (const c of s.children) {
          const path = [{ x: c.x, y: c.y }];
          pathById.set(c.id, path);
          paths.push(path);
        }
      }
    }
    for (const ps of r.passes) {
      impacts.push({ x: ps.x, y: ps.y, kind: 'tank', tankId: ps.tankId, warhead: ps.projectile.warhead, time: ps.projectile.t, passMult: (WEAPONS[ps.projectile.weaponId].pierceUnits?.damageMult ?? 1) + (env.tanks.find((t) => t.id === ps.projectile.ownerId)?.pierceBonus ?? 0) });
    }
    for (const im of r.impacts) {
      if (recordPath) pathById.get(im.projectile.id)?.push({ x: im.collision.x, y: im.collision.y });
      impacts.push({
        x: im.collision.x,
        y: im.collision.y,
        kind: im.collision.kind,
        tankId: im.collision.kind === 'tank' ? im.collision.tankId : undefined,
        warhead: im.projectile.warhead,
        time: im.projectile.t,
      });
    }
    for (const p of list) {
      if (p.y < apexY) apexY = p.y;
      if (recordPath && step % pathStride === 0) pathById.get(p.id)?.push({ x: p.x, y: p.y });
    }
  }
  return { impacts, paths, apexY, links };
}

/**
 * 1回の射撃で発射される弾を生成する（一斉射・貫通・跳弾の初期状態を含む）。
 * 戦闘本体・AI・練習モードの予測線が共通で使う。
 */
export function spawnShot(
  weapon: WeaponDef,
  muzzleX: number,
  muzzleY: number,
  angle: number,
  power: number,
  facing: 1 | -1,
  ownerId: number,
  windScale: number,
  allocId: () => number,
): Projectile[] {
  const count = weapon.volley?.count ?? 1;
  const out: Projectile[] = [];
  for (let i = 0; i < count; i++) {
    const a = Math.max(ANGLE_MIN, Math.min(ANGLE_MAX, angle + i * (weapon.volley?.angleStep ?? 0)));
    const pw = Math.max(5, Math.min(100, power + i * (weapon.volley?.powerStep ?? 0)));
    const v = launchVelocity(weapon, a, pw, facing);
    out.push({
      id: allocId(),
      ownerId,
      weaponId: weapon.id,
      generation: 0,
      x: muzzleX,
      y: muzzleY,
      vx: v.vx,
      vy: v.vy,
      t: 0,
      prevVy: v.vy,
      warhead: weapon.warhead,
      alive: true,
      windScale,
      pierceLeft: weapon.pierce,
      bouncesLeft: weapon.bounce?.count,
    });
  }
  return out;
}
