/** 戦場の仕掛け（DECISIONS 477） */
import { describe, expect, it } from 'vitest';
import { Battle } from '../src/core/battle';
import type { PropSetup } from '../src/core/types';
import type { TankId } from '../src/data/tanks';
import { PROPS, expeditionProps, mirroredProps, storyProps, swarmEventProps } from '../src/data/props';
import { WEAPONS } from '../src/data/weapons';
import { Material } from '../src/terrain/terrain';
import { stepProjectile } from '../src/physics/projectile';
import type { Projectile } from '../src/physics/projectile';
import { dropToGround } from '../src/physics/tankBody';

function battle(props: PropSetup[], xs = [80, 1120]) {
  const units = [
    { tankId: 'storm' as TankId, team: 0, controller: 'human' as const, name: 'P' },
    { tankId: 'orc_warrior' as TankId, team: 1, controller: 'dummy' as const, name: 'E' },
  ];
  const b = new Battle({ seed: 7, stageId: 'meadow', mode: 'vsAi', units, props });
  xs.forEach((x, i) => {
    b.tanks[i].x = x;
    b.tanks[i].y = 0;
    dropToGround(b.tanks[i], b.terrain);
  });
  return b;
}

function drop(b: Battle, x: number, y: number, vx = 0, vy = 260) {
  const p: Projectile = { id: 99, ownerId: 0, weaponId: 'normal', generation: 0, x, y, vx, vy, t: 1, prevVy: vy, warhead: WEAPONS.normal.warhead, alive: true };
  b.projectiles.push(p);
  b.phase = 'flight';
  for (let i = 0; i < 900 && b.phase === 'flight'; i++) b.step();
}

