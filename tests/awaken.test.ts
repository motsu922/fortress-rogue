import { describe, expect, it } from 'vitest';
import { Battle } from '../src/core/battle';
import type { TankId } from '../src/data/tanks';
import { TANKS } from '../src/data/tanks';
import { AWAKEN_ICON, AWAKEN_KINDS, awakenTag, awakenText, linkFor, linkNoteText, linkText } from '../src/data/links';
import { ICON_IDS } from '../src/data/icons';
import { dropToGround } from '../src/physics/tankBody';

/** 銃士（左）→ SSR の味方 → 敵2体（右）に並べて、真横に撃つ */
function shootThrough(ally: TankId) {
  const units = [
    { tankId: 'phantom_mirage' as TankId, team: 0, controller: 'human' as const, name: 'G' },
    { tankId: ally, team: 0, controller: 'human' as const, name: 'A' },
    { tankId: 'orc_warrior' as TankId, team: 1, controller: 'dummy' as const, name: 'E1' },
    { tankId: 'goblin_archer' as TankId, team: 1, controller: 'dummy' as const, name: 'E2' },
  ];
  const b = new Battle({ seed: 3, stageId: 'meadow', mode: 'vsAi', units });
  const place = (t: (typeof b.tanks)[number], x: number) => {
    t.x = x;
    t.y = 0;
    dropToGround(t, b.terrain);
  };
  place(b.tanks[0], 70);
  place(b.tanks[1], 150);
  place(b.tanks[2], 330);
  place(b.tanks[3], 380);
  b.tanks[0].facing = 1;
  b.activeId = 0;
  b.phase = 'aiming';
  b.apply({ type: 'weapon', weaponId: 'bullet' });
  b.apply({ type: 'face', facing: 1 });
  b.apply({ type: 'aim', angle: 1 });
  b.apply({ type: 'power', power: 100 });
  b.apply({ type: 'fire' });
  const busy = () => (b.phase as string) === 'flight' || (b.phase as string) === 'settling';
  for (let i = 0; i < 6000 && busy(); i++) b.step();
  return b;
}

describe('覚醒（SSR の連鎖：着弾の瞬間に戦場が変わる。DECISIONS 160）', () => {
  it('SSR は全員、着弾の大技（もとの覚醒）を持ち、説明に出る。「覚醒」の言葉や別の名前は出さない。SR・R は持たない（DECISIONS 390）', () => {
    for (const t of Object.values(TANKS).filter((t) => !t.monster && !t.retired)) {
      const l = linkFor(t.id, t.base)!;
      if (t.rarity === 'SSR') {
        expect(l.awaken, t.id).toBeTruthy();
        expect(linkText(l)).toContain(awakenText(l.awaken!));
        expect(linkText(l)).not.toContain('覚醒');
        expect(linkNoteText(l)).not.toContain('覚醒');
        expect(awakenTag(l.awaken!.kind)).toBeTruthy();
      } else expect(l.awaken, t.id).toBeFalsy();
    }
  });

  it('着弾の大技はすべて、ある絵のアイコンを借りる', () => {
    for (const k of AWAKEN_KINDS) expect((ICON_IDS as readonly string[]).includes(AWAKEN_ICON[k]), k).toBe(true);
  });

  it('星詠みの皇女を通った弾が着弾すると、星が降って両方の敵に当たる', () => {
    const b = shootThrough('star_princess');
    const aw = b.eventLog.filter((e) => e.type === 'awaken');
    expect(aw.length).toBe(1);
    expect(aw[0]).toMatchObject({ kind: 'starfall', unitId: 1, sourceId: 0 });
    for (const id of [2, 3]) expect(b.tanks[id].hp, `enemy ${id}`).toBeLessThan(b.tanks[id].maxHp);
  });

  it('魔弾の射手を通った弾が着弾すると、敵全員に呪いの刻印', () => {
    const b = shootThrough('magic_marksman');
    expect(b.eventLog.some((e) => e.type === 'awaken' && e.kind === 'curseAll')).toBe(true);
    for (const id of [2, 3]) if (b.tanks[id].alive) expect(b.tanks[id].vuln ?? 0).toBeGreaterThanOrEqual(0.4);
  });

  it('同じ戦闘を同じシード・同じ入力でやり直すと、覚醒の結果も同じ（決定論）', () => {
    const a = shootThrough('cannon_princess');
    const c = shootThrough('cannon_princess');
    expect(a.tanks.map((t) => t.hp)).toEqual(c.tanks.map((t) => t.hp));
  });
});
