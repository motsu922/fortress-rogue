import { describe, expect, it } from 'vitest';
import { evolveWeapon } from '../src/data/evolutions';
import { simulateShot, spawnShot } from '../src/combat/shot';
import { Battle } from '../src/core/battle';
import { WEAPONS } from '../src/data/weapons';
import type { WeaponId } from '../src/data/weapons';
import { TANKS, TANK_LIST } from '../src/data/tanks';
import { Material, Terrain } from '../src/terrain/terrain';

function flat(w = 2000, h = 400, top = 300): Terrain {
  const t = new Terrain(w, h);
  for (let y = top; y < h; y++) for (let x = 0; x < w; x++) t.set(x, y, Material.Dirt);
  return t;
}
const shot = (id: WeaponId, angle: number, power: number, x = 100, y = 299) => {
  let n = 1;
  return spawnShot(WEAPONS[id], x, y, angle, power, 1, 99, 1, () => n++);
};

describe('signature weapons', () => {
  it('夜空の千輪：投げた合図の上から7発、改で9発。飛ぶ向きが変わっても列の中心は着弾点', () => {
    expect(TANKS.firework_maker.weapons).toEqual(['firework', 'starmine', 'night_fireworks']);
    for (const w of [WEAPONS.night_fireworks, evolveWeapon(WEAPONS.night_fireworks, 'kai')]) {
      const count = w === WEAPONS.night_fireworks ? 7 : 9;
      for (const dir of [1, -1] as const) {
        let n = 1;
        const tr = simulateShot({ terrain: flat(), tanks: [], wind: 0 }, spawnShot(w, 1000, 299, 45, 55, dir, 0, 1, () => n++), true);
        expect(tr.impacts).toHaveLength(count);
        expect(tr.paths.filter(p => p[0].y < 0)).toHaveLength(count);
        expect(tr.impacts.every(i => i.warhead.damage > 0)).toBe(true);
        expect(tr.impacts.at(-1)!.x - tr.impacts[0].x).toBeCloseTo((count - 1) * w.airstrike!.spacing);
      }
    }
  });

  it('every tank has 3 weapons including a unique signature weapon (except Storm)', () => {
    // 騎士（剣士の性能）は盾・特攻の2つ（弾を撃たない）。カイエンは紅蓮の薙ぎ払いが増えて3つ（DECISIONS 134）。
    // からくり系は攻撃が使い魔だけなので、使い魔を置くわざと守り・強化の2つ（DECISIONS 286）
    // 盾を構えるわざは廃止（DECISIONS 378）：トトは特攻だけ
    // マリオネッタは操り糸が増えて3つ（DECISIONS 385）
    // アルト（騎士）は誓いの盾が増えて3つ（DECISIONS 438）
    // 組み合わせで活きる新しい4人は、攻撃と固有スキルの2つ（DECISIONS 480）。マグナ・レオナは3つ目を足した（DECISIONS 497）
    // ヒバナに夜空の千輪を追加。
    const two = ['anemone', 'clock_tinker'];
    const one = ['rookie_guard'];
    for (const t of TANK_LIST) expect(t.weapons, t.id).toHaveLength(one.includes(t.id) ? 1 : two.includes(t.id) ? 2 : 3);
    const sigs = TANK_LIST.filter((t) => t.id !== 'storm' && !t.limited).map((t) => t.weapons[1]);
    expect(new Set(sigs).size).toBeGreaterThanOrEqual(6); // 騎士と盗賊はどちらも跳躍
  });

  it('piercer passes through a thin wall that stops a normal shell', () => {
    const t = flat();
    for (let y = 0; y < 300; y++) for (let x = 400; x < 420; x++) t.set(x, y, Material.Rock);
    const normal = simulateShot({ terrain: t, tanks: [], wind: 0 }, shot('normal', 20, 70));
    const pierce = simulateShot({ terrain: t, tanks: [], wind: 0 }, shot('piercer', 20, 70));
    expect(normal.impacts[0].x).toBeLessThan(421);
    expect(pierce.impacts[0].x).toBeGreaterThan(420);
  });

  it('bouncer bounces off terrain once before exploding', () => {
    const t = flat();
    const r = simulateShot({ terrain: t, tanks: [], wind: 0 }, shot('bouncer', 40, 60));
    const n = simulateShot({ terrain: t, tanks: [], wind: 0 }, shot('normal', 40, 60));
    expect(r.impacts).toHaveLength(1);
    expect(r.impacts[0].x).toBeGreaterThan(n.impacts[0].x + 20);
  });

  it('meteor dives almost straight down from its apex', () => {
    const t = flat();
    const r = simulateShot({ terrain: t, tanks: [], wind: 0 }, shot('meteor', 60, 70), true);
    const v = (WEAPONS.meteor.muzzleSpeed * 0.7) ** 2;
    const normalRange = (v * Math.sin((2 * 60 * Math.PI) / 180)) / 300;
    expect(r.impacts[0].x - 100).toBeLessThan(normalRange * 0.65);
  });

  it('rail flies flat and ignores wind', () => {
    const t = flat();
    const a = simulateShot({ terrain: t, tanks: [], wind: 10 }, shot('rail', 10, 60, 100, 250));
    const b = simulateShot({ terrain: t, tanks: [], wind: -10 }, shot('rail', 10, 60, 100, 250));
    expect(a.impacts[0].x).toBe(b.impacts[0].x);
  });

  it('double shot fires two shells', () => {
    expect(shot('double', 45, 60)).toHaveLength(2);
    const r = simulateShot({ terrain: flat(), tanks: [], wind: 0 }, shot('double', 45, 60));
    expect(r.impacts).toHaveLength(2);
  });
});

