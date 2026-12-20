import { describe, expect, it } from 'vitest';
import { Battle } from '../src/core/battle';
import { DUOS, duoFor } from '../src/data/duos';
import { HERO_LIST, TANKS, weaponLabel } from '../src/data/tanks';
import type { TankId } from '../src/data/tanks';
import { WEAPONS } from '../src/data/weapons';
import { pairHint, partnersOf } from '../src/meta/synergy';
import { castValue, duoValue } from '../src/ai/ai';
import { DUO_GAMES, duoMates, tierSetup, TIER_GAMES } from './tierBattle';

function setup(ids: TankId[], opponent: TankId = 'orc_warrior', realtime = false) {
  return new Battle({
    seed: 123, stageId: 'highland', mode: 'vsAi', realtime,
    units: [...ids.map(tankId => ({ tankId, team: 0, controller: 'human' as const, name: tankId })),
      { tankId: opponent, team: 1, controller: 'human', name: '相手' }],
  });
}

describe('固有連携', () => {
  it('全員に重複なしで相手5人、うち固有3人以上。順番にかかわらず同じ組を表示する', () => {
    const heroes = new Set(HERO_LIST.map(h => h.id));
    expect(new Set(DUOS.map(d => d.title)).size).toBe(DUOS.length);
    for (const d of DUOS) {
      expect(heroes.has(d.from) && heroes.has(d.to)).toBe(true);
      expect(d.from).not.toBe(d.to);
      expect(duoFor(d.to, d.from)).toBe(d);
      expect(TANKS[d.from].weapons).toContain(d.skill);
      expect(d.value).toBeGreaterThan(0);
      const hint = pairHint(d.from, d.to);
      expect(hint?.title).toBe(d.title);
      expect(hint?.text).toContain(weaponLabel(TANKS[d.from], d.skill, WEAPONS[d.skill].name));
    }
    for (const id of heroes) {
      const all = partnersOf(id);
      const unique = all.filter(p => p.unique);
      expect(pairHint(id, id)).toBeUndefined();
      expect(new Set(all.map(p => p.id)).size, id).toBeGreaterThanOrEqual(5);
      expect(new Set(unique.map(p => p.id)).size, id).toBeGreaterThanOrEqual(3);
      expect(all.slice(0, unique.length)).toEqual(unique);
      for (const p of all) {
        expect(pairHint(id, p.id)).toEqual(pairHint(p.id, id));
        expect(p.unique).toBe(!!duoFor(id, p.id));
      }
    }
    expect(pairHint('vulcan_titan', 'quick_gunner')?.unique).toBe(false);
    expect(pairHint('olga', 'firework_maker')?.unique).toBe(false);
  });

  it('固有連携の別測定は全組を網羅し、比較元と同じ対戦相手・地形・シードを使う', () => {
    const seen = new Set<string>();
    for (const h of HERO_LIST) {
      const pair = duoMates(h.id);
      expect(new Set(pair).size).toBe(2);
      for (const partner of pair) {
        const duo = duoFor(h.id, partner)!;
        expect(duo).toBeDefined();
        if (duo.from === h.id) seen.add(duo.title);
      }
      for (const k of DUO_GAMES) {
        expect(k).toBeLessThan(TIER_GAMES);
        const original = tierSetup(h.id, k);
        const changed = tierSetup(h.id, k, pair);
        expect(changed.stage).toBe(original.stage);
        expect(changed.seed).toBe(original.seed);
        expect(changed.units.slice(3)).toEqual(original.units.slice(3));
      }
    }
    expect(seen.size).toBe(DUOS.length);
  });

  it.each(DUOS)('$title は指定した技を使うと相棒に1回だけ届く', d => {
    const party = [d.from, d.to];
    if (d.skill === 'tune_up') party.push('marionetta'); // 開幕のからくり騎士
    const b = setup(party);
    const [a, ally] = b.tanks;
    // 手番・位置・残HPを固定して盾や回復が上限で消えない状態を作る。
    b.activeId = 0;
    a.grounded = true;
    a.wrath = 10;
    a.nextTime = 0;
    ally.nextTime = 200;
    ally.hp = Math.round(ally.maxHp / 2);
    const before = ally.hp;
    const foe = b.tanks[party.length];
    foe.x = a.x + 35;
    foe.y = a.y;
    foe.hp = foe.maxHp = 50000;
    if (d.skill === 'ally_throw') { ally.x = a.x + 10; ally.y = a.y; }
    expect(b.apply({ type: 'weapon', weaponId: d.skill })).toBe(true);
    expect(b.apply({ type: 'fire' })).toBe(true);
    expect(b.drainEvents().filter(e => e.type === 'duo')).toEqual([
      expect.objectContaining({ title: d.title, sourceId: 0, unitId: 1 }),
    ]);
    if (d.effect === 'heal') expect(ally.hp).toBe(before + Math.round(ally.maxHp * d.value / 100));
    if (d.effect === 'shield') expect(ally.shield).toBe(Math.round(ally.maxHp * d.value / 100));
    if (d.effect === 'haste') expect(ally.nextTime).toBe(200 - d.value);
    if (d.effect === 'attack') expect(ally.buff?.attack).toBeCloseTo(1 + d.value / 100);
  });

  it('同じ相手が敵、戦闘不能、別の技、すでに強い盾のときは発動しない', () => {
    for (const reason of ['enemy', 'dead', 'other', 'strong']) {
      const b = reason === 'enemy' ? setup(['clock_tinker'], 'iron_gunner') :
        reason === 'other' ? setup(['olga', 'clock_tinker']) : setup(['clock_tinker', 'iron_gunner', 'guardian']);
      b.activeId = 0;
      const ally = b.tanks[1];
      if (reason === 'dead') ally.alive = false;
      if (reason === 'strong') ally.shield = 1000;
      if (reason === 'other') {
        // オルガの魔弾では、雷の教えによるネジの手番短縮は起きない。
        b.tanks[0].nextTime = 0;
        ally.nextTime = 200;
        expect(b.apply({ type: 'weapon', weaponId: 'normal' })).toBe(true);
      }
      expect(b.apply({ type: 'fire' })).toBe(true);
      expect(b.drainEvents().some(e => e.type === 'duo')).toBe(false);
      if (reason === 'other') expect(ally.nextTime).toBe(200);
      expect(ally.shield).toBe(reason === 'strong' ? 1000 : undefined);
    }
  });

  it('ネジがぜんまい兵を撃った記録から盾と発動名を再現できる', () => {
    const b = setup(['clock_tinker', 'iron_gunner']);
    expect(b.active?.defId).toBe('clock_tinker');
    expect(b.apply({ type: 'fire' })).toBe(true);
    b.step();
    const rec = b.record();
    const copy = Battle.replay(rec.setup, rec.commands, b.tick);
    expect(copy.stateHash()).toBe(b.stateHash());
    expect(copy.tanks[1].shield).toBe(Math.round(b.tanks[1].maxHp * 0.07));
    expect(copy.drainEvents().filter(e => e.type === 'duo')).toEqual(b.drainEvents().filter(e => e.type === 'duo'));
  });

  it('リアルタイムでも指定した技で発動し、再使用待ちの発射は無効', () => {
    const b = setup(['clock_tinker', 'iron_gunner'], 'orc_warrior', true);
    expect(b.apply({ type: 'fire' }, 0)).toBe(true);
    b.tanks[1].shield = undefined;
    expect(b.apply({ type: 'fire' }, 0)).toBe(false);
    expect(b.tanks[1].shield).toBeUndefined();
    expect(b.drainEvents().filter(e => e.type === 'duo')).toHaveLength(1);
  });
});

