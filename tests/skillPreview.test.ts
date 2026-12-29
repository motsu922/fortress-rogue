import { expect, it } from 'vitest';
import { HERO_LIST } from '../src/data/tanks';
import { makeValleyHero } from '../src/data/valleyKit';
import { initialStars, STAR_MAX, type HeroUnit } from '../src/meta/collection';
import { PROGRESSION, raiseSkill, xpForLevel } from '../src/meta/progression';
import { valleyStats } from '../src/ui/skillInfo';
import { skillPreviews } from '../src/ui/skillPreview';

it('全英雄の強化前後の表示が実際に上げた技と一致し、説明だけでは育成値が変わらない', () => {
  for (const hero of HERO_LIST) {
    const u: HeroUnit = { uid: 'a', tank: hero.id, xp: xpForLevel(30), stars: initialStars(hero.id), skills: {} };
    const rows = skillPreviews(u, hero);
    expect(rows.map(r => r.wid)).toEqual(hero.weapons);
    expect(rows.filter(r => r.sig)).toHaveLength(1);
    rows.forEach((r, i) => {
      expect(r.description(), hero.id).not.toMatch(/NaN|undefined|^$/);
      expect(r.next.length, hero.id).toBeGreaterThan(0);
      const copy = { ...u, skills: {} };
      expect(raiseSkill(copy, r.wid)).toBe(true);
      const raised = makeValleyHero(hero, copy.skills, u.stars, 30);
      expect(r.next, r.name).toEqual(valleyStats(raised, i));
    });
    expect(u.skills).toEqual({});
  }
});

it('赤星の進化後もLv5の特典は解放前の予告どおりで、次の強化は表示しない', () => {
  for (const hero of HERO_LIST) {
    const u: HeroUnit = { uid: 'b', tank: hero.id, xp: xpForLevel(30), stars: STAR_MAX, skills: {} };
    // 仲間投げなどは通常攻撃の強さにも依存する。1回の操作で選んだ技だけを上げる。
    hero.weapons.forEach((id, i) => {
      u.skills = { [id]: PROGRESSION.skillMax - 1 };
      const before = skillPreviews(u, hero)[i];
      expect(raiseSkill(u, id)).toBe(true);
      const r = skillPreviews(u, hero)[i];
      expect(r.now, r.name).toEqual(before.next);
      expect(r.next).toEqual([]);
      expect(r.perk).toBeTruthy();
      expect(r.perk).toBe(before.perk);
      expect(r.change).toBe('MAX');
    });
  }
});
