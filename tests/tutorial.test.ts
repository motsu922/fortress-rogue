import { describe, expect, it } from 'vitest';
import { newSave, sanitizeSave } from '../src/meta/collection';
import { recordStory } from '../src/meta/story';
import { tutBegin, tutDue, tutFinish, tutState } from '../src/meta/tutorial';
import { Rng } from '../src/core/rng';

describe('はじめての案内（ストーリー1章）', () => {
  it('段は1章のステージの前に1つずつ出る', () => {
    const s = newSave();
    expect(tutDue(s, 'levelup', '1-1')).toBe(false);
    expect(tutDue(s, 'levelup', '1-2')).toBe(true);
    recordStory(s, '1-1', 1);
    recordStory(s, '1-2', 1); // 魔法使いが加わる
    expect(tutDue(s, 'levelup', '1-2')).toBe(false); // 1-2 をクリア済みなら出さない
    expect(tutDue(s, 'team', '1-3')).toBe(true);
    expect(tutDue(s, 'equip', '1-4')).toBe(true);
    expect(tutDue(s, 'gacha')).toBe(false);
    recordStory(s, '1-3', 1);
    recordStory(s, '1-4', 1);
    recordStory(s, '1-5', 1);
    expect(tutDue(s, 'gacha')).toBe(true);
    tutFinish(s, 'gacha');
    expect(tutDue(s, 'gacha')).toBe(false);
  });

  it('魔法使いがいなければ編成の案内は出ない', () => {
    const s = newSave();
    expect(tutDue(s, 'team', '1-3')).toBe(false);
  });

  it('贈り物は1回だけ', () => {
    const s = newSave();
    const rng = new Rng(1);
    const n = s.gear.length;
    const a = tutBegin(s, 'equip', rng);
    expect(a.given).toBe(true);
    expect(s.gear.length).toBe(n + 1);
    expect(s.gear.find((g) => g.uid === a.gearUid)?.id).toBe('mina');
    expect(tutBegin(s, 'equip', rng).given).toBe(false);
    expect(s.gear.length).toBe(n + 1);
    tutBegin(s, 'levelup', rng);
    expect(s.materials.book_s).toBe(3);
    const gems = s.gems;
    tutBegin(s, 'gacha', rng);
    expect(s.gems).toBe(gems + 100);
  });

  it('古いセーブ（battle: true）を読める', () => {
    const s = sanitizeSave({ ...newSave(), tutorial: { battle: true, levelup: 1, team: 'x' } });
    expect(tutState(s, 'battle')).toBe(2);
    expect(tutState(s, 'levelup')).toBe(1);
    expect(tutState(s, 'team')).toBe(0);
  });
});
