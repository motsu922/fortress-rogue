/**
 * 剣士のAI：目の前に敵がいれば斬る。いなければ、跳躍の軌跡を同じ物理（combat/melee の simulateLeap）で
 * 総当たりして、敵の目の前に着地できる跳び方を選ぶ。届かなければ歩いて近づく。
 */
import type { Battle } from '../core/battle';
import type { Rng } from '../core/rng';
import type { Difficulty, TankState } from '../core/types';
import { inSlash, simulateLeap, slashBox } from '../combat/melee';
import { WEAPONS } from '../data/weapons';
import type { WeaponDef, WeaponId } from '../data/weapons';
import { AI_PROFILES } from './ai';

export type SwordStep =
  | { kind: 'slash'; weaponId: WeaponId; facing: 1 | -1 }
  | { kind: 'leap'; facing: 1 | -1; angle: number; power: number }
  | { kind: 'move'; dir: -1 | 1 }
  | { kind: 'end' };

/** 近接のわざ（斬撃・刺突）を持つユニット */
export const meleeWeapon = (b: Battle, t: TankState): WeaponDef | null => {
  const id = b.defOf(t).weapons.find((w) => WEAPONS[w].melee);
  return id ? WEAPONS[id] : null;
};
export const isSwordUnit = (b: Battle, t: TankState) => !!meleeWeapon(b, t);

export function planSwordStep(b: Battle, unitId: number, difficulty: Difficulty, rng: Rng): SwordStep {
  const me = b.tanks[unitId];
  const def = b.defOf(me);
  const slash = meleeWeapon(b, me);
  if (!slash) return { kind: 'end' };
  const leap = def.weapons.includes('leap') ? WEAPONS.leap : null;
  const st = me.stamina ?? 0;
  const foes = b.tanks.filter((o) => o.alive && o.team !== me.team);
  if (foes.length === 0) return { kind: 'end' };
  // 1) 目の前の敵を斬る（向きも合わせる）
  if (st >= (slash.melee?.stamina ?? 0)) {
    for (const f of [me.facing, -me.facing as 1 | -1]) {
      const box = slashBox(me.x, me.y, f, def, slash);
      if (foes.some((o) => inSlash(box, o.x, o.y, b.defOf(o)))) return { kind: 'slash', weaponId: slash.id, facing: f };
    }
  }
  if (!me.grounded) return { kind: 'end' };
  const near = foes.reduce((a, c) => (Math.abs(a.x - me.x) + Math.abs(a.y - me.y) < Math.abs(c.x - me.x) + Math.abs(c.y - me.y) ? a : c));
  const dirTo: 1 | -1 = near.x >= me.x ? 1 : -1;
  const reach = slash.melee?.reach ?? 30;
  const distNow = Math.hypot(near.x - me.x, near.y - me.y);
  // 2) 跳躍：敵の目の前（斬れる位置）に降りられる跳び方を探す。斬る分のスタミナも残す
  const leapCost = leap?.leap?.stamina ?? 0;
  if (leap && st >= leapCost + (slash.melee?.stamina ?? 0) && distNow > reach) {
    let best: { angle: number; power: number; d: number } | null = null;
    for (let angle = 15; angle <= 80; angle += 5) {
      for (let power = 20; power <= 100; power += 5) {
        const r = simulateLeap(b.terrain, me, leap, angle, power, dirTo);
        if (r.fell) continue;
        // 斬れる位置：敵の手前 reach の半分ほど。背後からの一撃が強いわざなら敵の向こう側（背中側）
        const behindSide = slash.melee?.backstab ? -near.facing : -dirTo;
        const spotX = near.x + behindSide * reach * 0.55;
        const d = Math.abs(r.x - spotX) + Math.abs(r.y - near.y) * 1.5;
        if (!best || d < best.d) best = { angle, power, d };
      }
    }
    if (best && best.d < distNow - 40) {
      // 難易度に応じた狙いのぶれ（射撃より小さめ）
      const p = AI_PROFILES[difficulty];
      const angle = Math.round(Math.max(10, Math.min(85, best.angle + rng.gaussian() * p.aimErrorAngle * 0.5)) * 10) / 10;
      const power = Math.round(Math.max(10, Math.min(100, best.power + rng.gaussian() * p.aimErrorPower * 0.5)) * 10) / 10;
      return { kind: 'leap', facing: dirTo, angle, power };
    }
  }
  // 3) 歩いて近づく（ターン制は歩ける距離が残っているときだけ）
  if (Math.abs(near.x - me.x) > reach * 0.6 && (b.realtime || def.moveRange - me.moveUsed > 4)) return { kind: 'move', dir: dirTo };
  return { kind: 'end' };
}
