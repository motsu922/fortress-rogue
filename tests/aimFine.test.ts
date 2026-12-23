import { describe, expect, it } from 'vitest';
import { AIM_FINE, AIM_FULL_PX, DRAW_CANCEL_PX, FineAimTracker, aimGuidePath, drawPower, aimTick, crossedPower, fineAngle, fireHoldProgress, FIRE_RELEASE_GRACE_MS, fireReleaseExpired, fireReleaseVerdict, steadyReleaseAim, tickEnabled } from '../src/ui/aimFine';
import { simulateShot, spawnShot } from '../src/combat/shot';
import { FIXED_DT, STRAIGHT_RANGE } from '../src/data/balance';
import { WEAPONS } from '../src/data/weapons';
import { isStraightShot, stepProjectile, straightRange } from '../src/physics/projectile';
import { Terrain } from '../src/terrain/terrain';

describe('弓を引く距離と発射の強さ（DECISIONS 601）', () => {
  it('中心の内側は発射不可。境界からは距離に比例し、引き過ぎても100まで', () => {
    expect(drawPower(0)).toBe(0);
    expect(drawPower(DRAW_CANCEL_PX - 0.01)).toBe(0);
    expect(drawPower(DRAW_CANCEL_PX)).toBeGreaterThan(0);
    expect([0.25, 0.5, 0.75, 1, 1.5, 0.5].map(k => drawPower(AIM_FULL_PX * k))).toEqual([25, 50, 75, 100, 100, 50]);
  });
});

describe('精密狙いの予測線', () => {
  const path = Array.from({ length: 50 }, (_, x) => ({ x, y: x * x / 20 }));
  const length = (points: readonly { x: number; y: number }[]) => points.reduce((d, p, i) =>
    i === 0 ? d : d + Math.hypot(p.x - points[i - 1].x, p.y - points[i - 1].y), 0);
  it.each([1, 1.8, 2])('装備の倍率 %s を反映した通常の曲線に沿って1.5倍に延ばす', mult => {
    const normal = aimGuidePath(path, mult, false);
    const fine = aimGuidePath(path, mult, true);
    expect(normal).toEqual(path.slice(0, Math.floor(path.length * (0.3 * mult))));
    expect(length(fine)).toBeCloseTo(length(normal) * 1.5, 8);
    expect(fine.slice(0, normal.length)).toEqual(normal);
  });
  it('近距離でも着弾点を超えず、通常の最小8点と重なる点を扱える', () => {
    const near = path.slice(0, 9);
    expect(aimGuidePath(near, 1, false)).toHaveLength(8);
    expect(aimGuidePath(near, 1, true)).toEqual(near);
    expect(aimGuidePath([], 1, true)).toEqual([]);
    const flat = Array.from({ length: 14 }, (_, i) => ({ x: i < 8 ? i : i - 1, y: 0 }));
    expect(aimGuidePath(flat, 1, true).at(-1)).toEqual({ x: 10.5, y: 0 });
  });
});

describe('指を止めて精密狙い（DECISIONS 572）', () => {
  function start() {
    const t = new FineAimTracker(0, 0);
    t.move(50, -50);
    t.coarseAt(50, -50, 0, 1);
    return t;
  }

  it('押しただけ・中心付近・精密中は時間を数えない', () => {
    const t = new FineAimTracker(0, 0);
    expect(t.holdProgress(40, 0, 0)).toBe(0);
    expect(t.holdProgress(40, 0, 900)).toBe(0);
    t.move(15, 0);
    expect(t.holdProgress(15, 0, 1600)).toBe(0);
    const fine = new FineAimTracker(0, 0, { angle: 45, facing: 1 });
    fine.move(50, 0);
    expect(fine.holdProgress(50, 0, 0)).toBe(0);
    expect(fine.holdProgress(50, 0, 900)).toBe(0);
  });

  it('手ぶれは許し、少しずつ動かすと最初の位置からの距離で計り直す', () => {
    const t = start();
    expect(t.holdProgress(50, -50, 0)).toBe(0);
    expect(t.holdProgress(53, -49, 200)).toBe(0.5);
    expect(t.holdProgress(57, -49, 390)).toBe(0);
    expect(t.holdProgress(58, -49, 789)).toBeLessThan(1);
    expect(t.holdProgress(58, -49, 790)).toBe(1);
    t.resetHold();
    expect(t.holdProgress(58, -49, 1000)).toBe(0);
  });

  it('中心へ戻すとリセットし、待ち時間と手動のみの設定を守る', () => {
    const t = start();
    t.holdProgress(50, -50, 0);
    expect(t.holdProgress(2, -4, 390)).toBe(0);
    expect(t.holdProgress(50, -50, 400, 'slow')).toBe(0);
    expect(t.holdProgress(50, -50, 800, 'slow')).toBeLessThan(1);
    expect(t.holdProgress(50, -50, 1100, 'slow')).toBe(1);
    expect(t.holdProgress(50, -50, 2500, 'off')).toBe(0);
  });

  it('引く向きの反対へ微調整し、半径方向や上限では角度を保つ', () => {
    const t = new FineAimTracker(40, 30, { angle: 45, facing: -1 });
    expect(t.pullAngleAt(40, 30)).toBe(45);
    expect(t.pullAngleAt(60, 50)).toBe(45);
    expect(t.pullAngleAt(60, 10)).toBe(42.2);
    const limit = new FineAimTracker(0, 0, { angle: 90, facing: 1 });
    expect(limit.pullAngleAt(40, 0)).toBe(90);
    expect(limit.pullAngleAt(-40, 0)).toBe(86);
  });
});

