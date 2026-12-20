import { describe, expect, it } from 'vitest';
import { Battle } from '../src/core/battle';
import type { TankState } from '../src/core/types';
import { REACT } from '../src/data/reactions';
import { HERO_LIST } from '../src/data/tanks';
import type { TankId } from '../src/data/tanks';
import type { WeaponDef, WarheadDef } from '../src/data/weapons';
import { TEAM_PLAY } from '../src/data/synergies';
import { pairHint, partnersOf, partyHints } from '../src/meta/synergy';
import { tierMates, tierSetup, TIER_GAMES } from './tierBattle';

function match(...party: TankId[]) {
  const b = new Battle({ seed: 9, stageId: 'highland', mode: 'vsAi', atb: true, units: [
    ...party.map(tankId => ({ tankId, team: 0, controller: 'human' as const, name: tankId })),
    { tankId: 'orc_warrior', team: 1, controller: 'human', name: 'foe' },
  ] });
  b.tanks.forEach((t, i) => { t.x = 120 + i * 120; t.y = 240; });
  const foe = b.tanks[party.length];
  foe.hp = foe.maxHp = 20000;
  const api = b as unknown as {
    iaiStrike(t: TankState, o: TankState, id: string, base: number): void;
    assistHit(t: TankState, o: TankState, ninja?: boolean): void;
    applySupport(t: TankState, w: WarheadDef, x: number, y: number, id: string): void;
    castSkill(t: TankState, w: WeaponDef): boolean;
    healUnit(t: TankState, by: TankState, amount: number): void;
    destroy(t: TankState, cause: 'hp'): void;
    removeTurrets(pred: (q: Battle['turrets'][number]) => boolean): void;
    fire(t: TankState): void;
    resolveImpact(p: object, col: object): void;
  };
  b.drainEvents();
  return { b, api, foe, me: b.tanks[0], partner: b.tanks[1] };
}

describe('仲間との連携', () => {
  it('忍者は仲間1人から追撃。多段では増えず、眠った仲間は動かない', () => {
    const { b, api, foe, me } = match('shino', 'phantom', 'cat_blades');
    b.tanks[2].asleep = true;
    api.iaiStrike(me, foe, 'iai', 10);
    api.iaiStrike(me, foe, 'iai', 10);
    const hits = () => b.drainEvents().filter(e => e.type === 'status' && e.kind === 'react' && e.value === REACT.ninja);
    expect(hits()).toHaveLength(1);
    b.turn++;
    b.tanks[2].asleep = false;
    api.iaiStrike(me, foe, 'smoke_flash', 10);
    expect(hits()).toHaveLength(2);
    b.turn++;
    api.assistHit(me, foe, false);
    expect(hits()).toHaveLength(0);
  });
  it('オルガの教えは味方の手番待ちを2短縮、次の1発だけ爆発半径を1.25倍', () => {
    const { b, api, me, partner } = match('olga', 'firework_maker');
    partner.turnCd = { starmine: 3, firework: 1 };
    partner.weaponId = 'firework';
    const base = b.weaponOf(partner).warhead.blastRadius;
    api.applySupport(me, b.weaponFor(me, 'rally').warhead, partner.x, partner.y, 'rally');
    expect(partner.turnCd).toEqual({ starmine: 1, firework: 0 });
    expect(partner.buff?.attack).toBeCloseTo(1.5);
    const bonus = Math.round(base * 1.25);
    expect(b.weaponOf(partner).warhead.blastRadius).toBe(bonus);
    api.fire(partner);
    expect(b.projectiles[0].warhead.blastRadius).toBe(bonus);
    expect(b.weaponOf(partner).warhead.blastRadius).toBe(base);
  });
  it('再燃は味方からの複数回復前のHPを1発だけ記憶し、自分の吸命では記憶しない', () => {
    const { b, api, me, partner } = match('life_mage', 'medic');
    me.hp = Math.round(me.maxHp * 0.2);
    api.healUnit(me, partner, 150);
    api.healUnit(me, partner, 150);
    expect(b.rekindleLoss(me)).toBeCloseTo(0.8);
    me.weaponId = 'rekindle';
    api.fire(me);
    expect(b.projectiles[0].rekindleLoss).toBeCloseTo(0.8);
    expect(me.rekindleLoss).toBeUndefined();
    api.healUnit(me, me, 150);
    expect(b.rekindleLoss(me)).toBeCloseTo(1 - me.hp / me.maxHp);
  });
  it('不死の加護が発動すると仲間に盾、術者に回復。羽のある仲間には光の追撃', () => {
    const { b, api, foe, me, partner } = match('seraph_knight', 'crimson_sword');
    me.hp = 500;
    partner.undyingBy = me.id;
    partner.hp = 0;
    api.destroy(partner, 'hp');
    expect(partner.hp).toBe(1);
    expect(partner.shield).toBe(Math.round(partner.maxHp * 0.2));
    expect(me.hp).toBe(500 + Math.round(me.maxHp * 0.15));
    partner.ward = 0.5;
    partner.wingBy = me.id;
    api.assistHit(partner, foe);
    const hp = foe.hp;
    expect(hp).toBeLessThan(foe.maxHp);
    api.assistHit(partner, foe);
    expect(foe.hp).toBe(hp);
    b.turn++;
    partner.ward = undefined;
    api.assistHit(partner, foe);
    expect(foe.hp).toBe(hp);
  });
  it('影の追撃は1手番1回。整備で全回復、撃破時だけ魂喰らいで回復', () => {
    const { b, api, me, partner, foe } = match('abyss_knight', 'clock_tinker', 'marionetta');
    api.castSkill(me, b.weaponFor(me, 'abyss_call'));
    expect(foe.soulMark?.sourceId).toBe(me.id);
    api.assistHit(partner, foe);
    api.assistHit(partner, foe);
    const shots = () => b.drainEvents().filter(e => e.type === 'turret' && e.kind === 'shadow' && e.state === 'shot');
    expect(shots()).toHaveLength(1);
    const q = b.turrets.find(t => t.kind === 'shadow')!;
    q.hp = 1;
    api.castSkill(partner, b.weaponFor(partner, 'tune_up'));
    expect(q.hp).toBe(q.maxHp);
    api.castSkill(b.tanks[2], b.weaponFor(b.tanks[2], 'grand_finale'));
    expect(shots()).toHaveLength(2);
    me.hp = 100;
    q.hp = 0;
    api.removeTurrets(t => t.kind === 'shadow');
    expect(me.hp).toBe(100 + Math.round(me.maxHp * TEAM_PLAY.shadow.heal));
  });
  it('フローラの種は陣営別に3個まで。開花で消費し、ほかの陣営の種は残す', () => {
    const { b, api, me, partner, foe } = match('flower_fairy', 'smoke_alchemist');
    foe.flowerSeeds = { 2: 1 };
    const w = b.weaponFor(partner, 'poison');
    const x = foe.x, y = foe.y - 8;
    for (let i = 0; i < 5; i++) api.resolveImpact({ id: 10 + i, ownerId: 1, weaponId: w.id, generation: 0, x, y, vx: 0, vy: 1, t: 1, warhead: w.warhead, alive: false }, { kind: 'terrain', x, y, prevX: x, prevY: y - 1 });
    expect(foe.flowerSeeds[0]).toBe(3);
    const hp = foe.hp, raw = b.bloomDamage(me, foe);
    expect(api.castSkill(me, b.weaponFor(me, 'bloom'))).toBe(true);
    for (let i = 0; b.bloomProgress !== null && i < 500; i++) b.step();
    expect(foe.hp).toBe(hp - raw);
    expect(foe.flowerSeeds).toEqual({ 2: 1 });
    expect(b.bloomDamage(me, foe)).toBe(raw); // 種は回復用で、毒は残る
  });
});

