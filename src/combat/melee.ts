/**
 * 剣士の跳躍・斬撃（純粋関数。戦闘本体・AI・照準の予測線が共通で使う）。
 */
import { FIXED_DT } from '../data/balance';
import type { TankDef } from '../data/tanks';
import type { WeaponDef } from '../data/weapons';
import type { TankBody } from '../physics/tankBody';
import { settleStep, startJump } from '../physics/tankBody';
import type { Terrain } from '../terrain/terrain';

/** スタミナの既定（剣士） */
export const STAMINA = {
  /** リアルタイム：1秒あたりの回復量 */
  REGEN_PER_SEC: 22,
};

/** 跳躍の初速（上向き正の vy、向きを掛ける前の vx） */
export function leapVelocity(w: WeaponDef, angleDeg: number, power: number): { vx: number; vy: number } {
  const sp = (w.leap?.speed ?? 0) * Math.max(0.05, Math.min(1, power / 100));
  const a = (angleDeg * Math.PI) / 180;
  return { vx: Math.cos(a) * sp, vy: Math.sin(a) * sp };
}

/** 跳び始める（戦闘本体と予測で同じ式） */
export function startLeap(body: TankBody, w: WeaponDef, angleDeg: number, power: number, facing: 1 | -1) {
  const v = leapVelocity(w, angleDeg, power);
  // 水平成分が負（斜め下）でも向きは変えない
  startJump(body, facing, v.vy, v.vx);
}

/**
 * 跳躍の軌跡を予測する（地形だけを見る。ほかのユニットとはぶつからない）。
 * @returns 通った点（数ステップおき）・着地点・落下したか
 */
export function simulateLeap(
  terrain: Terrain,
  from: Pick<TankBody, 'x' | 'y' | 'halfSpan' | 'bodyH'>,
  w: WeaponDef,
  angleDeg: number,
  power: number,
  facing: 1 | -1,
  maxSeconds = 6,
): { path: { x: number; y: number }[]; x: number; y: number; fell: boolean } {
  const b: TankBody = { x: from.x, y: from.y, vy: 0, grounded: true, slope: 0, halfSpan: from.halfSpan, bodyH: from.bodyH, fellOut: false };
  startLeap(b, w, angleDeg, power, facing);
  const path = [{ x: b.x, y: b.y }];
  const n = Math.round(maxSeconds / FIXED_DT);
  for (let i = 0; i < n; i++) {
    if (settleStep(b, terrain, FIXED_DT)) return { path, x: b.x, y: b.y, fell: true };
    if (i % 3 === 0) path.push({ x: b.x, y: b.y });
    if (b.grounded) break;
  }
  path.push({ x: b.x, y: b.y });
  return { path, x: b.x, y: b.y, fell: false };
}

/** 斬撃の当たり範囲（体の前方 reach、頭の少し上〜足の少し下） */
export function slashBox(x: number, y: number, facing: 1 | -1, def: TankDef, w: WeaponDef) {
  const reach = w.melee?.reach ?? 0;
  const back = 4;
  const x0 = facing > 0 ? x - back : x - reach;
  const x1 = facing > 0 ? x + reach : x + back;
  return { x0, x1, y0: y - def.hitbox.h - 12, y1: y + 8 };
}

/** ユニットの当たり判定が斬撃の範囲に入っているか */
export function inSlash(box: { x0: number; x1: number; y0: number; y1: number }, tx: number, ty: number, tdef: TankDef): boolean {
  const hw = tdef.hitbox.w / 2;
  return tx + hw >= box.x0 && tx - hw <= box.x1 && ty >= box.y0 && ty - tdef.hitbox.h <= box.y1;
}
