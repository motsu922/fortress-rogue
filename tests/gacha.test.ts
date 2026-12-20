import { MOVE_RANGE_SCALE } from '../src/data/turns';
import { describe, expect, it } from 'vitest';
import { effectiveTankDef } from '../src/combat/loadout';
import { Battle } from '../src/core/battle';
import { Rng } from '../src/core/rng';
import { GACHA } from '../src/data/gacha';
import { PILOTS } from '../src/data/pilots';
import { TANKS } from '../src/data/tanks';
import { newSave, sanitizeSave } from '../src/meta/collection';
import { pull, pullWithTicket } from '../src/meta/gacha';
import { battleReward } from '../src/meta/rewards';

function rich() {
  const s = newSave();
  s.gems = 10_000_000;
  return s;
}

describe('gacha', () => {
  it('確定券でも召喚任務が進み、残り0枚なら進まない', () => {
    const s = rich();
    s.ssrTickets = 1;
    expect(pullWithTicket(s, new Rng(5))).toBeTruthy();
    expect(pullWithTicket(s, new Rng(5))).toBeNull();
    expect(s.daily?.counts.pull).toBe(1);
  });
  it('starts with Storm + Hal and enough diamonds for one 10-pull', () => {
    const s = newSave();
    // はじめの3人は弓使い・魔法使い・聖職者（3枠に1体ずつ）
    expect(s.tanks).toEqual({ storm: 1, guardian: 1, medic: 1 });
    expect(s.units).toHaveLength(3);
    expect(new Set(s.team.map((t) => t.unit)).size).toBe(3);
    expect(s.pilots.hal).toBe(1);
    expect(s.gems).toBeGreaterThanOrEqual(GACHA.costTen);
    expect(s.coins).toBe(GACHA.startCoins);
  });

  it('charges diamonds (not gold) and refuses when short', () => {
    const free = GACHA.freePulls;
    GACHA.freePulls = false;
    const s = newSave();
    s.gems = 150;
    s.coins = 99999;
    expect(pull(s, 'pilot', 10, new Rng(1))).toBeNull();
    expect(s.gems).toBe(150);
    const r = pull(s, 'pilot', 1, new Rng(1))!;
    expect(r).toHaveLength(1);
    expect(s.gems).toBe(150 - GACHA.costSingle + r[0].refund);
    expect(s.coins).toBe(99999);
    GACHA.freePulls = free;
  });

  it('テスト用の無料召喚（freePulls）：ダイヤが0でも何回でも引け、ダイヤは減らない（DECISIONS 304）', () => {
    const free = GACHA.freePulls;
    GACHA.freePulls = true;
    const s = newSave();
    s.gems = 0;
    for (let i = 0; i < 5; i++) expect(pull(s, 'tank', 10, new Rng(i))).toHaveLength(10);
    expect(s.gems).toBe(0);
    expect(s.totalPulls).toBe(50);
    GACHA.freePulls = free;
  });

  it('通貨を分ける前のデータ：持っていた金貨はダイヤへ、金貨は初期の分', () => {
    const old = sanitizeSave({ coins: 2345, tanks: { storm: 1 } });
    expect(old.gems).toBe(2345);
    expect(old.coins).toBe(GACHA.startCoins);
    const now = sanitizeSave({ coins: 70, gems: 40, tanks: { storm: 1 } });
    expect(now.coins).toBe(70);
    expect(now.gems).toBe(40);
  });

  it('rarity rates roughly match the configured rates', () => {
    const s = rich();
    const rng = new Rng(42);
    const counts = { R: 0, SR: 0, SSR: 0 };
    for (let i = 0; i < 3000; i++) for (const r of pull(s, 'tank', 10, rng)!) counts[r.rarity]++;
    const n = 30000;
    // 10連保証と天井によりSR/SSRは設定値よりわずかに高くなる
    // SSR 5%・SR 20%（DECISIONS 419）
    expect(counts.SSR / n).toBeGreaterThan(0.045);
    expect(counts.SSR / n).toBeLessThan(0.07);
    expect(counts.SR / n).toBeGreaterThan(0.18);
    expect(counts.SR / n).toBeLessThan(0.25);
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

  it('装備は1つずつ数値・追加効果が違う個体として増える（重複しても限界突破しない）', () => {
    const s = rich();
    const always = { next: (() => { let k = 0; return () => ((k = (k * 9301 + 49297) % 233280) / 233280) * 0.98 + 0.01; })(), pick: <T,>(a: readonly T[]) => a.find((x) => (x as { id: string }).id === 'mina') ?? a[0] } as unknown as Rng;
    const res = [];
    for (let i = 0; i < 6; i++) res.push(pull(s, 'pilot', 1, always)![0]);
    expect(res[0].isNew).toBe(true);
    expect(res.every((r) => r.gear && r.gear.id === 'mina' && r.refund === 0)).toBe(true);
    expect(s.pilots.mina).toBe(6);
    expect(s.gear.filter((g) => g.id === 'mina')).toHaveLength(6);
    // 数値はばらつく
    expect(new Set(res.map((r) => r.gear!.q)).size).toBeGreaterThan(1);
  });

  it('sanitizes corrupted save data', () => {
    const s = sanitizeSave({ coins: -5, tanks: { storm: 1, nope: 3, vulcan: 'x' }, pilots: {}, selectedTank: 'phantom' });
    expect(s.coins).toBe(GACHA.startCoins);
    expect(s.gems).toBe(GACHA.startGems);
    expect(s.tanks).toEqual({ storm: 1, guardian: 1, medic: 1 });
    expect(s.pilots.hal).toBe(1);
    expect(s.selectedTank).toBe('storm');
    expect(sanitizeSave('garbage').tanks).toEqual({ storm: 1, guardian: 1, medic: 1 });
  });
});

describe('loadout', () => {
  it('pilot modifiers stay modest and apply to the effective tank', () => {
    // 力の腕輪は近距離ダメージ（DECISIONS 312）
    expect(effectiveTankDef('storm', 'gou').gearFx?.near).toBeCloseTo(0.09);
    // 操作・性能に効く効果
    expect(effectiveTankDef('phantom', 'crow').hookRangeMult).toBeCloseTo(1.6);
    expect(effectiveTankDef('phantom', 'jin').hookCostMult).toBeCloseTo((TANKS.phantom.hookCostMult ?? 1) * 0.5);
    expect(effectiveTankDef('storm', 'sora').guideMult).toBeCloseTo((TANKS.storm.guideMult ?? 1) * 2);
    expect(effectiveTankDef('storm', 'artemis').gearFx?.boss).toBeCloseTo(0.09);
    expect(effectiveTankDef('medic', 'elena').supportMult).toBeCloseTo(1.3);
    expect(effectiveTankDef('storm', 'hal').moveRange).toBe(Math.round(TANKS.storm.moveRange * 1.25 * MOVE_RANGE_SCALE));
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
    expect(battleReward(true, 'easy', 1, { perfectHits: 2, kills: 1 })).toBe(90 + 8 * 2 + 15);
  });
});

describe('装備の個体差（厳選）', () => {
  it('レアリティは強さの点数（値×係数の合計）で決まる：指定したレアリティに入る個体を作り、オプションは1〜3個。主効果は幅の中', async () => {
    const { rollGear, mainValue, gearRarity, gearPower } = await import('../src/meta/gear');
    const { GEAR_MAIN, GEAR_RARITY_MIN } = await import('../src/data/gear');
    const rng = new Rng(7);
    for (let i = 0; i < 300; i++) {
      const id = (['hal', 'rei', 'artemis', 'jin'] as const)[i % 4];
      const want = (['R', 'SR', 'SSR'] as const)[i % 3];
      const g = rollGear(id, rng, `t${i}`, want);
      expect(gearRarity(g)).toBe(want);
      const m = GEAR_MAIN[id];
      expect(mainValue(g)).toBeGreaterThanOrEqual(m.min - 1e-9);
      expect(mainValue(g)).toBeLessThanOrEqual(m.max + 1e-9);
      expect(g.opts.length).toBeGreaterThanOrEqual(1);
      expect(g.opts.length).toBeLessThanOrEqual(3);
      expect(g.opts.some((o) => o.k === m.key)).toBe(false);
      if (want === 'SSR') expect(gearPower(g)).toBeGreaterThanOrEqual(GEAR_RARITY_MIN.SSR);
    }
  });

  it('ガチャの装備：種類はレアリティに関係なく出る（SSR でブーツも出る）', () => {
    const s = rich();
    const r = pull(s, 'pilot', 10, new Rng(11))!;
    const ids = new Set(r.map((x) => x.id));
    expect(ids.size).toBeGreaterThan(3);
    for (const x of r) expect(x.gear && x.rarity).toBeTruthy();
  });

  it('同じ数値の装備なら戦闘の効果は同じ・良い個体ほど強い（決定論）', async () => {
    const { gearMods } = await import('../src/meta/gear');
    const lo = effectiveTankDef('storm', 'hal', 0, 0, gearMods({ uid: 'a', id: 'hal', lv: 1, q: 0, opts: [] }));
    const hi = effectiveTankDef('storm', 'hal', 0, 0, gearMods({ uid: 'b', id: 'hal', lv: 1, q: 1, opts: [] }));
    expect(lo.moveRange).toBe(Math.round(TANKS.storm.moveRange * 1.12 * MOVE_RANGE_SCALE));
    expect(hi.moveRange).toBe(Math.round(TANKS.storm.moveRange * 1.25 * MOVE_RANGE_SCALE));
  });

  it('旧データの装備はリセットされ、リーダーにはじめの装備3つが付く。装備中は売れず、外した物は売ると金貨', async () => {
    const { sellGear, equipGear } = await import('../src/meta/collection');
    const s = sanitizeSave({ coins: 0, gems: 0, pilots: { hal: 1, rei: 3 }, team: [{ tank: 'storm', pilot: 'rei' }] });
    expect(s.gear.some((g) => g.id === 'rei')).toBe(false);
    expect(s.gear.map((g) => g.id).sort()).toEqual(['a_leather', 'hal', 'w_sword']);
    expect(s.team[0].gear).toBe(s.gear.find((g) => g.id === 'hal')!.uid);
    // 装備中は売れない
    expect(sellGear(s, s.team[0].gear!)).toBe(0);
    const hal = s.gear.find((g) => g.id === 'hal')!;
    equipGear(s, 0, 'accessory', null);
    expect(sellGear(s, hal.uid)).toBeGreaterThan(0);
    expect(s.coins).toBeGreaterThan(0);
    expect(s.gear.some((g) => g.uid === hal.uid)).toBe(false);
  });
});

describe('装備の職業シナジー（DECISIONS 121）', () => {
  it('職業のシナジーは、その仕組みを持つキャラにだけ効く', async () => {
    const { gearMods } = await import('../src/meta/gear');
    const { gearKeyActive } = await import('../src/combat/loadout');
    const g = { uid: 'x', id: 'hal' as const, lv: 1, q: 0.5, opts: [{ k: 'c_thief' as const, q: 1 }, { k: 'c_mage' as const, q: 1 }] };
    const m = gearMods(g);
    // 盗賊：刺突で戻る移動力 +40。魔法使いの追尾の範囲は盗賊には関係ない
    expect(effectiveTankDef('phantom', undefined, 0, 0, m).hitRefundMove).toBe((TANKS.phantom.hitRefundMove ?? 0) + 40);
    expect(effectiveTankDef('phantom', undefined, 0, 0, m).homing).toBeUndefined();
    // 魔法使い：追尾の範囲 +40%。刺突の戻りは関係ない
    expect(effectiveTankDef('vulcan', undefined, 0, 0, m).homing!.range).toBe(Math.round(TANKS.vulcan.homing!.range * 1.4));
    expect(effectiveTankDef('vulcan', undefined, 0, 0, m).hitRefundMove).toBeUndefined();
    expect(gearKeyActive('c_thief', 'phantom')).toBe(true);
    expect(gearKeyActive('c_thief', 'vulcan')).toBe(false);
    expect(gearKeyActive('hp', 'vulcan')).toBe(true);
  });
  it('追加効果のくじで職業のシナジーも出る（汎用より出にくい）', async () => {
    const { rollGear } = await import('../src/meta/gear');
    const { Rng } = await import('../src/core/rng');
    const rng = new Rng(42);
    let cls = 0;
    let all = 0;
    for (let i = 0; i < 400; i++) {
      for (const s of rollGear('hal', rng, `g${i}`, 'SSR').opts) {
        all++;
        if (s.k.startsWith('c_')) cls++;
      }
    }
    expect(cls).toBeGreaterThan(all * 0.15);
    expect(cls).toBeLessThan(all * 0.45);
  });
});

describe('featured (目玉) SSR share', () => {
  it('about half of SSR pulls are one of the 3 featured heroes', async () => {
    const { pull } = await import('../src/meta/gacha');
    const { FEATURED, GACHA } = await import('../src/data/gacha');
    const { newSave } = await import('../src/meta/collection');
    const { Rng } = await import('../src/core/rng');
    const s = newSave();
    s.gems = 1e9;
    const rng = new Rng(42);
    let ssr = 0;
    let feat = 0;
    for (let i = 0; i < 600; i++) for (const r of pull(s, 'tank', 10, rng)!) if (r.rarity === 'SSR') { ssr++; if (FEATURED.includes(r.id as never)) feat++; }
    // 目玉3体は「目玉枠 50%」＋「通常枠でも当たる分」なので 50% より少し多い
    const { poolOf } = await import('../src/meta/gacha');
    const allSsr = poolOf('tank').filter((p) => p.rarity === 'SSR').length;
    if (allSsr <= FEATURED.length) { expect(feat / ssr).toBe(1); return; } // SSR が目玉だけの間（DECISIONS 359）
    expect(feat / ssr).toBeGreaterThan(GACHA.featuredShare);
    expect(feat / ssr).toBeLessThan(GACHA.featuredShare + 0.25);
  });
});
