import { describe, expect, it } from 'vitest';
import { AIM_FINE, FineAimTracker, fineAngle } from '../src/ui/aimFine';
import { simulateShot, spawnShot } from '../src/combat/shot';
import { FIXED_DT, STRAIGHT_RANGE } from '../src/data/balance';
import { WEAPONS } from '../src/data/weapons';
import { isStraightShot, stepProjectile, straightRange } from '../src/physics/projectile';
import { Terrain } from '../src/terrain/terrain';

describe('狙いの微調整（DECISIONS 502）', () => {
  it('右向き・水平：指を上へ 10px で 1° 上がる', () => {
    expect(fineAngle(20, 1, 0, -10)).toBeCloseTo(21, 5);
    expect(fineAngle(20, 1, 0, 10)).toBeCloseTo(19, 5);
  });
  it('左向きでも、上へ動かすと角度が上がる', () => {
    expect(fineAngle(20, -1, 0, -10)).toBeCloseTo(21, 5);
  });
  it('真上近く：矢印が回る向き（後ろ側）へ動かすと上がる', () => {
    expect(fineAngle(80, 1, -10, 0)).toBeGreaterThan(80);
    expect(fineAngle(80, -1, 10, 0)).toBeGreaterThan(80);
  });
  it('0.5° 刻みで、角度の範囲を越えない', () => {
    expect(fineAngle(10, 1, 0, -13) % 0.5).toBe(0);
    expect(fineAngle(89, 1, -200, -200)).toBe(90);
    expect(fineAngle(-44, 1, 0, 300)).toBe(-45);
  });
  it('大まかの 10 倍以上細かい：ボタンの半径 60px の所で 6px 動かすと大まかなら約 5.7°、微調整なら 0.5°', () => {
    const coarse = (Math.atan2(6, 60) * 180) / Math.PI;
    const fine = Math.abs(fineAngle(30, 1, 0, -6) - 30);
    expect(coarse).toBeGreaterThan(5);
    expect(fine).toBeLessThanOrEqual(1);
  });

  it('なぞってから止めると微調整に入り、そこからの動きは細かい', () => {
    const tr = new FineAimTracker(0, 0, 0);
    expect(tr.move(30, -30, 50)).toBe('coarse');
    expect(tr.tick(100, 40, 1)).toBe(false);
    expect(tr.tick(50 + AIM_FINE.holdMs + 1, 40, 1)).toBe(true);
    expect(tr.fine).toBe(true);
    expect(tr.move(30, -40, 400)).toBe('fine');
    expect(tr.fineAngleAt(30, -40)).toBeCloseTo(40 + 10 * AIM_FINE.degPerPx * Math.cos((40 * Math.PI) / 180), 0);
    expect(tr.isTap).toBe(false);
  });
  it('押してすぐ離せばタップ（パワーを動かす）', () => {
    const tr = new FineAimTracker(0, 0, 0);
    expect(tr.move(3, 2, 60)).toBe('none');
    expect(tr.tick(100, 0, 1)).toBe(false);
    expect(tr.isTap).toBe(true);
  });
  it('押して動かさずに待つと微調整（離してもタップにならない）', () => {
    const tr = new FineAimTracker(0, 0, 0);
    expect(tr.tick(AIM_FINE.holdMs + 1, 12, 1)).toBe(true);
    expect(tr.isTap).toBe(false);
  });
  it('パワーが動いている間は、押しただけでは微調整に入らない（止めるタップを邪魔しない）', () => {
    const tr = new FineAimTracker(0, 0, 0, true);
    expect(tr.tick(1000, 12, 1)).toBe(false);
    expect(tr.isTap).toBe(true);
  });
  it('指のわずかな揺れ（4px 以内）は止まっているとみなす', () => {
    const tr = new FineAimTracker(0, 0, 0);
    tr.move(40, 0, 10);
    tr.move(42, 1, 120);
    tr.move(41, -2, 200);
    expect(tr.tick(10 + AIM_FINE.holdMs + 1, 0, 1)).toBe(true);
  });
});

describe('真っ直ぐな弾の届く距離（DECISIONS 503）', () => {
  const empty = () => new Terrain(4000, 400);
  const fly = (power: number, weapon = WEAPONS.bullet) => {
    let id = 1;
    const [p] = spawnShot(weapon, 200, 100, 0, power, 1, 99, 1, () => id++);
    const r = simulateShot({ terrain: empty(), tanks: [], wind: 0 }, p, true);
    const im = r.impacts[0];
    // 消えた理由（届く距離で消えたか）は 1 歩ずつ進めて見る
    const q = { ...p };
    let col = null as ReturnType<typeof stepProjectile>;
    for (let i = 0; i < 5000 && !col; i++) col = stepProjectile(q, weapon, { terrain: empty(), tanks: [], wind: 0 }, FIXED_DT);
    return { kind: im.kind, spent: !!col && col.kind === 'out' && !!col.spent, dist: im.x - 200 };
  };
  it('銃の弾は真っ直ぐな弾', () => {
    expect(isStraightShot(WEAPONS.bullet)).toBe(true);
    expect(isStraightShot(WEAPONS.bullet_pierce)).toBe(true);
    expect(isStraightShot(WEAPONS.normal)).toBe(false);
  });
  it('強さが上がるほど遠くまで届き、届いた所で消える', () => {
    const lo = fly(20);
    const mid = fly(60);
    expect(lo.kind).toBe('out');
    expect(lo.spent).toBe(true);
    expect(lo.dist).toBeGreaterThan(straightRange(20) - 5);
    expect(lo.dist).toBeLessThan(straightRange(20) + 15);
    expect(mid.dist).toBeGreaterThan(lo.dist + 300);
  });
  it('強さ 100 なら今まで通りどこまでも（届く距離では消えない）', () => {
    expect(straightRange(100)).toBe(Infinity);
    const full = fly(100);
    expect(full.spent).toBe(false);
    expect(full.dist).toBeGreaterThan(STRAIGHT_RANGE.MAX);
  });
  it('弾道（向き）は強さで変わらない', () => {
    let id = 1;
    const a = spawnShot(WEAPONS.bullet, 0, 0, 20, 30, 1, 1, 1, () => id++)[0];
    const b = spawnShot(WEAPONS.bullet, 0, 0, 20, 90, 1, 1, 1, () => id++)[0];
    expect(a.vx).toBe(b.vx);
    expect(a.vy).toBe(b.vy);
  });
  it('山なりの弾には届く距離が付かない', () => {
    let id = 1;
    const p = spawnShot(WEAPONS.normal, 0, 0, 45, 30, 1, 1, 1, () => id++)[0];
    expect(p.range).toBeUndefined();
  });
});
