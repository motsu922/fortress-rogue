import { describe, expect, it } from 'vitest';
import { ALERT_END, ALERT_START, RITUAL_MS, planRitual } from '../src/data/summon';

const r = { rarity: 'R' } as const;
const sr = { rarity: 'SR' } as const;
const ssr = { rarity: 'SSR' } as const;

describe('祭壇のクリスタル', () => {
  it('色に確定パターンを作らず、SSRがない限り先バレと振動を出さない', () => {
    for (const result of [r, sr, ssr]) {
      const colors = new Set<string>();
      for (let i = 0; i < 100; i++) {
        const cue = planRitual([result], () => i / 100);
        colors.add(cue.tint);
        expect(cue.vibrateAt).toBeNull();
        if (result !== ssr) expect(cue.alertAt).toBeNull();
      }
      expect(colors.size).toBe(3);
    }
    expect(planRitual([r, sr, sr], () => 0).alertAt).toBeNull();
  });

  it('SSRでも先バレなしの回があり、発生時刻はクリスタル演出の範囲で変わる', () => {
    expect(planRitual([ssr], () => 0.9).alertAt).toBeNull();
    const times = [0, 0.47, 0.99999].map(t => {
      const values = [0.71, 0.2, t];
      return planRitual([sr, ssr, r], () => values.shift()!).alertAt;
    });
    expect(times).toEqual([ALERT_START, ALERT_START + Math.floor((ALERT_END - ALERT_START) * 0.47), ALERT_END - 1]);
    expect(ALERT_START).toBeGreaterThan(0);
    expect(ALERT_END).toBeLessThan(RITUAL_MS);
  });

  it('同じSSRが2回でも振動。先バレなしでも振動でき、抽選順は変えない', () => {
    const results = Object.freeze([ssr, sr, r, ssr]);
    const early = planRitual(results, () => 0.1);
    const quiet = planRitual(results, () => 0.9);
    expect(early.alertAt).toBeGreaterThan(0);
    expect(early.vibrateAt).toBe(early.alertAt);
    expect(quiet.alertAt).toBeNull();
    expect(quiet.vibrateAt).toBeGreaterThan(0);
    expect(results).toEqual([ssr, sr, r, ssr]);
  });
});
