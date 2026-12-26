import { describe, expect, it } from 'vitest';
import { simulateShot, spawnShot } from '../src/combat/shot';
import { Battle } from '../src/core/battle';
import { BASIC_STYLE_OF, styleWeapon, styledWeapons, totalDamage } from '../src/data/basicStyles';
import { evolvedWeapons } from '../src/data/evolutions';
import { UNIT_LIST } from '../src/data/tanks';
import { WEAPONS } from '../src/data/weapons';
import { FIXED_DT } from '../src/data/balance';
import { stepProjectile } from '../src/physics/projectile';
import { Material, Terrain } from '../src/terrain/terrain';

// 通常攻撃の型（DECISIONS 238）
const flat = () => {
  const t = new Terrain(2400, 400);
  for (let y = 300; y < 400; y++) for (let x = 0; x < 2400; x++) t.set(x, y, Material.Dirt);
  return t;
};
let id = 1;
const alloc = () => id++;

describe('通常攻撃の型', () => {
  it('型を付けたキャラはすべて実在し、通常攻撃を持っている', () => {
    for (const k of Object.keys(BASIC_STYLE_OF)) {
      const d = UNIT_LIST.find((u) => u.id === k);
      expect(d, k).toBeTruthy();
      expect(d!.weapons.some((w) => w === 'normal' || w === 'bullet'), k).toBe(true);
    }
  });

  it('連射：3発を少しずつ遅らせて撃つ（1発は軽い）', () => {
    const w = styleWeapon(WEAPONS.normal, 'rapid');
    const shots = spawnShot(w, 100, 280, 45, 70, 1, 0, 1, alloc);
    expect(shots).toHaveLength(3);
    expect(shots.map((s) => s.hold ?? 0)).toEqual([0, expect.closeTo(0.12, 5), expect.closeTo(0.24, 5)]);
    expect(w.warhead.damage).toBeLessThan(WEAPONS.normal.warhead.damage / 2);
    expect(w.warhead.damage * 3).toBeGreaterThan(WEAPONS.normal.warhead.damage);
    // 待っている弾はその場から動かない
    const env = { terrain: flat(), tanks: [], wind: 0 };
    for (let i = 0; i < 12; i++) for (const s of shots) stepProjectile(s, w, env, FIXED_DT);
    expect(shots[0].x).toBeGreaterThan(115);
    expect(shots[2].x).toBe(100);
    const r = simulateShot(env, spawnShot(w, 100, 280, 45, 70, 1, 0, 1, alloc), true);
    expect(r.impacts).toHaveLength(3);
  });

  it('散弾：5粒が扇に広がって落ちる', () => {
    const w = styleWeapon(WEAPONS.normal, 'scatter');
    const shots = spawnShot(w, 100, 280, 45, 70, 1, 0, 1, alloc);
    expect(shots).toHaveLength(5);
    const r = simulateShot({ terrain: flat(), tanks: [], wind: 0 }, shots, true);
    const xs = r.impacts.map((i) => i.x);
    expect(Math.max(...xs) - Math.min(...xs)).toBeGreaterThan(60);
  });

  it('重弾は広い爆発が2回（同じ所に2発）、投げ槍は敵を貫き、跳弾は跳ねる', () => {
    const h = styleWeapon(WEAPONS.normal, 'heavy');
    expect(h.warhead.blastRadius).toBeGreaterThan(WEAPONS.normal.warhead.blastRadius * 1.5);
    expect(h.volley?.count).toBe(2);
    const r = simulateShot({ terrain: flat(), tanks: [], wind: 0 }, spawnShot(h, 100, 280, 45, 70, 1, 0, 1, alloc), true);
    expect(r.impacts).toHaveLength(2);
    expect(Math.abs(r.impacts[0].x - r.impacts[1].x)).toBeLessThan(30);
    expect(styleWeapon(WEAPONS.normal, 'spear').pierceUnits?.max).toBe(1);
    expect(styleWeapon(WEAPONS.normal, 'bounce').bounce?.count).toBe(1);
  });

  it('戦闘ではキャラの型が通常攻撃に付く（型の無いわざ・キャラはそのまま）', () => {
    const b = new Battle({ seed: 1, stageId: 'meadow', mode: 'vsAi', units: [
      { tankId: 'storm', team: 0, controller: 'ai', name: 'A' },
      { tankId: 'cannon_princess', team: 0, controller: 'ai', name: 'B' },
      { tankId: 'shadow_hunter', team: 1, controller: 'ai', name: 'C' },
      { tankId: 'guardian', team: 1, controller: 'ai', name: 'D' },
    ] });
    expect(b.weaponFor(b.tanks[0], 'normal').volley?.count).toBe(3);
    expect(b.weaponFor(b.tanks[0], 'split')).toBe(WEAPONS.split);
    expect(b.weaponFor(b.tanks[1], 'bullet').volley?.count).toBe(5);
    expect(b.weaponFor(b.tanks[2], 'normal').muzzleSpeed).toBeGreaterThan(WEAPONS.normal.muzzleSpeed);
    // 型は進化の段階とは別（進化していないわざは「改」と出さない）
    expect(b.evoTier(b.tanks[0], 'normal')).toBe(null);
  });

  it('通常弾の進化で技の威力は増えず、射撃は総威力を伸ばす', () => {
    const archer = UNIT_LIST.find(d => d.id === 'elf_archer')!;
    const base = styledWeapons(archer, {}, WEAPONS);
    const evo = styledWeapons(archer, evolvedWeapons(archer, 8), WEAPONS);
    expect(evo.vine_bind!.warhead.damage).toBe(base.vine_bind!.warhead.damage);
    expect(totalDamage(evo.normal!)).toBeGreaterThan(totalDamage(base.normal!));
    expect(totalDamage(evo.normal!)).toBeLessThan(totalDamage(base.normal!) * 1.3);
  });
});
