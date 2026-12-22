import { describe, expect, it } from 'vitest';
import { Battle } from '../src/core/battle';
import type { UnitSetup } from '../src/core/types';
import { BOSS_KITS, STORY_BOSS_KITS, storyBossKit } from '../src/data/storyBosses';
import { BOSS_ARTS } from '../src/data/bossArts';
import { strikeAt, strikeZones } from '../src/combat/bossStrike';
import { STORY } from '../src/data/story';
import { TANKS } from '../src/data/tanks';
import type { TankId } from '../src/data/tanks';

const units = (id: TankId, kit: boolean): UnitSetup[] => [
  { tankId: 'storm', team: 0, controller: 'ai', name: 'P' },
  { tankId: id, team: 1, controller: 'ai', name: 'E', ...(kit ? { bossKit: storyBossKit(id === 'dragon' ? '3-6' : '1-6', id) } : {}) },
];

describe('ストーリーの重要な敵のわざ（DECISIONS 476）', () => {
  it('表の敵はそのステージに出ていて、作り変えるわざを持っている', () => {
    for (const [sid, m] of Object.entries(STORY_BOSS_KITS)) {
      const st = STORY.flatMap((c) => c.stages).find((s) => s.id === sid);
      expect(st, sid).toBeTruthy();
      for (const [tid, kit] of Object.entries(m) as [TankId, keyof typeof BOSS_KITS][]) {
        expect(st!.enemies.some((e) => e.id === tid), `${sid} ${tid}`).toBe(true);
        for (const wid of Object.keys(BOSS_KITS[kit].weapons)) expect(TANKS[tid].weapons, `${sid} ${tid} ${wid}`).toContain(wid);
      }
    }
  });
  it('数値（HP・攻撃・防御）は変えず、わざだけ作り変える', () => {
    const a = new Battle({ seed: 1, stageId: 'lair', mode: 'vsAi', units: units('dragon', false) });
    const b = new Battle({ seed: 1, stageId: 'lair', mode: 'vsAi', units: units('dragon', true) });
    const da = a.defOf(a.tanks[1]);
    const db = b.defOf(b.tanks[1]);
    expect([db.maxHp, db.firepower, db.armor, db.weapons]).toEqual([da.maxHp, da.firepower, da.armor, da.weapons]);
    expect(a.weaponFor(a.tanks[1], 'meteor').warhead.zone).toBeUndefined();
    expect(b.weaponFor(b.tanks[1], 'meteor').warhead.zone?.kind).toBe('fire');
    expect(db.weaponNames?.meteor).toBe('竜星・焦土');
    // 元の定義は変わらない
    expect(TANKS.dragon.weaponNames?.meteor).toBe('竜星落とし');
  });
  it('号令は戦場の仲間ほぼ全員に届く', () => {
    const b = new Battle({ seed: 1, stageId: 'fortress', mode: 'vsAi', units: units('orc_chief', true) });
    expect(b.weaponFor(b.tanks[1], 'rally').warhead.buff?.radius).toBeGreaterThanOrEqual(200);
  });
  it('ザカールの初登場（3-4）は冥府の兵だけで、竜の群れは今のまま', () => {
    const mk = (stage: string) => new Battle({ seed: 1, stageId: 'fortress', mode: 'vsAi', units: [{ tankId: 'storm', team: 0, controller: 'ai', name: 'P' }, { tankId: 'abyss_summoner', team: 1, controller: 'ai', name: 'E', bossKit: storyBossKit(stage, 'abyss_summoner') }] });
    const first = mk('3-4');
    const later = mk('8-6');
    expect(first.weaponFor(first.tanks[1], 'meteor').warhead.turret?.kind).toBe('shadow');
    expect(first.weaponFor(first.tanks[1], 'airstrike').airstrike?.bombs).toBe(5);
    expect(later.weaponFor(later.tanks[1], 'airstrike').airstrike?.bombs).toBe(7);
  });
});

describe('章ボスの広範囲攻撃', () => {
  // 1-6 オーク族長は大技をやめた（DECISIONS 648）
  const NO_ART = ['1-6'];
  const stages = STORY.flatMap(c => c.stages).filter(s => s.boss && !NO_ART.includes(s.id));
  it('1-6 のボスは大技を使わない', () => {
    expect(BOSS_ARTS['1-6']).toBeUndefined();
    const team = units('orc_chief', false);
    team[1].bossStage = '1-6';
    const b = new Battle({ seed: 19, stageId: 'fortress', mode: 'vsAi', units: team, playerFirst: true, atb: true });
    const enemy = b.tanks[1];
    for (let i = 0; i < 30000 && b.eventLog.filter(e => e.type === 'turnStart' && e.unitId === enemy.id).length < 6 && b.phase !== 'over'; i++) {
      expect(b.bossStrike).toBeUndefined();
      if (b.phase === 'aiming') b.apply({ type: 'endTurn' });
      b.step();
    }
    expect(b.eventLog.filter(e => e.type === 'turnStart' && e.unitId === enemy.id).length).toBeGreaterThanOrEqual(6);
    expect(b.eventLog.some(e => e.type === 'bossStrike')).toBe(false);
  });
  it('全ボスと専用の大技が対応する', () => {
    expect(stages.map(s => s.id)).toEqual(Object.keys(BOSS_ARTS));
    for (const s of stages) expect(s.enemies.some(e => e.id === BOSS_ARTS[s.id].owner)).toBe(true);
  });
  for (const s of stages) it(s.id + ' は2手目に予告してから一度命中し、次の手番に進む', () => {
    const art = BOSS_ARTS[s.id];
    const team = units(art.owner, false);
    team[1].bossStage = s.id;
    const b = new Battle({ seed: 19, stageId: s.stageId, mode: 'vsAi', units: team, playerFirst: true, atb: true });
    const [ally, enemy] = b.tanks;
    const hp = ally.hp;
    for (let i=0; i<15000 && !b.bossStrike; i++) {
      if (b.phase === 'aiming') b.apply({ type: 'endTurn' });
      b.step();
    }
    expect(b.bossStrike?.owner).toBe(enemy);
    expect(b.eventLog.filter(e => e.type === 'turnStart' && e.unitId === enemy.id)).toHaveLength(2);
    for (let i=0; i<30; i++) b.step();
    expect(ally.hp).toBe(hp);
    for (let i=0; i<300; i++) b.step();
    expect(ally.hp).toBeLessThan(hp);
    expect(b.bossStrike).toBeUndefined();
    expect(b.eventLog.filter(e => e.type === 'damage' && e.unitId === ally.id)).toHaveLength(1);
    expect(b.phase).not.toBe('settling');
  });
  it('地割れは高所に届かず、冥府の柱の隙間は安全。扇は背後に当たらない', () => {
    const at = (stage: string, x: number, y: number) =>
      Math.min(...strikeZones(stage, { x: 0, y: 200 }, { x: 300, y: 200 })
        .map(z => strikeAt(stage, z, { x, y, w: 16, h: 30 })));
    expect(at('5-6',300,50)).toBe(Infinity);
    expect(at('8-6',300,50)).toBeLessThan(1);
    expect(at('8-6',400,200)).toBe(Infinity);
    expect(at('3-6',-100,200)).toBe(Infinity);
    expect(at('3-6',100,200)).toBeLessThan(at('3-6',500,200));
  });
});
