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

  it.each([true, false])('竜骨兵は3手番後に1回だけHP40%で復活（ATB %s・群れなし）', (atb) => {
    const b = new Battle({
      seed: 3, stageId: 'canyon', mode: 'vsAi', atb, playerFirst: true,
      units: [
        { tankId: 'storm', team: 0, controller: 'human', name: 'P' },
        { tankId: 'dragonbone_warrior', team: 1, controller: 'ai', name: 'S' },
        { tankId: 'orc_warrior', team: 1, controller: 'ai', name: 'O' },
      ],
    });
    for (let i = 0; i < 5000 && b.phase !== 'aiming'; i++) b.step();
    const s = b.tanks[1];
    const kill = () => (b as unknown as { destroy(t: unknown, c: string): void }).destroy(s, 'hp');
    const due = b.turn + 3;
    s.hp = 0; kill();
    expect(s.reviveTurn).toBe(due);
    expect(s.alive).toBe(false);
    expect(b.drainEvents().some(e => e.type === 'revive')).toBe(false);
    for (let i = 0; i < 20000 && b.turn < due; i++) {
      if (b.phase === 'aiming') {
        expect(s.alive).toBe(false);
        expect(b.activeId).not.toBe(s.id);
        b.apply({ type: 'endTurn' });
      }
      b.step();
    }
    expect(b.turn).toBe(due);
    expect(s.alive).toBe(true);
    expect(s.hp).toBe(Math.round(s.maxHp * 0.4));
    expect(s.reviveTurn).toBeUndefined();
    expect(s.deathCause).toBeUndefined();
    expect(b.drainEvents().filter(e => e.type === 'revive' && e.unitId === s.id)).toHaveLength(1);
    s.hp = 0; kill();
    expect(s.alive).toBe(false);
    expect(s.reviveTurn).toBeUndefined();
  });

  it('骸骨戦士は倒れたら起き上がらない（有輝さん。DECISIONS 648）', () => {
    expect(TANKS.skeleton_warrior.reviveOnce).toBeUndefined();
    const b = new Battle({ seed: 3, stageId: 'canyon', mode: 'vsAi', playerFirst: true, units: [
      { tankId: 'storm', team: 0, controller: 'human', name: 'P' },
      { tankId: 'skeleton_warrior', team: 1, controller: 'ai', name: 'S' },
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

  it('竜骨兵が最後の敵なら復活を待たずに勝利。落下では不死を発動しない', () => {
    for (const cause of ['hp', 'fall'] as const) {
      const b = new Battle({ seed: 4, stageId: 'meadow', mode: 'vsAi', units: [
        { tankId: 'storm', team: 0, controller: 'human', name: 'P' },
        { tankId: 'dragonbone_warrior', team: 1, controller: 'ai', name: 'S' },
      ] });
      const api = b as unknown as { destroy(t: unknown, c: string): void; checkEnd(): boolean };
      api.destroy(b.tanks[1], cause);
      if (cause === 'fall') expect(b.tanks[1].reviveTurn).toBeUndefined();
      expect(api.checkEnd()).toBe(true);
      expect(b.result).toBe('victory');
    }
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
