import { describe, expect, it } from 'vitest';
import { Battle } from '../src/core/battle';
import type { BattleSetup, TankState } from '../src/core/types';
import { GEAR_MAIN } from '../src/data/gear';
import { GEAR_SLOTS, LEGEND_LIST, gearKindsOf } from '../src/data/pilots';
import { PILOTS } from '../src/data/pilots';
import type { PilotId } from '../src/data/pilots';
import type { TankId } from '../src/data/tanks';
import { WEAPONS } from '../src/data/weapons';
import type { WeaponId } from '../src/data/weapons';
import { gearRarity, gearSetMods, mainValue, rollGear, uniqueInactive } from '../src/meta/gear';
import type { GearItem } from '../src/meta/gear';
import { Rng } from '../src/core/rng';

/** 伝説の装備（固有効果。DECISIONS 316） */
const item = (id: PilotId, uid = id): GearItem => ({ uid, id, lv: 1, q: 0.5, opts: [] });

function setup(mine: TankId, myGear: GearItem[], theirs: TankId, theirGear: GearItem[] = []): BattleSetup {
  return {
    seed: 3, stageId: 'highland', mode: 'vsAi',
    units: [
      { tankId: mine, team: 0, controller: 'human', name: 'P0', gearMods: gearSetMods(myGear) },
      { tankId: theirs, team: 1, controller: 'ai', difficulty: 'normal', name: 'E0', gearMods: gearSetMods(theirGear) },
    ],
  };
}
type Internal = {
  resolveImpact: (p: object, c: object) => void;
  startTurn: (f: boolean) => void;
  gearOnHit: (t: TankState, weak: boolean) => void;
  activeId: number;
};
const I = (b: Battle) => b as unknown as Internal;
function turnOf(b: Battle, t: TankState) {
  for (const o of b.tanks) o.nextTime = o.id === t.id ? -1000 : 10_000;
  I(b).activeId = -1;
  I(b).startTurn(false);
}
function pounceAt(b: Battle, me: TankState, foe: TankState) {
  foe.x = me.x + 70 * me.facing;
  foe.y = me.y;
  foe.grounded = true;
  b.apply({ type: 'weapon', weaponId: 'stab' });
  b.apply({ type: 'aim', angle: 20 });
  b.apply({ type: 'power', power: 60 });
  b.apply({ type: 'fire' });
  for (let i = 0; i < 180; i++) b.step();
}
function detonate(b: Battle, ownerId: number, weapon: WeaponId, x: number, y: number, tankId?: number) {
  I(b).resolveImpact({ id: 999, ownerId, weaponId: weapon, generation: 0, x, y, vx: 0, vy: 0, t: 1, prevVy: 0, warhead: WEAPONS[weapon].warhead, alive: true },
    tankId !== undefined ? { kind: 'tank', x, y, tankId } : { kind: 'terrain', x, y, prevX: x, prevY: y - 1 });
}

