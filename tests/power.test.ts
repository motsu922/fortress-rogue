import { describe, expect, it } from 'vitest';
import { renderBudget, wantedFps } from '../src/ui/power';

describe('省電力のコマ数（DECISIONS 321）', () => {
  it('省電力 OFF なら上限なし', () => {
    expect(wantedFps(false, true, true)).toBe(0);
    expect(wantedFps(false, false, false)).toBe(0);
  });
  it('メニューは 30コマ', () => {
    expect(wantedFps(true, false, false)).toBe(30);
    expect(wantedFps(true, false, true)).toBe(30);
  });
  it('戦闘は 120Hz の画面なら 60、60Hz の画面なら指定しない', () => {
    expect(wantedFps(true, true, true)).toBe(60);
    expect(wantedFps(true, true, false)).toBe(0);
  });
  it('省電力「強」は戦闘もずっと 30（DECISIONS 445）', () => {
    expect(wantedFps(true, true, true, true)).toBe(30);
    expect(wantedFps(true, true, false, true)).toBe(30);
    expect(wantedFps(false, true, true, true)).toBe(0);
  });
});

describe('発熱を抑える描画設定（621）', () => {
  const budget = (level: number, home = false) => renderBudget(true, false, level, home);
  it('冷えている間は通常通り、ホーム待機は20に抑える', () => {
    expect(budget(0).cap).toBe(0);
    expect(budget(0, true).cap).toBe(20);
    expect(budget(0).background).toBe(20);
  });
  it('発熱時は段階的に描画を減らし、冷めたら戻す', () => {
    expect([0, 1, 2, 3, 0].map(level => budget(level).cap)).toEqual([0, 30, 30, 20, 0]);
    expect(budget(2).particles).toBeLessThan(budget(1).particles);
    expect(budget(3)).toMatchObject({ background: 10, air: 0 });
    expect(budget(3, true).cap).toBe(15);
  });
  it('省電力OFFは冷えている間は変更せず、強は平常時も上限30を維持', () => {
    const none = { cap: 0, background: 0, air: 1, particles: 1 };
    expect(renderBudget(false, false, 0, false)).toEqual(none);
    expect(renderBudget(false, false, 1, false)).toEqual(none);
    expect(renderBudget(false, false, 0, true)).toEqual(none);
    expect(renderBudget(true, true, 0, false).cap).toBe(30);
  });
  it('省電力OFFでも、iOSが熱いと知らせたら30・とても熱いなら20に抑える', () => {
    expect(renderBudget(false, false, 2, false)).toEqual(budget(2));
    expect(renderBudget(false, false, 2, false)).toMatchObject({ cap: 30, background: 12, air: 0.3, particles: 0.55 });
    expect(renderBudget(false, false, 3, false)).toEqual(budget(3));
    expect(renderBudget(false, false, 3, false)).toMatchObject({ cap: 20, background: 10, air: 0, particles: 0.35 });
    expect(renderBudget(false, false, 3, true).cap).toBe(15);
    // 冷めたら元へ
    expect(renderBudget(false, false, 0, false).cap).toBe(0);
  });
});
