import { describe, expect, it } from 'vitest';
import { Rng } from '../src/core/rng';
import { ORB } from '../src/data/orb';
import { HERO_LIST } from '../src/data/tanks';
import type { TankId } from '../src/data/tanks';
import { STAR_MAX, addUnit, newSave, sanitizeSave } from '../src/meta/collection';
import type { SaveData } from '../src/meta/collection';
import { pull } from '../src/meta/gacha';
import { addGear } from '../src/meta/collection';
import { gearRarity } from '../src/meta/gear';
import { awakenWithStone, canAwakenWithStone, convertSpares, makeAwaken, makeOrbs, makeReforge, orbOf, overflowShards, rerollGear, setOrbAuto } from '../src/meta/orb';

const ssr = HERO_LIST.find((t) => t.rarity === 'SSR')!.id as TankId;
const sr = HERO_LIST.find((t) => t.rarity === 'SR')!.id as TankId;

function maxed(s: SaveData, tank: TankId) {
  const u = s.units.find(h => h.tank === tank) ?? addUnit(s, tank);
  u.stars = STAR_MAX;
  return u;
}

describe('オーブの欠片（DECISIONS 419）', () => {
  it('育て切ったキャラが召喚で出たら、手持ちに増やさずに欠片になる', () => {
    const s = newSave();
    s.gems = 1e9;
    // すべての英雄を育て切った状態にする
    for (const t of HERO_LIST) maxed(s, t.id as TankId);
    const n0 = s.units.length;
    const res = pull(s, 'tank', 10, new Rng(3))!;
    expect(s.units.length).toBe(n0);
    const want = res.reduce((a, r) => a + ORB.shards[r.rarity], 0);
    expect(res.every((r) => (r.orbShards ?? 0) > 0 && !r.isNew)).toBe(true);
    expect(orbOf(s).shards).toBe(want);
  });

  it('自動変換を切っていれば、育て切った英雄でも魂を受け取る', () => {
    const s = newSave();
    expect(overflowShards(s, ssr)).toBe(0);
    maxed(s, ssr);
    expect(overflowShards(s, ssr)).toBe(ORB.shards.SSR);
    setOrbAuto(s, false);
    expect(overflowShards(s, ssr)).toBe(0);
    s.gems = 1e9;
    for (const t of HERO_LIST) maxed(s, t.id as TankId);
    s.souls = {};
    const n0 = s.units.length;
    pull(s, 'tank', 10, new Rng(3));
    expect(s.units.length).toBe(n0);
    expect(Object.values(s.souls ?? {}).reduce((a, b) => a + b, 0)).toBe(10);
    expect(sanitizeSave(JSON.parse(JSON.stringify(s))).orb?.off).toBe(true);
  });

  it('初回の変換は上限に達した英雄の魂だけに適用する', () => {
    const s = newSave();
    const grown = maxed(s, ssr);
    grown.xp = 100;
    addUnit(s, ssr);
    addUnit(s, ssr);
    addUnit(s, sr);
    addUnit(s, sr);
    const n0 = s.units.length;
    const r = convertSpares(s)!;
    expect(r).toEqual({ units: 2, shards: ORB.shards.SSR * 2 });
    expect(s.units.length).toBe(n0);
    expect(s.souls).toEqual({ [sr]: 1 });
    expect(s.units.some((u) => u.uid === grown.uid)).toBe(true);
    expect(s.tanks[ssr]).toBe(1);
    expect(orbOf(s).notice).toEqual(r);
    addUnit(s, ssr);
    expect(convertSpares(s)).toBeNull(); // 2度目は無い
    const back = sanitizeSave(JSON.parse(JSON.stringify(s)));
    expect(back.orb).toMatchObject({ shards: 60, migrated: true, notice: { units: 2, shards: 60 } });
  });

  it('欠片100でオーブ、オーブ2つで覚醒石、オーブ1つで錬成石3つ', () => {
    const s = newSave();
    const o = orbOf(s);
    o.shards = 350;
    expect(makeOrbs(s)).toBe(3);
    expect(o).toMatchObject({ shards: 50, orbs: 3 });
    expect(makeAwaken(s)).toBe(true);
    expect(makeAwaken(s)).toBe(false);
    expect(makeReforge(s)).toBe(true);
    expect(makeReforge(s)).toBe(false);
    expect(o).toMatchObject({ orbs: 0, awaken: 1, reforge: 3 });
  });

  it('覚醒石はSSRの同名1体の代わり（SR・上限には使えない）', () => {
    const s = newSave();
    const u = addUnit(s, ssr);
    const v = addUnit(s, sr);
    expect(canAwakenWithStone(s, u)).toBe(false);
    orbOf(s).awaken = 2;
    expect(canAwakenWithStone(s, v)).toBe(false);
    const st = u.stars;
    expect(awakenWithStone(s, u.uid)).toBe(true);
    expect(u.stars).toBe(st + 1);
    expect(orbOf(s).awaken).toBe(1);
    u.stars = STAR_MAX;
    expect(awakenWithStone(s, u.uid)).toBe(false);
  });

  it('錬成石で装備を引き直す（値だけは種類が同じ、uid・強化値・鍵はそのまま）', () => {
    const s = newSave();
    const g = addGear(s, 'w_sword', new Rng(5), 'SR');
    g.plus = 4;
    g.lock = true;
    const kinds = g.opts.map((o) => o.k).join();
    expect(rerollGear(s, g.uid, 'values', new Rng(9))).toBeNull(); // 石が無い
    orbOf(s).reforge = 3;
    const v = rerollGear(s, g.uid, 'values', new Rng(9))!;
    expect(v.opts.map((o) => o.k).join()).toBe(kinds);
    expect(orbOf(s).reforge).toBe(2);
    const o = rerollGear(s, g.uid, 'options', new Rng(11))!;
    expect(orbOf(s).reforge).toBe(0);
    expect(o).toMatchObject({ uid: g.uid, plus: 4, lock: true });
    expect(['R', 'SR', 'SSR']).toContain(gearRarity(o));
    expect(rerollGear(s, g.uid, 'values', new Rng(1))).toBeNull();
  });
});
