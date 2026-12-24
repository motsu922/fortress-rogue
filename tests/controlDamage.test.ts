import { describe, expect, it } from 'vitest';
import { castValue } from '../src/ai/ai';
import { Battle } from '../src/core/battle';
import { damageStyleOf } from '../src/data/control';
import { HERO_LIST, type TankId } from '../src/data/tanks';
import type { WeaponId } from '../src/data/weapons';
import { readySkill } from './skillSetup';

/** 同じ平地・相手・シードで、準備を終えた手番の実ダメージを比較する。 */
function stage(...heroes: TankId[]) {
  const b = new Battle({
    stageId: 'highland', mode: 'vsAi', seed: 8, playerFirst: true,
    units: [...heroes, 'storm' as const].map((tankId, i) => ({
      tankId, team: i === heroes.length ? 1 : 0, controller: 'human', name: String(i),
    })),
  });
  for (let x = 0; x < b.terrain.width; x++) {
    for (let y = 0; y <= 310; y++) b.terrain.set(x, y, y < 300 ? 0 : 1);
  }
  b.activeId = 0;
  b.tanks.forEach((t, i) => Object.assign(t, { x: t.team ? 550 : 200 - i * 65, y: 300, grounded: true, facing: 1 }));
  const me = b.tanks[0], foe = b.tanks[heroes.length];
  foe.hp = foe.maxHp = 20000; // 撃破で後続の弾が省かれないようにする
  b.turrets.length = 0;
  for (const [i, id] of heroes.entries()) {
    const wid = id === 'marionetta' ? 'puppet_knight' : id === 'anemone' ? 'puppet_turret' : id === 'clock_tinker' ? 'tin_soldier' : null;
    if (!wid) continue;
    const owner = b.tanks[i];
    const def = b.weaponFor(owner, wid).warhead.turret!;
    const st = b.turretStats(owner, def, wid);
    b.turrets.push({ id: i, ownerId: i, team: 0, x: 475 - i * 45, y: 300, ...st,
      maxHp: st.hp, turnsLeft: def.turns, range: def.range, kind: def.kind ?? 'cannon' });
  }
  b.drainEvents();
  function fire(weaponId: WeaponId) {
    readySkill(me, weaponId);
    expect(b.apply({ type: 'weapon', weaponId })).toBe(true);
    expect(b.apply({ type: 'fire' })).toBe(true);
    if (weaponId === 'smoke_flash') {
      // 煙玉の着弾点だけ固定。演出後の一閃、開花、使い魔の弾は通常どおり進める。
      const api = b as unknown as { resolveImpact(p: object, c: object): void };
      api.resolveImpact(b.projectiles.shift()!, { kind: 'terrain', x: 505, y: 300, prevX: 505, prevY: 299 });
    }
    for (let i = 0; i < 3000 && b.phase !== 'aiming'; i++) b.step();
    expect(b.phase).toBe('aiming');
    return foe.maxHp - foe.hp;
  }
  return { b, me, foe, fire };
}

describe('準備が整ったときのコントロール系の火力', () => {
  it('英雄の役割とは別に、主なダメージ源で分類する', () => {
    expect(HERO_LIST.filter(h => damageStyleOf(h.id) === 'control').map(h => h.id).sort()).toEqual([
      'abyss_knight', 'anemone', 'clock_tinker', 'dragonblood', 'flower_fairy', 'magnet_tinker', 'marionetta', 'powder_alchemist',
    ]);
    expect(damageStyleOf('shino')).toBe('aggro');
  });

  it('弱体2個目と3個目で大きく伸び、3個の開花は強化なしの一閃を3割以上上回る', () => {
    const strike = stage('shino').fire('smoke_flash');
    const hits = [0, 1, 2, 3, 4].map(n => {
      const { b, me, foe, fire } = stage('flower_fairy');
      if (n >= 1) foe.magnet = 2;
      if (n >= 2) foe.healBlock = 2;
      if (n >= 3) foe.wingCut = 2;
      if (n >= 4) foe.mark = { sourceId: me.id, team: me.team, bonus: 0 };
      const prediction = b.bloomDamage(me, foe);
      expect(fire('bloom')).toBe(prediction);
      return prediction;
    });
    expect(hits[2]).toBeLessThan(strike);
    expect(hits[3]).toBeGreaterThan(strike * 1.3);
    expect(hits[2] - hits[1]).toBeGreaterThan(2 * (hits[1] - hits[0]));
    expect(hits[4] - hits[3]).toBeCloseTo(hits[1] - hits[0], -1);
  });

  it('号令の初撃だけ強化し、手番終了時の通常射撃と区別する', () => {
    const strike = stage('shino').fire('smoke_flash');
    expect(stage('marionetta').fire('grand_finale')).toBeLessThan(strike);
    const { b, fire } = stage('marionetta', 'anemone');
    const total = fire('grand_finale');
    const events = b.drainEvents();
    const shots = events.filter(e => e.type === 'turret' && e.state === 'shot');
    expect(shots).toHaveLength(4);
    let first = 0;
    for (const e of events) if (e.type === 'damage' && e.tick < shots[2].tick) first += e.amount;
    expect(first).toBeGreaterThan(strike);
    expect(total).toBeGreaterThan(first);
    expect(b.turretBoost(0)).toBe(1.5);
  });

  it('号令は味方の射程内だけ数える。3体以上は追加倍率を分け、AIも初撃を評価する', () => {
    const { b, me } = stage('marionetta', 'anemone', 'clock_tinker');
    const w = b.weaponFor(me, 'grand_finale');
    const mult = () => b.commandVolley(me, w).mult;
    const three = mult();
    b.turrets[2].team = 1;
    expect(mult()).toBeCloseTo(1.8);
    const two = castValue(b, me, 'familiarBoost');
    b.turrets[1].range = 1;
    expect(mult()).toBe(0.65);
    expect(3 * (three - mult())).toBeCloseTo(2 * (1.8 - mult()));
    expect(castValue(b, me, 'familiarBoost')).toBeLessThan(two);
    b.turrets[0].hp = 0;
    expect(castValue(b, me, 'familiarBoost')).toBe(0);
  });

  for (const [owner, skill] of [['anemone', 'puppet_guard'], ['clock_tinker', 'tune_up']] as const) {
    it(owner + 'の追撃は本人の使い魔だけ。仲間の分は通常射撃だけ', () => {
      const { b, fire } = stage(owner, 'marionetta');
      expect(fire(skill)).toBeGreaterThan(0);
      const sources = b.drainEvents().flatMap(e => e.type === 'turret' && e.state === 'shot' ? [e.ownerId] : []);
      expect(sources).toEqual([0, 0, 1]);
    });
  }
});
