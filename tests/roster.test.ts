import { describe, expect, it } from 'vitest';
import { HERO_LIST, TANK_LIST, TANKS } from '../src/data/tanks';
import { poolOf } from '../src/meta/gacha';
import { newSave, sanitizeSave } from '../src/meta/collection';

describe('7-class roster', () => {
  it('offers the eight reference classes in order, (the swordsman was merged into the knight)', () => {
    expect(TANK_LIST.filter((t) => !t.limited && !t.base).map((t) => t.id)).toEqual(['guardian', 'storm', 'vulcan', 'vulcan_titan', 'phantom_mirage', 'phantom', 'medic']);
    // 職業の7人にも個人名と二つ名がある
    expect(TANKS.guardian.name).toBe('アルト');
    expect(TANKS.vulcan.epithet).toBe('紫紺の魔法使い');
    expect(TANKS.commander.retired).toBe(true);
    expect(TANKS.abyss_summoner.retired).toBeFalsy(); // 描き直して魔法使いとして復活
    expect(TANKS.abyss_summoner.base).toBe('vulcan');
    // 敵専用（影盾の騎士・冥府の召喚士）は召喚に出ない（DECISIONS 328）
    expect(poolOf('tank').map((e) => e.id).sort()).toEqual(HERO_LIST.map((t) => t.id).sort());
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
  it('SSR は6体以上・SR は3体以上ガチャに出る（初めから持っているのは基本の職業だけ。イラストの古いキャラは抹消した）', () => {
    const lim = TANK_LIST.filter((t) => t.limited);
    expect(lim.filter((t) => t.rarity === 'SSR').length).toBeGreaterThanOrEqual(6);
    expect(lim.filter((t) => t.rarity === 'SR').length).toBeGreaterThanOrEqual(3);
    const pool = poolOf('tank').map((e) => e.id);
    for (const t of lim) expect(pool.includes(t.id), t.id).toBe(!t.enemyOnly && !t.shelved);
  });
});

describe('お試し：全キャラ解放', () => {
  it('持っていないキャラだけ1体加え、持っているキャラの数は変えない', async () => {
    const { newSave, unlockAllHeroes } = await import('../src/meta/collection');
    const s = newSave();
    unlockAllHeroes(s);
    for (const t of HERO_LIST) expect(s.tanks[t.id]).toBeGreaterThanOrEqual(1);
    expect(s.tanks.storm).toBe(1);
    expect(s.tanks.medic).toBe(1);
  });
});

describe('抹消したキャラ（イラストが古いもの）', () => {
  it('14体すべて描き直して復活したので、抹消中のキャラはいない。持っているキャラはそのまま', async () => {
    const { RETIRED_OLD_ART } = await import('../src/data/tanks');
    const { sanitizeSave } = await import('../src/meta/collection');
    expect(RETIRED_OLD_ART.length).toBe(0);
    const s = sanitizeSave({ units: [{ uid: 'u1', tank: 'dusk_mage', xp: 50, stars: 4, skills: {} }, { uid: 'u2', tank: 'moon_witch', xp: 0, stars: 5, skills: {} }] });
    // 練り直し中（DECISIONS 359）は手持ちから外して保管し、戻せば手持ちに戻る
    expect(s.shelvedUnits?.map((u) => u.tank)).toEqual(['dusk_mage', 'moon_witch']);
    expect(s.shelvedUnits?.[0].xp).toBe(50);
  });
});

describe('描き直して復活したキャラ', () => {
  it('描き直した14体は召喚・編成に戻る（新しい絵）', () => {
    const pool = poolOf('tank').map((e) => e.id);
    for (const id of ['crimson_sword', 'cat_blades', 'frost_witch', 'shadow_assassin', 'twilight_priest', 'abyss_summoner', 'elf_archer', 'sakura_miko', 'dragonblood', 'shadow_guard', 'shadow_hunter', 'dusk_mage', 'smoke_alchemist', 'iron_gunner'] as const) {
      expect(TANK_LIST.some((t) => t.id === id), id).toBe(true);
      expect(pool.includes(id), id).toBe(!TANKS[id].enemyOnly && !TANKS[id].shelved); // 敵専用は召喚に出ない（DECISIONS 328）
    }
  });
});


it('廃止したネジは召喚にも一覧にも出ず、持っていた分は経験値を保ってテオ（SR なので★4から）になる（DECISIONS 734）', () => {
  expect(HERO_LIST.some((t) => t.id === 'clock_tinker')).toBe(false);
  const save = newSave();
  save.units.push({ uid: 'u900', tank: 'clock_tinker', xp: 777, stars: 3, skills: {} });
  const s = sanitizeSave(JSON.parse(JSON.stringify({ ...save, starRule: 2 })));
  expect(s.units.find((u) => u.uid === 'u900')).toMatchObject({ tank: 'vulcan_titan', stars: 4 });
  expect(s.units.find((u) => u.uid === 'u900')!.xp).toBeGreaterThan(0);
  expect(s.units.some((u) => u.tank === 'clock_tinker')).toBe(false);
});
