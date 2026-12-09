import { describe, expect, it } from 'vitest';
import { isAutoUnit, newSave, sanitizeSave, setAutoUnit } from '../src/meta/collection';

describe('キャラごとの手動／オート（DECISIONS 335）', () => {
  it('個体ごとにオンオフでき、セーブに残る', () => {
    const s = newSave();
    const [a, b] = s.units;
    expect(isAutoUnit(s, a.uid)).toBe(false);
    setAutoUnit(s, a.uid, true);
    expect(isAutoUnit(s, a.uid)).toBe(true);
    expect(isAutoUnit(s, b.uid)).toBe(false);
    const back = sanitizeSave(JSON.parse(JSON.stringify(s)));
    expect(isAutoUnit(back, a.uid)).toBe(true);
    setAutoUnit(back, a.uid, false);
    expect(isAutoUnit(back, a.uid)).toBe(false);
    expect(back.autoUnits).toBeUndefined();
  });
  it('持っていない個体・おかしな値は読み込みで消える', () => {
    const s = newSave();
    setAutoUnit(s, 'nope', true);
    expect(s.autoUnits).toBeUndefined();
    const back = sanitizeSave({ ...JSON.parse(JSON.stringify(s)), autoUnits: [s.units[0].uid, 'u999', 3, s.units[0].uid] });
    expect(back.autoUnits).toEqual([s.units[0].uid]);
  });
});
