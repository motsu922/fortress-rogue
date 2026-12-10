import { describe, expect, it } from 'vitest';
import { Battle } from '../src/core/battle';
import type { BattleSetup, TankState } from '../src/core/types';
import { iceSlideStep, settleStep } from '../src/physics/tankBody';
import type { TankBody } from '../src/physics/tankBody';
import { Terrain } from '../src/terrain/terrain';
import { WEAPONS } from '../src/data/weapons';
import { iceOutcome } from '../src/ai/ai';

/** フリージア：凍る大地（DECISIONS 367） */
const W = 400, H = 300;
/** 地面の高さ ground(x) の地形 */
function land(ground: (x: number) => number): Terrain {
  const t = new Terrain(W, H);
  for (let x = 0; x < W; x++) for (let y = Math.round(ground(x)); y < H; y++) t.set(x, y, 1);
  return t;
}
const body = (x: number, y: number): TankBody => ({ x, y, vy: 0, vx: 0, grounded: true, slope: 0, halfSpan: 8, fellOut: false, bodyH: 24 });
function run(b: TankBody, t: Terrain, secs: number) {
  for (let i = 0; i < secs * 60; i++) {
    iceSlideStep(b, t, 1 / 60);
    if (settleStep(b, t, 1 / 60)) return true;
  }
  return false;
}

describe('凍る大地の滑り（物理）', () => {
  it('平らな所では滑らない', () => {
    const t = land(() => 200);
    const b = body(200, 200);
    run(b, t, 2);
    expect(b.x).toBe(200);
  });
  it('坂では低い方へ滑り、平らな所で止まる', () => {
    // x 100〜200 が下り坂（傾き 0.5）、その先は平ら
    const t = land((x) => (x < 100 ? 150 : x < 200 ? 150 + (x - 100) * 0.5 : 200));
    const b = body(130, 165);
    run(b, t, 4);
    expect(b.x).toBeGreaterThan(195);
    expect(b.grounded).toBe(true);
    expect(Math.abs(b.y - 200)).toBeLessThanOrEqual(2);
  });
  it('崖の縁からは落ちる。下が無ければ場外へ', () => {
    const t = land((x) => (x < 210 ? 200 : H + 50));
    const b = body(204, 200);
    expect(run(b, t, 6)).toBe(true);
    expect(b.fellOut).toBe(true);
  });
});

function setup(): BattleSetup {
  return {
    seed: 3, stageId: 'highland', mode: 'vsAi',
    units: [
      { tankId: 'frost_witch', team: 0, controller: 'human', name: 'P0' },
      { tankId: 'orc_warrior', team: 1, controller: 'ai', difficulty: 'normal', name: 'E0' },
    ],
  };
}
type Internal = { resolveImpact: (p: object, c: object) => void; startTurn: (f: boolean) => void; activeId: number };
const I = (b: Battle) => b as unknown as Internal;

describe('凍る大地（戦闘）', () => {
  it('着弾で凍る場ができ、フリージアの3手番で消える。場の中の敵は滑るか見積もれる', () => {
    const b = new Battle(setup());
    const [me, foe] = b.tanks;
    I(b).resolveImpact({ id: 999, ownerId: me.id, weaponId: 'frozen_ground', generation: 0, x: foe.x, y: foe.y - 4, vx: 0, vy: 0, t: 1, prevVy: 0, warhead: WEAPONS.frozen_ground.warhead, alive: true },
      { kind: 'terrain', x: foe.x, y: foe.y - 4, prevX: foe.x, prevY: foe.y - 5 });
    const z = b.zones.find((q) => q.kind === 'ice');
    expect(z).toBeDefined();
    expect(b.onIce(foe)).toBe(true);
    const r = iceOutcome(b, foe);
    expect(r.moved).toBeGreaterThanOrEqual(0);
    const turnOf = (t: TankState) => {
      for (const o of b.tanks) o.nextTime = o.id === t.id ? -1000 : 10_000;
      I(b).activeId = -1;
      I(b).startTurn(false);
    };
    for (let i = 0; i < 3; i++) turnOf(me);
    expect(b.zones.some((q) => q.kind === 'ice')).toBe(false);
  });
});

describe('凍る大地の凍結（DECISIONS 369）', () => {
  it('当たった敵は凍結し、凍った地面で手番を始めた敵も凍結する', () => {
    const b = new Battle(setup());
    const [me, foe] = b.tanks;
    I(b).resolveImpact({ id: 999, ownerId: me.id, weaponId: 'frozen_ground', generation: 0, x: foe.x, y: foe.y - 10, vx: 0, vy: 0, t: 1, prevVy: 0, warhead: WEAPONS.frozen_ground.warhead, alive: true },
      { kind: 'tank', x: foe.x, y: foe.y - 10, tankId: foe.id });
    expect(foe.slow).toBeDefined();
    expect(foe.frozen).toBe(true);
    // 凍結を解いて、敵の手番を場の中で始める
    foe.slow = undefined; foe.frozen = undefined;
    for (const o of b.tanks) o.nextTime = o.id === foe.id ? -1000 : 10_000;
    I(b).activeId = -1;
    I(b).startTurn(false);
    expect(foe.frozen).toBe(true);
    expect(foe.slow).toBeDefined();
    // 味方（フリージア自身）は凍えない
    for (const o of b.tanks) o.nextTime = o.id === me.id ? -1000 : 10_000;
    me.x = foe.x; me.y = foe.y;
    I(b).activeId = -1;
    I(b).startTurn(false);
    expect(me.frozen).toBeUndefined();
  });
});

describe('凍結は動けなくする（DECISIONS 370）', () => {
  it('氷結の魔弾で凍った敵は、次の手番に歩けない', () => {
    const b = new Battle(setup());
    const [me, foe] = b.tanks;
    I(b).resolveImpact({ id: 999, ownerId: me.id, weaponId: 'frost_bolt', generation: 0, x: foe.x, y: foe.y - 10, vx: 0, vy: 0, t: 1, prevVy: 0, warhead: WEAPONS.frost_bolt.warhead, alive: true },
      { kind: 'tank', x: foe.x, y: foe.y - 10, tankId: foe.id });
    expect(foe.frozen).toBe(true);
    for (const o of b.tanks) o.nextTime = o.id === foe.id ? -1000 : 10_000;
    I(b).activeId = -1;
    I(b).startTurn(false);
    expect(foe.rootedTurn).toBe(true);
    expect(foe.moveUsed).toBe(b.defOf(foe).moveRange);
  });
  it('凍った地面で手番を始めて凍った敵は、その手番から歩けない', () => {
    const b = new Battle(setup());
    const [me, foe] = b.tanks;
    I(b).resolveImpact({ id: 999, ownerId: me.id, weaponId: 'frozen_ground', generation: 0, x: foe.x, y: foe.y - 4, vx: 0, vy: 0, t: 1, prevVy: 0, warhead: { ...WEAPONS.frozen_ground.warhead, snare: undefined, freeze: undefined }, alive: true },
      { kind: 'terrain', x: foe.x, y: foe.y - 4, prevX: foe.x, prevY: foe.y - 5 });
    expect(foe.frozen).toBeUndefined();
    for (const o of b.tanks) o.nextTime = o.id === foe.id ? -1000 : 10_000;
    I(b).activeId = -1;
    I(b).startTurn(false);
    expect(foe.frozen).toBe(true);
    expect(foe.rootedTurn).toBe(true);
    expect(foe.rooted).toBe(false);
  });
});