describe('狙いの微調整（DECISIONS 502）', () => {
  it('右向き・水平：指を上へ 10px で 1° 上がる', () => {
    expect(fineAngle(20, 1, 0, -10)).toBeCloseTo(21, 5);
    expect(fineAngle(20, 1, 0, 10)).toBeCloseTo(19, 5);
  });
  it('左向きでも、上へ動かすと角度が上がる', () => {
    expect(fineAngle(20, -1, 0, -10)).toBeCloseTo(21, 5);
  });
  it('真上近く：照準が回る向き（後ろ側）へ動かすと上がる', () => {
    expect(fineAngle(80, 1, -10, 0)).toBeGreaterThan(80);
    expect(fineAngle(80, -1, 10, 0)).toBeGreaterThan(80);
  });
  it('0.2° 刻みで、開始時にずれず角度の範囲を越えない', () => {
    expect(fineAngle(10, 1, 0, -13)).toBe(11.2);
    expect(fineAngle(21.5, 1, 0, 0)).toBe(21.5);
    expect(fineAngle(0, 1, 0, -2)).toBe(0.2);
    expect(fineAngle(0, -1, 0, 2)).toBe(-0.2);
    expect(fineAngle(89, 1, -200, -200)).toBe(90);
    expect(fineAngle(-44, 1, 0, 300)).toBe(-45);
  });
  it('大まかの 10 倍以上細かい：ボタンの半径 60px の所で 6px 動かすと大まかなら約 5.7°、微調整なら 0.6°', () => {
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

describe('狙いの感度・目盛り（DECISIONS 518）', () => {
  it('同じ幅でも速く動かせば直接合わせ、ゆっくりなら小さく動く', () => {
    const swipe = (dt: number) => {
      const t = new FineAimTracker(0, 0);
      t.coarseAt(80, 0, 0, 1);
      return t.coarseAt(80, -8, dt, 1)!.angle;
    };
    expect(swipe(8)).toBe(5.5);
    expect(swipe(100)).toBe(2);
  });
  it('小さな揺れ、停止中、中心付近では変えず、反転したら左に合わせる', () => {
    const t = new FineAimTracker(0, 0);
    expect(t.coarseAt(60, -60, 0, 1)).toEqual({ angle: 45, facing: 1 });
    expect(t.coarseAt(60, -61, 20, 1)).toBeNull();
    expect(t.coarseAt(60, -60, 500, 1)).toBeNull();
    expect(t.coarseAt(2, -1, 510, 1)).toBeNull();
    expect(t.coarseAt(-50, -50, 530, 1)).toEqual({ angle: 45, facing: -1 });
    expect(t.coarseAt(1, -60, 560, -1)?.facing).toBe(-1);
  });
  it('5°を通ると強い振動、1°で弱い振動、同じ目盛りなら鳴らない', () => {
    expect(aimTick(4.8, 5)).toBe('light');
    expect(aimTick(6, 4)).toBe('light');
    expect(aimTick(-1.2, -1)).toBe('tap');
    expect(aimTick(8.1, 8.9)).toBeNull();
  });
  it('前回の力に到達したときだけ反応し、戻りや飛び越しにも対応する', () => {
    expect(crossedPower(59, 60, 60)).toBe(true);
    expect(crossedPower(60, 61, 60)).toBe(false);
    expect(crossedPower(62, 59, 60)).toBe(true);
    expect(crossedPower(55, 61, undefined)).toBe(false);
  });
});

describe('狙いの調整（DECISIONS 522）', () => {
  it('精密はゆっくり・標準・速いの順に増え、左右どちらを向いても上に動かせる', () => {
    for (const facing of [1, -1] as const) {
      const moves = (['slow', 'normal', 'fast'] as const).map((speed) =>
        new FineAimTracker(25, 20, { angle: 0, facing }, 14, speed).fineAngleAt(25, 0));
      expect(moves).toEqual([1.2, 2, 3.2]);
    }
  });

  it('通常の感度は小さな動きにだけ効き、素早く振ったときは同じ角度になる', () => {
    const moves = (ms: number) => (['slow', 'normal', 'fast'] as const).map((speed) => {
      const t = new FineAimTracker(0, 0, null, 14, speed);
      t.coarseAt(80, 0, 0, 1);
      return t.coarseAt(80, -6, ms, 1)?.angle;
    });
    expect(moves(90)).toEqual([1, 1.5, 3]);
    expect(moves(6)).toEqual([4.5, 4.5, 4.5]);
  });

  it('音・振動の目盛りは旧設定なら全て、5°のみや無効にもできる', () => {
    for (const tick of ['tap', 'light'] as const) {
      expect(tickEnabled(undefined, tick)).toBe(true);
      expect(tickEnabled('all', tick)).toBe(true);
      expect(tickEnabled('major', tick)).toBe(tick === 'light');
      expect(tickEnabled('off', tick)).toBe(false);
    }
  });
});

describe('発射ボタンは押した瞬間に狙いモード（DECISIONS 671。以前は 500ms の長押し：596）', () => {
  it.each([[0, 1], [1, 1], [250, 1], [1300, 1]])(
    '%d ms での進み具合は %d', (ms, fraction) => expect(fireHoldProgress(ms)).toBe(fraction));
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

// DECISIONS 648：引いた指を持ち上げる瞬間のぶれを戻す
describe('steadyReleaseAim', () => {
  const trail = [
    { t: 0, angle: 30, power: 60, facing: 1 as const },
    { t: 500, angle: 40, power: 70, facing: 1 as const },
    { t: 960, angle: 41.5, power: 72, facing: 1 as const },
  ];
  it('離す直前（90ms以内）の小さな変化は、その前の狙いに戻す', () => {
    expect(steadyReleaseAim(trail, 1000, { angle: 41.5, power: 72, facing: 1 })).toEqual({ angle: 40, power: 70 });
  });
  it('止まっていた・大きく動かした・向きが変わったときは戻さない', () => {
    expect(steadyReleaseAim(trail, 1100, { angle: 41.5, power: 72, facing: 1 })).toBeNull();
    expect(steadyReleaseAim(trail, 1000, { angle: 48, power: 72, facing: 1 })).toBeNull();
    expect(steadyReleaseAim(trail, 1000, { angle: 41.5, power: 80, facing: 1 })).toBeNull();
    expect(steadyReleaseAim(trail, 1000, { angle: 41.5, power: 72, facing: -1 })).toBeNull();
    expect(steadyReleaseAim([], 1000, { angle: 41.5, power: 72, facing: 1 })).toBeNull();
  });
});

describe('2本指の発射：発射側を先に離した時の猶予', () => {
  it('猶予の間に引く指を離せば撃ち、過ぎてからなら取り消す', () => {
    expect(FIRE_RELEASE_GRACE_MS).toBeGreaterThan(0);
    expect(fireReleaseVerdict(undefined, 5000)).toBe('fire');
    expect(fireReleaseVerdict(1000, 1000)).toBe('fire');
    expect(fireReleaseVerdict(1000, 1000 + FIRE_RELEASE_GRACE_MS)).toBe('fire');
    expect(fireReleaseVerdict(1000, 1000 + FIRE_RELEASE_GRACE_MS + 1)).toBe('cancel');
  });
  it('引いたままなら猶予が過ぎた時に取り消す（発射側を離していなければ何もしない）', () => {
    expect(fireReleaseExpired(undefined, 99999)).toBe(false);
    expect(fireReleaseExpired(1000, 1000 + FIRE_RELEASE_GRACE_MS)).toBe(false);
    expect(fireReleaseExpired(1000, 1000 + FIRE_RELEASE_GRACE_MS + 1)).toBe(true);
  });
});
