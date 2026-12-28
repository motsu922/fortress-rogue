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
  it('召喚の人数：R 7・SR 18・SSR 15（734 でネジを廃止。グレン・セツナとシノを追加。練り直し中は外す：DECISIONS 359・360・387・388・391・396。479 でドラクス・バルド SR、ザカール・オルガ SSR、480 で組み合わせの新キャラ SR 2・SSR 2 を足した。497 でレオナを SSR に）', () => {
    const n = (r: string) => poolOf('tank').filter((p) => p.rarity === r).length;
    expect([n('R'), n('SR'), n('SSR')]).toEqual([7, 18, 15]);
  });
});