describe('ネジの整備', () => {
  it('使い魔がいない時は整備不可。盾も連携も発動せず、AIも選ばない', () => {
    const b = setup(['clock_tinker', 'smoke_alchemist']);
    b.activeId = 0;
    expect(castValue(b, b.tanks[0], 'tune')).toBe(0);
    expect(b.apply({ type: 'weapon', weaponId: 'tune_up' })).toBe(true);
    expect(b.apply({ type: 'fire' })).toBe(false);
    expect(b.tanks[1].shield).toBeUndefined();
    expect(b.tanks[1].buff).toBeUndefined();
  });

  it('整備は味方の使い魔を直し、残HPの割合が最低の仲間を守る。仲間がいなければ自分を守る', () => {
    for (const solo of [false, true]) {
      const b = setup(['clock_tinker', 'marionetta', 'guardian']);
      b.activeId = 0;
      const [me, mage, knight] = b.tanks;
      mage.alive = knight.alive = !solo;
      mage.hp = 700;
      knight.hp = 800;
      const q = b.turrets[0];
      q.ownerId = me.id;
      q.hp = 1;
      const turns = q.turnsLeft;
      expect(castValue(b, me, 'tune')).toBeGreaterThan(0);
      expect(b.apply({ type: 'weapon', weaponId: 'tune_up' })).toBe(true);
      expect(b.apply({ type: 'fire' })).toBe(true);
      const protectedUnit = solo ? me : knight;
      expect(protectedUnit.shield).toBe(Math.round(protectedUnit.maxHp * 0.15));
      expect(mage.shield).toBeUndefined();
      expect(q.hp).toBe(q.maxHp);
      expect(q.turnsLeft).toBe(turns + 1);
    }
  });
});

