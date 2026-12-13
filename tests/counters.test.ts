import { describe, expect, it } from 'vitest';
import { Battle } from '../src/core/battle';
import type { BattleSetup, TankState } from '../src/core/types';
import { TANKS } from '../src/data/tanks';
import type { TankId } from '../src/data/tanks';

/** 強キャラ対策（DECISIONS 431）：レン・ミャオ・ノエル・エルドの力と、セラフィナの数値 */
function setup(mine: TankId[], theirs: TankId[]): BattleSetup {
  return {
    seed: 3, stageId: 'highland', mode: 'vsAi',
    units: [
      ...mine.map((tankId, i) => ({ tankId, team: 0, controller: 'human' as const, name: `P${i}` })),
      ...theirs.map((tankId, i) => ({ tankId, team: 1, controller: 'ai' as const, difficulty: 'normal' as const, name: `E${i}` })),
    ],
  };
}
type Heal = { healUnit: (t: TankState, s: TankState, n: number) => void };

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

  it('ミャオが敵にいると、セラフィナは仲間をかばえない', () => {
    const near = (b: Battle) => {
      const [sera, ally] = b.tanks;
      ally.x = sera.x + 40;
      ally.y = sera.y;
      return b.interceptorFor(ally);
    };
    expect(near(new Battle(setup(['seraph_knight', 'storm'], ['orc_warrior'])))?.id).toBe(0);
    expect(near(new Battle(setup(['seraph_knight', 'storm'], ['cat_blades'])))).toBeNull();
  });

  it('エルドが敵にいると、回復は半分になり、その半分がダメージになる', () => {
    const run = (foe: TankId) => {
      const b = new Battle(setup(['storm', 'medic'], [foe]));
      const [t, healer] = b.tanks;
      t.hp = 400;
      (b as unknown as Heal).healUnit(t, healer, 100);
      return t.hp;
    };
    expect(run('orc_warrior')).toBe(500);
    expect(run('twilight_priest')).toBe(400);
  });
});