describe('traits', () => {
  const duel = (a: 'storm' | 'vulcan' | 'phantom_nocturne' | 'storm_zenith' | 'vulcan_titan', b: typeof a) =>
    new Battle({
      seed: 4,
      stageId: 'highland',
      mode: 'vsAi',
      units: [
        { tankId: a, team: 0, controller: 'human', name: 'A' },
        { tankId: b, team: 1, controller: 'ai', name: 'B' },
      ],
    });

  it('magic barrier reduces blast damage but not direct hits', () => {
    const v = duel('storm', 'vulcan');
    const s = duel('storm', 'storm');
    const [ownV, tV] = v.tanks;
    const [ownS, tS] = s.tanks;
    const wh = WEAPONS.normal.warhead;
    const blastV = v.hitFor(ownV, tV, tV.x + v.defOf(tV).hitbox.w / 2 + 14, tV.y - 2, undefined, wh)!;
    const blastS = s.hitFor(ownS, tS, tS.x + s.defOf(tS).hitbox.w / 2 + 14, tS.y - 2, undefined, wh)!;
    // 防御力の差（DECISIONS 386）を除いて比べる
    expect(blastV.damage).toBeLessThanOrEqual(Math.round(blastS.damage * (TANKS.vulcan.blastTakenMult ?? 1) * (v.defOf(tV).armor / s.defOf(tS).armor)) + 1);
    const directV = v.hitFor(ownV, tV, tV.x + 2, tV.y - 3, tV.id, wh)!;
    expect(directV.damage).toBe(Math.round(wh.damage * v.firepowerOf(ownV) * v.defOf(tV).armor));
  });

  it('weapon delay trait and move delay trait change the delay', () => {
    const z = duel('storm_zenith', 'storm');
    expect(z.delayFor(z.tanks[0], true, WEAPONS.normal, 0)).toBeLessThan(z.delayFor(z.tanks[1], true, WEAPONS.normal, 0));
  });

  it('thunder chains to the nearest enemy in range', () => {
    const b = duel('storm_zenith', 'storm');
    const [me, en] = b.tanks;
    const wh = WEAPONS.thunder.warhead;
    expect(b.chainTarget(me, en.x + 60, en.y - 8, wh)?.id).toBe(en.id);
    expect(b.chainTarget(me, en.x + 200, en.y - 8, wh)).toBeNull();
  });
});

describe('sniping critical', () => {
  const duel2 = (a: 'storm' | 'phantom_mirage' | 'vulcan', b: 'guardian' | 'dragon') =>
    new Battle({ seed: 3, stageId: 'highland', mode: 'vsAi', units: [{ tankId: a, team: 0, controller: 'human', name: 'A' }, { tankId: b, team: 1, controller: 'ai', name: 'B' }] });
  it('a sniping shot to the head kills outright (not the boss); a body shot does normal damage', () => {
    const b = duel2('storm', 'guardian');
    const [me, en] = b.tanks;
    const head = b.defOf(en).weakPoints[0];
    const hx = en.x + (head.x + head.w / 2) * en.facing;
    const hy = en.y + head.y + head.h / 2;
    const r = b.hitFor(me, en, hx, hy, en.id, WEAPONS.rail.warhead)!;
    expect(r.hitType).toBe('weak');
    expect(r.damage).toBe(en.hp);
    const body = b.hitFor(me, en, en.x, en.y - 4, en.id, WEAPONS.rail.warhead)!;
    expect(body.damage).toBeLessThan(en.hp);
    const m = duel2('vulcan', 'guardian');
    const normal = m.hitFor(m.tanks[0], m.tanks[1], hx, hy, m.tanks[1].id, WEAPONS.normal.warhead)!;
    expect(normal.hitType).toBe('weak');
    expect(normal.damage).toBeLessThan(m.tanks[1].hp); // 弓使い以外の通常攻撃のクリティカルは即死しない
    const boss = duel2('phantom_mirage', 'dragon');
    const [me2, dr] = boss.tanks;
    const bh = boss.defOf(dr).weakPoints[0];
    const rb = boss.hitFor(me2, dr, dr.x + (bh.x + bh.w / 2) * dr.facing, dr.y + bh.y + bh.h / 2, dr.id, WEAPONS.rail.warhead)!;
    expect(rb.damage).toBeLessThan(dr.hp);
  });
});
