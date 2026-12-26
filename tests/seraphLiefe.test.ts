import { describe, expect, it } from 'vitest';
import { TANKS } from '../src/data/tanks';
import { WEAPONS } from '../src/data/weapons';
import { sanitizeSkills } from '../src/meta/progression';

describe('セラフィナ：飛翔', () => {
  it('召喚に戻っている', () => {
    expect(TANKS.seraph_knight.shelved).toBeFalsy();
    expect(TANKS.seraph_knight.flight).toBeTruthy();
  });
});

describe('リーフェ：蔓の矢', () => {
  it('召喚に戻っていて、地形を作る技は持たない（DECISIONS 740）', () => {
    expect(TANKS.elf_archer.shelved).toBeFalsy();
    expect(TANKS.elf_archer.weapons).toEqual(['normal', 'leaf_arrow', 'vine_bind']);
    for (const w of TANKS.elf_archer.weapons) expect(WEAPONS[w].warhead.vineWall ?? WEAPONS[w].warhead.vineBridge).toBeUndefined();
  });
  it('前の技に振ったレベルは、新しい技へ引き継ぐ', () => {
    expect(sanitizeSkills({ vine_wall: 4, vine_bridge: 3, normal: 2 })).toEqual({ vine_bind: 4, leaf_arrow: 3, normal: 2 });
  });
});
