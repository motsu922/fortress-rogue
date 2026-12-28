import { describe, expect, it } from 'vitest';
import { AWAKEN_ATK, AWAKEN_HP, effectiveTankDef } from '../src/combat/loadout';
import { TANKS } from '../src/data/tanks';
import { WEAPONS } from '../src/data/weapons';
import { STAR_MAX, addUnit, assignHero, newSave, sanitizeSave, soulCount, starLabel } from '../src/meta/collection';
import { awakening, battleXp, canFuse, canRaise, fuse, fusionCost, giveXp, maxLevelFor, raiseSkill, resetSkills, skillPointsLeft, unitLevel, xpForLevel } from '../src/meta/progression';

describe('職業の個性', () => {
  it('魔法使い：火力と地形破壊が高く、歩ける距離は短い。固有スキルは隕石', () => {
    const m = TANKS.vulcan;
    expect(m.firepower).toBeGreaterThan(1.05);
    expect(m.craterMult).toBeGreaterThan(1.3);
    expect(m.moveRange).toBeLessThan(TANKS.storm.moveRange / 2);
    expect(m.signature).toBe('meteor');
  });

  it('弓使い：拡散矢は大きな的に何本も当たる（多段ヒット）。歩ける距離が長い', () => {
    expect(TANKS.storm.signature).toBe('split');
    expect(TANKS.storm.moveRange).toBeGreaterThanOrEqual(150);
    expect(WEAPONS.split.split!.count).toBeGreaterThanOrEqual(5);
  });

  it('聖職者：回復と、中くらいの威力の広い範囲攻撃（聖光）', () => {
    expect(TANKS.medic.weapons).toEqual(['normal', 'repair', 'holy']);
    const h = WEAPONS.holy.warhead;
    expect(h.blastRadius).toBeGreaterThan(WEAPONS.normal.warhead.blastRadius * 1.8);
    expect(h.damage).toBeLessThan(WEAPONS.normal.warhead.damage);
  });
});

