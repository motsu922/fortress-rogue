import { describe, expect, it } from 'vitest';
import { Battle } from '../src/core/battle';
import type { BattleSetup, TankState } from '../src/core/types';

/** ミャオ：猫の着地（DECISIONS 365） */
function setup(): BattleSetup {
  return {
    seed: 3, stageId: 'highland', mode: 'vsAi',
    units: [
      { tankId: 'cat_blades', team: 0, controller: 'human', name: 'P0' },
      { tankId: 'guardian', team: 1, controller: 'ai', difficulty: 'normal', name: 'E0' }, // 近接の敵（後衛狩り DECISIONS 437 の倍率が乗らないように）
    ],
  };
}
const I = (b: Battle) => b as unknown as { chargeContact: (t: TankState) => void };
/** 跳んだ所から drop だけ下で、敵の正面から当たったときのダメージ */
function pounce(drop: number): { dmg: number; popup: number | undefined } {
  const b = new Battle(setup());
  const [me, foe] = b.tanks;
  foe.facing = -1;
  me.facing = -1;
  me.x = foe.x; me.y = foe.y; me.grounded = false;
  me.leapFromY = foe.y - drop;
  me.charging = []; me.chargeWeapon = 'stab';
  const before = foe.hp;
  I(b).chargeContact(me);
  const ev = b.eventLog.find((e) => e.type === 'status' && e.kind === 'catDrop');
  return { dmg: before - foe.hp, popup: ev && ev.type === 'status' ? ev.value : undefined };
}

describe('ミャオの猫の着地', () => {
  it('跳んだ所と同じ高さでは上乗せなし', () => {
    const r = pounce(0);
    expect(r.dmg).toBeGreaterThan(0);
    expect(r.popup).toBeUndefined();
  });
  it('100下で ×1.5、200下以上で ×2（上限）', () => {
    const base = pounce(0).dmg;
    expect(pounce(100).dmg / base).toBeCloseTo(1.5, 1);
    expect(pounce(200).dmg / base).toBeCloseTo(2, 1);
    expect(pounce(400).dmg / base).toBeCloseTo(2, 1);
    expect(pounce(200).popup).toBe(200);
  });
  it('跳んだ所より上の敵には上乗せなし', () => {
    expect(pounce(-150).dmg).toBe(pounce(0).dmg);
  });
});
