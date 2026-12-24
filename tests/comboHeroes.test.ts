import { describe, expect, it } from 'vitest';
import { Battle } from '../src/core/battle';
import { readySkill } from './skillSetup';
import type { BattleSetup } from '../src/core/types';
import type { TankId } from '../src/data/tanks';
import { TANKS } from '../src/data/tanks';
import { poolOf } from '../src/meta/gacha';
import { MAGNET } from '../src/data/combo';

// 組み合わせで活きる新しい4人（DECISIONS 480）
function setup(mine: TankId[], theirs: TankId[], atb = false): BattleSetup {
  return {
    seed: 3, stageId: 'highland', mode: 'vsAi', atb,
    units: [
      ...mine.map((tankId, i) => ({ tankId, team: 0, controller: 'human' as const, name: `P${i}` })),
      ...theirs.map((tankId, i) => ({ tankId, team: 1, controller: 'ai' as const, difficulty: 'normal' as const, name: `E${i}` })),
    ],
  };
}
const place = (b: Battle, id: number, x: number) => {
  const t = b.tanks[id];
  t.x = x;
  t.y = b.terrain.firstSolidBelow(Math.floor(x), 0);
};
/** ref のすぐ横（dx から先で、地面の高さがほぼ同じ所）に置く */
const placeBeside = (b: Battle, id: number, ref: number, dx: number) => {
  const r = b.tanks[ref];
  for (let k = 0; k < 120; k += 4) {
    for (const d of [dx + Math.sign(dx) * k, -dx - Math.sign(dx) * k]) {
      const x = r.x + d;
      const y = b.terrain.firstSolidBelow(Math.floor(x), 0);
      if (Math.abs(y - r.y) < 12) {
        place(b, id, x);
        return;
      }
    }
  }
  throw new Error('no flat spot');
};
/** 左右 80px の地面がほぼ平らな所 */
const flatX = (b: Battle, from = 200): number => {
  const h = (x: number) => b.terrain.firstSolidBelow(Math.floor(x), 0);
  for (let x = from; x < b.terrain.width - 100; x += 10) {
    const y0 = h(x);
    if (y0 > 0 && [-80, -40, 40, 80].every((d) => Math.abs(h(x + d) - y0) < 10)) return x;
  }
  throw new Error('no flat ground');
};
type Priv = { startTurn: (f: boolean) => void; activeId: number };
/** id が最初に動く。ほかは1回の行動の間（250）より手前にそろえる（相手の本来の順番が「すぐ次」になるように） */
const first = (b: Battle, id: number, others = 120) => {
  for (const o of b.tanks) o.nextTime = o.id === id ? 0 : others + o.id;
  const p = b as unknown as Priv;
  p.activeId = -1;
  p.startTurn(false);
};
const endTurn = (b: Battle) => {
  b.apply({ type: 'endTurn' });
  for (let i = 0; i < 3000 && b.phase !== 'aiming'; i++) b.step();
};

describe('組み合わせの4人：召喚と性能', () => {
  it('召喚に出る（イグニス・ヒバナは SSR、レオナは SSR（DECISIONS 497）、マグナは SR）', () => {
    const pool = poolOf('tank');
    expect(pool.find((p) => p.id === 'life_mage')?.rarity).toBe('SSR');
    expect(pool.find((p) => p.id === 'firework_maker')?.rarity).toBe('SSR');
    expect(pool.find((p) => p.id === 'magnet_tinker')?.rarity).toBe('SR');
    expect(pool.find((p) => p.id === 'flag_captain')?.rarity).toBe('SSR');
    expect(TANKS.life_mage.twinTurn?.self).toBe(0.05);
  });
});

describe('イグニス：命の灯火', () => {
  it('手番が来ると2回続けて動き、1回目のはじめだけHPを5%失う', () => {
    const b = new Battle(setup(['life_mage'], ['orc_warrior']));
    place(b, 0, 300); place(b, 1, 1100);
    const me = b.tanks[0];
    const hp0 = me.hp;
    first(b, 0);
    expect(me.hp).toBe(hp0 - Math.round(me.maxHp * 0.05));
    const hp1 = me.hp;
    endTurn(b);
    expect(b.activeId).toBe(0);
    expect(me.hp).toBe(hp1);
    endTurn(b);
    expect(b.activeId).toBe(1);
  });
  it('命を燃やしてもHPは1より下にならない', () => {
    const b = new Battle(setup(['life_mage'], ['orc_warrior']));
    const me = b.tanks[0];
    me.hp = 3;
    first(b, 0);
    expect(me.hp).toBe(1);
    expect(me.alive).toBe(true);
  });
  it('燃え上がる命：HPを10%燃やし、次の2回の攻撃 1.6倍。わざの1回に数えない', () => {
    const b = new Battle(setup(['life_mage'], ['orc_warrior']));
    place(b, 0, 300); place(b, 1, 1100);
    const me = b.tanks[0];
    first(b, 0);
    const hp = me.hp;
    readySkill(me, 'life_flame');
    expect(b.apply({ type: 'weapon', weaponId: 'life_flame' })).toBe(true);
    expect(b.apply({ type: 'fire' })).toBe(true);
    for (let i = 0; i < 600 && b.phase !== 'aiming'; i++) b.step();
    expect(me.hp).toBe(hp - Math.round(me.maxHp * 0.10));
    expect(me.buff).toMatchObject({ attack: 1.6, actions: 2 });
    expect(b.activeId).toBe(0);
    expect(b.canAfford(me, 'flame_bolt')).toBe(true);
    expect(me.flameAura).toBe(true); // 炎のオーラ（見た目）が付く
  });
});

