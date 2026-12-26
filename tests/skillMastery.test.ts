import { describe, expect, it } from 'vitest';
import { HERO_LIST } from '../src/data/tanks';
import { WEAPONS } from '../src/data/weapons';
import { styledWeapons } from '../src/data/basicStyles';
import { evolvedWeapons } from '../src/data/evolutions';
import { masterSkill } from '../src/data/skillMastery';

describe('スキルLv5', () => {
  it('全英雄の各技に実効のある特典を付け、進化前後とも元の定義を変えない', () => {
    for (const tank of HERO_LIST) for (const stars of [0, 8]) {
      const styled = styledWeapons(tank, evolvedWeapons(tank, stars), WEAPONS);
      for (const id of tank.weapons) {
        const w = styled[id] ?? WEAPONS[id];
        const original = structuredClone(w);
        const { mastery, ...result } = masterSkill(tank.id, w);
        expect(mastery?.label).toBeTruthy();
        expect(w).toEqual(original);
        if (!mastery?.effect) expect(result, tank.id + '/' + id).not.toEqual(original);
      }
    }
  });
});
