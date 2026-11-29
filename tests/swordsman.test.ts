import { describe, expect, it } from 'vitest';
import { Battle } from '../src/core/battle';
import { TANKS } from '../src/data/tanks';
import { Material } from '../src/terrain/terrain';

function setup() {
  return new Battle({
    seed: 42,
    stageId: 'canyon',
    mode: 'practice',
    units: [
      { tankId: 'swordsman', team: 0, controller: 'human', name: '剣士' },
      { tankId: 'vulcan', team: 1, controller: 'dummy', name: '標的' },
      { tankId: 'vulcan', team: 1, controller: 'dummy', name: '標的2' },
    ],
  });
}

function flatten(b: Battle) {
  b.terrain.cells.fill(Material.Empty, 0, 250 * b.terrain.width);
  b.terrain.cells.fill(Material.Dirt, 250 * b.terrain.width);
  for (const t of b.tanks) Object.assign(t, { y: 250, grounded: true, slope: 0 });
}

describe('swordsman', () => {
  it('launches the unit itself, lands in the same turn and replays the leap', () => {
    const b = setup();
    const t = b.active!;
    const origin = t.x;
    b.apply({ type: 'aim', angle: 45 });
    b.apply({ type: 'power', power: 22 });
    expect(b.apply({ type: 'fire' })).toBe(true);
    expect(b.phase).toBe('leaping');
    expect(b.projectiles).toHaveLength(0);
    expect(b.apply({ type: 'slash' })).toBe(false);
    for (let i = 0; i < 600 && b.phase === 'leaping'; i++) b.step();
    expect(t.x).toBeGreaterThan(origin);
    expect(t.grounded).toBe(true);
    expect(b.active).toBe(t);
    expect(b.turn).toBe(1);
    expect(b.apply({ type: 'fire' })).toBe(false);
    expect(Battle.replay(b.setup, b.commandLog, b.tick).stateHash()).toBe(b.stateHash());
  });

  it('defeats a nearby enemy in front, uses stamina on misses and refills next turn', () => {
    const b = setup();
    flatten(b);
    const [me, front, behind] = b.tanks;
    front.x = me.x + 35;
    behind.x = me.x - 35;
    expect(b.apply({ type: 'slash' })).toBe(true);
    expect(front.alive).toBe(false);
    expect(behind.hp).toBe(behind.maxHp);
    expect(me.stamina).toBe(75);
    expect(b.phase).toBe('aiming');
    for (let i = 0; i < 3; i++) expect(b.apply({ type: 'slash' })).toBe(true);
    expect(b.apply({ type: 'slash' })).toBe(false);
    expect(me.stamina).toBe(0);
    b.apply({ type: 'endTurn' });
    for (let i = 0; i < 500; i++) {
      b.step();
      if (b.phase !== 'aiming') continue;
      if (b.active === me) break;
      b.apply({ type: 'endTurn' });
    }
    expect(b.active).toBe(me);
    expect(me.stamina).toBe(100);
  });

  it('cannot slash through terrain and takes half damage from another sword', () => {
    const b = setup();
    flatten(b);
    const [me, enemy] = b.tanks;
    enemy.x = me.x + 35;
    const wallX = Math.floor(me.x + 10);
    for (let y = 225; y < 250; y++) b.terrain.set(wallX, y, Material.Rock);
    expect(b.apply({ type: 'slash' })).toBe(true);
    expect(enemy.hp).toBe(enemy.maxHp);
    for (let y = 225; y < 250; y++) b.terrain.set(wallX, y, Material.Empty);
    b.defs[enemy.id] = TANKS.swordsman;
    expect(b.apply({ type: 'slash' })).toBe(true);
    expect(enemy.hp).toBe(enemy.maxHp / 2);
  });
});