describe('戦場の仕掛け', () => {
  it('7種類とも置ける。高さは地面から決まり、岩棚は地形（もろい岩）になる', () => {
    const b = battle([
      { kind: 'barrel', at: 0.3 },
      { kind: 'ledge', at: 0.45 },
      { kind: 'mirror', at: 0.55 },
      { kind: 'gust', at: 0.5, dir: -1 },
      { kind: 'spring', at: 0.2 },
      { kind: 'drift', at: 0.7 },
      { kind: 'tower', at: 0.85 },
    ]);
    expect(b.props.map((q) => q.kind).sort()).toEqual(['barrel', 'drift', 'gust', 'ledge', 'mirror', 'spring', 'tower']);
    const ledge = b.props.find((q) => q.kind === 'ledge')!;
    expect(b.terrain.get(ledge.x + 5, ledge.y + 2)).toBe(Material.Sand);
    const barrel = b.props.find((q) => q.kind === 'barrel')!;
    expect(b.terrain.isSolid(barrel.x + 7, barrel.y + barrel.h)).toBe(true);
    const env = b.env();
    expect(env.blockers?.length).toBe(1);
    expect(env.mirrors?.length).toBe(1);
    expect(env.gusts?.[0].accel).toBe(-PROPS.gust.accel);
  });

  it('樽：近くに撃つと大爆発し、近くの敵が傷つく（撃った人の攻撃として）', () => {
    const b = battle([{ kind: 'barrel', at: 0.5 }], [80, 640]);
    const q = b.props[0];
    const e = b.tanks[1];
    e.x = q.x + q.w / 2 + 24;
    dropToGround(e, b.terrain);
    const hp = e.hp;
    drop(b, q.x + q.w / 2 - 30, q.y - 120);
    expect(q.alive).toBe(false);
    expect(e.hp).toBeLessThan(hp);
  });

  it('樽どうしは誘爆する', () => {
    const b = battle([{ kind: 'barrel', at: 0.5 }, { kind: 'barrel', at: 0.53 }], [80, 1120]);
    const [a, c] = b.props;
    c.x = a.x + 30;
    c.y = a.y;
    drop(b, a.x + a.w / 2, a.y - 100);
    expect(b.props.every((q) => !q.alive)).toBe(true);
  });

  it('岩棚：弾が着くと全部崩れ、上に立っていた者は落ちる', () => {
    const b = battle([{ kind: 'ledge', at: 0.5 }], [80, 1120]);
    const q = b.props[0];
    const e = b.tanks[1];
    e.x = q.x + q.w / 2;
    e.y = q.y - 30;
    dropToGround(e, b.terrain);
    expect(Math.abs(e.y - q.y)).toBeLessThanOrEqual(2);
    drop(b, q.x + 6, q.y - 80);
    for (let i = 0; i < 300; i++) b.step();
    expect(q.alive).toBe(false);
    let n = 0;
    for (let y = q.y; y < q.y + q.h; y++) for (let x = q.x; x < q.x + q.w; x++) if (b.terrain.get(x, y) === Material.Sand) n++;
    expect(n).toBe(0);
    expect(e.y).toBeGreaterThan(q.y + 20);
  });

  it('結晶の壁：横から当たった弾は向きが逆になる', () => {
    const b = battle([{ kind: 'mirror', at: 0.5 }], [80, 1120]);
    const m = b.props[0];
    const p: Projectile = { id: 1, ownerId: 0, weaponId: 'bullet', generation: 0, x: m.x - 30, y: m.y + m.h / 2, vx: 600, vy: 0, t: 1, prevVy: 0, warhead: WEAPONS.bullet.warhead, alive: true };
    const env = b.env();
    let reflected = false;
    for (let i = 0; i < 20 && !reflected; i++) {
      stepProjectile(p, WEAPONS.bullet, env, 1 / 60);
      if (p.reflectHits?.length) reflected = true;
    }
    expect(reflected).toBe(true);
    expect(p.vx).toBeLessThan(0);
  });

  it('結晶の壁：上の角から斜めに入っても壁に閉じ込められず、離れていく（DECISIONS 492）', () => {
    const b = battle([{ kind: 'mirror', at: 0.5 }], [80, 1120]);
    const m = b.props[0];
    const env = b.env();
    // 左の面のすぐ外・上の端の近くから、ほぼ真横に壁へ（面の取り違えが起きやすい所）
    const p: Projectile = { id: 1, ownerId: 0, weaponId: 'bullet', generation: 0, x: m.x - 2, y: m.y + 3, vx: 900, vy: 5, t: 1, prevVy: 5, warhead: WEAPONS.bullet.warhead, alive: true };
    for (let i = 0; i < 30; i++) stepProjectile(p, WEAPONS.bullet, env, 1 / 60);
    expect(p.x < m.x - 20 || p.y < m.y - 20).toBe(true);
  });

  it('壁の中で生まれた弾は跳ね返らずに抜け、飛びすぎた弾はどこでも消える（DECISIONS 492）', () => {
    const b = battle([{ kind: 'mirror', at: 0.5 }], [80, 1120]);
    const m = b.props[0];
    const env = b.env();
    const p: Projectile = { id: 1, ownerId: 0, weaponId: 'bullet', generation: 0, x: m.x + m.w / 2, y: m.y + m.h / 2, vx: 600, vy: 0, t: 1, prevVy: 0, warhead: WEAPONS.bullet.warhead, alive: true };
    for (let i = 0; i < 10; i++) stepProjectile(p, WEAPONS.bullet, env, 1 / 60);
    expect(p.x).toBeGreaterThan(m.x + m.w);
    const q: Projectile = { ...p, x: m.x - 30, y: m.y + m.h / 2, vx: 600, t: 999 };
    expect(stepProjectile(q, WEAPONS.bullet, env, 1 / 60)?.kind).toBe('out');
  });

  it('突風の帯：帯の中を飛ぶ弾だけ横に流される', () => {
    const fly = (props: PropSetup[]) => {
      const b = battle(props, [80, 1120]);
      b.wind = 0;
      const env = { ...b.env(), wind: 0 };
      const p: Projectile = { id: 1, ownerId: 0, weaponId: 'normal', generation: 0, x: 600, y: 20, vx: 0, vy: 0, t: 1, prevVy: 0, warhead: WEAPONS.normal.warhead, alive: true };
      for (let i = 0; i < 40; i++) stepProjectile(p, WEAPONS.normal, env, 1 / 60);
      return p.x;
    };
    expect(fly([])).toBeCloseTo(600, 3);
    expect(fly([{ kind: 'gust', at: 0.5, dir: 1 }])).toBeGreaterThan(601);
    expect(fly([{ kind: 'gust', at: 0.5, dir: -1 }])).toBeLessThan(599);
  });

  it('回復の泉・落雷の塔・動く浮島は手番の始めに働く', () => {
    const b = battle([{ kind: 'spring', at: 0.06 }, { kind: 'tower', at: 0.94 }, { kind: 'drift', at: 0.5 }], [70, 1130]);
    const s = b.props.find((q) => q.kind === 'spring')!;
    const tw = b.props.find((q) => q.kind === 'tower')!;
    const d = b.props.find((q) => q.kind === 'drift')!;
    const p = b.tanks[0];
    p.x = s.x + s.w / 2;
    dropToGround(p, b.terrain);
    p.hp = Math.round(p.maxHp / 2);
    const e = b.tanks[1];
    e.x = tw.x + tw.w / 2 + 30;
    dropToGround(e, b.terrain);
    const dx = d.x;
    const eHp = e.hp;
    const run = (b as unknown as { propsAtTurnStart(t: unknown): void }).propsAtTurnStart.bind(b);
    run(p);
    expect(p.hp).toBeGreaterThan(Math.round(p.maxHp / 2));
    expect(d.x).not.toBe(dx);
    for (let i = 1; i < PROPS.tower.period; i++) run(b.tanks[i % 2]);
    expect(e.hp).toBeLessThan(eHp);
  });

  it('置き方：樽だけ（DECISIONS 499）。1-1 は無し、対戦は左右対称、遠征・日替わりもある', () => {
    expect(storyProps('1-1', false)).toEqual([]);
    const all = [storyProps('4-1', false), storyProps('10-2', true), expeditionProps(7, 8), swarmEventProps(5), mirroredProps(9)].flat();
    expect(all.length).toBeGreaterThan(0);
    expect(all.every((p) => p.kind === 'barrel')).toBe(true);
    expect(storyProps('10-2', false).length).toBeGreaterThan(0);
    for (let s = 1; s < 30; s++) {
      const m = mirroredProps(s);
      const ats = m.map((p) => `${p.kind}:${p.at.toFixed(4)}`);
      for (const p of m) expect(ats).toContain(`${p.kind}:${(1 - p.at).toFixed(4)}`);
      expect(m.some((p) => p.kind === 'gust')).toBe(false);
    }
    expect(expeditionProps(3, 1).length).toBeGreaterThan(0);
    expect(swarmEventProps(3).filter((p) => p.kind === 'barrel').length).toBeGreaterThanOrEqual(4);
  });
});
