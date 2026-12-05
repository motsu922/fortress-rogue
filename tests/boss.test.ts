import { describe, expect, it } from 'vitest';
import { Battle, PERCH } from '../src/core/battle';
import type { UnitSetup } from '../src/core/types';

const units = (): UnitSetup[] => [
  { tankId: 'storm', team: 0, controller: 'ai', name: 'A' },
  { tankId: 'guardian', team: 0, controller: 'ai', name: 'B' },
  { tankId: 'medic', team: 0, controller: 'ai', name: 'C' },
  { tankId: 'hydra', team: 1, controller: 'ai', name: 'H' },
  { tankId: 'skeleton_warrior', team: 1, controller: 'ai', name: 'S' },
  { tankId: 'wisp', team: 1, controller: 'ai', name: 'W' },
];

describe('大ボス（DECISIONS 255）', () => {
  it('大ボスを倒すと、ほかの敵が残っていてもその時点で勝ち', () => {
    const b = new Battle({ seed: 5, stageId: 'lair', mode: 'vsAi', units: units(), atb: true });
    const h = b.tanks.find((t) => t.defId === 'hydra')!;
    h.hp = 0;
    h.alive = false;
    (b as unknown as { checkEnd(): boolean }).checkEnd();
    expect(b.phase).toBe('over');
    expect(b.result).toBe('victory');
    expect(b.tanks.filter((t) => t.team === 1 && t.alive).length).toBeGreaterThan(0);
  });

  it('ボスのいない戦いは今までどおり全滅で決着（雑魚が1体でも残れば続く）', () => {
    const list = units().filter((u) => u.tankId !== 'hydra');
    const b = new Battle({ seed: 5, stageId: 'lair', mode: 'vsAi', units: list, atb: true });
    const e = b.tanks.find((t) => t.team === 1)!;
    e.alive = false;
    expect((b as unknown as { checkEnd(): boolean }).checkEnd()).toBe(false);
  });

  it('ヒュドラの頭の上に浮島がある（階段などはない）', () => {
    for (const seed of [1, 5, 9, 13]) {
      const b = new Battle({ seed, stageId: 'lair', mode: 'vsAi', units: units(), atb: true });
      const h = b.tanks.find((t) => t.defId === 'hydra')!;
      const hb = b.defOf(h).hitbox;
      const top = Math.round(h.y - hb.h - PERCH.above);
      expect(b.terrain.isSolid(Math.round(h.x), top), `seed ${seed}`).toBe(true);
      expect(b.terrain.isSolid(Math.round(h.x), top - 2)).toBe(false);
      // 頭と浮島の間は空いている
      expect(b.terrain.isSolid(Math.round(h.x), top + 16)).toBe(false);
    }
  });
});
