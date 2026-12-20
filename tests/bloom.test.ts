import { describe, expect, it } from 'vitest';
import { Battle } from '../src/core/battle';
import type { BattleSetup, TankState } from '../src/core/types';
import type { TankId } from '../src/data/tanks';
import { WEAPONS } from '../src/data/weapons';
import type { WeaponId } from '../src/data/weapons';

/** キャラ固有スキル（docs/CHARACTER_PLAN.md・DECISIONS 122） */
function setup(mine: TankId[], theirs: TankId[], seed = 3): BattleSetup {
  return {
    seed, stageId: 'highland', mode: 'vsAi',
    units: [
      ...mine.map((tankId, i) => ({ tankId, team: 0, controller: 'human' as const, name: `P${i}` })),
      ...theirs.map((tankId, i) => ({ tankId, team: 1, controller: 'ai' as const, difficulty: 'normal' as const, name: `E${i}` })),
    ],
  };
}
type Internal = {
  resolveImpact: (p: object, c: object) => void;
  chargeContact: (t: TankState) => void;
  startTurn: (f: boolean) => void;
  activeId: number;
  phase: string;
};
const I = (b: Battle) => b as unknown as Internal;
function detonate(b: Battle, ownerId: number, weapon: WeaponId, x: number, y: number, tankId?: number) {
  I(b).resolveImpact({ id: 999, ownerId, weaponId: weapon, generation: 0, x, y, vx: 0, vy: 0, t: 1, prevVy: 0, warhead: WEAPONS[weapon].warhead, alive: true },
    tankId !== undefined ? { kind: 'tank', x, y, tankId } : { kind: 'terrain', x, y, prevX: x, prevY: y - 1 });
}
/** 指定のユニットの手番にする（ターン制） */
function turnOf(b: Battle, t: TankState) {
  for (const o of b.tanks) o.nextTime = o.id === t.id ? -1000 : 10_000;
  I(b).activeId = -1;
  I(b).startTurn(false);
}


/** 開花と凍結（DECISIONS 362） */
describe('フローラの開花・凍結', () => {
  const mk = () => {
    const b = new Battle(setup(['flower_fairy', 'storm'], ['orc_warrior', 'orc_warrior']));
    const [me, , foe] = b.tanks;
    return { b, me, foe };
  };
  const bloomAt = (b: Battle, me: TankState, t: TankState) => detonate(b, me.id, 'bloom', t.x, t.y - 10);

  it('氷結の魔弾はスロウと一緒に凍結を付け、スロウが消えると凍結も消える', () => {
    const b = new Battle(setup(['frost_witch'], ['orc_warrior']));
    const [me, foe] = b.tanks;
    detonate(b, me.id, 'frost_bolt', foe.x, foe.y - 10, foe.id);
    expect(foe.slow).toBeDefined();
    expect(foe.frozen).toBe(true);
    foe.slow!.turns = 0;
    turnOf(b, foe);
    expect(foe.slow).toBeUndefined();
    expect(foe.frozen).toBeUndefined();
  });

  it('眠り＋毒＝悪夢：毒3回分を今すぐ与え、眠りは続く', () => {
    const { b, me, foe } = mk();
    foe.asleep = true;
    foe.poison = { turns: 3, damage: 40, sourceId: 1 };
    const hp = foe.hp;
    bloomAt(b, me, foe);
    expect(foe.hp).toBe(hp - 120 - b.bloomDamage(me, foe));
    expect(foe.asleep).toBe(true);
  });

  it('スロウ＋凍結＝氷像：次の手番を飛ばし、攻撃を受けても解けない', () => {
    const { b, me, foe } = mk();
    foe.slow = { rate: 0.3, turns: 2, sec: 0 };
    foe.frozen = true;
    bloomAt(b, me, foe);
    expect(foe.statue).toBe(true);
    detonate(b, 1, 'normal', foe.x, foe.y - 10, foe.id);
    expect(foe.statue).toBe(true);
    turnOf(b, foe);
    b.step();
    expect(b.phase).not.toBe('aiming');
  });

  it('移動封じ＋弱点の印＝磔：次の一撃 ×2', () => {
    const { b, me, foe } = mk();
    foe.rooted = true;
    foe.mark = { bonus: 0.3, sourceId: 1, team: 0 };
    bloomAt(b, me, foe);
    expect(foe.vuln).toBe(1);
  });

  it('状態異常が1つだけなら倍の長さになる（毒・眠り）', () => {
    const { b, me, foe } = mk();
    foe.poison = { turns: 3, damage: 40, sourceId: 1 };
    bloomAt(b, me, foe);
    expect(foe.poison.turns).toBe(6);
    const b2 = mk();
    b2.foe.asleep = true;
    bloomAt(b2.b, b2.me, b2.foe);
    turnOf(b2.b, b2.foe);
    expect(b2.foe.asleep).toBe(true);
    b2.b.step();
    turnOf(b2.b, b2.foe);
    expect(b2.foe.asleep).toBe(false);
  });

  it('状態異常の無い敵には基本威力のみ。味方は傷つかない', () => {
    const { b, me, foe } = mk();
    const hp = foe.hp;
    bloomAt(b, me, foe);
    expect(foe.hp).toBe(hp - b.bloomDamage(me, foe));
    expect(me.hp).toBe(me.maxHp);
    expect(foe.statue).toBeFalsy();
  });

  it('貢献度：氷像で飛ばした手番はフローラの奪った手番になる', () => {
    const { b, me, foe } = mk();
    foe.slow = { rate: 0.3, turns: 2, sec: 0 };
    foe.frozen = true;
    bloomAt(b, me, foe);
    expect(b.contrib.sourceOf(foe.id, 'sleep')).toBe(me.id);
  });
});

/** 祓い返し（DECISIONS 364） */
describe('サクヤの祓い返し', () => {
  it('近くの仲間の毒・スロウ・凍結・眠りを祓い、着弾点に近い敵へ移す', () => {
    const b = new Battle(setup(['sakura_miko', 'storm'], ['orc_warrior']));
    const [me, ally, foe] = b.tanks;
    ally.x = me.x + 40;
    ally.poison = { turns: 3, damage: 50, sourceId: foe.id };
    ally.slow = { rate: 0.3, turns: 2, sec: 0 };
    ally.frozen = true;
    ally.asleep = true;
    detonate(b, me.id, 'purge_return', foe.x, foe.y - 10, foe.id);
    expect(ally.poison).toBeUndefined();
    expect(ally.slow).toBeUndefined();
    expect(ally.asleep).toBe(false);
    expect(foe.poison?.sourceId).toBe(me.id);
    expect(foe.slow?.rate).toBe(0.3);
    expect(foe.frozen).toBe(true);
    expect(foe.asleep).toBe(true);
    // 祓った毒の残りは防いだダメージ
    expect(b.contrib.totals().get(me.id)!.prevented).toBe(150);
  });

  it('遠くの仲間は祓わない・祓うものが無ければ移さない', () => {
    const b = new Battle(setup(['sakura_miko', 'storm'], ['orc_warrior']));
    const [me, ally, foe] = b.tanks;
    ally.x = me.x + 400;
    ally.poison = { turns: 3, damage: 50, sourceId: foe.id };
    detonate(b, me.id, 'purge_return', foe.x, foe.y - 10, foe.id);
    expect(ally.poison).toBeDefined();
    expect(foe.poison).toBeUndefined();
  });
});
