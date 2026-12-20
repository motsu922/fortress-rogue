import { ANGLE_MAX, ANGLE_MIN, FIXED_DT, POWER_MAX } from '../data/balance';
import { WEAPONS } from '../data/weapons';
import type { WarheadDef } from '../data/weapons';
import { isStraightShot, launchVelocity, stepProjectile, straightRange } from '../physics/projectile';
import type { WeaponDef } from '../data/weapons';
import type { Collision, PhysicsEnv, Projectile } from '../physics/projectile';
import { breathCone, breathContact, breathFront } from '../physics/breath';
import { BEHAVIORS } from './weaponBehaviors';
import { applyLinkToProjectile } from '../physics/projectile';

export interface ImpactEvent {
  projectile: Projectile;
  collision: Collision;
}

export interface AdvanceResult {
  impacts: ImpactEvent[];
  spawned: { parent: Projectile; children: Projectile[] }[];
  bounces: { projectile: Projectile; x: number; y: number }[];
  /** 敵を貫いた当たり（爆発せず、その敵にだけ直撃ダメージ） */
  passes: { projectile: Projectile; x: number; y: number; tankId: number; vx?: number; vy?: number }[];
  /** 連鎖：弾が味方（tankId）を通り抜けて、その味方の効果が乗った */
  links: { projectile: Projectile; x: number; y: number; tankId: number }[];
  /** 結晶の壁で跳ね返った（DECISIONS 477） */
  reflects: { projectile: Projectile; x: number; y: number; propId: number }[];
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
  const result: AdvanceResult = { impacts: [], spawned: [], bounces: [], passes: [], links: [], reflects: [] };
  const next: Projectile[] = [];
  for (const p of list) {
    if (!p.alive) continue;
    const weapon = p.weapon ?? WEAPONS[p.weaponId];
    if (p.breath) {
      // 先頭の1体で止めず、広がる扇に触れた敵を1体ずつ直撃扱いにする。
      const c = p.breath;
      p.t = Math.min(c.duration, p.t + dt);
      const r = breathFront(c, p.t);
      p.x = c.x + Math.cos(c.angle) * r;
      p.y = c.y + Math.sin(c.angle) * r;
      const team = env.tanks.find(t => t.id === p.ownerId)?.team;
      for (const t of env.tanks) {
        if (!t.alive || t.id === p.ownerId || (team !== undefined && t.team === team) || p.passed?.includes(t.id)) continue;
        const hit = breathContact(c, t, r);
        if (!hit) continue;
        p.passed = [...(p.passed ?? []), t.id];
        result.impacts.push({ projectile: p, collision: { kind: 'tank', tankId: t.id, ...hit } });
      }
      if (p.t < c.duration) next.push(p);
      else p.alive = false;
      continue;
    }
    const col = stepProjectile(p, weapon, env, dt);
    if (p.passHits?.length) {
      for (const h of p.passHits) result.passes.push({ projectile: p, ...h });
      p.passHits = [];
    }
    if (p.linkHits?.length) {
      for (const h of p.linkHits) result.links.push({ projectile: p, ...h });
      p.linkHits = [];
    }
    if (p.reflectHits?.length) {
      for (const h of p.reflectHits) result.reflects.push({ projectile: p, ...h });
      p.reflectHits = [];
    }
    // 散弾の連鎖：その場で弾が扇形に分かれる（元の弾も1つとして飛び続ける）
    if (p.scatterPending && !col) {
      const kids = scatter(p, p.scatterPending, allocId);
      for (const k of kids) {
        k.ox ??= p.ox;
        k.oy ??= p.oy;
      }
      p.scatterPending = 0;
      result.spawned.push({ parent: p, children: kids });
      next.push(...kids);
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

/** 分裂した子弾にも、親の弾に乗った連鎖を引き継ぐ（散弾はもう一度は分かれない） */
function inheritLinks(parent: Projectile, children: Projectile[]): void {
  // 撃った位置（距離ボーナス）も受け継ぐ
  for (const c of children) {
    c.ox ??= parent.ox;
    c.oy ??= parent.oy;
  }
  if (!parent.linkDefs?.length) return;
  for (const c of children) {
    if (c.linkDefs === parent.linkDefs) continue;
    c.links = parent.links;
    c.linkDefs = parent.linkDefs;
    for (const l of parent.linkDefs) applyLinkToProjectile(c, l, false);
  }
}

/** 散弾：弾を n 個の扇形に分ける（元の弾は真ん中のまま。±16°ずつ開く） */
function scatter(p: Projectile, n: number, allocId: () => number): Projectile[] {
  const out: Projectile[] = [];
  const speed = Math.hypot(p.vx, p.vy);
  const base = Math.atan2(p.vy, p.vx);
  for (let i = 1; i < n; i++) {
    const k = Math.ceil(i / 2) * (i % 2 ? 1 : -1);
    const a = base + (k * 16 * Math.PI) / 180;
    out.push({ ...p, id: allocId(), generation: Math.max(1, p.generation), vx: Math.cos(a) * speed, vy: Math.sin(a) * speed, scatterPending: 0, passed: p.passed ? [...p.passed] : undefined, passHits: [], linkHits: [], reflectHits: [] });
  }
  return out;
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
  /** 当たった時の弾の向き（頭の判定に使う。DECISIONS 508） */
  dir?: { x: number; y: number };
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
      impacts.push({ x: ps.x, y: ps.y, kind: 'tank', tankId: ps.tankId, warhead: ps.projectile.warhead, time: ps.projectile.t, dir: { x: ps.vx ?? ps.projectile.vx, y: ps.vy ?? ps.projectile.vy }, passMult: ((ps.projectile.weapon ?? WEAPONS[ps.projectile.weaponId]).pierceUnits?.damageMult ?? 0.85) + (env.tanks.find((t) => t.id === ps.projectile.ownerId)?.pierceBonus ?? 0) });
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
        dir: { x: im.projectile.vx, y: im.projectile.vy },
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
  const vo = weapon.volley;
  const count = vo?.count ?? 1;
  const out: Projectile[] = [];
  // 散弾の粒ごとの強さのずれ（乱数を使わず決まった順に。予測の線と実際がそろう）
  const JIT = [0, 1, -1, 0.5, -0.5, 0.8, -0.8];
  for (let i = 0; i < count; i++) {
    const k = vo?.centered ? i - (count - 1) / 2 : i;
    const a = Math.max(ANGLE_MIN, Math.min(ANGLE_MAX, angle + k * (vo?.angleStep ?? 0)));
    const pw = Math.max(5, Math.min(100, power + k * (vo?.powerStep ?? 0) + (vo?.powerJitter ? JIT[i % JIT.length] * vo.powerJitter : 0)));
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
      // 煙玉は味方を通過しても分裂・貫通せず、最初の着弾点に1回だけ移動する。
      ...(weapon.smoke || weapon !== WEAPONS[weapon.id] ? { weapon } : {}),
      alive: true,
      windScale,
      pierceLeft: weapon.pierce,
      bouncesLeft: weapon.bounce?.count,
      // 真っ直ぐな弾は、強さで届く距離が決まる（DECISIONS 503）
      ...(weapon.breath ? { breath: breathCone(weapon.breath, muzzleX, muzzleY, a, pw, facing) }
        : isStraightShot(weapon) && pw < POWER_MAX ? { range: straightRange(pw) } : {}),
      ...(vo?.gap && i > 0 ? { hold: vo.gap * i } : {}),
    });
  }
  return out;
}
