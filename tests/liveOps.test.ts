import { it, expect } from 'vitest';
import { newSave, sanitizeSave } from '../src/meta/collection';
import { activeOps, applyGift, campaignValid, conflict, type Campaign } from '../src/meta/liveOps';
import { advanceTraining, setTraining } from '../src/meta/training';
import { recordEvent } from '../src/meta/events';
import { rollDrop } from '../src/meta/drops';
import { xpForLevel } from '../src/meta/progression';
const hour = 3600000;
const c: Campaign = {
  id: '23456789-1111-4432-9555-123456789abc',
  title: 'お祭り',
  body: '',
  event: 'dragon_lair',
  start: hour * 2,
  end: hour * 6,
  xp: 1.5,
  insight: 2,
  drop: 2,
  send: true,
};
function train() {
  const s = newSave();
  setTraining(s, 0, s.units[0].uid, 0, 423);
  return s;
}
it('開催境界と競合判定', () => {
  expect(campaignValid(c)).toBe(true);
  expect(campaignValid({ ...c, insight: Infinity })).toBe(false);
  expect(activeOps([c], c.start).drop).toBe(2);
  expect(activeOps([c], c.end).drop).toBe(1);
  expect(conflict(c, c)).toBe(true);
  expect(conflict(c, { ...c, start: c.end, end: c.end + hour })).toBe(false);
});
it('開催中の4時間だけ1.5倍で8時間が10時間分になる', () => {
  const a = train(),
    b = train();
  advanceTraining(a, 8 * hour, [c]);
  advanceTraining(b, 10 * hour);
  expect(a.units[0].xp).toBe(b.units[0].xp);
  expect(a.units[0].xp).toBeGreaterThan(0);
});
it('複数回の清算と途中セーブをしても同じ閃きになる', () => {
  const a = train();
  let b = train();
  const ops = [{ ...c, start: 1, end: 300 * hour, insight: 5 }];
  advanceTraining(a, 330 * hour, ops);
  for (let t = 1; t <= 330; t++) {
    advanceTraining(b, t * hour, ops);
    if (t === 40 || t === 75) b = sanitizeSave(b);
  }
  expect(a.units[0].xp).toBe(xpForLevel(30));
  expect(a.training).toEqual(b.training);
  expect(a.training!.heroes[0].insight).toBeDefined();
});
it('週替わりと限定報酬をそれぞれ一度だけ受け取る', () => {
  const s = newSave();
  expect(recordEvent(s, 1, 0, true, 1).reward).toBeTruthy();
  expect(recordEvent(s, 1, 0, true, 2, c.id).reward).toBeTruthy();
  expect(recordEvent(sanitizeSave(s), 1, 0, true, 2, c.id).reward).toBeNull();
  expect(recordEvent(s, 1, 0, true, 1).reward).toBeNull();
});
it('添付の無償ダイヤを再起動後に二重付与しない', () => {
  const s = newSave(),
    before = s.gems,
    g = { gems: 300, coins: 0, stone: 3 };
  expect(applyGift(s, c.id, g)).toBe(true);
  const b = sanitizeSave(s);
  expect(applyGift(b, c.id, g)).toBe(false);
  expect(b.gems).toBe(before + 300);
});
it('装備の確定枠と既に当たっていた品を維持する', () => {
  for (let seed = 0; seed < 100; seed++) {
    const drop = (boss: boolean, n: number) => rollDrop(seed, 3, 'normal', boss, 0, 0, 1, 0, '1-1', n);
    expect(drop(true, 1)).toEqual(drop(true, 3));
    expect(drop(false, 3)).not.toBeNull();
    if (drop(false, 1)) expect(drop(false, 1)).toEqual(drop(false, 3));
  }
});
