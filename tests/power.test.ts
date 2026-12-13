import { describe, expect, it } from 'vitest';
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
