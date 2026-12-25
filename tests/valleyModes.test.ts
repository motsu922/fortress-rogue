import { existsSync, readFileSync } from 'node:fs';
import { expect, it } from 'vitest';
import { ScrollBattle } from '../src/core/scrollBattle';
import { FIXED_DT } from '../src/data/balance';
import { DAILY_EVENT_KINDS } from '../src/data/dailyEvents';
import { EVENTS } from '../src/data/events';
import { newSave } from '../src/meta/collection';
import { dailyEventEnemies } from '../src/meta/dailyEvents';
import { applyBattleResult, generateMap, newRun, reachable, rivalsFor, type RunState } from '../src/meta/expedition';
import { eventValleyStage, expeditionStoryId, expeditionValleyStage, runMods, valleyKills } from '../src/meta/valleyModes';
import { sources } from '../src/scroll/assets';

const manifest = JSON.parse(readFileSync('public/sprites/manifest.json', 'utf8'));
const assetsOk = (stage: Parameters<typeof sources>[1]) => {
  for (const path of Object.values(sources(manifest, stage))) expect(existsSync('public/' + path), path).toBe(true);
};

function runWith(save = newSave()): RunState {
  const run = newRun(77, save.team.map((t) => ({ tankId: t.tank, pilotId: t.pilot, unitUid: t.unit })), 1);
  save.run = run;
  return run;
}

it('遠征：残りHP・倒れた仲間・祝福と秘宝が見下ろしの味方に届く', () => {
  const save = newSave();
  let run = runWith(save);
  run = { ...run, blessings: ['sharp', 'regen'], party: run.party.map((m, i) => ({ ...m, hp: i === 1 ? 0 : 0.5, relics: i === 0 ? ['vampire_fang', 'gale_boots'] : [] })) };
  const node = reachable(run)[0];
  const plain = expeditionValleyStage(save, { ...run, blessings: [], party: run.party.map((m) => ({ ...m, relics: [] })) }, node);
  const { stage, members } = expeditionValleyStage(save, run, node);
  expect(members).toEqual([0, 2]);
  expect(stage.party.map((p) => p.id)).toEqual([run.party[0].tankId, run.party[2].tankId]);
  expect(stage.party[0].power).toBeGreaterThan(plain.stage.party[0].power);
  expect(stage.party[0].run).toMatchObject({ killHeal: expect.any(Number), killHaste: true, regen: 0.04 });
  const g = new ScrollBattle(true, stage);
  expect(g.heroes[0].hp).toBe(Math.round(g.heroes[0].maxHp * 0.5));
  // 倒すと回復し、待ち時間が縮む
  const h = g.heroes[0], e = g.enemies[0];
  e.awake = true; h.skill = 5; h.hp = Math.round(h.maxHp * 0.3);
  const hp = h.hp;
  g.strike(e, h, e.hp * 10);
  expect(e.hp).toBe(0);
  expect(h.hp).toBeGreaterThan(hp);
  expect(h.skill).toBeLessThan(5);
  assetsOk(stage);
});

it('遠征：強敵はライバルの英雄に入れ替わり、ボスは章のボス。どの階も絵が揃い、決着が付く', () => {
  const save = newSave();
  const run = runWith(save);
  for (const n of run.nodes.filter((x) => ['battle', 'elite', 'boss'].includes(x.kind))) {
    const { stage } = expeditionValleyStage(save, run, n.id);
    assetsOk(stage);
    if (n.kind === 'elite') {
      const rivals = rivalsFor(run, n.id).map((r) => r.tankId);
      expect(stage.foes.filter((f) => f.rewardIndex !== undefined).map((f) => f.sprite)).toEqual(expect.arrayContaining(rivals));
    }
    if (n.kind === 'boss') expect(stage.foes.some((f) => f.boss)).toBe(true);
  }
  expect(expeditionStoryId({ depth: 9, nodes: generateMap(1) }, generateMap(1).at(-1)!.id)).toBe('12-6');
  const n = reachable(run)[0];
  const { stage, members } = expeditionValleyStage(save, run, n);
  const g = new ScrollBattle(true, stage);
  for (let t = 0; t < 200 / FIXED_DT && g.state === 'play'; t++) { g.step(); g.events.length = 0; }
  expect(g.state).not.toBe('play');
  const next = applyBattleResult(run, { nodeId: n, win: g.state === 'won', hp: members.map((member, i) => ({ member, ratio: g.heroes[i].hp / g.heroes[i].maxHp })) });
  expect(next.visited).toContain(n);
});

it('イベント：週替わり・日替わりの敵の見た目に入れ替わり、絵が揃う', () => {
  const save = newSave();
  for (const ev of EVENTS) ev.tiers.forEach((tier, t) => {
    const stage = eventValleyStage(save, t, tier.enemies.map((e) => ({ tankId: e.id })), 5, ev.name);
    const looks = stage.foes.filter((f) => f.rewardIndex !== undefined && !f.boss).map((f) => f.sprite);
    for (const id of looks) expect(tier.enemies.map((e) => e.id), ev.id).toContain(id);
    assetsOk(stage);
  });
  for (const kind of DAILY_EVENT_KINDS) for (const t of [0, 1, 2]) {
    const stage = eventValleyStage(save, t, dailyEventEnemies(kind, t), 5, kind);
    assetsOk(stage);
    const g = new ScrollBattle(true, stage);
    expect(valleyKills(g)).toEqual({ killed: 0, total: stage.foes.filter((f) => f.rewardIndex !== undefined).length });
  }
});

it('見下ろしで別に効かせる秘宝・祝福だけを拾う', () => {
  expect(runMods([], [])).toBeUndefined();
  expect(runMods(['berserk_band', 'rock_hammer', 'alchemy_tome'], ['regen', 'regen'])).toEqual({ berserk: 1.3, giant: 1.25, afflicted: 0.3, regen: 0.08 });
});
