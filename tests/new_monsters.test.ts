import { describe, expect, it } from 'vitest';
import { Battle } from '../src/core/battle';
import { planAiAction } from '../src/ai/ai';
import { Rng } from '../src/core/rng';
import { TANKS } from '../src/data/tanks';
import { WEAPONS } from '../src/data/weapons';
import manifest from '../public/sprites/manifest.json';
import { MOBS } from '../src/data/swarm';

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

  it.each(['skeleton_warrior', 'dragonbone_warrior'] as const)('%s は倒れたら起き上がらない（DECISIONS 656・670）', (id) => {
    expect(TANKS[id].reviveOnce).toBeUndefined();
    const b = new Battle({ seed: 3, stageId: 'canyon', mode: 'vsAi', playerFirst: true, units: [
      { tankId: 'storm', team: 0, controller: 'human', name: 'P' },
      { tankId: id, team: 1, controller: 'ai', name: 'S' },
      { tankId: 'orc_warrior', team: 1, controller: 'ai', name: 'O' },
    ] });
    for (let i = 0; i < 5000 && b.phase !== 'aiming'; i++) b.step();
    const s = b.tanks[1];
    s.hp = 0;
    (b as unknown as { destroy(t: unknown, c: string): void }).destroy(s, 'hp');
    expect(s.alive).toBe(false);
    expect(s.reviveTurn).toBeUndefined();
    const due = b.turn + 4;
    for (let i = 0; i < 20000 && b.turn < due && b.phase !== 'over'; i++) {
      if (b.phase === 'aiming') b.apply({ type: 'endTurn' });
      b.step();
    }
    expect(s.alive).toBe(false);
    expect(b.eventLog.some(e => e.type === 'revive' && e.unitId === s.id)).toBe(false);
  });

  it('起き上がる敵はいない：魔物と群れの雑魚に不死（reviveOnce）を持つものはない（DECISIONS 670）', () => {
    for (const d of Object.values(TANKS)) expect(d.reviveOnce, d.id).toBeUndefined();
    for (const m of Object.values(MOBS)) expect(m.reviveOnce, m.kind).toBeUndefined();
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
