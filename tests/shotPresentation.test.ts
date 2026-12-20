import { describe, expect, it, vi } from 'vitest';
import { heroShot } from '../src/data/heroShots';
import { launchFx, launchKind, passGap, strikeFx, defeatFx } from '../src/effects/shotFx';

describe('発射・命中の見せ方（DECISIONS 519）', () => {
  const effects = () => ({
    intensity: 1, emit: vi.fn(), streak: vi.fn(), muzzleFlash: vi.fn(), lightning: vi.fn(),
  });

  it('英雄の氷と雷は通常の魔法・投げ物と区別する', () => {
    expect(launchKind('magic_cast', heroShot('frost_witch'))).toBe('ice');
    expect(launchKind('spear_throw', heroShot('storm_dragoon'))).toBe('thunder');
    expect(launchKind('holy_cast')).toBe('magic');
    expect(launchKind('spear_throw')).toBe('throw');
  });

  it('銃と大砲だけに発射煙、雷だけに稲妻を出す', () => {
    for (const kind of ['bow', 'gun', 'cannon', 'throw', 'magic', 'ice', 'thunder'] as const) {
      const fx = effects();
      launchFx(fx, kind, 120, 160, Math.PI, 75, 0xffffaa);
      expect(fx.muzzleFlash).toHaveBeenCalledTimes(kind === 'gun' || kind === 'cannon' ? 1 : 0);
      expect(fx.lightning).toHaveBeenCalledTimes(kind === 'thunder' ? 2 : 0);
      expect(fx.streak.mock.calls.length + fx.emit.mock.calls.length).toBeGreaterThan(0);
    }
  });

  it('直撃の輪にクリティカルだけ閃光を加え、低画質では撃破の粒を減らす', () => {
    const fx = effects();
    strikeFx(fx, 10, 20, false);
    expect(fx.emit).toHaveBeenCalledOnce();
    expect(fx.streak).not.toHaveBeenCalled();
    strikeFx(fx, 10, 20, true);
    expect(fx.streak).toHaveBeenCalledTimes(2);
    fx.emit.mockClear();
    fx.intensity = 0.55;
    defeatFx(fx, 10, 20);
    expect(fx.emit.mock.calls.length).toBeLessThan(22);
    expect(fx.emit.mock.calls.length).toBeGreaterThan(0);
  });

  it('左右どちらからでも、敵の前後の2点から頭上・足元のずれを測る', () => {
    const target = { x: 20, y: 70 };
    const a = { x: 0, y: 30 }, b = { x: 40, y: 50 };
    expect(passGap(a, b, target, 25)).toBe(5);
    expect(passGap(b, a, target, 25)).toBe(5);
    expect(passGap({ x: 30, y: 80 }, { x: 10, y: 76 }, target, 25)).toBe(-8);
    expect(passGap(a, b, target, 35)).toBeNull();
    expect(passGap(a, { x: 15, y: 20 }, target, 25)).toBeNull();
    expect(passGap(a, a, target, 25)).toBeNull();
  });
});
