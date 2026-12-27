import { describe, expect, it } from 'vitest';
import { BASIC_STYLE_OF, styledWeapons, totalDamage } from '../src/data/basicStyles';
import { evolvedWeapons } from '../src/data/evolutions';
import { UNIT_LIST } from '../src/data/tanks';
import { WEAPONS } from '../src/data/weapons';

describe('通常攻撃の型', () => {
  it('型を付けたキャラはすべて実在し、通常攻撃を持っている', () => {
    for (const k of Object.keys(BASIC_STYLE_OF)) {
      const d = UNIT_LIST.find((u) => u.id === k);
      expect(d, k).toBeTruthy();
      expect(d!.weapons.some((w) => w === 'normal' || w === 'bullet'), k).toBe(true);
    }
  });

  it('通常弾の進化で技の威力は増えず、射撃は総威力を伸ばす', () => {
    const archer = UNIT_LIST.find(d => d.id === 'elf_archer')!;
    const base = styledWeapons(archer, {}, WEAPONS);
    const evo = styledWeapons(archer, evolvedWeapons(archer, 8), WEAPONS);
    expect(evo.vine_bind!.warhead.damage).toBe(base.vine_bind!.warhead.damage);
    expect(totalDamage(evo.normal!)).toBeGreaterThan(totalDamage(base.normal!));
    expect(totalDamage(evo.normal!)).toBeLessThan(totalDamage(base.normal!) * 1.3);
  });
});
