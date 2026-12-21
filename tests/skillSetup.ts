import type { Battle } from '../src/core/battle';
import type { TankState } from '../src/core/types';
import type { WeaponId } from '../src/data/weapons';

/** 手番とリプレイを検証する場合は、本人のわざが解禁されるまで実際に待機する。 */
export function waitForSkill(b: Battle, id: WeaponId, unitId = b.activeId) {
  if (b.realtime) return;
  for (let i = 0; i < 20000 && b.phase !== 'over'; i++) {
    if (b.phase === 'aiming') {
      if (b.activeId === unitId && b.turnCdLeft(b.tanks[unitId], id) === 0) return;
      b.apply({ type: 'endTurn' });
    }
    b.step();
  }
  throw new Error(id + ' が使える手番に到達できませんでした');
}

/** 地形・配置・状態異常などを固定した技単体の検証用。対象の技だけ準備済みにする。 */
export function readySkill(t: TankState, id: WeaponId) {
  if (t.turnCd) t.turnCd[id] = 0;
}
