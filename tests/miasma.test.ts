import { describe, expect, it } from 'vitest';
import { Battle } from '../src/core/battle';
import type { BattleSetup, TankState } from '../src/core/types';
import { WEAPONS } from '../src/data/weapons';

/** ミアズマ：瘴気の雲（DECISIONS 372） */
function setup(): BattleSetup {
  return {
    seed: 3, stageId: 'highland', mode: 'vsAi',
    units: [
      { tankId: 'smoke_alchemist', team: 0, controller: 'human', name: 'P0' },
      { tankId: 'storm', team: 0, controller: 'human', name: 'P1' },
      { tankId: 'orc_warrior', team: 1, controller: 'ai', difficulty: 'normal', name: 'E0' },
    ],
  };
}
type Internal = { resolveImpact: (p: object, c: object) => void; startTurn: (f: boolean) => void; activeId: number };
const I = (b: Battle) => b as unknown as Internal;
const turnOf = (b: Battle, t: TankState) => {
  for (const o of b.tanks) o.nextTime = o.id === t.id ? -1000 : 10_000;
  I(b).activeId = -1;
  I(b).startTurn(false);
};
function cloudAt(b: Battle, me: TankState, x: number, y: number) {
  I(b).resolveImpact({ id: 999, ownerId: me.id, weaponId: 'miasma_cloud', generation: 0, x, y, vx: 0, vy: 0, t: 1, prevVy: 0, warhead: { ...WEAPONS.miasma_cloud.warhead, damage: 0, blastRadius: 0 }, alive: true },
    { kind: 'terrain', x, y, prevX: x, prevY: y - 1 });
  return b.zones.find((z) => z.kind === 'miasma')!;
}

describe('ミアズマの瘴気の雲', () => {
  it('雲の中で手番を始めた敵は毒を受け、毒の間は仲間から受けるダメージ +15%。味方は毒を受けない', () => {
    const b = new Battle(setup());
    const [me, ally, foe] = b.tanks;
    b.wind = 0;
    cloudAt(b, me, foe.x, foe.y - 4);
    const hp0 = foe.hp;
    turnOf(b, foe);
    expect(foe.poison?.sourceId).toBe(me.id);
    expect(foe.hp).toBeLessThan(hp0);
    const pos = { x: foe.x, y: foe.y - 6 };
    const withPoison = b.hitFor(ally, foe, pos.x, pos.y, foe.id, WEAPONS.normal.warhead, 'normal', {})!.damage;
    foe.poison = undefined;
    const without = b.hitFor(ally, foe, pos.x, pos.y, foe.id, WEAPONS.normal.warhead, 'normal', {})!.damage;
    expect(withPoison / without).toBeCloseTo(1.15, 1);
    ally.x = foe.x; ally.y = foe.y;
    turnOf(b, ally);
    expect(ally.poison).toBeUndefined();
  });
  it('風に流されて動き、場所が変わったことを知らせる', () => {
    const b = new Battle(setup());
    const [me, , foe] = b.tanks;
    const z = cloudAt(b, me, 300, foe.y - 4);
    let x = 300;
    for (let i = 0; i < 4; i++) {
      turnOf(b, foe);
      // 風は手番ごとに変わる。その手番の風の分だけ流れる
      x = Math.max(0, Math.min(b.terrain.width, x + b.wind * 4));
      expect(z.x).toBe(x);
    }
    expect(b.eventLog.some((e) => e.type === 'zone' && e.state === 'move')).toBe(true);
  });
});
