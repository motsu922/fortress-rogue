import { describe, expect, it } from 'vitest';
import { Battle } from '../src/core/battle';
import { WEAPONS } from '../src/data/weapons';

/** アルトの突き飛ばし：前へ突進して通り道の敵をまとめて突き飛ばす（DECISIONS 693） */
function rush(gap: number[]) {
  const b = new Battle({ stageId: 'highland', mode: 'vsAi', seed: 8, playerFirst: true, units: [
    { tankId: 'guardian', team: 0, controller: 'human', name: 'P0' },
    ...gap.map((_, i) => ({ tankId: 'orc_warrior' as const, team: 1, controller: 'dummy' as const, name: 'E' + i })),
  ] });
  for (let x = 0; x < b.terrain.width; x++) for (let y = 0; y <= 310; y++) b.terrain.set(x, y, y < 300 ? 0 : 1);
  b.activeId = 0;
  const [me, ...foes] = b.tanks;
  Object.assign(me, { x: 300, y: 300, grounded: true, facing: 1 });
  foes.forEach((o, i) => Object.assign(o, { x: 300 + gap[i], y: 300, grounded: true }));
  const hp = foes.map((o) => o.hp), xs = foes.map((o) => o.x);
  expect(b.apply({ type: 'weapon', weaponId: 'knock_strike' })).toBe(true);
  expect(b.apply({ type: 'fire' })).toBe(true);
  for (let i = 0; i < 400; i++) b.step();
  return { me, dmg: foes.map((o, i) => hp[i] - o.hp), moved: foes.map((o, i) => o.x - xs[i]) };
}

describe('アルトの突き飛ばし（突進）', () => {
  it('前の敵2体をまとめて殴って前へ吹き飛ばし、一番手前の敵の前で止まる', () => {
    expect(WEAPONS.knock_strike.melee?.rush).toBe(5);
    const r = rush([60, 100]);
    expect(r.dmg.every((d) => d > 0)).toBe(true);
    expect(r.moved.every((m) => m > 20)).toBe(true);
    expect(r.me.x).toBeGreaterThan(300);
    expect(r.me.x).toBeLessThan(360);
  });
  it('突進の届かない遠くの敵には当たらない', () => {
    const r = rush([60, 400]);
    expect(r.dmg[0]).toBeGreaterThan(0);
    expect(r.dmg[1]).toBe(0);
  });
});
