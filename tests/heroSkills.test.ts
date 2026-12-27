import { expect, it } from 'vitest';
import { HERO_LIST, TANKS } from '../src/data/tanks';
import { HERO_SKILLS } from '../src/data/heroSkills';
import { WEAPONS } from '../src/data/weapons';
import { styledWeapons } from '../src/data/basicStyles';
import { evolvedWeapons } from '../src/data/evolutions';
import { damageHint } from '../src/data/control';

it('現役全員の全技に設計と戦い方があり、共通のわざを書き換えない', () => {
  const snapshot = JSON.stringify(WEAPONS);
  expect(Object.keys(HERO_SKILLS).sort()).toEqual(HERO_LIST.map(h => h.id).sort());
  for (const hero of HERO_LIST) {
    const kit = HERO_SKILLS[hero.id]!;
    expect(Object.keys(kit.skills).sort(),hero.name).toEqual([...hero.weapons].sort());
    expect(damageHint(hero.id)).toBe(kit.play);
    expect(kit.counter.length).toBeGreaterThan(4);
    for (const stars of [0, 8, 10, 12]) {
      const skills = styledWeapons(hero, evolvedWeapons(hero, stars), WEAPONS);
      for (const id of hero.weapons) {
        const w = skills[id] ?? WEAPONS[id];
        expect(w.id).toBe(id);
        expect(w.warhead.damage).toBeGreaterThanOrEqual(0);
        expect(w.warhead.blastRadius).toBeGreaterThanOrEqual(0);
        expect(w.entryShield ?? 0).toBeLessThan(.2);
      }
    }
  }
  expect(JSON.stringify(WEAPONS)).toBe(snapshot);
});

it('グレンとセツナは遠距離の通常弾より変身時の決め技に威力を配分する', () => {
  for (const d of [TANKS.glen,TANKS.setsuna]) {
    const w = styledWeapons(d, evolvedWeapons(d,12), WEAPONS);
    expect(w[d.weapons[2]]!.warhead.damage).toBeGreaterThan(w.normal!.warhead.damage * w.normal!.volley!.count);
  }
});
