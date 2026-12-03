import { describe, expect, it } from 'vitest';
import { Battle, RED_STAR_SKILL, redStarSkillMult } from '../src/core/battle';

describe('赤星の段階ボーナス', () => {
  it('赤★2・4・6 で倍率が段階的に大きく上がる', () => {
    expect(redStarSkillMult(5)).toBe(1);
    expect(redStarSkillMult(7)).toBe(1); // 赤★1
    expect(redStarSkillMult(8)).toBe(RED_STAR_SKILL[0].mult); // 赤★2
    expect(redStarSkillMult(9)).toBe(RED_STAR_SKILL[0].mult);
    expect(redStarSkillMult(10)).toBe(RED_STAR_SKILL[1].mult); // 赤★4
    expect(redStarSkillMult(12)).toBe(RED_STAR_SKILL[2].mult); // 赤★6
    expect(RED_STAR_SKILL[0].mult).toBeGreaterThanOrEqual(1.2);
    expect(RED_STAR_SKILL[2].mult).toBeGreaterThan(RED_STAR_SKILL[1].mult);
  });

  it('戦闘のスキル倍率に掛かる（スキルLvと掛け合わせ）', () => {
    const mk = (stars: number) =>
      new Battle({
        seed: 1,
        stageId: 'meadow',
        mode: 'vsAi',
        units: [
          { tankId: 'storm', team: 0, controller: 'human', name: 'A', stars, skillLevels: { normal: 3 } as never },
          { tankId: 'orc_warrior', team: 1, controller: 'dummy', name: 'B' },
        ],
      } as never);
    const w = 'normal' as never;
    const base = mk(6);
    const red6 = mk(12);
    const t0 = base.tanks[0];
    const t1 = red6.tanks[0];
    expect(red6.skillPower(t1, w) / base.skillPower(t0, w)).toBeCloseTo(RED_STAR_SKILL[2].mult, 5);
    expect(base.skillPower(t0, undefined)).toBe(1);
  });
});
