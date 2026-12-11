import { describe, expect, it } from 'vitest';
import { Battle } from '../src/core/battle';
import type { TankId } from '../src/data/tanks';
import { LINK_BY_BASE, LINK_STACK_POWER, LINK_TIER_NAME, applyLink } from '../src/data/links';
import { WEAPONS } from '../src/data/weapons';
import { dropToGround } from '../src/physics/tankBody';

/** 銃士（左）→ 味方2人 → 敵（右）に並べる */
function lineUp(allies: TankId[]) {
  const units = [
    { tankId: 'phantom_mirage' as TankId, team: 0, controller: 'human' as const, name: 'G' },
    ...allies.map((a, i) => ({ tankId: a, team: 0, controller: 'human' as const, name: `A${i}` })),
    { tankId: 'orc_warrior' as TankId, team: 1, controller: 'dummy' as const, name: 'E' },
  ];
  const b = new Battle({ seed: 3, stageId: 'meadow', mode: 'vsAi', units });
  const place = (t: (typeof b.tanks)[number], x: number) => {
    t.x = x;
    t.y = 0;
    dropToGround(t, b.terrain);
  };
  place(b.tanks[0], 70);
  allies.forEach((_, i) => place(b.tanks[1 + i], 150 + i * 60));
  place(b.tanks[b.tanks.length - 1], 330);
  b.tanks[0].facing = 1;
  b.activeId = 0;
  b.phase = 'aiming';
  return b;
}

describe('連鎖の段階と重ねがけ（DECISIONS 157）', () => {
  it('段階の名前は R＝付与・SR＝変化・SSR＝極（星の覚醒と紛れないよう改名。DECISIONS 390）', () => {
    expect(LINK_TIER_NAME).toEqual({ R: '付与', SR: '変化', SSR: '極' });
  });

  it('1発で2人の連鎖が乗ると、さらに威力 +25%（重ねがけ）', async () => {
    const { simulateShot, spawnShot } = await import('../src/combat/shot');
    const { barrelGeometry } = await import('../src/core/battle');
    const b = lineUp(['guardian', 'guardian']);
    const g = b.tanks[0];
    const geo = barrelGeometry({ ...g, angle: 1, facing: 1 });
    let id = 1;
    const tr = simulateShot(b.env(), spawnShot(WEAPONS.bullet, geo.muzzleX, geo.muzzleY, 1, 100, 1, g.id, 1, () => id++));
    expect(new Set(tr.links.map((l) => l.tankId)).size).toBe(2);
    const hit = tr.impacts.find((im) => im.kind === 'tank');
    const one = Math.round(WEAPONS.bullet.warhead.damage * (1 + LINK_BY_BASE.guardian.value));
    const two = Math.round(Math.round(one * (1 + LINK_BY_BASE.guardian.value)) * (1 + LINK_STACK_POWER));
    expect(hit?.warhead.damage).toBe(two);
  });

  it('連鎖の火の海・吹雪は1ターンだけ（2ターン以上続く効果は連鎖にしない）', () => {
    expect(applyLink(WEAPONS.bullet.warhead, { kind: 'fire', value: 60 }).zone?.turns).toBe(1);
    expect(applyLink(WEAPONS.bullet.warhead, { kind: 'frost', value: 50 }).zone?.turns).toBe(1);
  });

  it('AI は敵に当たる弾が味方を通り抜けると点を上乗せする（当たらない弾には上乗せしない）', async () => {
    const { linkBonus, AI_TUNING } = await import('../src/ai/ai');
    expect(linkBonus(2, { expectedDamage: 100 })).toBe(2 * AI_TUNING.linkBonus);
    expect(linkBonus(1, { expectedDamage: 0 })).toBe(0);
    expect(linkBonus(0, { expectedDamage: 100 })).toBe(0);
  });
});
