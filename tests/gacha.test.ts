import { describe, expect, it } from 'vitest';
import { effectiveTankDef } from '../src/combat/loadout';
import { Battle } from '../src/core/battle';
import { Rng } from '../src/core/rng';
import { GACHA } from '../src/data/gacha';
import { PILOTS } from '../src/data/pilots';
import { TANKS } from '../src/data/tanks';
import { limitBreakOf, newSave, sanitizeSave } from '../src/meta/collection';
import { pull } from '../src/meta/gacha';
import { battleReward } from '../src/meta/rewards';

function rich() {
  const s = newSave();
  s.coins = 10_000_000;
  return s;
}

describe('gacha', () => {
  it('starts with Storm + Hal and enough coins for one 10-pull', () => {
    const s = newSave();
    expect(s.tanks.storm).toBe(3); // 弓使い3体（3枠に1体ずつ）
    expect(s.units).toHaveLength(3);
    expect(new Set(s.team.map((t) => t.unit)).size).toBe(3);
    expect(s.pilots.hal).toBe(1);
    expect(s.coins).toBeGreaterThanOrEqual(GACHA.costTen);
  });

  it('charges coins and refuses when short', () => {
    const s = newSave();
    s.coins = 150;
    expect(pull(s, 'pilot', 10, new Rng(1))).toBeNull();
    expect(s.coins).toBe(150);
    const r = pull(s, 'pilot', 1, new Rng(1))!;
    expect(r).toHaveLength(1);
    expect(s.coins).toBe(150 - GACHA.costSingle + r[0].refund);
  });

  it('rarity rates roughly match the configured rates', () => {
    const s = rich();
    const rng = new Rng(42);
    const counts = { R: 0, SR: 0, SSR: 0 };
    for (let i = 0; i < 3000; i++) for (const r of pull(s, 'tank', 10, rng)!) counts[r.rarity]++;
    const n = 30000;
    // 10連保証と天井によりSR/SSRは設定値よりわずかに高くなる
    expect(counts.SSR / n).toBeGreaterThan(0.025);
    expect(counts.SSR / n).toBeLessThan(0.05);
    expect(counts.SR / n).toBeGreaterThan(0.15);
    expect(counts.SR / n).toBeLessThan(0.22);
  });

  it('every 10-pull contains at least one SR or better', () => {
    const s = rich();
    const rng = new Rng(7);
    for (let i = 0; i < 500; i++) expect(pull(s, 'pilot', 10, rng)!.some((r) => r.rarity !== 'R')).toBe(true);
  });

  it('pity guarantees an SSR within the configured number of pulls', () => {
    const s = rich();
    // SSRが出ない乱数（常に0.99）
    const unlucky = { next: () => 0.99, pick: <T,>(a: readonly T[]) => a[0] } as unknown as Rng;
    let ssrAt = -1;
    for (let i = 1; i <= GACHA.pity; i++) {
      const r = pull(s, 'tank', 1, unlucky)![0];
      if (r.rarity === 'SSR') {
        ssrAt = i;
        expect(r.pity).toBe(true);
        break;
      }
    }
    expect(ssrAt).toBe(GACHA.pity);
    expect(s.pity.tank).toBe(0);
  });

  it('duplicates limit-break up to 4, then refund coins', () => {
    const s = rich();
    const always = { next: () => 0.99, pick: <T,>(a: readonly T[]) => a.find((x) => (x as { id: string }).id === 'mina') ?? a[0] } as unknown as Rng;
    const res = [];
    for (let i = 0; i < 6; i++) res.push(pull(s, 'pilot', 1, always)![0]);
    expect(res[0].isNew).toBe(true);
    expect(res.slice(1, 5).map((r) => r.limitBreak)).toEqual([1, 2, 3, 4]);
    expect(res[5].limitBreak).toBeNull();
    expect(res[5].refund).toBe(GACHA.duplicateRefund.R);
    expect(limitBreakOf(s.pilots.mina)).toBe(4);
  });

  it('sanitizes corrupted save data', () => {
    const s = sanitizeSave({ coins: -5, tanks: { storm: 1, nope: 3, vulcan: 'x' }, pilots: {}, selectedTank: 'phantom' });
    expect(s.coins).toBe(GACHA.startCoins);
    expect(Object.keys(s.tanks)).toEqual(['storm']);
    expect(s.pilots.hal).toBe(1);
    expect(s.selectedTank).toBe('storm');
    expect(sanitizeSave('garbage').tanks.storm).toBe(3);
  });
});

describe('loadout', () => {
  it('pilot modifiers stay modest and apply to the effective tank', () => {
    const d = effectiveTankDef('storm', 'gou');
    expect(d.firepower).toBeCloseTo(TANKS.storm.firepower * 1.08);
    // 操作・性能に効く効果
    expect(effectiveTankDef('phantom', 'crow').hookRangeMult).toBeCloseTo(1.6);
    expect(effectiveTankDef('phantom', 'jin').hookCostMult).toBeCloseTo(0.5);
    expect(effectiveTankDef('storm', 'sora').guideMult).toBe(2);
    expect(effectiveTankDef('storm', 'artemis').aimAssistDeg).toBe(4);
    expect(effectiveTankDef('medic', 'elena').supportMult).toBeCloseTo(1.3);
    expect(effectiveTankDef('storm', 'hal').moveRange).toBe(Math.round(TANKS.storm.moveRange * 1.25));
    for (const p of Object.values(PILOTS)) {
      const m = p.mods;
      expect(m.hpMult ?? 1).toBeLessThanOrEqual(1.1);
      expect(m.firepowerMult ?? 1).toBeLessThanOrEqual(1.08);
      expect(m.delayMult ?? 1).toBeGreaterThanOrEqual(0.93);
    }
  });

  it('battle uses pilot stats deterministically and weak-point bonus raises PERFECT damage', () => {
    const setup = (pilotId?: 'rei') => ({
      seed: 3,
      stageId: 'highland',
      mode: 'vsAi' as const,
      units: [
        { tankId: 'storm' as const, team: 0, controller: 'human' as const, name: 'P', pilotId },
        { tankId: 'storm' as const, team: 1, controller: 'ai' as const, name: 'E' },
      ],
    });
    const a = new Battle(setup('rei'));
    const b = new Battle(setup('rei'));
    expect(a.stateHash()).toBe(b.stateHash());
    // 弓使いは弱点の補正を持たない（職業の再定義）。装備の +0.4 だけが加わる
    expect(a.hitTableFor(a.tanks[0]).weakPoint).toBeCloseTo(1.9);
    expect(new Battle(setup()).hitTableFor(a.tanks[0]).weakPoint).toBeCloseTo(1.5);


    expect(a.tanks[0].maxHp).toBe(TANKS.storm.maxHp);
  });
});

describe('rewards', () => {
  it('pays more for harder, bigger, cleaner wins', () => {
    const z = { perfectHits: 0, kills: 0 };
    expect(battleReward(true, 'hard', 1, z)).toBeGreaterThan(battleReward(true, 'easy', 1, z));
    expect(battleReward(true, 'normal', 2, z)).toBeGreaterThan(battleReward(true, 'normal', 1, z));
    expect(battleReward(false, 'normal', 1, z)).toBeLessThan(battleReward(true, 'normal', 1, z));
    expect(battleReward(true, 'easy', 1, { perfectHits: 2, kills: 1 })).toBe(250 + 40 + 40);
  });
});
