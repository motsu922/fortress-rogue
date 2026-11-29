import { COLLISION_SUBSTEP, FIXED_DT, GRAVITY, LEAP_ANGLE_MIN, OUT_OF_STAGE_MARGIN } from '../data/balance';
import type { Terrain } from '../terrain/terrain';
import { updateSlope } from './tankBody';
import type { TankBody } from './tankBody';

export interface LeapBody extends TankBody {
  vx: number;
}

export function startLeap(body: TankBody, angle: number, power: number, facing: 1 | -1, launchSpeed: number): LeapBody {
  const radians = Math.max(LEAP_ANGLE_MIN, angle) * Math.PI / 180;
  const speed = launchSpeed * power / 100;
  return {
    ...body,
    grounded: false,
    slope: 0,
    vx: Math.cos(radians) * speed * facing,
    vy: -Math.sin(radians) * speed,
  };
}

/** 同じ固定ステップを実際の飛び込みと予測線で使う。 */
export function stepLeap(body: LeapBody, terrain: Terrain, height: number): void {
  body.vy += GRAVITY * FIXED_DT;
  const count = Math.ceil(Math.max(Math.abs(body.vx), Math.abs(body.vy)) * FIXED_DT / COLLISION_SUBSTEP) || 1;
  const dt = FIXED_DT / count;
  for (let i = 0; i < count; i++) {
    const y = body.y + body.vy * dt;
    if (body.vy > 0 && solidRow(terrain, body, y)) {
      body.y = Math.floor(y);
      body.vx = body.vy = 0;
      body.grounded = true;
      updateSlope(body, terrain);
      return;
    }
    if (body.vy < 0 && solidRow(terrain, body, y - height)) body.vy = 0;
    else body.y = y;

    const x = body.x + body.vx * dt;
    if (x < body.halfSpan || x >= terrain.width - body.halfSpan || hitsWall(terrain, body, x, height)) body.vx = 0;
    else body.x = x;
    if (body.y > terrain.height + OUT_OF_STAGE_MARGIN) {
      body.fellOut = true;
      return;
    }
  }
}

function solidRow(terrain: Terrain, body: TankBody, y: number): boolean {
  for (let x = -body.halfSpan; x <= body.halfSpan; x++) {
    if (terrain.isSolid(body.x + x, y)) return true;
  }
  return false;
}

function hitsWall(terrain: Terrain, body: LeapBody, x: number, height: number): boolean {
  if (body.vx === 0) return false;
  const edge = x + Math.sign(body.vx) * body.halfSpan;
  for (let y = 1; y <= height; y++) {
    if (terrain.isSolid(edge, body.y - y)) return true;
  }
  return false;
}
