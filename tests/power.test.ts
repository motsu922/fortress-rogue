import { describe, expect, it, vi } from 'vitest';
import { CALM_FPS, wantedFps } from '../src/ui/power';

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
  it('戦闘で何も動いていない間は 2コマに1回（省電力のときだけ。DECISIONS 444）', () => {
    expect(wantedFps(true, true, false, true)).toBe(CALM_FPS);
    expect(wantedFps(true, true, true, true)).toBe(CALM_FPS);
    expect(wantedFps(false, true, false, true)).toBe(0);
  });
  it('省電力「強」は戦闘もずっと 30（DECISIONS 445）', () => {
    expect(wantedFps(true, true, true, false, true)).toBe(30);
    expect(wantedFps(true, true, false, false, true)).toBe(30);
    expect(wantedFps(false, true, true, false, true)).toBe(0);
  });
});

describe('コマ数の上限を変えても、描く輪が2本にならない（DECISIONS 458）', () => {
  it('戦闘の「静か」が変わっても、その場では setFPSLimit を呼ばず、コマの処理のあとで1回だけ呼ぶ', async () => {
    vi.useFakeTimers();
    const g = globalThis as unknown as Record<string, unknown>;
    const had = { window: g.window, raf: g.requestAnimationFrame };
    g.window = { setInterval: () => 0 };
    g.requestAnimationFrame = () => 0;
    try {
      const { settings } = await import('../src/ui/settings');
      settings.powerSave = true;
      settings.powerSaveMax = false;
      const { installPowerSave, setBattleCalm } = await import('../src/ui/power');
      const calls: number[] = [];
      const game = { scene: { isActive: (k: string) => k === 'Battle' }, loop: { setFPSLimit: (n: number) => calls.push(n) } };
      installPowerSave(game as never);
      calls.length = 0;
      setBattleCalm(true);
      setBattleCalm(false);
      setBattleCalm(true);
      expect(calls).toEqual([]);
      vi.runAllTimers();
      expect(calls).toEqual([CALM_FPS]);
    } finally {
      g.window = had.window;
      g.requestAnimationFrame = had.raf;
      vi.useRealTimers();
    }
  });
});
