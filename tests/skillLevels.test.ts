import { describe, expect, it } from 'vitest';
import { TANKS } from '../src/data/tanks';
import { WEAPONS } from '../src/data/weapons';
import { skillStats } from '../src/ui/skillInfo';

// DECISIONS 355: スキルLvを上げたら、どのわざも説明の数値が変わる
describe('skill levels', () => {
  const ids = new Set(Object.values(TANKS).filter((t) => !t.retired && !t.enemyOnly).flatMap((t) => t.weapons));
  for (const id of ids) {
    it(`${id} changes every level`, () => {
      const w = WEAPONS[id];
      for (let lv = 1; lv < 5; lv++) {
        const a = skillStats(w, { firepower: 1, lv, turnCd: 2 }).join(' ');
        const b = skillStats(w, { firepower: 1, lv: lv + 1, turnCd: 2 }).join(' ');
        expect(b, `${id} Lv${lv}→${lv + 1}: ${a}`).not.toBe(a);
      }
    });
  }
  it('no parenthetical explanations', () => {
    for (const id of ids) for (const s of skillStats(WEAPONS[id], { firepower: 1, lv: 1, turnCd: 2 })) expect(s, id).not.toMatch(/[（(]/);
  });
});
