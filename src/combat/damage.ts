import type { HitTable } from '../data/hit';
import type { TankDef } from '../data/tanks';
import type { WarheadDef } from '../data/weapons';

export type HitType = 'blast' | 'near' | 'direct' | 'weak' | 'chain' | 'poison' | 'counter' | 'zone';

export interface DamageTarget {
  id: number;
  x: number;
  y: number;
  facing: 1 | -1;
  def: TankDef;
}

export interface HitResult {
  hitType: HitType;
  multiplier: number;
  damage: number;
  distance: number;
  /** 盾ゴブリンの盾で防がれた（DECISIONS 349） */
  shielded?: boolean;
}

/** 点と戦車矩形の距離（内部なら0） */
export function distanceToHitbox(t: DamageTarget, px: number, py: number): number {
  const hw = t.def.hitbox.w / 2;
  const cx = Math.max(t.x - hw, Math.min(t.x + hw, px));
  const cy = Math.max(t.y - t.def.hitbox.h, Math.min(t.y, py));
  return Math.hypot(px - cx, py - cy);
}

/** 弱点判定。機体ローカル座標（前方が正）へ変換して判定 */
export function hitsWeakPoint(t: DamageTarget, px: number, py: number, padding: number, padBelow = padding): boolean {
  const lx = (px - t.x) * t.facing;
  const ly = py - t.y;
  return t.def.weakPoints.some(
    (r) => lx >= r.x - padding && lx <= r.x + r.w + padding && ly >= r.y - padding && ly <= r.y + r.h + padBelow,
  );
}

/**
 * 弾の進む向きで見る頭の判定（DECISIONS 508）：直撃の点から進む向き（dir）へ reach px まで、体の箱の中を 0.5px ずつたどり、
 * どこかで頭に入れば頭に当たったとする（上から頭に落ちた弾・横から顔に当たった弾。胸に当たった弾は頭まで届かない）
 */
export function rayHitsWeakPoint(t: DamageTarget, px: number, py: number, dir: { x: number; y: number }, reach: number, padding: number, padBelow = padding): boolean {
  if (hitsWeakPoint(t, px, py, padding, padBelow)) return true;
  const len = Math.hypot(dir.x, dir.y);
  if (!(len > 0) || reach <= 0) return false;
  const ux = dir.x / len;
  const uy = dir.y / len;
  const hw = t.def.hitbox.w / 2 + padding;
  for (let s = 0.5; s <= reach; s += 0.5) {
    const x = px + ux * s;
    const y = py + uy * s;
    // 体の箱を抜けたら、その先は見ない（頭の裏まで通り抜けない）
    if (Math.abs(x - t.x) > hw + 1 || y < t.y - t.def.hitbox.h - padding - 1 || y > t.y + 1) break;
    if (hitsWeakPoint(t, x, y, padding, padBelow)) return true;
  }
  return false;
}

/**
 * 命中区分とダメージを計算する。
 * - 直撃: 弾が戦車の矩形に接触。弱点矩形内なら弱点精密命中
 * - 至近弾: 矩形から nearMissRange 以内
 * - 爆風: blastRadius 以内。距離に応じて blastMax から0へ線形減衰
 */
export function computeHit(
  target: DamageTarget,
  impact: { x: number; y: number; directTankId?: number; dir?: { x: number; y: number }; noHead?: boolean },
  warhead: WarheadDef,
  attackerFirepower: number,
  table: HitTable,
): HitResult | null {
  let hitType: HitType;
  let multiplier: number;
  let distance = 0;
  if (impact.directTankId === target.id) {
    const padBelow = table.weakPadBelow ?? table.weakPointPadding;
    // noHead：雷・使い魔の攻撃は頭に当たってもクリティカルにしない（DECISIONS 509）
    const head = impact.noHead || warhead.directOnly
      ? false
      : impact.dir
        ? rayHitsWeakPoint(target, impact.x, impact.y, impact.dir, table.headReach ?? 0, table.weakPointPadding, padBelow)
        : hitsWeakPoint(target, impact.x, impact.y, table.weakPointPadding, padBelow);
    if (head) {
      hitType = 'weak';
      multiplier = table.weakPoint;
    } else {
      hitType = 'direct';
      multiplier = table.direct;
    }
  } else {
    if (warhead.directOnly) return null;
    distance = distanceToHitbox(target, impact.x, impact.y);
    if (distance <= table.nearMissRange) {
      hitType = 'near';
      multiplier = table.nearMiss;
    } else if (distance < warhead.blastRadius) {
      hitType = 'blast';
      const span = Math.max(1, warhead.blastRadius - table.nearMissRange);
      multiplier = table.blastMax * (1 - (distance - table.nearMissRange) / span);
    } else {
      return null;
    }
  }
  const damage = Math.round(warhead.damage * multiplier * attackerFirepower * target.def.armor);
  if (damage <= 0) return null;
  return { hitType, multiplier, damage, distance };
}