describe('編成と測定条件', () => {
  it('既存の技の相性だけで全英雄に異なる相手が5人以上いる', () => {
    for (const hero of HERO_LIST) {
      const partners = partnersOf(hero.id);
      const ids = new Set(partners.map(p => p.id));
      expect(ids.has(hero.id)).toBe(false);
      expect(ids.size).toBe(partners.length);
      expect(ids.size, hero.name).toBeGreaterThanOrEqual(5);
      for (const { id, title, text } of partners) {
        expect(pairHint(id, hero.id)).toEqual({ title, text });
      }
    }
    expect(pairHint('dragonblood', 'firework_maker')?.title).toBe('壁越し');
    expect(pairHint('guardian', 'iron_gunner')?.title).toBe('護衛');
    expect(pairHint('clock_tinker', 'smoke_alchemist')).toBeUndefined();
  });

  it('ぜんまい兵を撃っても組み合わせだけでは盾や攻撃強化が付かない', () => {
    const { b, me, partner } = match('clock_tinker', 'iron_gunner', 'smoke_alchemist');
    for (let i = 0; i < 600 && b.phase === 'charging'; i++) b.step();
    expect(b.active).toBe(me);
    expect(b.apply({ type: 'weapon', weaponId: 'tin_soldier' })).toBe(true);
    expect(b.apply({ type: 'fire' })).toBe(true);
    expect(partner.shield).toBeUndefined();
    expect(b.tanks[2].buff).toBeUndefined();
  });

  it('仲間2人の順序によらず候補を出す', () => {
    expect(pairHint('flower_fairy', 'smoke_alchemist')?.title).toBe('毒の雲');
    expect(pairHint('frost_witch', 'flower_fairy')?.title).toBe('凍結');
    expect(pairHint('shadow_hunter', 'flower_fairy')?.title).toBe('足止め');
    expect(partyHints(['shino', 'phantom', 'cat_blades'])).toHaveLength(3);
    expect(pairHint('shino', 'shino')).toBeUndefined();
  });
  it('全英雄に得意編成があり、味方の重複がなく、敵と地形とシードを共通にする', () => {
    for (const hero of HERO_LIST) {
      const pair = tierMates(hero.id);
      expect(new Set(pair).size).toBe(2);
      for (let k = 0; k < TIER_GAMES; k++) {
        const base = tierSetup(hero.id, k);
        expect(new Set(base.units.slice(0, 3).map(u => u.tankId)).size).toBe(3);
        if (k % 3) continue;
        const team = tierSetup(hero.id, k, pair);
        expect(new Set(pair)).not.toEqual(new Set(base.units.slice(1, 3).map(u => u.tankId)));
        expect(team.units.slice(3)).toEqual(base.units.slice(3));
        expect(team.stage).toBe(base.stage);
        expect(team.seed).toBe(base.seed);
      }
    }
  });
});
