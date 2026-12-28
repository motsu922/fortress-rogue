import { describe, expect, it } from 'vitest';
import { effectiveTankDef, gearKeyActive } from '../src/combat/loadout';
import { ScrollBattle } from '../src/core/scrollBattle';
import { GEAR_KEY, GEAR_MAIN, GEAR_OPT } from '../src/data/gear';
import type { PilotId } from '../src/data/pilots';
import { HERO_LIST } from '../src/data/tanks';
import { makeValleyHero } from '../src/data/valleyKit';
import { newSave, sanitizeSave, slotGearMods } from '../src/meta/collection';
import { newRun, sanitizeRun } from '../src/meta/expedition';
import { bonusesToMods, gearPower, gearRarity, insightKeys, sanitizeGear, sanitizeInsight, type GearBonuses } from '../src/meta/gear';
import { buildDefense, defenseHeroMods, sanitizeDefense } from '../src/meta/pvp';
import { setTraining, traineeOf } from '../src/meta/training';
import { expeditionHero } from '../src/meta/valleyModes';
import { makeValleyStage } from '../src/meta/valleyStory';

describe('見下ろし戦闘の装備移行', () => {
  it('旧効果は抽選にも表示にも残さず、主効果を変えても点数とレア度は保つ', () => {
    const retired = ['guide', 'wind', 'crater', 'hookRange', 'hookCost'];
    const all = [...Object.keys(GEAR_KEY), ...Object.keys(GEAR_OPT), ...Object.values(GEAR_MAIN).map(m => m.key),
      ...HERO_LIST.flatMap(h => insightKeys(h.id))];
    expect(all.some(k => retired.includes(k))).toBe(false);
    const old: [PilotId, number, number][] = [
      ['sora', .25, .47], ['kaze', .11, .22], ['w_axe', .2, .38], ['jin', .11, .22], ['crow', .16, .31],
    ];
    for (const [id, min, max] of old) for (const q of [0, .12, .5, .857, 1]) {
      const g = sanitizeGear({ id, uid: 'old', lv: 4, q, opts: [{ k: 'boss', q: 1 }, { k: 'atk', q: 1 }] })!;
      const score = (min + (max - min) * q) * (20 / max) + 10 + 10;
      expect(gearPower(g)).toBe(score);
      expect(gearRarity(g)).toBe(score >= 38 ? 'SSR' : score >= 32 ? 'SR' : 'R');
    }
  });

  it('装備中のロック品、閃き、保留中の閃き、対戦防衛を同じ規則で一度だけ移す', () => {
    const s = newSave(), slot = s.team[0], uid = slot.unit!;
    setTraining(s, 0, uid, 0, 15);
    const old = { uid: 'g99', id: 'jin', lv: 5, plus: 10, lock: true, q: .83,
      opts: [{ k: 'wind', q: .51 }, { k: 'crater', q: .72 }, { k: 'hookRange', q: .98 }] };
    const oldHero = { ...traineeOf(s, uid), insight: old.opts[2], pending: old.opts[1] };
    const restored = sanitizeSave({ ...s, gear: [old], team: [{ ...slot, gear: old.uid, pilot: old.id }, ...s.team.slice(1)],
      training: { ...s.training, heroes: [oldHero] } });
    const item = restored.gear.find(g => g.uid === old.uid)!;
    expect(item).toEqual({ ...old, opts: [{ k: 'healthy', q: .51 }, { k: 'critDmg', q: .72 }, { k: 'skillDmg', q: .98 }] });
    expect(sanitizeGear(item)).toEqual(item);
    expect(restored.team[0].gear).toBe(old.uid);
    expect(traineeOf(restored, uid)).toMatchObject({ insight: item.opts[2], pending: item.opts[1] });
    const defense = buildDefense(restored)!;
    const first = { ...defense.heroes[0], gear: [old], insight: oldHero.insight };
    const copy = sanitizeDefense({ ...defense, heroes: [first, ...defense.heroes.slice(1)] })!;
    expect(defenseHeroMods(copy.heroes[0])).toEqual(slotGearMods(restored, restored.team[0]));
  });

  it('条件を満たせない英雄は最強装備と閃きの対象外。既得の閃きの品質は残す', () => {
    expect(gearKeyActive('weak', 'guardian')).toBe(false);
    expect(gearKeyActive('weak', 'storm')).toBe(true);
    expect(insightKeys('twilight_priest')).not.toContain('skillDmg');
    expect(insightKeys('shino')).toContain('skillDmg');
    expect(sanitizeInsight({ k: 'hookRange', q: .85 }, 'twilight_priest')).toEqual({ k: 'critDmg', q: .85 });
    expect(sanitizeInsight({ k: 'hookRange', q: -1 }, 'storm')).toBeUndefined();
    expect(sanitizeGear({ uid: 'old', id: 'crow', lv: 2, opts: [{ k: 'hookRange' }, { k: 'wind' }, { k: 'healthy' }] })?.opts)
      .toEqual([{ k: 'healthy', q: .5 }]);
  });
});

