import { describe, expect, it } from 'vitest';
import { HERO_SHOTS, SHOT_FX_NAMES, heroShot, heroShotArtKey } from '../src/data/heroShots';
import { HERO_LIST } from '../src/data/tanks';

describe('英雄ごとの投擲物と演出（DECISIONS 480）', () => {
  it('ガチャ・初期の英雄30人すべてに投げる物と演出がある', () => {
    const missing = HERO_LIST.filter((t) => !heroShot(t.id)).map((t) => t.id);
    expect(missing).toEqual([]);
  });
  it('表にあるのは実在する英雄だけ', () => {
    const ids = new Set(HERO_LIST.map((t) => t.id as string));
    for (const id of Object.keys(HERO_SHOTS)) expect(ids.has(id)).toBe(true);
  });
  it('演出は13パターンをすべて使い、どれも名前がある', () => {
    const used = new Set(Object.values(HERO_SHOTS).map((s) => s!.fx));
    expect(used.size).toBe(13);
    for (const fx of used) expect(SHOT_FX_NAMES[fx]).toBeTruthy();
  });
  it('ジークの槍は他の弾よりずっと長い（体の約1.5倍）', () => {
    const sieg = heroShot('storm_dragoon')!;
    const others = Object.entries(HERO_SHOTS).filter(([id]) => id !== 'storm_dragoon').map(([, s]) => s!.len);
    expect(sieg.len).toBeGreaterThanOrEqual(40);
    expect(sieg.len).toBeGreaterThan(Math.max(...others) * 1.6);
    expect(sieg.spin).toBeUndefined(); // 槍は回らず、飛ぶ向きに傾く
  });
  it('絵のキーは hero_<id>', () => {
    expect(heroShotArtKey('storm_dragoon')).toBe('hero_storm_dragoon');
  });
});
