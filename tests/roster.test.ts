import { describe, expect, it } from 'vitest';
import { TANK_LIST, TANKS } from '../src/data/tanks';
import { poolOf } from '../src/meta/gacha';
import { sanitizeSave } from '../src/meta/collection';

describe('7-class roster', () => {
  it('offers the eight reference classes in order, (the swordsman was merged into the knight)', () => {
    expect(TANK_LIST.filter((t) => !t.limited && !t.epithet).map((t) => t.name)).toEqual(['騎士', '弓使い', '魔法使い', '錬金術師', '銃士', '盗賊', '聖職者']);
    expect(TANKS.commander.retired).toBe(true);
    expect(TANKS.abyss_summoner.retired).toBe(true);
    expect(poolOf('tank').map((e) => e.id).sort()).toEqual(TANK_LIST.map((t) => t.id).sort());
  });

  it('migrates retired classes in old saves to their successors and drops monsters', () => {
    const s = sanitizeSave({ tanks: { storm: 1, storm_zenith: 2, striker: 1, goblin_archer: 1 }, team: [{ tank: 'striker', pilot: null }, { tank: 'storm_zenith', pilot: null }] });
    expect(s.tanks.guardian).toBe(1);
    expect(s.units.find((u) => u.tank === 'guardian')!.stars).toBe(4); // R ★3 ＋ 限界突破1段
    expect(s.tanks.vulcan).toBe(1);
    expect(s.tanks.commander).toBeUndefined();
    expect(s.tanks.storm_zenith).toBeUndefined();
    expect(s.tanks.goblin_archer).toBeUndefined();
    expect(s.team[0].tank).toBe('vulcan');
    expect(s.team[1].tank).toBe('guardian');
    expect(TANKS.storm_zenith.retired).toBe(true);
  });
});

describe('ガチャ限定キャラ', () => {
  it('SSR・SR がそれぞれ6体以上ガチャに出る（初めから持っているのは基本の職業だけ）', () => {
    const lim = TANK_LIST.filter((t) => t.limited);
    expect(lim.filter((t) => t.rarity === 'SSR').length).toBeGreaterThanOrEqual(6);
    expect(lim.filter((t) => t.rarity === 'SR').length).toBeGreaterThanOrEqual(6);
    const pool = poolOf('tank').map((e) => e.id);
    for (const t of lim) expect(pool).toContain(t.id);
  });
});

describe('お試し：全キャラ解放', () => {
  it('持っていないキャラだけ1体加え、持っているキャラの数は変えない', async () => {
    const { newSave, unlockAllHeroes } = await import('../src/meta/collection');
    const s = newSave();
    unlockAllHeroes(s);
    for (const t of TANK_LIST) expect(s.tanks[t.id]).toBeGreaterThanOrEqual(1);
    expect(s.tanks.storm).toBe(1);
    expect(s.tanks.medic).toBe(1);
  });
});
