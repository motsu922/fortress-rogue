import { describe, expect, it } from 'vitest';
import { Battle, WRATH_BURST_MULT } from '../src/core/battle';
import { readySkill } from './skillSetup';
import type { BattleSetup, TankState } from '../src/core/types';
import type { TankId } from '../src/data/tanks';
import { TANK_LIST } from '../src/data/tanks';
import { FIXED_DT } from '../src/data/balance';
import { WEAPONS } from '../src/data/weapons';
import type { WeaponDef, WeaponId } from '../src/data/weapons';
import { castValue } from '../src/ai/ai';

/** 盾を構えるわざの廃止と、その代わりのわざ（DECISIONS 378） */
function setup(mine: TankId[], theirs: TankId[], seed = 3): BattleSetup {
  return {
    seed, stageId: 'highland', mode: 'vsAi',
    units: [
      ...mine.map((tankId, i) => ({ tankId, team: 0, controller: 'human' as const, name: `P${i}` })),
      ...theirs.map((tankId, i) => ({ tankId, team: 1, controller: 'ai' as const, difficulty: 'normal' as const, name: `E${i}` })),
    ],
  };
}
function place(b: Battle, id: number, x: number) {
  const t = b.tanks[id];
  t.x = x;
  let y = b.terrain.firstSolidBelow(x, 0);
  while (y >= 0) {
    let thick = 0;
    while (thick < 24 && b.terrain.isSolid(x, y + thick)) thick++;
    if (thick >= 24) break;
    y = b.terrain.firstSolidBelow(x, y + thick);
  }
  t.y = y;
  t.grounded = true;
  t.vx = 0;
  t.vy = 0;
}
type Internal = {
  resolveImpact: (p: object, c: object) => void;
  castSkill: (t: TankState, w: WeaponDef) => boolean;
  startTurn: (f: boolean) => void;
  activeId: number;
};
const I = (b: Battle) => b as unknown as Internal;
function detonate(b: Battle, ownerId: number, weapon: WeaponId, x: number, y: number, tankId?: number) {
  I(b).resolveImpact({ id: 999, ownerId, weaponId: weapon, generation: 0, x, y, vx: 0, vy: 0, t: 1, prevVy: 0, warhead: WEAPONS[weapon].warhead, alive: true },
    tankId !== undefined ? { kind: 'tank', x, y, tankId } : { kind: 'terrain', x, y, prevX: x, prevY: y - 1 });
}
function turnOf(b: Battle, t: TankState) {
  for (const o of b.tanks) o.nextTime = o.id === t.id ? -1000 : 10_000;
  I(b).activeId = -1;
  I(b).startTurn(false);
}
const settle = (b: Battle, sec: number) => {
  for (let i = 0; i < sec / FIXED_DT; i++) b.step();
};