describe('レオナ：隊長の旗', () => {
  it('投げ旗は加速だけで、支援のような追加手番は渡さない', () => {
    const b = new Battle(setup(['flag_captain', 'storm'], ['orc_warrior']));
    place(b, 0, flatX(b)); placeBeside(b, 1, 0, -40); place(b, 2, 1100);
    first(b, 0);
    const [me, ally, enemy] = b.tanks;
    ally.nextTime = 200;
    enemy.nextTime = 100;
    me.facing = 1;
    expect(b.apply({ type:'weapon', weaponId:'flag_throw' })).toBe(true);
    expect(b.apply({ type:'fire' })).toBe(true);
    for (let i = 0; i < 3000 && b.activeId === 0; i++) b.step();
    expect(ally.flagRestore).toBeUndefined();
    expect(ally.nextTime).toBe(135);
    expect(b.activeId).toBe(2);
  });
  it('手番の終わりに、すぐ隣の仲間がすぐもう1回動き、その仲間の本来の順番はずれない', () => {
    const b = new Battle(setup(['flag_captain', 'storm'], ['orc_warrior']));
    place(b, 0, flatX(b)); placeBeside(b, 1, 0, 40); place(b, 2, 1100);
    first(b, 0);
    const ally = b.tanks[1];
    ally.nextTime = 200;
    const own = ally.nextTime;
    endTurn(b);
    expect(b.activeId).toBe(1);
    endTurn(b);
    expect(ally.nextTime).toBe(own);
    expect(b.activeId).not.toBe(1);
  });
  it('離れた仲間には届かない', () => {
    const b = new Battle(setup(['flag_captain', 'storm'], ['orc_warrior']));
    place(b, 0, 300); place(b, 1, 700); place(b, 2, 1100);
    first(b, 0);
    b.tanks[1].nextTime = 200;
    endTurn(b);
    expect(b.activeId).not.toBe(1);
  });
  it('イグニスが旗の手番をもらうと、HPを失わない1回だけ動く', () => {
    const b = new Battle(setup(['flag_captain', 'life_mage'], ['orc_warrior']));
    place(b, 0, flatX(b)); placeBeside(b, 1, 0, 40); place(b, 2, 1100);
    first(b, 0);
    const ig = b.tanks[1];
    ig.nextTime = 200;
    const hp = ig.hp;
    endTurn(b);
    expect(b.activeId).toBe(1);
    expect(ig.hp).toBe(hp);
    endTurn(b);
    expect(b.activeId).not.toBe(1);
  });
  it('軍旗の号令：隣の仲間2人に広がり、攻撃が上がる', () => {
    const b = new Battle(setup(['flag_captain', 'storm', 'vulcan'], ['orc_warrior']));
    place(b, 0, flatX(b)); placeBeside(b, 1, 0, 40); placeBeside(b, 2, 0, -40); place(b, 3, 1100);
    first(b, 0);
    b.tanks[1].nextTime = 200;
    b.tanks[2].nextTime = 210;
    readySkill(b.tanks[0], 'banner_call');
    expect(b.apply({ type: 'weapon', weaponId: 'banner_call' })).toBe(true);
    expect(b.apply({ type: 'fire' })).toBe(true);
    for (let i = 0; i < 600 && b.phase !== 'aiming'; i++) b.step();
    endTurn(b);
    const got = [b.activeId];
    expect(b.tanks[1].buff?.attack).toBeGreaterThan(1.1);
    expect(b.tanks[2].buff?.attack).toBeGreaterThan(1.1);
    endTurn(b);
    got.push(b.activeId);
    expect(got.sort()).toEqual([1, 2]);
  });
});

