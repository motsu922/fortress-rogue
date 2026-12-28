import { describe, expect, it } from 'vitest';
import { HERO_LIST, TANKS } from '../src/data/tanks';
import { poolOf } from '../src/meta/gacha';

describe('敵専用の2人は召喚に出ない（DECISIONS 328）', () => {
  it('影盾の騎士・冥府の召喚士は召喚の候補・手に入る英雄に入らない', () => {
    const ids = poolOf('tank').map((p) => p.id);
    for (const id of ['shadow_guard', 'abyss_summoner', 'drax']) {
      expect(TANKS[id as 'shadow_guard'].enemyOnly).toBe(true);
      expect(ids).not.toContain(id);
      expect(HERO_LIST.some((t) => t.id === id)).toBe(false);
    }
  });
  it('テオとゴンザの生活専任後はR6人、SR17人、SSR15人', () => {
    const n = (r: string) => poolOf('tank').filter((p) => p.rarity === r).length;
    expect([n('R'), n('SR'), n('SSR')]).toEqual([6, 17, 15]);
  });
});