describe('盾を構えるわざの廃止（DECISIONS 378）', () => {
  it('誰も「盾を構える」「反撃の構え」を持たない', () => {
    for (const t of TANK_LIST) for (const w of t.weapons) expect(['guard', 'counter_stance'], `${t.id}`).not.toContain(w);
  });

  it('肩代わりは構えなくても働く（ゴブリン盾兵・セラフィナ）', () => {
    const b = new Battle(setup(['seraph_knight', 'vulcan'], ['orc_warrior']));
    const [sera, ally, foe] = b.tanks;
    place(b, 0, 400); place(b, 1, 440); place(b, 2, 900);
    expect(sera.guarding ?? 0).toBe(0);
    expect(b.interceptorFor(ally)?.id).toBe(sera.id);
    const hp0 = ally.hp;
    const s0 = sera.hp;
    detonate(b, foe.id, 'normal', ally.x, ally.y - 10, ally.id);
    expect(sera.hp).toBeLessThan(s0);
    expect(ally.hp).toBe(hp0);
  });

  it('逆鱗解放：溜めた逆鱗 ×1.5 の衝撃波。溜まっていないと使えない', () => {
    const b = new Battle(setup(['dragonblood'], ['orc_warrior', 'orc_warrior']));
    const [me, f1, f2] = b.tanks;
    place(b, 0, 500); place(b, 1, 560); place(b, 2, 900);
    turnOf(b, me);
    expect(I(b).castSkill(me, WEAPONS.wrath_burst)).toBe(false);
    expect(castValue(b, me, 'wrathBurst')).toBe(0);
    me.wrath = 200;
    expect(castValue(b, me, 'wrathBurst')).toBeGreaterThan(0);
    const h1 = f1.hp;
    const h2 = f2.hp;
    expect(I(b).castSkill(me, WEAPONS.wrath_burst)).toBe(true);
    expect(me.wrath).toBe(0);
    expect(h1 - f1.hp).toBeGreaterThan(200 * WRATH_BURST_MULT * 0.25);
    expect(f2.hp).toBe(h2); // 範囲の外
    expect(b.eventLog.some((e) => e.type === 'status' && e.kind === 'wrathBurst')).toBe(true);
  });

  it('魂の鎖：周りの敵すべてに魂の刻印と小さな傷。ボスと範囲外は刻印しない', () => {
    const b = new Battle(setup(['abyss_knight'], ['orc_warrior', 'orc_warrior', 'orc_warrior']));
    const [me, a, c, far] = b.tanks;
    place(b, 0, 500); place(b, 1, 600); place(b, 2, 380); place(b, 3, 1100);
    turnOf(b, me);
    const ha = a.hp;
    expect(I(b).castSkill(me, WEAPONS.soul_chain)).toBe(true);
    expect(a.soulMark?.sourceId).toBe(me.id);
    expect(c.soulMark?.sourceId).toBe(me.id);
    expect(far.soulMark).toBeFalsy();
    expect(a.hp).toBeLessThan(ha);
    // 周りに敵がいなければ使えない
    const b2 = new Battle(setup(['abyss_knight'], ['orc_warrior']));
    place(b2, 0, 300); place(b2, 1, 1100);
    expect(I(b2).castSkill(b2.tanks[0], WEAPONS.soul_chain)).toBe(false);
  });

  it('天翼の救援：HPの割合がいちばん低い仲間のそばへ降り、周りの敵を傷つけて押し返す', () => {
    const b = new Battle(setup(['seraph_knight', 'vulcan', 'vulcan'], ['orc_warrior']));
    const [me, hurt, fine, foe] = b.tanks;
    place(b, 0, 200); place(b, 1, 800); place(b, 2, 300); place(b, 3, 860);
    turnOf(b, me);
    hurt.hp = Math.round(hurt.maxHp * 0.3);
    expect(b.rescueTarget(me)?.id).toBe(hurt.id);
    expect(fine.hp).toBe(fine.maxHp);
    expect(castValue(b, me, 'rescue')).toBeGreaterThan(0);
    const hf = foe.hp;
    expect(I(b).castSkill(me, WEAPONS.wing_rescue)).toBe(true);
    expect(Math.abs(me.x - hurt.x)).toBeLessThan(40);
    settle(b, 1);
    expect(foe.hp).toBeLessThan(hf);
    // 誰も傷ついていなければ見積もりは0
    const b2 = new Battle(setup(['seraph_knight', 'vulcan'], ['orc_warrior']));
    expect(castValue(b2, b2.tanks[0], 'rescue')).toBe(0);
  });

  it('紅蓮の剣閃：跳んだ道に燃える地面を残す（2手番）', () => {
    const b = new Battle(setup(['crimson_sword'], ['orc_warrior']));
    const [me] = b.tanks;
    place(b, 0, 400); place(b, 1, 1200);
    turnOf(b, me);
    me.facing = 1;
    const before = b.zones.length;
    const x0 = me.x;
    readySkill(me, 'crimson_slash');
    expect(b.apply({ type: 'weapon', weaponId: 'crimson_slash' })).toBe(true);
    b.apply({ type: 'aim', angle: 45 });
    b.apply({ type: 'power', power: 100 });
    expect(b.apply({ type: 'fire' })).toBe(true);
    settle(b, 3);
    const fires = b.zones.slice(before).filter((z) => z.kind === 'fire' && z.ownerId === me.id);
    expect(me.x - x0, 'moved').toBeGreaterThan(60);
    expect(fires.length).toBeGreaterThanOrEqual(2);
    expect(fires[0].turnsLeft).toBe(2);
  });

  it('トトは特攻だけ', () => {
    const ids = Object.fromEntries(TANK_LIST.map((t) => [t.id, t.weapons]));
    expect(ids.rookie_guard).toEqual(['leap']);
  });
});
