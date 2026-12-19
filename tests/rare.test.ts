/** レア敵（DECISIONS 478） */
import { describe, expect, it } from 'vitest';
import { Battle } from '../src/core/battle';
import type { TankId } from '../src/data/tanks';
import { TANKS } from '../src/data/tanks';
import { MOBS } from '../src/data/swarm';
import { RARE, rareLoot, rollRare } from '../src/data/rare';
import { WEAPONS } from '../src/data/weapons';
import { dailyEventEnemies } from '../src/meta/dailyEvents';
import { dropToGround } from '../src/physics/tankBody';

function battle() {
  const units = [
    { tankId: 'storm' as TankId, team: 0, controller: 'human' as const, name: 'P' },
    { tankId: 'orc_warrior' as TankId, team: 1, controller: 'dummy' as const, name: 'E' },
    { tankId: 'gem_lizard' as TankId, team: 1, controller: 'ai' as const, name: 'R', mob: 'gem_lizard' as const },
  ];
  const b = new Battle({ seed: 11, stageId: 'meadow', mode: 'vsAi', units });
  return b;
}

describe('レア敵', () => {
  it('3段とも絵（紫晶竜の色違い）と当たりの大きさがあり、殴らない・数に入らない宝の扱い', () => {
    for (const k of ['gem_lizard', 'azure_lizard', 'crystal_king'] as const) {
      const md = MOBS[k];
      expect(md.rare?.tier).toBeGreaterThan(0);
      expect(md.treasure).toBe(true);
      expect(md.attack).toBe(0);
      expect(TANKS[md.look].hitbox.w).toBeLessThan(TANKS.dragon.hitbox.w);
    }
    expect(battle().swarm).toBe(false);
  });

  it('殻：頭以外はほとんど効かない。頭に当てると殻が無い分のダメージ', () => {
    const b = battle();
    const p = b.tanks[0];
    const r = b.tanks[2];
    const body = b.hitFor(p, r, r.x, r.y - 4, r.id, WEAPONS.normal.warhead, 'normal');
    const wp = b.defOf(r).weakPoints[0];
    const hx = r.x + (r.facing >= 0 ? wp.x + wp.w / 2 : -(wp.x + wp.w / 2));
    const head = b.hitFor(p, r, hx, r.y + wp.y + wp.h / 2, r.id, WEAPONS.normal.warhead, 'normal');
    const normal = b.hitFor(p, b.tanks[1], b.tanks[1].x, b.tanks[1].y - 4, b.tanks[1].id, WEAPONS.normal.warhead, 'normal');
    expect(body?.damage ?? 0).toBeLessThan((normal?.damage ?? 0) * 0.3);
    if (head?.hitType === 'weak') expect(head.damage).toBeGreaterThanOrEqual(Math.min(r.hp, (body?.damage ?? 0) * 5));
  });

  it('味方の手番が flee 回たつと逃げる（倒したことにはならない）', () => {
    const b = battle();
    const r = b.tanks[2];
    expect(r.rareLeft).toBe(MOBS.gem_lizard.rare!.flee);
    const tick = (b as unknown as { rareTick(): void }).rareTick.bind(b);
    for (let i = 0; i < MOBS.gem_lizard.rare!.flee; i++) tick();
    expect(r.alive).toBe(false);
    expect(r.fled).toBe(true);
    expect(rareLoot([])).toEqual({});
  });

  it('出る確率はおよそ設定どおり（上ほどまれ）で、ごほうびは段が上ほど多い', () => {
    const n = 20000;
    const count: Record<string, number> = {};
    for (let s = 0; s < n; s++) {
      const k = rollRare(s * 7919 + 13);
      if (k) count[k] = (count[k] ?? 0) + 1;
    }
    expect((count.gem_lizard ?? 0) / n).toBeGreaterThan(RARE.chance.gem_lizard! * 0.6);
    expect((count.gem_lizard ?? 0) / n).toBeLessThan(RARE.chance.gem_lizard! * 1.4);
    expect(count.azure_lizard ?? 0).toBeLessThan(count.gem_lizard ?? 0);
    expect(count.crystal_king ?? 0).toBeLessThan(count.azure_lizard ?? 0);
    const xp = (k: 'gem_lizard' | 'azure_lizard' | 'crystal_king') => {
      const l = rareLoot([k]);
      return (l.book_s ?? 0) * 80 + (l.book_m ?? 0) * 300 + (l.book_l ?? 0) * 1200;
    };
    expect(xp('azure_lizard')).toBeGreaterThan(xp('gem_lizard'));
    expect(xp('crystal_king')).toBeGreaterThan(xp('azure_lizard'));
  });

  it('宝晶の大発生：トカゲが混ざり、上級の最後の波に晶王竜（子分つき）', () => {
    const low = dailyEventEnemies('rare', 0);
    const high = dailyEventEnemies('rare', 2);
    expect(low.some((e) => e.mob === 'gem_lizard')).toBe(true);
    expect(low.some((e) => e.mob === 'crystal_king')).toBe(false);
    const king = high.filter((e) => e.mob === 'crystal_king');
    expect(king.length).toBe(1);
    expect(king[0].wave).toBe(2);
  });

  it('戦場でレア敵は味方から離れる方へ逃げる', () => {
    const b = battle();
    const p = b.tanks[0];
    const r = b.tanks[2];
    r.x = 600;
    dropToGround(r, b.terrain);
    p.x = 560;
    dropToGround(p, b.terrain);
    const x0 = r.x;
    const step = (b as unknown as { stepMobs(dt: number): void }).stepMobs.bind(b);
    for (let i = 0; i < 60; i++) step(1 / 60);
    expect(r.x).toBeGreaterThan(x0);
  });
});