function fight(b: GearBonuses, roll = .9) {
  const stage = makeValleyStage(newSave(), '1-1', 772);
  stage.party[0] = makeValleyHero(effectiveTankDef('storm', undefined, 0, 0, bonusesToMods(b)));
  const g = new ScrollBattle(true, stage);
  g.select(0);
  g.random.next = () => roll;
  const h = g.heroes[0], e = g.enemies[0];
  Object.assign(e, { awake: true, hp: 10000, maxHp: 10000 });
  return { g, h, e, moves: h.def.kit!.moves };
}

describe('装備効果を実戦の処理で検査', () => {
  function hit(b: GearBonuses, slot: number, roll = .9, hp = 1) {
    const { g, h, e, moves } = fight(b, roll);
    h.hp = h.maxHp * hp;
    g.strike(e, h, 1000, false, undefined, moves[slot]);
    return h.damage + g.booked;
  }
  it('通常攻撃と技は別々に強化し、HP条件と会心は境目で切り替わる', () => {
    const basic = hit({}, 0), skill = hit({}, 1);
    expect(basic).toBeGreaterThan(0);
    expect(skill).toBeGreaterThan(0);
    expect(hit({ basicDmg: .1 }, 0)).toBeGreaterThan(basic);
    expect(hit({ basicDmg: .1 }, 1)).toBe(skill);
    expect(hit({ skillDmg: .1 }, 0)).toBe(basic);
    expect(hit({ skillDmg: .1 }, 1)).toBeGreaterThan(skill);
    expect(hit({ healthy: .1 }, 0, .9, .8)).toBeGreaterThan(basic);
    expect(hit({ healthy: .1 }, 0, .9, .79)).toBe(basic);
    expect(hit({ critDmg: .2 }, 0, .15)).toBe(basic);
    const crit = hit({ critRate: .04 }, 0, .15);
    expect(crit).toBeGreaterThan(basic);
    expect(hit({ critDmg: .2 }, 0, .1)).toBeGreaterThan(crit);
  });
  it('消える印には消費前に特攻を適用し、毒の継続分にだけ継続ダメージが乗る', () => {
    const strike = (b: GearBonuses) => {
      const { g, e, h, moves } = fight(b);
      Object.assign(e.fx, { mark: .1, markOwner: 1 });
      const f = g.links.flight(h, h, 100, 0, moves[0]);
      f.head.poison = { damage: 100, turns: 2 };
      g.links.impact(f, h, e, e);
      expect(e.fx.mark).toBe(0);
      const first = h.damage;
      for (let i = 0; i < 600 && h.damage === first; i++) g.links.tick();
      return [first, h.damage - first];
    };
    const [base, poison] = strike({});
    expect(poison).toBeGreaterThan(0);
    expect(strike({ status: .2 })[0]).toBeGreaterThan(base);
    const [first, tick] = strike({ dot: .25 });
    expect(first).toBe(base);
    expect(tick).toBeGreaterThan(poison);
  });
  it('撃破回復・大鎌・長銃がそれぞれの条件で発動する', () => {
    const { g, h, e } = fight({ killHeal: .05, u_killCd: 1 });
    h.hp = 50; h.cooldown = 2; g.energy = 0; e.hp = 1;
    g.strike(e, h, 100);
    expect(h.hp).toBe(50 + Math.round(h.maxHp * .05));
    expect(h.cooldown).toBe(1);
    expect(g.energy).toBeGreaterThan(0);
    const a = fight({ u_headCd: 1 });
    a.h.cooldown = 2;
    a.g.strike(a.e, a.h, 100, false, undefined, a.moves[0], true);
    expect(a.h.cooldown).toBe(1);
  });
  it('遠征では出発時に保存した装備と閃きの補正を使う', () => {
    const s = newSave(), gearMods = bonusesToMods({ skillDmg: .12, move: .2, critRate: .05 });
    const run = newRun(772, [{ tankId: 'storm', pilotId: 'crow', gearMods }]);
    const hero = expeditionHero(s, run, 0);
    expect(hero.gear).toEqual(gearMods.fx);
    expect(hero.speed).toBeCloseTo(1.2);
  });
  it('進行中の遠征は旧補正だけを換算し、再開のたびに加算しない', () => {
    const s = newSave(), run = newRun(772, [{ tankId: 'storm', pilotId: 'crow' }]);
    const gearMods = { hookRangeMult: 1.24, craterMult: 1.25, fx: { uCleanse: 1, boss: .1 } };
    const migrated = sanitizeRun({ ...run, party: [{ ...run.party[0], gearMods }] })!;
    expect(sanitizeRun(migrated)).toEqual(migrated);
    const hero = expeditionHero(s, migrated, 0);
    expect(hero.gear).toEqual({ skillDmg: .06, critDmg: .125, boss: .1 });
    expect(hero.armor).toBeCloseTo(expeditionHero(s, run, 0).armor! * .9);
  });
  it('片眼鏡と仮面の固有効果が通常の素早さ・会心率に加算される', () => {
    expect(bonusesToMods({ spd: .06, u_speed: GEAR_MAIN.l_monocle.max }).delayMult).toBeCloseTo(1 / 1.13);
    expect(bonusesToMods({ critRate: .06, u_crit: GEAR_MAIN.l_mask.max }).fx?.critRate).toBeCloseTo(.16);
  });
});