describe('マグナとヒバナ：集めてドカン', () => {
  it('大輪の花火：1つの爆発で2体巻き込むと ×1.25、磁力の印の敵はさらに ×1.2', () => {
    const run = (magnet: boolean) => {
      const b = new Battle(setup(['firework_maker'], ['orc_warrior', 'orc_warrior']));
      place(b, 0, 200); place(b, 1, 800); place(b, 2, 812);
      if (magnet) b.tanks[1].magnet = 1;
      const hp = b.tanks[1].hp;
      const p = (b as unknown as { resolveImpact: (p: unknown, c: unknown) => void });
      const x = 806, y = b.tanks[1].y - 6;
      p.resolveImpact({ id: 5, ownerId: 0, weaponId: 'firework', generation: 0, x, y, vx: 0, vy: 0, t: 1, prevVy: 0, warhead: b.weaponFor(b.tanks[0], 'firework').warhead, alive: false }, { kind: 'terrain', x, y, prevX: x, prevY: y - 1 });
      return { lost: hp - b.tanks[1].hp, events: b.drainEvents() };
    };
    const plain = run(false);
    expect(plain.events.some((e) => e.type === 'status' && e.kind === 'crowd' && e.value === 125)).toBe(true);
    const mag = run(true);
    expect(mag.lost / plain.lost).toBeCloseTo(MAGNET.blastMult, 1);
  });
  it('大磁石：置いた所に残り、そばで手番を始めた敵を引き寄せて印を付ける', () => {
    const b = new Battle(setup(['magnet_tinker'], ['orc_warrior']));
    place(b, 0, 200); place(b, 1, 800);
    b.zones.push({ id: 900, ownerId: 0, team: 0, kind: 'magnet', x: 700, y: b.tanks[1].y, radius: 150, amount: 150, turnsLeft: 1 });
    first(b, 1);
    expect(b.tanks[1].magnet).toBeGreaterThan(0);
    expect(b.tanks[1].vx).toBeLessThan(0);
  });
});

describe('3つ目のわざ（DECISIONS 497）', () => {
  it('磁力崩し：印1体で +50%、2体で +150%。印は消える', () => {
    const run = (marks: number) => {
      const b = new Battle(setup(['magnet_tinker'], ['orc_warrior', 'orc_warrior']));
      place(b, 0, 200); place(b, 1, 800); place(b, 2, 812);
      if (marks >= 1) b.tanks[1].magnet = 1;
      if (marks >= 2) b.tanks[2].magnet = 1;
      const hp = b.tanks[1].hp;
      const p = (b as unknown as { resolveImpact: (p: unknown, c: unknown) => void });
      const x = 806, y = b.tanks[1].y - 6;
      p.resolveImpact({ id: 5, ownerId: 0, weaponId: 'magnet_crush', generation: 0, x, y, vx: 0, vy: 0, t: 1, prevVy: 0, warhead: b.weaponFor(b.tanks[0], 'magnet_crush').warhead, alive: false }, { kind: 'terrain', x, y, prevX: x, prevY: y - 1 });
      return { lost: hp - b.tanks[1].hp, b };
    };
    const none = run(0);
    const one = run(1);
    const two = run(2);
    // どちらも複数体を巻き込む爆風のため、印への ×1.2 も掛かる。
    expect(one.lost / none.lost).toBeCloseTo(1.5 * MAGNET.blastMult, 1);
    expect(two.lost / none.lost).toBeCloseTo(2.5 * MAGNET.blastMult, 1);
    expect(two.b.tanks[1].magnet).toBeUndefined();
  });
  it('陽光の旗印：まわりの仲間の攻撃が上がり、最大HPの15%の盾が付く', () => {
    const b = new Battle(setup(['flag_captain', 'storm'], ['orc_warrior']));
    place(b, 0, 300); place(b, 1, 360); place(b, 2, 1100);
    const ally = b.tanks[1];
    const p = (b as unknown as { resolveImpact: (p: unknown, c: unknown) => void });
    const x = 340, y = ally.y - 4;
    p.resolveImpact({ id: 6, ownerId: 0, weaponId: 'sun_banner', generation: 0, x, y, vx: 0, vy: 0, t: 1, prevVy: 0, warhead: b.weaponFor(b.tanks[0], 'sun_banner').warhead, alive: false }, { kind: 'terrain', x, y, prevX: x, prevY: y - 1 });
    expect(ally.buff?.attack).toBeCloseTo(1.25, 2);
    expect(ally.shield).toBe(Math.round(ally.maxHp * 0.15));
  });
});

describe('イグニスの3つ目のわざ「再燃」（DECISIONS 506）', () => {
  it('イグニスのわざは3つ', () => {
    expect(TANKS.life_mage.weapons).toEqual(['flame_bolt', 'life_flame', 'rekindle']);
  });
  it('減ったHPの割合 × 1.5 だけ威力が上がる（HP半分で ×1.75）', () => {
    const run = (hpRate: number) => {
      const b = new Battle(setup(['life_mage'], ['orc_warrior']));
      place(b, 0, 200); place(b, 1, 800);
      b.tanks[0].hp = Math.round(b.tanks[0].maxHp * hpRate);
      const hp = b.tanks[1].hp;
      const p = (b as unknown as { resolveImpact: (p: unknown, c: unknown) => void });
      const x = 800, y = b.tanks[1].y - 6;
      p.resolveImpact({ id: 7, ownerId: 0, weaponId: 'rekindle', generation: 0, x, y, vx: 0, vy: 0, t: 1, prevVy: 0, warhead: b.weaponFor(b.tanks[0], 'rekindle').warhead, alive: false }, { kind: 'terrain', x, y, prevX: x, prevY: y - 1 });
      return hp - b.tanks[1].hp;
    };
    const full = run(1);
    const half = run(0.5);
    expect(full).toBeGreaterThan(0);
    expect(half / full).toBeCloseTo(1.75, 1);
  });
});
