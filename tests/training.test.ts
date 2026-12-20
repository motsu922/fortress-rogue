import { describe, expect, it } from 'vitest';
import { effectiveTankDef } from '../src/combat/loadout';
import { TRAINING } from '../src/data/training';
import { HERO_LIST, TANKS } from '../src/data/tanks';
import { newSave, sanitizeSave, slotGearMods } from '../src/meta/collection';
import { insightKeys, optValue } from '../src/meta/gear';
import { maxLevel, unitLevel, xpForLevel } from '../src/meta/progression';
import { buildDefense, defenseHeroMods, sanitizeDefense } from '../src/meta/pvp';
import { advanceTraining, decideInsight, setTraining, traineeOf, trainingSlots, trainingTimeLeft } from '../src/meta/training';
import { EYE } from '../src/rendering/insightEye';

const hour = 3600_000;
const full = TRAINING.toLevel30Ms;
const start = () => {
  const s = newSave(), u = s.units[0];
  expect(setTraining(s, 0, u.uid, 0, 15)).toBe(true);
  const h = traineeOf(s, u.uid)!;
  return { s, u, h };
};

describe('放置訓練', () => {
  it('第1章・第3章クリアで1→2→3枠。重複、未所持、4人目を断る', () => {
    const { s, u } = start();
    const other = s.units[1].uid;
    expect(trainingSlots(s)).toBe(1);
    expect(setTraining(s, 1, other, 0, 5)).toBe(false);
    s.story = { stars: { '1-6': 1 } };
    expect(trainingSlots(s)).toBe(2);
    expect(setTraining(s, 1, u.uid, 0, 5)).toBe(false);
    expect(setTraining(s, 1, 'unknown', 0, 5)).toBe(false);
    expect(setTraining(s, 1, other, 0, 5)).toBe(true);
    s.story.stars['3-6'] = 1;
    expect(trainingSlots(s)).toBe(3);
    expect(setTraining(s, 3, s.units[2].uid, 0, 5)).toBe(false);
    expect(setTraining(s, 2, s.units[2].uid, 0, 5)).toBe(true);
    advanceTraining(s, full);
    expect(s.units.map(unitLevel)).toEqual([30, 30, 30]);
  });
  it('72時間ぴったりでLv30。直前に再起動しても端数を失わない', () => {
    const { s, u, h } = start();
    advanceTraining(s, full - 1);
    expect(unitLevel(u)).toBe(29);
    expect(trainingTimeLeft(u, h)).toBe(1);
    const restored = sanitizeSave(JSON.parse(JSON.stringify(s)));
    advanceTraining(restored, full);
    expect(unitLevel(restored.units[0])).toBe(30);
    expect(traineeOf(restored, u.uid)?.waitMs).toBe(h.waitMs);
    expect(advanceTraining(restored, full)).toBe(false);
  });
  it('覚醒で上限が上がっている時はLv30で止まらず上限到達後から抽選', () => {
    const { s, u, h } = start();
    u.stars = 12;
    h.waitMs = hour;
    advanceTraining(s, full);
    expect(unitLevel(u)).toBe(30);
    const atCap = full + trainingTimeLeft(u, h);
    advanceTraining(s, atCap + hour - 1);
    expect(unitLevel(u)).toBe(maxLevel(u));
    expect(h.insight).toBeUndefined();
    advanceTraining(s, atCap + hour);
    expect(h.insight).toBeDefined();
  });
  it('交代時に精算し、枠から外した間は進めず、時計を戻しても二重加算しない', () => {
    const { s, u, h } = start();
    const seed = h.seed;
    setTraining(s, 0, s.units[1].uid, full / 2, 2);
    const xp = u.xp;
    expect(xp).toBeGreaterThan(0);
    setTraining(s, 0, u.uid, full, 111);
    expect(u.xp).toBe(xp);
    expect(h.seed).toBe(seed);
    expect(advanceTraining(s, 0)).toBe(false);
    advanceTraining(s, full * 1.5);
    expect(unitLevel(u)).toBe(30);
    expect(s.units[1].xp).toBe(xp);
  });
  it('まとめて放置しても、細かく確認しても、結果・抽選順は一致する', () => {
    const a = start(), b = start();
    for (let n = 1; n <= 1024; n++) advanceTraining(a.s, n * hour);
    advanceTraining(b.s, 1024 * hour);
    expect(a.s).toEqual(b.s);
    expect(b.h.pending).toBeDefined();
    expect(b.h.insight).not.toEqual(b.h.pending);
  });
  it.each([true, false])('初回は自動、次は保留、枠を外してから選べる（入替え %s）', replace => {
    const { s, u, h } = start();
    u.xp = xpForLevel(30);
    const t = h.waitMs;
    advanceTraining(s, t);
    expect(h.fresh).toBe(true);
    expect(h.pending).toBeUndefined();
    const old = h.insight!;
    const t2 = t + h.waitMs;
    advanceTraining(s, t2);
    const pending = h.pending!;
    expect(pending).toBeDefined();
    const wait = h.waitMs;
    setTraining(s, 0, null, t2 + full * 30, 1);
    const restored = sanitizeSave(JSON.parse(JSON.stringify(s)));
    const trainee = traineeOf(restored, u.uid)!;
    expect(trainee.insight).toEqual(old);
    expect(trainee.pending).toEqual(pending);
    expect(trainee.waitMs).toBe(wait);
    expect(decideInsight(restored, u.uid, replace, t2 + full * 31)).toBe(true);
    expect(trainee.insight).toEqual(replace ? pending : old);
    expect(trainee.pending).toBeUndefined();
    expect(decideInsight(restored, u.uid, !replace, t2 + full * 31)).toBe(false);
  });
  it('身に付けた効果だけが本人の実効性能と守りの編成に反映。装備品は変えない', () => {
    const { s, u, h } = start();
    const items = JSON.stringify(s.gear);
    const slot = { tank: u.tank, unit: u.uid, pilot: null };
    s.team[0] = slot;
    h.insight = { k: 'atk', q: 0.73 };
    h.pending = { k: 'hp', q: 0.99 };
    const mods = slotGearMods(s, slot);
    expect(mods?.firepowerMult).toBeCloseTo(1 + optValue(h.insight, TRAINING.optionLevel));
    expect(mods?.hpMult).toBeUndefined();
    expect(effectiveTankDef(u.tank, undefined, 0, 0, mods).firepower).toBeGreaterThan(TANKS[u.tank].firepower);
    expect(slotGearMods(s, s.team[1])?.firepowerMult).toBeUndefined();
    const copy = sanitizeDefense(buildDefense(s))!;
    expect(defenseHeroMods(copy.heroes[0])).toEqual(mods);
    expect(JSON.stringify(s.gear)).toBe(items);
  });
  it('旧セーブ・不正な効果・重複枠を取り除き、未所持の英雄を作らない', () => {
    expect(sanitizeSave(newSave()).training).toBeUndefined();
    const { s, h } = start();
    const restored = sanitizeSave({ ...s, training: { slots: [h.uid, h.uid, 'zzz', 'abc'], heroes: [
      { ...h, insight: { k: 'atk', q: 1.1 }, pending: { k: 'bad', q: 0.4 }, waitMs: -2 },
      { ...h, uid: 'zzz' }, null,
    ] } });
    expect(restored.training?.slots).toEqual([h.uid, null, null]);
    expect(restored.training?.heroes).toHaveLength(1);
    expect(restored.training?.heroes[0].insight).toBeUndefined();
    expect(restored.training?.heroes[0].pending).toBeUndefined();
    expect(restored.training?.heroes[0].waitMs).toBeGreaterThan(0);
  });
  it('全英雄に目の位置と抽選候補があり、対象外の職業効果は付けない', () => {
    for (const hero of HERO_LIST) {
      expect(EYE[hero.id], hero.id).toBeDefined();
      expect(insightKeys(hero.id)).toContain('hp');
    }
    expect(insightKeys('storm')).not.toContain('c_guard');
    expect(insightKeys('shino')).not.toContain('support');
    expect(insightKeys('medic')).toContain('support');
    expect(insightKeys('storm')).not.toContain('dot');
  });
});
