import { describe, it, expect } from 'vitest';
import { Battle } from '../src/core/battle';
import { waitForSkill } from './skillSetup';
import { HERO_LIST, TANKS } from '../src/data/tanks';
import { pairHint } from '../src/meta/synergy';
import { existsSync, readFileSync } from 'node:fs';
import { weaponIcon } from '../src/data/icons';

type Hero = 'glen' | 'setsuna';
type Kind = Battle['zones'][number]['kind'];
function stage(hero: Hero) {
  const b = new Battle({ mode: 'vsAi', stageId: 'highland', seed: 13, playerFirst: true, units: [
    { tankId: hero, team: 0, controller: 'human', name: hero },
    { tankId: 'storm', team: 1, controller: 'human', name: 'target' },
  ] });
  expect(b.activeId).toBe(0);
  return b;
}
function zone(b: Battle, kind: Kind, team = 1) {
  const t = b.tanks[0];
  const z = { id: 100 + b.zones.length, ownerId: team, team, kind, x: t.x, y: t.y - 8, radius: 72, amount: 100, turnsLeft: 3 };
  b.zones.push(z);
  return z;
}
function nextTurn(b: Battle) {
  b.tanks[0].nextTime = -100;
  b.tanks[1].nextTime = 1000;
  const api = b as unknown as { startTurn(first: boolean): void; activeId: number };
  api.activeId = -1;
  api.startTurn(false);
  expect(b.activeId).toBe(0);
}
for (const [hero, skill, element, power, taken, partner] of [
  ['glen', 'fire_field', 'fire', 1.65, 1, 'powder_alchemist'],
  ['setsuna', 'frozen_ground', 'ice', 1.2, .65, 'frost_witch'],
] as const) describe(TANKS[hero].name, () => {
  it('仲間にできて、変身前後の絵と場の連携案内がある', () => {
    const d = TANKS[hero];
    expect(HERO_LIST).toContain(d);
    expect(d.rarity).toBe('SSR');
    expect(existsSync('public/portraits/' + hero + '.webp')).toBe(true);
    const units: Record<string, { file: string }> = JSON.parse(readFileSync('public/sprites/manifest.json', 'utf8')).units;
    for (const s of [d.id, d.fieldForm!.sheet]) {
      expect(existsSync('public/sprites/' + units[s].file)).toBe(true);
    }
    const icons = d.weapons.map(w => weaponIcon(d, w));
    expect(new Set(icons).size).toBe(3);
    for (const icon of icons) {
      expect(icon?.startsWith('icon_' + hero + '_')).toBe(true);
      expect(existsSync('public/sprites/icons/' + icon + '.webp')).toBe(true);
    }
    expect(pairHint(hero, partner)?.title).toBe('変身');
    expect(pairHint(partner, hero)).toEqual(pairHint(hero, partner));
  });
  it('敵味方どちらの場も有効。重複せず境界の外では即解除', () => {
    const b = stage(hero), [t, foe] = b.tanks;
    const atk = b.firepowerOf(t), mult = b.incomingMult(foe, t);
    zone(b, element === 'fire' ? 'ice' : 'fire');
    expect(b.fieldFormOf(t)).toBeUndefined();
    const enemy = zone(b, element);
    expect(b.firepowerOf(t)).toBeCloseTo(atk * power);
    expect(b.incomingMult(foe, t)).toBeCloseTo(mult * taken);
    zone(b, element, 0);
    expect(b.firepowerOf(t)).toBeCloseTo(atk * power);
    enemy.turnsLeft = 0;
    t.x += enemy.radius;
    expect(b.fieldFormOf(t)?.element).toBe(element);
    t.x += .1;
    expect(b.firepowerOf(t)).toBeCloseTo(atk);
    expect(b.incomingMult(foe, t)).toBeCloseTo(mult);
    expect(b.fieldFormOf(foe)).toBeUndefined();
  });
  it('選択だけでは変身しない。設置技を撃つと足元で変身して、3手番後に元に戻る', () => {
    const b = stage(hero), t = b.tanks[0];
    waitForSkill(b, skill);
    expect(b.apply({ type: 'weapon', weaponId: skill })).toBe(true);
    expect(b.zones).toHaveLength(0);
    const enemy = b.tanks[1], wh = b.weaponFor(t, skill).warhead;
    const hit = (preview: boolean) => b.hitFor(t, enemy, enemy.x, enemy.y - 8, enemy.id, wh, skill, { preview })!.damage;
    const prediction = hit(true);
    expect(prediction).toBeGreaterThan(hit(false));
    expect(b.apply({ type: 'fire' })).toBe(true);
    expect(hit(false)).toBe(prediction);
    expect(hit(true)).toBe(prediction);
    expect(b.fieldFormOf(t)?.element).toBe(element);
    expect(b.eventLog.some(e => e.type === 'zone' && e.state === 'placed' && e.x === t.x && e.y === t.y)).toBe(true);
    b.projectiles.length = 0;
    for (let i = 0; i < 2; i++) {
      nextTurn(b);
      expect(b.fieldFormOf(t)?.element).toBe(element);
    }
    nextTurn(b);
    expect(b.fieldFormOf(t)).toBeUndefined();
    expect(b.eventLog.some(e => e.type === 'zone' && e.state === 'gone')).toBe(true);
  });
  it('通常・同時行動のどちらでもリプレイに足元と着弾地点の場が残る', () => {
    for (const realtime of [false, true]) {
      const setup = { ...stage(hero).record().setup, realtime };
      const b = new Battle(setup);
      waitForSkill(b, skill, 0);
      expect(b.apply({ type: 'weapon', weaponId: skill }, 0)).toBe(true);
      expect(b.apply({ type: 'fire' }, 0)).toBe(true);
      for (let i = 0; i < 500 && b.projectiles.length; i++) b.step();
      b.step();
      const replay = Battle.replay(setup, b.commandLog, b.tick);
      expect(b.zones).toHaveLength(2);
      expect(replay.zones).toEqual(b.zones);
      expect(replay.stateHash()).toBe(b.stateHash());
      expect(replay.fieldFormOf(replay.tanks[0])?.element).toBe(element);
    }
  });
  it('対応する場からの継続ダメージ・凍結は受けない', () => {
    const b = stage(hero), t = b.tanks[0], hp = t.hp;
    zone(b, element);
    nextTurn(b);
    expect(t.hp).toBe(hp);
    expect(t.frozen).toBeFalsy();
    expect(b.onIce(t)).toBe(false);
  });
});
it('セツナは吹雪にも対応し、火の海のダメージまでは無効化しない', () => {
  const b = stage('setsuna'), t = b.tanks[0], hp = t.hp;
  zone(b, 'frost');
  nextTurn(b);
  expect(b.fieldFormOf(t)?.element).toBe('ice');
  expect(t.hp).toBe(hp);
  expect(t.moveUsed).toBe(0);
  zone(b, 'fire');
  nextTurn(b);
  expect(t.hp).toBeLessThan(hp);
});
