import { expect, it } from 'vitest';
import { effectiveTankDef } from '../src/combat/loadout';
import { Battle } from '../src/core/battle';
import { passiveOf } from '../src/data/passives';
import { HERO_LIST, TANKS } from '../src/data/tanks';
import { newSave, sanitizeSave } from '../src/meta/collection';
import { buildDefense, sanitizeDefense } from '../src/meta/pvp';
import { raiseSkill, resetSkills, skillPointsLeft, xpForLevel } from '../src/meta/progression';

it('通常技とポイントを共有し、保存・守り編成・振り直しに反映する', () => {
  const save = newSave();
  const u = save.units[0];
  expect(raiseSkill(u, 'passive')).toBe(false);
  u.xp = xpForLevel(25);
  const points = skillPointsLeft(u);
  for (let i = 0; i < 4; i++) expect(raiseSkill(u, 'passive')).toBe(true);
  expect(raiseSkill(u, 'passive')).toBe(false);
  expect(raiseSkill(u, TANKS[u.tank].weapons[0])).toBe(true);
  expect(skillPointsLeft(u)).toBe(points - 5);
  expect(sanitizeSave(save).units[0].skills.passive).toBe(5);
  expect(sanitizeDefense(buildDefense(save))?.heroes[0].skills.passive).toBe(5);
  resetSkills(u);
  expect(skillPointsLeft(u)).toBe(points);
  expect(u.skills).toEqual({});
});

it('パッシブがない英雄にはポイントを使えない', () => {
  const u = newSave().units[0];
  u.tank = 'vulcan_titan';
  u.xp = xpForLevel(25);
  expect(passiveOf(TANKS[u.tank])).toBeNull();
  expect(raiseSkill(u, 'passive')).toBe(false);
});

it('Lv1は従来性能で、各段階で説明と実効値が変わる', () => {
  for (const d of HERO_LIST) {
    const at = (lv?: number) => effectiveTankDef(d.id, undefined, 0, 0, undefined, lv);
    expect(at(1)).toEqual(at());
    if (!passiveOf(d)) continue;
    for (let lv = 2; lv <= 5; lv++) {
      expect(passiveOf(d, lv)?.text, d.id).not.toBe(passiveOf(d, lv - 1)?.text);
      expect(at(lv), d.id).not.toEqual(at(lv - 1));
    }
  }
});

it('同じ英雄でも戦闘参加者ごとにかばう範囲が変わる', () => {
  const b = new Battle({ mode: 'vsAi', stageId: 'highland', seed: 13, units: [
    { tankId: 'guardian', team: 0, controller: 'human', name: '味方', skillLevels: { passive: 5 } },
    { tankId: 'guardian', team: 1, controller: 'ai', name: '敵', difficulty: 'normal' },
  ] });
  expect(b.coverRadius(b.tanks[0])).toBe(b.coverRadius(b.tanks[1]) + 20);
});