describe('伝説の装備（DECISIONS 316）', () => {
  it('5種あり、普通のくじ（ドロップ・対戦・ショップ）には出ない', () => {
    expect(LEGEND_LIST.map((p) => p.id).sort()).toEqual(['l_holy', 'l_mask', 'l_monocle', 'l_musket', 'l_scythe']);
    for (const slot of GEAR_SLOTS) expect(gearKindsOf(slot).some((p) => p.legend)).toBe(false);
  });

  it('いつも SSR・固有効果の数値は固定（レベル・強化で伸びない）', () => {
    for (const p of LEGEND_LIST) {
      const g = rollGear(p.id, new Rng(1), 'x', undefined, 1);
      expect(gearRarity(g)).toBe('SSR');
      expect(mainValue({ ...g, lv: 5, plus: 10 })).toBe(GEAR_MAIN[p.id].max);
    }
  });

  it('固有効果は1人1つまで：武器 → 防具 → 装飾品の順で最初の1つだけ', () => {
    const scythe = item('l_scythe');
    const mask = item('l_mask');
    const m = gearSetMods([mask, scythe])!;
    expect(m.fx?.uKillCd).toBe(1);
    expect(m.fx?.uHeadStreak).toBeUndefined();
    expect(uniqueInactive(mask, [mask, scythe])).toBe(true);
    expect(uniqueInactive(scythe, [mask, scythe])).toBe(false);
    // 基礎性能（武器の攻撃力）は効く
    expect(m.firepowerMult).toBeGreaterThan(1);
  });

  it('永劫の片眼鏡：かけた毒が +1手番／清めの聖衣：かかった毒が −1手番', () => {
    const b1 = new Battle(setup('shadow_assassin', [item('l_monocle')], 'orc_warrior'));
    const [me1, foe1] = b1.tanks;
    me1.facing = 1; foe1.facing = -1;
    turnOf(b1, me1);
    pounceAt(b1, me1, foe1);
    expect(foe1.poison?.turns).toBe(4);
    const b2 = new Battle(setup('shadow_assassin', [], 'orc_warrior', [item('l_holy')]));
    const [me2, foe2] = b2.tanks;
    me2.facing = 1; foe2.facing = -1;
    turnOf(b2, me2);
    pounceAt(b2, me2, foe2);
    expect(foe2.poison?.turns).toBe(2);
  });

  it('死神の大鎌：敵を倒すと待ち中のわざ全部が −1手番（1回の行動で1回）', () => {
    const b = new Battle(setup('vulcan', [item('l_scythe')], 'orc_warrior'));
    const [me, foe] = b.tanks;
    const w = me.weaponId;
    me.turnCd = { [w]: 3 };
    foe.hp = 1;
    detonate(b, me.id, w, foe.x, foe.y - 10, foe.id);
    expect(foe.alive).toBe(false);
    expect(me.turnCd[w]).toBe(2);
  });

  it('狩人の長銃：頭に当てると待ち −1手番（1回の行動で1回）／鷹の目の仮面：続けて頭に当てると上乗せ（最大 +30%）', () => {
    const b = new Battle(setup('storm', [item('l_musket')], 'orc_warrior'));
    const me = b.tanks[0];
    me.turnCd = { normal: 3 } as TankState['turnCd'];
    I(b).gearOnHit(me, true);
    I(b).gearOnHit(me, true);
    expect(me.turnCd!.normal).toBe(2);

    const b2 = new Battle(setup('storm', [item('l_mask')], 'orc_warrior'));
    const [m2, f2] = b2.tanks;
    const base = b2.gearHitMult(m2, f2);
    for (let i = 0; i < 5; i++) {
      I(b2).gearOnHit(m2, true);
      (b2 as unknown as { actionStreakCounted: boolean }).actionStreakCounted = false;
    }
    expect(b2.gearHitMult(m2, f2) / base).toBeCloseTo(1.3);
    I(b2).gearOnHit(m2, false);
    expect(m2.headStreak).toBe(0);
  });
});

describe('伝説の装備の入手（DECISIONS 316）', () => {
  it('強い場所のボスだけが落とす', async () => {
    const { legendChance, GEAR_DROP } = await import('../src/meta/drops');
    expect(legendChance({ difficulty: 'hard', expeditionDepth: 7 }, false)).toBe(0);
    expect(legendChance({ difficulty: 'hard', expeditionDepth: 6 }, true)).toBe(0);
    expect(legendChance({ difficulty: 'hard', expeditionDepth: 7 }, true)).toBe(GEAR_DROP.legend);
    expect(legendChance({ difficulty: 'normal', event: { tier: 1 } }, true)).toBe(0);
    expect(legendChance({ difficulty: 'normal', event: { tier: 2 } }, true)).toBe(GEAR_DROP.legend);
    expect(legendChance({ difficulty: 'normal' }, true)).toBe(0);
  });
  it('伝説のくじは普通の落とし物を変えない・当たりは SSR の伝説', async () => {
    const { rollDrop } = await import('../src/meta/drops');
    let legends = 0;
    for (let s = 1; s <= 400; s++) {
      const a = rollDrop(s, 3, 'hard', true, 0, 0, 4, 0)!;
      const b = rollDrop(s, 3, 'hard', true, 0, 0, 4, 0.12)!;
      if (b.legend) {
        legends++;
        expect(PILOTS[b.id as keyof typeof PILOTS].legend).toBe(true);
        expect(b.rarity).toBe('SSR');
      } else expect(b).toEqual(a);
    }
    expect(legends).toBeGreaterThan(20);
    expect(legends).toBeLessThan(80);
  });
  it('闘技場：ダイヤモンド未満は伝説を持たず、以上はときどき1つだけ持つ', async () => {
    const { arenaGear } = await import('../src/meta/arena');
    const { Rng } = await import('../src/core/rng');
    const count = (rank: number) => {
      let n = 0;
      for (let s = 1; s <= 300; s++) {
        const k = arenaGear(new Rng(s), rank, 1).filter((g) => PILOTS[g.id].legend).length;
        expect(k).toBeLessThanOrEqual(1);
        n += k;
      }
      return n;
    };
    expect(count(3)).toBe(0);
    const n = count(4);
    expect(n).toBeGreaterThan(30);
    expect(n).toBeLessThan(100);
  });
});