describe('固有連携の初回とオートの見積もり', () => {
  it.each(DUOS.filter(d => d.opener))('$title は初回の別技でも実際の効果が1回届く', d => {
    const b = setup([d.from, d.to]);
    const [actor, mate] = b.tanks;
    b.activeId = actor.id;
    actor.grounded = true;
    actor.nextTime = 0;
    mate.nextTime = 200;
    mate.hp = Math.round(mate.maxHp / 2);
    const skill = d.opener!;
    expect(skill).not.toBe(d.skill);
    expect(pairHint(d.to, d.from)?.openingText).toContain(weaponLabel(TANKS[d.from], skill, WEAPONS[skill].name));
    const score = duoValue(b, actor, skill);
    expect(score).toBeGreaterThan(0);
    expect(duoValue(b, actor, skill)).toBe(score);
    expect(b.apply({ type: 'weapon', weaponId: skill })).toBe(true);
    expect(b.apply({ type: 'fire' })).toBe(true);
    expect(b.drainEvents().filter(e => e.type === 'duo')).toEqual([
      expect.objectContaining({ title: d.title, sourceId: actor.id, unitId: mate.id }),
    ]);
    expect(duoValue(b, actor, skill)).toBe(0);
  });

  it('不発では初回分を使わず、発動後の次の手番からは元の技だけが有効', () => {
    const b = setup(['clock_tinker', 'smoke_alchemist']);
    const [neji, partner] = b.tanks;
    const fire = () => {
      b.activeId = neji.id;
      expect(b.apply({ type: 'fire' })).toBe(true);
      return b.drainEvents().filter(e => e.type === 'duo');
    };
    const next = () => {
      // 再び狙える手番を作り、盾や強化が切れた状態にする。
      neji.nextTime = -1000;
      (b as unknown as { startTurn(first: boolean): void }).startTurn(false);
      partner.buff = undefined;
    };
    partner.buff = { attack: 1.8, actions: 2 };
    expect(duoValue(b, neji, 'tin_soldier')).toBe(0);
    expect(fire()).toHaveLength(0);
    next();
    expect(fire()).toHaveLength(1);
    next();
    expect(duoValue(b, neji, 'tin_soldier')).toBe(0);
    expect(duoValue(b, neji, 'tune_up')).toBeGreaterThan(0);
  });

  it('主技が先に発動しても初回分を使い、同じ2人を持つ相手陣営の初回分は残す', () => {
    const b = setup(['vulcan', 'clock_tinker', 'vulcan', 'clock_tinker'], 'orc_warrior', true);
    const [mage, ally, other, foe] = b.tanks;
    other.team = foe.team = 1;
    expect(b.apply({ type: 'weapon', weaponId: 'thunder' }, mage.id)).toBe(true);
    expect(b.apply({ type: 'fire' }, mage.id)).toBe(true);
    expect(ally.shield).toBeGreaterThan(0);
    ally.shield = undefined;
    expect(duoValue(b, mage, 'meteor')).toBe(0);
    expect(duoValue(b, other, 'meteor')).toBeGreaterThan(0);
  });

  it('飛び盾はアルトの既存の盾を初回だけ補強できる', () => {
    const b = setup(['porter', 'guardian']);
    const [g, a] = b.tanks;
    b.activeId = g.id;
    a.shield = 600;
    expect(b.apply({ type: 'fire' })).toBe(true);
    expect(a.shield).toBe(600 + Math.round(a.maxHp * 0.12));
  });

  it('回復できない時、手番待ちがない時、相棒が倒れた時は加点しない', () => {
    const b = setup(['anemone', 'olga', 'clock_tinker']);
    const [ane, olga, neji] = b.tanks;
    expect(duoValue(b, ane, 'puppet_turret')).toBe(0);
    olga.hp -= 100;
    olga.healBlock = 1;
    expect(duoValue(b, ane, 'puppet_turret')).toBe(0);
    neji.nextTime = olga.nextTime;
    expect(duoValue(b, olga, 'rally')).toBe(0);
    neji.nextTime += 50;
    expect(duoValue(b, olga, 'rally')).toBeGreaterThan(0);
    neji.alive = false;
    expect(duoValue(b, olga, 'rally')).toBe(0);
  });
});
