import { existsSync } from 'node:fs';
import { expect, it } from 'vitest';
import { HERO_LIST } from '../src/data/tanks';
import { weaponIcon } from '../src/data/icons';
import { filmOf } from '../src/data/skillFilms';
import { heroMark } from '../src/ui/heroMarks';
import { hasPortrait, portraitUrl } from '../src/data/portraits';

// DECISIONS 586以前に職業共通のアイコンも使っているSSR。今後の追加分は全技に専用の絵が必要。
const original = new Set(['abyss_knight', 'marionetta', 'harmonia', 'flag_captain', 'storm_dragoon', 'zakar',
  'life_mage', 'star_princess', 'olga', 'seraph_knight', 'shino', 'flower_fairy', 'firework_maker']);

it('全SSRの大技は別の素材。新SSRは通常攻撃まで本人専用のアイコンを用意する', () => {
  const unique = new Set<string>();
  const marks = new Set<string>();
  for (const h of HERO_LIST) {
    const f = filmOf(h.id)!;
    expect(existsSync('public/fields/skills/' + f + '-small.webp'), h.name).toBe(true);
    if (h.rarity !== 'SSR') {
      expect(f).toBe(h.rarity === 'SR' ? 'prism' : 'flare');
      const mark = heroMark(h.id);
      expect(mark, h.name).toBeDefined();
      expect(marks.has(mark![0]), h.name).toBe(false);
      marks.add(mark![0]);
      continue;
    }
    expect(hasPortrait(h.id) && existsSync('public/' + portraitUrl(h.id)), h.name).toBe(true);
    expect(unique.has(f), h.name).toBe(false);
    unique.add(f);
    expect(existsSync('public/fields/skills/' + f + '.webp'), h.name).toBe(true);
    if (original.has(h.id)) continue;
    const icons = h.weapons.map(w => weaponIcon(h,w));
    expect(new Set(icons).size, h.name).toBe(h.weapons.length);
    for (const icon of icons) {
      expect(icon?.startsWith('icon_' + h.id + '_'), h.name).toBe(true);
      expect(existsSync('public/sprites/icons/' + icon + '.webp')).toBe(true);
    }
  }
});
