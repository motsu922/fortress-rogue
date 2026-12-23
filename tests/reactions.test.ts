import { afterEach, describe, expect, it } from 'vitest';
import { Battle } from '../src/core/battle';
import type { BattleSetup, TankState } from '../src/core/types';
import type { TankId } from '../src/data/tanks';
import { WEAPONS } from '../src/data/weapons';
import type { WeaponId } from '../src/data/weapons';
import { REACTIONS } from '../src/data/reactions';
import { stepProjectile } from '../src/physics/projectile';
import type { Projectile } from '../src/physics/projectile';

/** 状態の反応と4人の個性（DECISIONS 462） */
function setup(mine: TankId[], theirs: TankId[]): BattleSetup {
  return {
    seed: 3, stageId: 'highland', mode: 'vsAi',
    units: [
      ...mine.map((tankId, i) => ({ tankId, team: 0, controller: 'human' as const, name: `P${i}` })),
      ...theirs.map((tankId, i) => ({ tankId, team: 1, controller: 'ai' as const, difficulty: 'normal' as const, name: `E${i}` })),
    ],
  };
}
type Internal = { resolveImpact: (p: object, c: object) => void; incomingMult: (o: TankState, t: TankState) => number };
const I = (b: Battle) => b as unknown as Internal;
function detonate(b: Battle, ownerId: number, weapon: WeaponId, x: number, y: number, tankId?: number) {
  I(b).resolveImpact({ id: 999, ownerId, weaponId: weapon, generation: 0, x, y, vx: 0, vy: 0, t: 1, prevVy: 0, warhead: WEAPONS[weapon].warhead, alive: true },
    tankId !== undefined ? { kind: 'tank', x, y, tankId } : { kind: 'terrain', x, y, prevX: x, prevY: y - 1 });
}
function hitDamage(on: boolean, prep: (foe: TankState) => void): { dmg: number; foe: TankState } {
  REACTIONS.on = on;
  const b = new Battle(setup(['powder_alchemist'], ['guardian']));
  const foe = b.tanks[1];
  foe.maxHp = foe.hp = 100_000;
  prep(foe);
  detonate(b, 0, 'normal', foe.x, foe.y - 10, foe.id);
  return { dmg: 100_000 - foe.hp, foe };
}
afterEach(() => { REACTIONS.on = true; });

describe('状態の反応', () => {
  it('引火：毒の敵に火の攻撃で、残りの毒をまとめて受けて毒が消える（燃焼は引火しない）', () => {
    const poison = (f: TankState) => { f.poison = { turns: 3, damage: 100, sourceId: 0 }; };
    const off = hitDamage(false, poison);
    const on = hitDamage(true, poison);
    expect(on.dmg - off.dmg).toBeGreaterThan(200);
    expect(on.foe.poison).toBeUndefined();
    const burn = hitDamage(true, (f) => { f.poison = { turns: 3, damage: 100, sourceId: 0, burn: true }; });
    expect(burn.foe.poison).toBeDefined();
  });
  it('溶解：凍った敵に火の攻撃で ×1.5、凍結が解ける', () => {
    const freeze = (f: TankState) => { f.frozen = true; };
    const off = hitDamage(false, freeze);
    const on = hitDamage(true, freeze);
    expect(on.dmg / off.dmg).toBeGreaterThan(1.4);
    expect(on.foe.frozen).toBeUndefined();
  });
  it('感電：雷の連鎖は印の付いた敵へ先に跳ぶ', () => {
    const b = new Battle(setup(['storm_dragoon'], ['guardian', 'guardian']));
    const [, near, far] = b.tanks;
    const wh = { ...WEAPONS.normal.warhead, chain: { range: 300, damage: 100 } };
    const x = near.x + 20;
    // 印の無いときは近い方、far に印があれば far へ（倍近く離れていても）
    far.x = near.x + 55;
    far.y = near.y;
    expect(b.chainTarget(b.tanks[0], x, near.y - 8, wh)).toBe(near);
    far.mark = { bonus: 0.3, sourceId: 0, team: 0 };
    expect(b.chainTarget(b.tanks[0], x, near.y - 8, wh)).toBe(far);
  });
});

describe('4人の個性', () => {
  it('ハルモニアの子守歌：眠らせた敵への仲間の一撃 ×1.7（DECISIONS 691）', () => {
    const b = new Battle(setup(['harmonia', 'storm'], ['guardian']));
    const foe = b.tanks[2];
    detonate(b, 0, 'sleep_pollen', foe.x, foe.y - 10, foe.id);
    expect(foe.asleep).toBe(true);
    expect(I(b).incomingMult(b.tanks[1], foe)).toBeCloseTo(1.7);
  });
  it('エルドの祈りの鐘：HPが半分以下の仲間は攻撃アップが大きい', () => {
    const b = new Battle(setup(['twilight_priest', 'storm'], ['guardian']));
    const [eld, ally] = b.tanks;
    ally.x = eld.x + 10;
    ally.y = eld.y;
    ally.hp = Math.round(ally.maxHp * 0.4);
    detonate(b, eld.id, 'rally', eld.x, eld.y - 10);
    const low = ally.buff!.attack;
    const b2 = new Battle(setup(['twilight_priest', 'storm'], ['guardian']));
    const [eld2, ally2] = b2.tanks;
    ally2.x = eld2.x + 10;
    ally2.y = eld2.y;
    detonate(b2, eld2.id, 'rally', eld2.x, eld2.y - 10);
    expect(low - 1).toBeCloseTo((ally2.buff!.attack - 1) * 1.5, 2);
  });
  it('リーフェの蔓の壁：味方の弾は通り抜けて連鎖が乗り、敵の弾は止まる', () => {
    const b = new Battle(setup(['elf_archer', 'storm'], ['guardian']));
    const cx = 400, top = 40;
    const cells: number[] = [];
    b.terrain.addPillar(cx, top + 60, 12, 60, [], cells);
    expect(cells.length).toBeGreaterThan(0);
    for (const c of cells) b.vineCells.set(c, 0);
    const fly = (ownerId: number) => {
      const p = { id: 1, ownerId, weaponId: 'rail' as WeaponId, generation: 0, x: cx - 60, y: top + 30, vx: 900, vy: 0, t: 1, prevVy: 0, warhead: WEAPONS.rail.warhead, alive: true } as unknown as Projectile;
      const env = b.env();
      for (let i = 0; i < 20; i++) {
        const c = stepProjectile(p, WEAPONS.rail, env, 1 / 120);
        if (c) return { p, c };
      }
      return { p, c: null };
    };
    const ally = fly(1);
    expect(ally.c?.kind === 'terrain' && Math.abs(ally.c.x - cx) < 8).toBe(false);
    expect((ally.p as unknown as { links?: number[] }).links).toContain(0);
    const foe = fly(2);
    expect(foe.c?.kind).toBe('terrain');
  });
});
