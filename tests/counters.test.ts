import { describe, expect, it } from 'vitest';
import { TANKS } from '../src/data/tanks';
import type { TankId } from '../src/data/tanks';

describe('強キャラ対策（DECISIONS 431）', () => {
  it('対策の力はそのキャラだけ：同じ職業の限定キャラには引き継がない', () => {
    expect(TANKS.phantom.summonBreaker).toBe(3);
    expect(TANKS.medic.headWardAura).toBe(1);
    for (const id of ['cat_blades', 'hood_sword', 'shadow_assassin'] as TankId[]) {
      expect(TANKS[id].summonBreaker).toBeUndefined();
      expect(TANKS[id].antiSummonAura).toBeUndefined();
    }
    for (const id of ['twilight_priest', 'saint', 'flower_fairy', 'sakura_miko'] as TankId[]) expect(TANKS[id].headWardAura).toBeUndefined();
    expect(TANKS.cat_blades.groundAura).toBe(1);
    expect(TANKS.twilight_priest.healCutAura).toBe(1);
  });

  it('セラフィナは攻撃力 1.2・HP 1500・かばった時の回復 8%', () => {
    expect(TANKS.seraph_knight.firepower).toBeCloseTo(1.2);
    expect(TANKS.seraph_knight.maxHp).toBe(1500);
    expect(TANKS.seraph_knight.interceptHeal).toBeCloseTo(0.08);
  });
});
