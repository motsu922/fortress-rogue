import { expect, test } from 'vitest';
import { Rng } from '../src/core/rng';
import { addGear, addUnit, newSave, sanitizeSave, sellGear, sellSelectedGear } from '../src/meta/collection';

test('一括売却の対象に使用中・ロック・消失・重複が一つでもあれば何も売らない', () => {
  const s = newSave();
  const free = addGear(s,'mina',new Rng(3));
  const lock = addGear(s,'crow',new Rng(4));
  lock.lock = true;
  const before = structuredClone(s);
  for (const uid of ['g1',lock.uid,'missing',free.uid]) {
    expect(sellSelectedGear(s,[free.uid,uid])).toBe(0);
    expect(s).toEqual(before);
  }
});

test('一括売却は個別と同じ金貨・強化素材を返し、再度の売却は無効', () => {
  const s = newSave();
  const a = addGear(s,'mina',new Rng(2));
  const b = addGear(s,'crow',new Rng(3));
  a.plus=7;
  const one = structuredClone(s);
  const expected = sellGear(one,a.uid) + sellGear(one,b.uid);
  expect(expected).toBeGreaterThan(0);
  expect(sellSelectedGear(s,[a.uid,b.uid])).toBe(expected);
  expect(sellSelectedGear(s,[a.uid,b.uid])).toBe(0);
  expect(s).toEqual(one);
});

test('新規入手だけをNEWとし、保存と復元を経ても既読の重複英雄は魂だけになる', () => {
  const s = newSave();
  const hero = addUnit(s,'shino');
  const gear = addGear(s,'mina',new Rng(9));
  const restored = sanitizeSave(JSON.parse(JSON.stringify(s)));
  const u = restored.units.find(t=>t.uid===hero.uid)!;
  expect(u.isNew).toBe(true);
  expect(restored.gear.find(t=>t.uid===gear.uid)?.isNew).toBe(true);
  expect(restored.gear[0].isNew).toBeFalsy();
  delete u.isNew;
  expect(addUnit(restored,'shino').isNew).toBeFalsy();
  expect(restored.souls?.shino).toBe(1);
});
