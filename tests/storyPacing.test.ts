import { describe, expect, it } from 'vitest';
import { STORY } from '../src/data/story';
import { MATERIALS } from '../src/data/materials';
import { newSave, sanitizeSave } from '../src/meta/collection';
import { battleXp, levelFromXp, skillPointsLeft, unitLevel, xpForLevel } from '../src/meta/progression';
import { battleMaterials } from '../src/meta/enhance';
import { rollDrop, storyGearRates } from '../src/meta/drops';

describe('物語の育成と装備', () => {
  it('旧セーブのレベル、経験値の端数、割り振り、装備は読み直しても保つ', () => {
    const old = newSave();
    delete old.xpRule;
    const before = (n: number) => Math.round(20 * (n - 1) ** 1.6);
    old.units[0].skills = { normal: 3 };
    old.units[0].xp = Math.floor((before(15) + before(16)) / 2);
    old.units[1].xp = before(30);
    old.units[2].stars = 12;
    old.units[2].xp = before(41);
    const next = sanitizeSave(old);
    expect(next.units.map(unitLevel)).toEqual([15, 30, 41]);
    expect(next.units[0].xp).toBeCloseTo((xpForLevel(15) + xpForLevel(16)) / 2, -1);
    expect(next.units[0].skills).toEqual({ normal: 3 });
    expect(skillPointsLeft(next.units[0])).toBe(1);
    expect(next.gear).toEqual(old.gear);
    expect(sanitizeSave(next).units).toEqual(next.units);
  });

  it('序盤の書を絞っても、他モード、石、報酬の再現性は維持', () => {
    const loot = { win: true, difficulty: 'hard' as const, boss: true, kills: 5 };
    const free = battleMaterials(77, loot);
    const early = battleMaterials(77, { ...loot, storyId: '1-6' });
    expect(early.book_l).toBeUndefined();
    expect(early.book_m).toBe(1);
    expect(early.gem).toBe(free.gem);
    expect(early.stone).toBe(free.stone);
    expect(free.book_l).toBe(1);
    expect(battleMaterials(77, { ...loot, storyId: '12-6' })).toEqual(free);
  });

  it('同じ3人で全敵を倒し、書を均等に使うモデルでは第一部で上限に達しない', () => {
    let xp = 0;
    const levels = STORY.map(ch => {
      for (const s of ch.stages) {
        const kills = s.enemies.length;
        const loot = battleMaterials(ch.id * 100 + s.no, { win: true, storyId: s.id, difficulty: s.difficulty, kills, boss: s.boss });
        const bookXp = (loot.book_s ?? 0)*MATERIALS.book_s.xp! + (loot.book_m ?? 0)*MATERIALS.book_m.xp! + (loot.book_l ?? 0)*MATERIALS.book_l.xp!;
        xp += battleXp(true, kills/3) + bookXp/3;
      }
      return levelFromXp(xp, 30);
    });
    expect(levels[2]).toBeGreaterThanOrEqual(12);
    expect(levels[2]).toBeLessThan(20);
    expect(levels[5]).toBeGreaterThan(levels[2]);
    expect(levels[5]).toBeLessThan(30);
    expect(levels[8]).toBe(30);
  });

  it('章ごとに通常装備のSRとSSRが増え、ボスのSR保証は残る', () => {
    const rates = STORY.map(ch => storyGearRates(ch.stages[0].id)!);
    expect(rates[0].SR + rates[0].SSR).toBeCloseTo(.05);
    expect(rates.at(-1)!.SSR).toBe(.14);
    for (let i = 1; i < rates.length; i++) {
      for (const key of ['SSR', 'SR', 'bossSSR'] as const) expect(rates[i][key]).toBeGreaterThan(rates[i-1][key]);
      expect(rates[i].SR + rates[i].SSR).toBeLessThan(1);
    }
    let highEarly = 0, highLate = 0, count = 0;
    for (let seed = 0; seed < 6000; seed++) {
      const drop = (id: string, boss = false) => rollDrop(seed, 2, 'hard', boss, 20, 0, 1, 0, id);
      const first = drop('1-1'), last = drop('12-6');
      if (!!first !== !!last || drop('1-6', true)?.rarity === 'R') throw Error('装備の個数かボス保証が変化');
      if (!first || !last) continue;
      count++;
      highEarly += Number(first.rarity !== 'R');
      highLate += Number(last.rarity !== 'R');
    }
    expect(highEarly/count).toBeCloseTo(.05, 1);
    expect(highLate/count).toBeCloseTo(.5, 1);
  });
});
