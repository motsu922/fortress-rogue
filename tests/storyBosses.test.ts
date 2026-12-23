import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { Battle } from '../src/core/battle';
import type { UnitSetup } from '../src/core/types';
import { BOSS_KITS, STORY_BOSS_KITS, storyBossKit } from '../src/data/storyBosses';
import { BOSS_ARTS, chapterBossKey } from '../src/data/bossArts';
import { strikeAt, strikeZones } from '../src/combat/bossStrike';
import { WEAPONS } from '../src/data/weapons';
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
  const stages = STORY.flatMap(c => c.stages).filter(s => s.boss);
  it('全章に専用の立ち絵と戦闘絵、登場台詞がある', () => {
    const files = stages.map(stage => {
      expect(stage.before.some(l => l.who === BOSS_ARTS[stage.id].owner)).toBe(true);
      return readFileSync('public/bosses/' + stage.id + '.webp').toString('base64');
    });
    expect(new Set(files).size).toBe(12);
    // 戦闘は PixelLab の6動作のシート（DECISIONS 660）
    const units = JSON.parse(readFileSync('public/sprites/manifest.json', 'utf8')).units;
    for (const stage of stages) {
      const u = units[chapterBossKey(stage.id)];
      expect(u, stage.id).toBeTruthy();
      for (const a of ['walk', 'attack', 'cast', 'hit', 'death']) expect(u.animations[a].frames, stage.id + a).toBeGreaterThan(2);
      expect(readFileSync('public/sprites/' + u.file).length).toBeGreaterThan(0);
    }
  });
  it('全ボスと専用の大技が対応する', () => {
    expect(stages.map(s => s.id)).toEqual(Object.keys(BOSS_ARTS));
    for (const s of stages) expect(s.enemies.some(e => e.id === BOSS_ARTS[s.id].owner)).toBe(true);
  });
  it('12章すべて異なる技構成で、取り巻きや遠征には適用しない', () => {
    expect(new Set(stages.map(s => BOSS_ARTS[s.id].pattern)).size).toBe(12);
    expect(new Set(stages.map(s => storyBossKit(s.id, BOSS_ARTS[s.id].owner))).size).toBe(12);
    expect(storyBossKit('7-6', 'necromancer')).toBeUndefined();
    expect(storyBossKit('7-5', 'hydra')).toBeUndefined();
    expect(BOSS_KITS.gate_hound.weapons.poison!(WEAPONS.poison).warhead.poison).toBeUndefined();
    expect(WEAPONS.poison.warhead.poison).toBeDefined();
  });
  it('後続の衝撃波は予告順に届き、十字の斜めは安全', () => {
    const zones = (stage: string) => strikeZones(stage, { x: 850, y: 200 }, { x: 600, y: 200 });
    const at = (stage: string, x: number, y: number) => Math.min(...zones(stage).map(z => strikeAt(stage, z, { x, y, w: 18, h: 32 })));
    expect(at('10-6', 600, 200)).toBeLessThan(at('10-6', 410, 200));
    expect(at('10-6', 410, 200)).toBeLessThan(at('10-6', 230, 200));
    expect(at('10-6', 790, 200)).toBe(Infinity);
    expect(at('9-6', 420, 200)).toBeLessThan(Infinity);
    expect(at('9-6', 420, 80)).toBe(Infinity);
    expect(at('11-6', 435, 200)).toBeLessThan(at('11-6', 600, 200));
    expect(zones('6-6')[1].cone!.x).toBeLessThan(600);
    expect(zones('12-6').filter(z => z.film === 'eclipse')).toHaveLength(3);
  });
  for (const [stage, mode] of [['1-6','固定'], ['7-6','追尾'], ['9-6','必中']]) {
    it(stage + ' の予告後の移動と威力半減', () => {
      const art = BOSS_ARTS[stage];
      const team = units(art.owner, false);
      team[1].bossStage = stage;
      const b = new Battle({ seed: 19, stageId: 'fortress', mode: 'vsAi', units: team, playerFirst: true, atb: true });
      const [ally, enemy] = b.tanks;
      for (let i=0; i<15000 && !b.bossWarning?.ready; i++) {
        if (b.phase === 'aiming') b.apply({ type: 'endTurn' });
        b.step();
      }
      const w = b.bossWarning!;
      expect(w.mode).toBe(mode);
      ally.x += 300;
      enemy.stats.damageTaken++;
      expect(b.bossWarning?.aim.x).toBe(mode === '固定' ? w.aim.x : ally.x);
      expect(b.bossWarning?.weakened).toBe(true);
      for (let i=0; i<15000 && !b.bossStrike; i++) {
        if (b.phase === 'aiming') b.apply({ type: 'endTurn' });
        b.step();
      }
      expect(b.bossStrike?.power).toBe(Math.round(art.base / 2));
      expect(b.bossStrike?.hits.length).toBe(mode === '固定' ? 0 : 1);
      expect(b.bossWarning).toBeUndefined();
      if (mode === '必中') {
        const hp = ally.hp;
        ally.shield = 1000;
        for (let i = 0; i < 300 && b.bossStrike; i++) b.step();
        expect(ally.hp).toBe(hp);
        expect(ally.shield).toBeLessThan(1000);
      }
    });
  }
  for (const s of stages) it(s.id + ' は予告後に味方の手番を挟んで一度命中し、次の手番に進む', () => {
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
    const turns = b.eventLog.filter(e => e.type === 'turnStart').map(e => e.unitId);
    const first = turns.indexOf(enemy.id);
    expect(turns.slice(first + 1, -1)).toContain(ally.id);
    const count = turns.filter(id => id === enemy.id).length;
    expect(count).toBeGreaterThanOrEqual(2);
    for (let i=0; i<30; i++) b.step();
    expect(ally.hp).toBe(hp);
    for (let i=0; i<300; i++) b.step();
    expect(ally.hp).toBeLessThan(hp);
    expect(b.bossStrike).toBeUndefined();
    expect(b.eventLog.filter(e => e.type === 'damage' && e.unitId === ally.id)).toHaveLength(1);
    expect(b.phase).not.toBe('settling');
    for (let i=0; i<20000 && !b.bossStrike; i++) {
      if (b.phase === 'aiming') b.apply({ type: 'endTurn' });
      b.step();
    }
    expect(b.bossStrike?.stage).toBe(s.id);
    expect(b.eventLog.filter(e => e.type === 'turnStart' && e.unitId === enemy.id).length).toBeGreaterThanOrEqual(count + art.interval);
    const replay = Battle.replay(b.setup, b.commandLog, b.tick);
    expect(replay.eventLog).toEqual(b.eventLog);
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
