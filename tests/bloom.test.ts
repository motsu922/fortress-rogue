import { describe, expect, it } from 'vitest';
import { Battle } from '../src/core/battle';
import { readySkill } from './skillSetup';
import { flowerHint } from '../src/ui/flowerHint';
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
  it('開花の表示は種の数と弱体の数を区別し、効果を消費しない', () => {
    const { b, me, foe } = mk();
    foe.flowerSeeds = { 0: 2, 2: 3 };
    me.weaponId = 'sleep_pollen';
    expect(flowerHint(b, me, foe)).toBe('種×2');
    me.weaponId = 'bloom';
    expect(flowerHint(b, me, foe)).toBe('弱体×0');
    foe.poison = { turns: 2, damage: 30, sourceId: 1 };
    foe.asleep = true;
    expect(flowerHint(b, me, foe)).toBe('弱体×2');
    expect(foe.poison.turns).toBe(2);
    expect(foe.flowerSeeds).toEqual({ 0: 2, 2: 3 });
    expect(flowerHint(b, me, b.tanks[1])).toBe('');
    expect(flowerHint(b, b.tanks[1], foe)).toBe('');
    foe.alive = false;
    expect(flowerHint(b, me, foe)).toBe('');
  });

  it('癒しの花の案内は生きた敵についている種を合算し、回復と同じ3個分で止まる', () => {
    const { b, me, foe } = mk();
    me.weaponId = 'repair';
    foe.flowerSeeds = { 2: 3 };
    expect(flowerHint(b, me, me)).toBe('');
    foe.flowerSeeds[0] = 2;
    expect(flowerHint(b, me, me)).toBe('回復＋24%');
    b.tanks[3].flowerSeeds = { 0: 2 };
    expect(flowerHint(b, me, me)).toBe('回復＋36%');
    expect(flowerHint(b, me, foe)).toBe('');
    expect(b.flowerHealBonus(b.tanks[1])).toBe(0);
    me.hp = 100;
    detonate(b, me.id, 'repair', me.x, me.y - 8);
    expect(me.hp).toBe(100 + Math.round(WEAPONS.repair.warhead.heal!.amount * 1.36 * b.skillPower(me, 'repair')));
    foe.alive = false;
    expect(flowerHint(b, me, me)).toBe('回復＋24%');
  });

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

  it('弱体1つの加算は種類を問わず一定。残りターン・重複・強化を数えない', () => {
    const { b, me, foe } = mk();
    const effects: Partial<TankState>[] = [
      { poison: { turns: 2, damage: 30, sourceId: 0, burn: true } }, { asleep: true },
      { slow: { rate: 0.3, turns: 2, sec: 0 } }, { frozen: true }, { rooted: true, rootedTurn: true },
      { mark: { bonus: 0.3, sourceId: 0, team: 0 } }, { vuln: 0.5 }, { stun: 1 }, { magnet: 2 },
      { soulMark: { sourceId: 1, turnsLeft: 1 } }, { wingCut: 1 }, { healBlock: 2 },
    ];
    const base = b.bloomDamage(me, foe);
    for (const state of effects) {
      const t = { ...foe, ...state };
      expect(b.bloomDebuffs(t)).toBe(1);
      expect(b.bloomDamage(me, t)).toBeGreaterThan(base);
      // 脆弱は全攻撃の被ダメージ倍率が別に掛かる。
      const one = b.bloomDamage(me, { ...foe, asleep: true });
      // 丸めの順で1だけずれることがある（攻撃力の数値しだい。DECISIONS 691）
      expect(Math.abs(b.bloomDamage(me, t) - Math.round(one * (1 + (state.vuln ?? 0))))).toBeLessThanOrEqual(1);
    }
    Object.assign(foe, ...effects);
    me.preyId = foe.id;
    expect(b.bloomDebuffs(foe)).toBe(effects.length + 1);
    expect(b.bloomDebuffs({ ...b.tanks[3], shield: 100, healBlock: 0, magnet: 0, regenBuff: { pct: 0.1, turns: 2 } })).toBe(0);
  });

  it('発動時点で攻撃せず、全開時に遠くの敵も含め一斉に敵ごとの威力で攻撃。回復は合計15%まで', () => {
    const { b, me, foe } = mk();
    turnOf(b, me);
    const [, ally, , far] = b.tanks;
    far.x = me.x + 900;
    foe.asleep = true;
    foe.poison = { turns: 2, damage: 40, sourceId: 1 };
    foe.flowerSeeds = { 0: 3 };
    far.flowerSeeds = { 0: 3, 2: 1 };
    me.hp = 100;
    const weak = b.bloomDamage(me, foe), normal = b.bloomDamage(me, far);
    expect(weak).toBeGreaterThan(normal);
    readySkill(me, 'bloom');
    expect(b.apply({ type: 'weapon', weaponId: 'bloom' })).toBe(true);
    expect(b.apply({ type: 'fire' })).toBe(true);
    const events = b.drainEvents();
    expect(events.filter(e => e.type === 'skillUsed')).toHaveLength(1);
    expect(b.projectiles).toHaveLength(0);
    expect(b.bloomProgress).toBe(0);
    for (let i = 0; b.bloomProgress !== null && i < 500; i++) {
      expect(foe.hp).toBe(foe.maxHp);
      expect(far.hp).toBe(far.maxHp);
      b.step();
    }
    expect(b.bloomProgress).toBeNull();
    expect(foe.hp).toBe(foe.maxHp - weak);
    expect(far.hp).toBe(far.maxHp - normal);
    expect(foe.asleep).toBe(true);
    expect(foe.poison.turns).toBe(2);
    expect(far.flowerSeeds).toEqual({ 2: 1 });
    expect(ally.hp).toBe(ally.maxHp);
    expect(me.hp).toBe(100 + Math.round(me.maxHp * 0.15));
    expect(b.turnCdLeft(me, 'bloom')).toBeGreaterThan(0);
    const hits = b.drainEvents().filter(e => e.type === 'damage');
    expect(hits).toHaveLength(2);
    expect(hits[0].tick).toBe(hits[1].tick);
  });

  it('一人でも最初の花粉で毒・眠りと種を用意できる。ハルモニアの花粉には波及しない', () => {
    const b = new Battle(setup(['flower_fairy'], ['orc_warrior']));
    const [me, t] = b.tanks;
    const w = b.weaponFor(me, 'sleep_pollen');
    const x = t.x, y = t.y - 8;
    I(b).resolveImpact({ id: 981, ownerId: me.id, weaponId: w.id, generation: 0, x, y, vx: 0, vy: 1, t: 1, warhead: w.warhead, alive: true },
      { kind: 'tank', x, y, tankId: t.id });
    expect(b.bloomDebuffs(t)).toBe(2);
    expect(t.flowerSeeds?.[0]).toBe(2);
    turnOf(b, t);
    expect(t.flowerSeeds?.[0]).toBe(1);
    expect(t.poison).toBeDefined();
    const other = new Battle(setup(['harmonia'], ['orc_warrior']));
    expect(other.weaponFor(other.tanks[0], w.id).warhead.poison).toBeUndefined();
  });

  it('混戦では他の全陣営が対象。出現前・撃破済み・隠れている敵は除く', () => {
    const { b, me, foe } = mk();
    const far = b.tanks[3];
    far.team = 2;
    expect(b.bloomTargets(me)).toEqual([foe, far]);
    far.dormant = true;
    foe.hidden = 1;
    expect(b.bloomTargets(me)).toEqual([]);
    foe.hidden = 0;
    foe.alive = false;
    expect(b.bloomTargets(me)).toEqual([]);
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
