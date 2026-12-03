import { describe, expect, it } from 'vitest';
import { Battle } from '../src/core/battle';
import { planAiAction } from '../src/ai/ai';
import { Rng } from '../src/core/rng';
import { TANKS } from '../src/data/tanks';
import { WEAPONS } from '../src/data/weapons';
import manifest from '../public/sprites/manifest.json';

const NEW = ['skeleton_warrior', 'harpy', 'dark_elf_sniper', 'troll', 'goblin_shield', 'wisp'] as const;

describe('new monsters (DECISIONS 163)', () => {
  it('are defined with real weapons and have a sprite (temporary tint until art arrives)', () => {
    for (const id of NEW) {
      const d = TANKS[id];
      expect(d.monster).toBe(true);
      for (const w of d.weapons) expect(WEAPONS[w]).toBeTruthy();
      expect((manifest.units as Record<string, unknown>)[id]).toBeTruthy();
    }
  });

  it('skeleton warrior gets back up once, then stays down', () => {
    const b = new Battle({
      seed: 3, stageId: 'canyon', mode: 'vsAi',
      units: [
        { tankId: 'storm', team: 0, controller: 'ai', name: 'P' },
        { tankId: 'skeleton_warrior', team: 1, controller: 'ai', name: 'S' },
      ],
    });
    const s = b.tanks[1];
    const kill = () => (b as unknown as { destroy(t: unknown, c: string): void }).destroy(s, 'hp');
    s.hp = 0; kill();
    expect(s.alive).toBe(true);
    expect(s.hp).toBe(Math.round(s.maxHp * 0.4));
    expect(b.drainEvents().some((e) => e.type === 'revive' && e.unitId === s.id)).toBe(true);
    s.hp = 0; kill();
    expect(s.alive).toBe(false);
  });

  it('a party can fight a pack of the new monsters to a finish', () => {
    const b = new Battle({
      seed: 11, stageId: 'canyon', mode: 'vsAi',
      units: [
        { tankId: 'storm', team: 0, controller: 'ai', name: 'P1' },
        { tankId: 'vulcan', team: 0, controller: 'ai', name: 'P2' },
        { tankId: 'phantom', team: 0, controller: 'ai', name: 'P3' },
        { tankId: 'troll', team: 1, controller: 'ai', name: 'E1' },
        { tankId: 'harpy', team: 1, controller: 'ai', name: 'E2' },
        { tankId: 'wisp', team: 1, controller: 'ai', name: 'E3' },
      ],
    });
    const rng = new Rng(9);
    let guard = 0;
    while (b.phase !== 'over' && guard++ < 300) {
      while (b.phase !== 'aiming' && (b.phase as string) !== 'over') b.step();
      if ((b.phase as string) === 'over') break;
      const p = planAiAction(b, b.activeId, 'hard', rng, false);
      if (p.shot) {
        b.apply({ type: 'weapon', weaponId: p.shot.weaponId });
        b.apply({ type: 'face', facing: p.shot.facing });
        b.apply({ type: 'aim', angle: p.shot.angle });
        b.apply({ type: 'power', power: p.shot.power });
        b.apply({ type: 'fire' });
      } else b.apply({ type: 'endTurn' });
      b.step();
    }
    expect(b.phase).toBe('over');
  }, 120000);
});
