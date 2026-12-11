import { describe, expect, it } from 'vitest';
import { Battle } from '../src/core/battle';
import type { BattleSetup } from '../src/core/types';
import type { TankId } from '../src/data/tanks';
import { TANKS } from '../src/data/tanks';
import { WEAPONS } from '../src/data/weapons';
import { Material } from '../src/terrain/terrain';

// セラフィナの飛翔・リーフェの蔓の矢（DECISIONS 391）
function setup(mine: TankId[], theirs: TankId[], seed = 3): BattleSetup {
  return {
    seed, stageId: 'highland', mode: 'vsAi',
    units: [
      ...mine.map((tankId, i) => ({ tankId, team: 0, controller: 'human' as const, name: `P${i}` })),
      ...theirs.map((tankId, i) => ({ tankId, team: 1, controller: 'ai' as const, difficulty: 'normal' as const, name: `E${i}` })),
    ],
  };
}
type Priv = { settleUnit: (t: unknown, dt: number) => boolean };

describe('セラフィナ：飛翔', () => {
  it('召喚に戻っている', () => {
    expect(TANKS.seraph_knight.shelved).toBeFalsy();
    expect(TANKS.seraph_knight.flight).toBeTruthy();
  });
  it('空中では落ちる速さが抑えられる', () => {
    const b = new Battle(setup(['seraph_knight'], ['orc_warrior']));
    const s = b.tanks[0];
    s.y -= 200;
    s.grounded = false;
    s.vy = 400;
    (b as unknown as Priv).settleUnit(s, 1 / 60);
    expect(s.vy).toBeLessThanOrEqual(TANKS.seraph_knight.flight!.glide);
  });
  it('場外へ落ちても、最後に立っていた所へ舞い戻る（ほかの騎士は落ちる）', () => {
    const b = new Battle(setup(['seraph_knight', 'guardian'], ['orc_warrior']));
    const s = b.tanks[0];
    const home = s.x;
    (b as unknown as Priv).settleUnit(s, 1 / 60); // 立っている所を覚える
    s.y = b.terrain.height + 500;
    s.grounded = false;
    s.vy = 0;
    expect((b as unknown as Priv).settleUnit(s, 1 / 60)).toBe(false);
    expect(s.alive).toBe(true);
    expect(s.grounded).toBe(true);
    expect(Math.abs(s.x - home)).toBeLessThan(1);
    const g = b.tanks[1];
    g.y = b.terrain.height + 500;
    g.grounded = false;
    expect((b as unknown as Priv).settleUnit(g, 1 / 60)).toBe(true);
  });
});

describe('リーフェ：蔓の矢', () => {
  it('召喚に戻っていて、蔓の壁・蔓の橋を持つ', () => {
    expect(TANKS.elf_archer.shelved).toBeFalsy();
    expect(TANKS.elf_archer.weapons).toEqual(['normal', 'vine_wall', 'vine_bridge']);
    expect(WEAPONS.vine_wall.warhead.vineWall).toBeTruthy();
    expect(WEAPONS.vine_bridge.warhead.vineBridge).toBeTruthy();
  });
  it('蔓の壁：地面から上へ柱が伸び、上の端は草', () => {
    const b = new Battle(setup(['elf_archer'], ['orc_warrior']));
    const x = 200;
    const gy = b.terrain.firstSolidBelow(x, 0);
    const added = b.terrain.addPillar(x, gy, 16, 70, []);
    expect(added).toBeGreaterThan(16 * 40);
    expect(b.terrain.isSolid(x, gy - 60)).toBe(true);
    expect(b.terrain.firstSolidBelow(x, 0)).toBeLessThan(gy - 60);
  });
  it('蔓の橋：点の列に沿って足場ができ、体のある所には伸びない', () => {
    const b = new Battle(setup(['elf_archer'], ['orc_warrior']));
    const y = 40;
    const added = b.terrain.addPath([100, y, 160, y, 220, y], 5, [{ x: 150, y: 30, w: 20, h: 20 }]);
    expect(added).toBeGreaterThan(80);
    expect(b.terrain.isSolid(120, y)).toBe(true);
    expect(b.terrain.isSolid(160, y)).toBe(false);
    expect(Material.Grass).toBe(1);
  });
});

describe('リーフェ：戦闘で撃つと地形が増える', () => {
  type P2 = { startTurn: (f: boolean) => void; activeId: number };
  const begin = () => {
    const b = new Battle(setup(['elf_archer'], ['orc_warrior']));
    const me = b.tanks[0];
    for (const [id, x] of [[0, 300], [1, 1100]] as const) { b.tanks[id].x = x; b.tanks[id].y = b.terrain.firstSolidBelow(x, 0); }
    for (const o of b.tanks) o.nextTime = o.id === me.id ? -1000 : 10_000;
    (b as unknown as P2).activeId = -1;
    (b as unknown as P2).startTurn(false);
    return b;
  };
  const shoot = (b: Battle, w: 'vine_wall' | 'vine_bridge', angle: number, power: number) => {
    expect(b.apply({ type: 'weapon', weaponId: w })).toBe(true);
    b.apply({ type: 'face', facing: 1 });
    b.apply({ type: 'aim', angle });
    b.apply({ type: 'power', power });
    const before = b.terrain.countSolid();
    expect(b.apply({ type: 'fire' })).toBe(true);
    for (let i = 0; i < 2000 && b.phase === 'flight'; i++) b.step();
    return b.terrain.countSolid() - before;
  };
  it('蔓の壁：着弾で地形が大きく増える', () => {
    expect(shoot(begin(), 'vine_wall', 30, 55)).toBeGreaterThan(600);
  });
  it('蔓の橋：着弾で地形が増える', () => {
    expect(shoot(begin(), 'vine_bridge', 45, 60)).toBeGreaterThan(300);
  });
});
