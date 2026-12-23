import { describe, expect, it } from 'vitest';
import { AutoTraverse, hookSpots } from '../src/ai/traverse';
import { Battle } from '../src/core/battle';
import { FIXED_DT } from '../src/data/balance';

/** 平らな地面に、操作キャラの右に壁を立てる */
function setup(wallH: number, island?: { x0: number; x1: number; top: number; bottom: number }) {
  const b = new Battle({
    seed: 2,
    stageId: 'meadow',
    mode: 'vsAi',
    realtime: true,
    units: [
      { tankId: 'storm', team: 0, controller: 'human', name: 'P' },
      { tankId: 'storm', team: 1, controller: 'dummy', name: 'E' },
    ],
  });
  const tr = b.terrain;
  const g = 420;
  for (let x = 0; x < tr.width; x++) for (let y = 0; y < tr.height; y++) tr.set(x, y, y >= g ? 1 : 0);
  for (let x = 300; x < 330; x++) for (let y = g - wallH; y < g; y++) tr.set(x, y, 1);
  if (island) for (let x = island.x0; x < island.x1; x++) for (let y = g - island.top; y < g - island.bottom; y++) tr.set(x, y, 1);
  const t = b.tanks[0];
  t.x = 240;
  t.y = g;
  t.vx = 0;
  t.vy = 0;
  t.grounded = true;
  b.tanks[1].x = tr.width - 60;
  b.tanks[1].y = g;
  return b;
}

function walk(b: Battle, sec: number, assist: boolean) {
  const at = new AutoTraverse();
  b.apply({ type: 'move', dir: 1 }, 0);
  const acts: string[] = [];
  for (let i = 0; i < Math.round(sec / FIXED_DT); i++) {
    b.step();
    b.drainEvents();
    // 画面と同じ：押したままなら、フックで着いた後にまた歩く
    const t = b.tanks[0];
    if (t.grounded && !t.hook && t.moveDir !== 1) b.apply({ type: 'move', dir: 1 }, 0);
    if (assist) {
      const r = at.update(b, 0, 1, FIXED_DT, true, (b.tanks[0].hookCd ?? 0) <= 0);
      if (r) acts.push(r);
    }
  }
  return acts;
}

describe('段差の自動越え（DECISIONS 221）', () => {
  it('低い段差：歩いたまま止まると自動で跳んで越える', () => {
    const b = setup(28);
    expect(walk(b, 3, false).length).toBe(0);
    expect(b.tanks[0].x).toBeLessThan(300);
    const b2 = setup(28);
    const acts = walk(b2, 3, true);
    expect(acts).toContain('jump');
    expect(b2.tanks[0].x).toBeGreaterThan(330);
  });

  it('跳んでも越えられない高い壁：フックで登る', () => {
    const b = setup(90);
    const acts = walk(b, 5, true);
    expect(acts).toContain('hook');
    expect(b.tanks[0].x).toBeGreaterThan(300);
  });

  it('進む先の上に浮島：自動でフックを撃って乗る（DECISIONS 224）', () => {
    const isl = { x0: 340, x1: 520, top: 130, bottom: 100 };
    const b = setup(0, isl);
    const acts = walk(b, 1.6, true);
    expect(acts).toContain('hook');
    // 浮島の上に乗っている（足が浮島の上面の高さ）
    const t = b.tanks[0];
    expect(Math.abs(t.y - (420 - isl.top))).toBeLessThan(6);
    expect(t.x).toBeGreaterThan(isl.x0);
    expect(t.x).toBeLessThan(isl.x1);
  });

  it('跳んで届く低い段差や、地続きの高い壁には浮島のフックは使わない', () => {
    const b = setup(28);
    expect(walk(b, 3, true)).not.toContain('hook');
  });
});

describe('フックの印（自動では撃たない。印をタップで撃つ。DECISIONS 249）', () => {
  /** 右へ歩きながら、フックの印が出たらその点を返す */
  function walkUntilSpot(b: Battle, sec: number) {
    b.apply({ type: 'move', dir: 1 }, 0);
    for (let i = 0; i < Math.round(sec / FIXED_DT); i++) {
      b.step();
      b.drainEvents();
      const s = hookSpots(b, 0);
      if (s.length) return s;
    }
    return [];
  }
  it('平らな地面では印は出ない', () => {
    const b = setup(0);
    expect(hookSpots(b, 0)).toEqual([]);
    expect(walkUntilSpot(b, 0.5)).toEqual([]);
  });
  it('浮島の縁に印が出て、その点へ撃つと浮島に乗れる', () => {
    const isl = { x0: 340, x1: 520, top: 130, bottom: 100 };
    const b = setup(0, isl);
    const spots = walkUntilSpot(b, 1.6);
    expect(spots.length).toBeGreaterThan(0);
    const s = spots[0];
    expect(s.ax).toBeGreaterThanOrEqual(isl.x0 - 2);
    expect(b.apply({ type: 'move', dir: 0 }, 0)).toBe(true);
    expect(b.apply({ type: 'hook', x: s.x, y: s.y }, 0)).toBe(true);
    for (let i = 0; i < Math.round(2 / FIXED_DT); i++) b.step();
    expect(Math.abs(b.tanks[0].y - (420 - isl.top))).toBeLessThan(6);
  });
  it('跳んで越えられない高い壁の前に立つと、壁の上に印が出る（低い段差では出ない）', () => {
    const hi = setup(90);
    expect(walkUntilSpot(hi, 3).length).toBeGreaterThan(0);
    const lo = setup(28);
    expect(walkUntilSpot(lo, 3)).toEqual([]);
  });
});

