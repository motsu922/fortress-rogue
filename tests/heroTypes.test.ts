import { describe, expect, it } from 'vitest';
import { HERO_TYPES, HERO_TYPE_LABEL, heroTypeOf } from '../src/data/heroTypes';
import { HERO_LIST, TANKS } from '../src/data/tanks';

describe('英雄のタイプ', () => {
  it('旧セーブを含む全英雄にタイプがあり、魔物には付かない', () => {
    for (const def of Object.values(TANKS)) {
      const type = heroTypeOf(def.id);
      if (def.monster) expect(type, def.id).toBeUndefined();
      else expect(HERO_TYPES, def.id).toContain(type);
    }
  });

  it('4つのタイプにそれぞれ編成できる英雄がいる', () => {
    expect(new Set(HERO_LIST.map(t => heroTypeOf(t.id)))).toEqual(new Set(HERO_TYPES));
    expect(HERO_TYPES.map(t => HERO_TYPE_LABEL[t])).toEqual(['攻撃', '守護', '支援', '特殊']);
    expect(heroTypeOf('shino')).toBe('attack');
    expect(heroTypeOf('glen')).toBe('attack');
    expect(heroTypeOf('setsuna')).toBe('guard');
    expect(heroTypeOf('medic')).toBe('support');
    expect(heroTypeOf('flower_fairy')).toBe('special');
  });
});