describe('成長（個体ごとのレベル・星・スキルポイント）', () => {
  it('経験値でレベルが上がり、レベルと覚醒（星）でスキルポイントを得て、好きなわざに振れる', () => {
    const s = newSave();
    const u = addUnit(s, 'vulcan');
    expect(unitLevel(u)).toBe(1);
    expect(skillPointsLeft(u)).toBe(0);
    expect(canRaise(u, 'meteor')).toBe(false);
    expect(giveXp(u, xpForLevel(4))).toEqual({ from: 1, to: 4 });
    expect(skillPointsLeft(u)).toBe(0); // レベル5ごとに1
    giveXp(u, xpForLevel(10) - u.xp);
    expect(unitLevel(u)).toBe(10);
    expect(skillPointsLeft(u)).toBe(2);
    u.stars += 2; // 覚醒2回（入手時の星から+2）
    expect(skillPointsLeft(u)).toBe(2 + 2);
    for (let i = 0; i < 4; i++) expect(raiseSkill(u, 'meteor')).toBe(true);
    expect(raiseSkill(u, 'meteor')).toBe(false); // 上限5
    expect(u.skills.meteor).toBe(5);
    expect(raiseSkill(u, 'storm' as never)).toBe(false); // 持っていないわざ
    resetSkills(u);
    expect(skillPointsLeft(u)).toBe(4);
    expect(battleXp(true, 2)).toBeGreaterThan(battleXp(false, 0));
  });

  it('最大レベル：★5まで30、★6で35、その上は星1つごとに+1。経験値は今の最大で止まる', () => {
    expect(maxLevelFor(3)).toBe(30);
    expect(maxLevelFor(5)).toBe(30);
    expect(maxLevelFor(6)).toBe(35);
    expect(maxLevelFor(7)).toBe(36); // 赤★1
    expect(maxLevelFor(STAR_MAX)).toBe(41); // 赤★6
    const s = newSave();
    const u = addUnit(s, 'star_princess'); // SSR ★5
    giveXp(u, 1e9);
    expect(unitLevel(u)).toBe(30);
    expect(skillPointsLeft(u)).toBe(6);
    u.stars = 6;
    expect(unitLevel(u)).toBe(30); // 経験値は30で止まっていたので、上がった枠はこれから
    giveXp(u, 1e9);
    expect(unitLevel(u)).toBe(35);
    expect(skillPointsLeft(u)).toBe(7 + 1); // Lv35 → 7、覚醒1回 → 1
  });

  it('同じ英雄の再入手は魂になり、本人の成長はそのまま', () => {
    const s = newSave();
    const u = addUnit(s, 'vulcan');
    giveXp(u, xpForLevel(5));
    raiseSkill(u, 'meteor');
    const before = structuredClone(u);
    expect(addUnit(s, 'vulcan')).toBe(u);
    expect(u).toEqual(before);
    expect(s.tanks.vulcan).toBe(1);
    expect(soulCount(s, 'vulcan')).toBe(1);
    expect(s.units.filter(h => h.tank === 'vulcan')).toHaveLength(1);
  });

  it('編成の交換では枠の装備と英雄のオート設定を維持する', () => {
    const s = newSave();
    const [a, b] = s.units;
    s.autoUnits = [a.uid];
    expect(assignHero(s, a.uid, 1)).toBe(true);
    expect(s.team[0]).toMatchObject({ unit: b.uid, tank: b.tank, gear: 'g1' });
    expect(s.team[1]).toMatchObject({ unit: a.uid, tank: a.tank, gear: null });
    expect(s.autoUnits).toEqual([a.uid]);
    expect(assignHero(s, a.uid, 1)).toBe(false);
    expect(assignHero(s, 'missing', 2)).toBe(false);
    expect(assignHero(s, addUnit(s, 'vulcan').uid, 1)).toBe(true);
    expect(s.team[1].tank).toBe('vulcan');
  });

  it('入手時の星はレアリティで決まる（R=★3・SR=★4・SSR=★5）', () => {
    const s = newSave();
    expect(addUnit(s, 'guardian').stars).toBe(3); // R
    expect(addUnit(s, 'phantom_mirage').stars).toBe(4); // SR
    expect(addUnit(s, 'star_princess').stars).toBe(5); // SSR
    expect(starLabel(6)).toBe('★6');
    expect(starLabel(7)).toBe('赤★1');
    expect(starLabel(STAR_MAX)).toBe('赤★6');
  });

  it.each(['guardian', 'phantom_mirage', 'star_princess'] as const)('覚醒に必要な魂は以前の素材の人数と同じ（%s）', tank => {
    const s = newSave();
    const u = s.units.find(x => x.tank === tank) ?? addUnit(s, tank);
    const n = s.units.length;
    const first = u.stars;
    expect(awakening(u)).toBe(0);
    addUnit(s, 'storm');
    for (let stars = first; stars < STAR_MAX; stars++) {
      const cost = 2 ** (Math.min(5, stars) - first);
      expect(fusionCost(u)).toBe(cost);
      for (let i = 1; i < cost; i++) addUnit(s, tank);
      expect(fuse(s, u.uid)).toBe(false);
      addUnit(s, tank);
      expect(canFuse(s, u)).toBe(true);
      expect(fuse(s, u.uid)).toBe(true);
      expect(u.stars).toBe(stars + 1);
      expect(awakening(u)).toBe(stars + 1 - first);
      expect(soulCount(s, tank)).toBe(0);
      expect(s.units).toHaveLength(n);
    }
    for (let i = 0; i < 4; i++) addUnit(s, tank);
    expect(fuse(s, u.uid)).toBe(false);
    expect(soulCount(s, tank)).toBe(4);
    expect(soulCount(s, 'storm')).toBe(1);
  });

  it('旧版の重複は星と経験値を残し、再読み込みでも魂は増えない', () => {
    const s = newSave();
    const [a, b, c] = s.units;
    a.xp = xpForLevel(8);
    a.skills = { normal: 2 };
    s.units.push({ ...a, uid: 'u9', stars: 5, xp: 0, skills: {} }, { ...a, uid: 'u10', stars: 4 });
    s.autoUnits = ['u9'];
    s.team[1] = { tank: a.tank, unit: 'u9', pilot: null };
    s.souls = { storm: 2 };
    const loaded = sanitizeSave(s);
    expect(loaded.units).toHaveLength(3);
    expect(loaded.units[0]).toMatchObject({ ...a, stars: 5 });
    expect(loaded.team.map(t => t.unit)).toEqual([a.uid, b.uid, c.uid]);
    expect(loaded.autoUnits).toEqual([a.uid]);
    expect(loaded.souls).toEqual({ storm: 5 });
    const again = sanitizeSave(JSON.parse(JSON.stringify(loaded)));
    expect(again.units).toEqual(loaded.units);
    expect(again.souls).toEqual(loaded.souls);
    expect(fuse(again, a.uid)).toBe(true);
    expect(soulCount(again, a.tank)).toBe(1);
  });

  it('覚醒ごとに HP +4%・攻撃力 +3%（上限なし）', () => {
    const t = TANKS.storm;
    for (const aw of [0, 1, 4, 9]) {
      const d = effectiveTankDef('storm', undefined, aw);
      expect(d.maxHp).toBe(Math.round(t.maxHp * (1 + AWAKEN_HP * aw)));
      expect(d.firepower).toBeCloseTo(t.firepower * (1 + AWAKEN_ATK * aw), 6);
    }
    expect(AWAKEN_HP).toBe(0.04);
    expect(AWAKEN_ATK).toBe(0.03);
  });

  it('旧データ（職業ごとの所持数・経験値）を個体へ引き継ぐ：限界突破の段数は星に', () => {
    const s = sanitizeSave({ tanks: { storm: 1, vulcan: 3 }, heroes: { vulcan: { xp: xpForLevel(5), skills: { meteor: 3 } } }, team: [{ tank: 'vulcan', pilot: null }, { tank: 'storm', pilot: null }, { tank: 'storm', pilot: null }] });
    const v = s.units.filter((u) => u.tank === 'vulcan');
    expect(v[0].stars).toBe(3 + 2); // R の★3 ＋ 限界突破2段
    expect(unitLevel(v[0])).toBe(5);
    expect(v[0].skills.meteor).toBe(3);
    expect(s.team[0].unit).toBe(v[0].uid);
    // 同じ職業を2枠に入れていた場合は、空いている別の英雄を入れる
    expect(s.team[1].unit).not.toBe(s.team[2].unit);
    // 読み直しても同じ
    const again = sanitizeSave(JSON.parse(JSON.stringify(s)));
    expect(again.units).toEqual(s.units);
    expect(again.team).toEqual(s.team);
    // スキルポイントが足りなくなった個体は振り直し
    const over = sanitizeSave({ starRule: 2, units: [{ uid: 'u1', tank: 'vulcan', xp: 0, stars: 3, skills: { meteor: 5 } }] });
    expect(over.units.find((u) => u.uid === 'u1')!.skills).toEqual({});
    // 前の版（★1始まり）の個体データは、覚醒の回数を保って初期星へ
    const old = sanitizeSave({ units: [{ uid: 'u1', tank: 'storm_dragoon', xp: 0, stars: 2, skills: {} }] });
    expect(old.units.find((u) => u.uid === 'u1')!.stars).toBe(6);
  });
});