describe('フックの印を押せば必ず上の面に立つ・段差にも印（DECISIONS 672）', () => {
  /** 印をタップしたのと同じ命令で撃ち、2.5 秒進める */
  function fire(b: Battle, s: { x: number; y: number }) {
    b.apply({ type: 'move', dir: 0 }, 0);
    const ok = b.apply({ type: 'hook', x: s.x, y: s.y }, 0);
    for (let i = 0; i < Math.round(2.5 / FIXED_DT); i++) {
      b.step();
      b.drainEvents();
    }
    return ok;
  }
  it('いろいろな浮島：出た印はどれを押しても浮島の上に立つ（裏側に刺さっても落ちない）', () => {
    let shown = 0;
    for (const top of [90, 130, 170])
      for (const th of [10, 30, 44])
        for (const w of [70, 200])
          for (let ux = 200; ux < 340; ux += 20) {
            const isl = { x0: 340, x1: 340 + w, top, bottom: top - th };
            const mk = () => {
              const b = setup(0, isl);
              b.tanks[0].x = ux;
              return b;
            };
            for (const s of hookSpots(mk(), 0)) {
              shown++;
              const b = mk();
              expect(fire(b, s)).toBe(true);
              const t = b.tanks[0];
              expect(t.grounded).toBe(true);
              expect(Math.abs(t.y - (420 - top))).toBeLessThan(3);
              expect(t.x).toBeGreaterThanOrEqual(isl.x0 - 2);
              expect(t.x).toBeLessThanOrEqual(isl.x1 + 2);
            }
          }
    expect(shown).toBeGreaterThan(50);
  });
  it('少し先の段差（跳べる高さでも28ドット以上）にも印が出て、押すと段の上に立つ', () => {
    for (const h of [32, 45, 90]) {
      const b = setup(h);
      const spots = hookSpots(b, 0).filter((s) => s.ax > 240);
      expect(spots.length).toBeGreaterThan(0);
      const b2 = setup(h);
      expect(fire(b2, spots[0])).toBe(true);
      expect(b2.tanks[0].grounded).toBe(true);
      expect(Math.abs(b2.tanks[0].y - (420 - h))).toBeLessThan(3);
    }
    // 歩いて登れる低い段差には出ない
    expect(hookSpots(setup(20), 0).filter((s) => s.ax > 240)).toEqual([]);
  });
  it('ターン制でも印を押せば浮島に立つ', () => {
    const isl = { x0: 340, x1: 520, top: 130, bottom: 100 };
    const b = new Battle({
      seed: 2,
      stageId: 'meadow',
      mode: 'vsAi',
      units: [
        { tankId: 'storm', team: 0, controller: 'human', name: 'P' },
        { tankId: 'storm', team: 1, controller: 'dummy', name: 'E' },
      ],
    });
    const tr = b.terrain;
    for (let x = 0; x < tr.width; x++) for (let y = 0; y < tr.height; y++) tr.set(x, y, y >= 420 ? 1 : 0);
    for (let x = isl.x0; x < isl.x1; x++) for (let y = 420 - isl.top; y < 420 - isl.bottom; y++) tr.set(x, y, 1);
    for (const u of b.tanks) {
      u.y = 420;
      u.grounded = true;
    }
    b.tanks[1].x = tr.width - 60;
    const me = b.active!;
    me.x = 300;
    const s = hookSpots(b, me.id).find((q) => q.ax > 300);
    expect(s).toBeTruthy();
    expect(b.apply({ type: 'hook', x: s!.x, y: s!.y })).toBe(true);
    for (let i = 0; i < Math.round(2.5 / FIXED_DT); i++) b.step();
    expect(me.grounded).toBe(true);
    expect(Math.abs(me.y - (420 - isl.top))).toBeLessThan(3);
  });
});
