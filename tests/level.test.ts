import { describe, expect, it } from 'vitest';
import { Battle, LEVEL_ATK, LEVEL_HP, applyLevel } from '../src/core/battle';
import type { BattleSetup } from '../src/core/types';
import { TANKS } from '../src/data/tanks';

const setup = (level: number): BattleSetup => ({
  seed: 5,
  stageId: 'meadow',
  mode: 'vsAi',
  units: [
    { tankId: 'storm', team: 0, controller: 'ai', difficulty: 'normal', name: 'P', level },
    { tankId: 'orc_warrior', team: 1, controller: 'ai', difficulty: 'normal', name: 'E' },
  ],
});

describe('英雄のレベルで HP と攻撃力が上がる（DECISIONS 247）', () => {
  it('Lv1 はそのまま。レベル1つごとに HP +1.5%・攻撃力 +1%', () => {
    expect(applyLevel(TANKS.storm, 1)).toBe(TANKS.storm);
    const d = applyLevel(TANKS.storm, 21);
    expect(d.maxHp).toBe(Math.round(TANKS.storm.maxHp * (1 + LEVEL_HP * 20)));
    expect(d.firepower).toBeCloseTo(TANKS.storm.firepower * (1 + LEVEL_ATK * 20), 6);
    expect(LEVEL_HP).toBe(0.015);
    expect(LEVEL_ATK).toBe(0.01);
  });
  it('戦闘でも：高いレベルの英雄は HP が多く、攻撃力が高い', () => {
    const lo = new Battle(setup(1));
    const hi = new Battle(setup(30));
    expect(hi.tanks[0].maxHp).toBeGreaterThan(lo.tanks[0].maxHp * 1.4);
    expect(hi.tanks[0].hp).toBe(hi.tanks[0].maxHp);
    expect(hi.firepowerOf(hi.tanks[0])).toBeCloseTo(lo.firepowerOf(lo.tanks[0]) * 1.29, 3);
    // 魔物（レベル無し）は変わらない
    expect(hi.tanks[1].maxHp).toBe(lo.tanks[1].maxHp);
  });
});
