import { describe, expect, it } from 'vitest';
import { sanitizeSave } from '../src/meta/collection';

describe('旧図鑑のセーブ互換', () => {
  it('以前の受取記録は残し、新たな記録や報酬を追加しない', () => {
    const codex = { heroes: ['storm'], gear: [], kills: { troll: 2 }, claimed: ['hero:5'] };
    const s = sanitizeSave({ version: 1, coins: 0, gems: 10, units: [], team: [], gear: [], materials: {}, codex })!;
    expect(s.codex).toEqual(codex);
    expect(s.gems).toBe(10);
  });
  it('壊れた図鑑データは直して読む', () => {
    const s = sanitizeSave({ version: 1, coins: 0, gems: 0, units: [], team: [], gear: [], materials: {}, codex: { heroes: ['storm', 'nope', 3], kills: { goblin_archer: -2, troll: 3 }, claimed: 'x' } })!;
    const c = s.codex!;
    expect(c.heroes).toEqual(['storm']);
    expect(c.kills).toEqual({ troll: 3 });
    expect(c.claimed).toEqual([]);
  });
});
