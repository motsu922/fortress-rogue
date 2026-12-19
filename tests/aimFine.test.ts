import { describe, expect, it } from 'vitest';
import { AIM_FINE, FineAimTracker, fineAngle, fireReleaseAction } from '../src/ui/aimFine';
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

  it('精密狙い（エイムボタンの後）で押した指は、押した所からの動きが細かく効く（DECISIONS 511）', () => {
    const tr = new FineAimTracker(0, 0, { angle: 40, facing: 1 });
    expect(tr.fine).toBe(true);
    expect(tr.move(0, -2)).toBe('fine');
    expect(tr.isTap).toBe(true);
    expect(tr.move(0, -10)).toBe('fine');
    expect(tr.isTap).toBe(false);
    expect(tr.fineAngleAt(0, -10)).toBeCloseTo(40 + 10 * AIM_FINE.degPerPx * Math.cos((40 * Math.PI) / 180), 0);
  });
  it('精密狙いでも、ほとんど動かさずに離せばタップ（パワーを動かす・止めて放つ）', () => {
    const tr = new FineAimTracker(0, 0, { angle: 10, facing: -1 });
    tr.move(3, 2);
    expect(tr.isTap).toBe(true);
  });
  it('ふつうの押し方はボタンの中心からの向き（大まか）。少しの動きはタップのまま', () => {
    const tr = new FineAimTracker(0, 0);
    expect(tr.fine).toBe(false);
    expect(tr.move(3, 2)).toBe('none');
    expect(tr.isTap).toBe(true);
    expect(tr.move(30, -30)).toBe('coarse');
    expect(tr.isTap).toBe(false);
    expect(tr.fineAngleAt(30, -30)).toBeNull();
  });
});

describe('「離したら発射」と出ている間は、離すと必ず撃つ（DECISIONS 516）', () => {
  const base = { releaseFires: true, overCancel: false, dragged: true, fineOn: true };
  it('なぞって離すと撃つ', () => expect(fireReleaseAction(base)).toBe('fire'));
  it('ほとんど動かさずに離しても撃つ（前はパワーが動き出すだけだった）', () => expect(fireReleaseAction({ ...base, dragged: false })).toBe('fire'));
  it('取り消しボタンの上でなぞって離したら取り消し', () => expect(fireReleaseAction({ ...base, overCancel: true })).toBe('cancel'));
  it('「離したら発射」が出ていない（設定が「発射しない」など）ときは今まで通り：タップはパワー、なぞりは何もしない', () => {
    expect(fireReleaseAction({ ...base, releaseFires: false, dragged: false })).toBe('tap');
    expect(fireReleaseAction({ ...base, releaseFires: false })).toBe('none');
    expect(fireReleaseAction({ releaseFires: false, overCancel: false, dragged: true, fineOn: false })).toBe('none');
  });
  it('押していた指を精密に切り替えても、なぞっていたなら「なぞった」のまま', () => {
    const t = new FineAimTracker(100, 100, { angle: 30, facing: 1 });
    t.dragged = true;
    expect(t.isTap).toBe(false);
    expect(t.move(100, 98)).toBe('fine');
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
