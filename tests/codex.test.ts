import { describe, expect, it } from 'vitest';
import { CODEX_MILESTONES } from '../src/data/codex';
import { claimMilestone, codexCount, codexOf, codexReadyCount, codexTotal, milestoneStatus, noteKills } from '../src/meta/codex';
import { sanitizeSave } from '../src/meta/collection';

const fresh = (units: string[]) => sanitizeSave({ version: 1, coins: 0, gems: 0, units: units.map((t, i) => ({ uid: `u${i}`, tank: t, xp: 0, stars: 1, skills: {} })), team: [], gear: [], materials: {} })!;

describe('図鑑', () => {
  it('手に入れた英雄を数え、手放しても図鑑には残る', () => {
    const s = fresh(['storm', 'guardian', 'medic', 'storm']);
    expect(s.souls).toEqual({ storm: 1 });
    expect(codexCount(s, 'hero')).toBe(3);
    s.units = [];
    expect(codexCount(s, 'hero')).toBe(3);
    expect(codexTotal('hero')).toBe(41); // グレン・セツナとシノを追加。479 でストーリーの専用キャラ4人（ザカール・ドラクス・バルド・オルガ）、480 で組み合わせの新キャラ4人を足した。練り直し中のキャラは図鑑から外す（DECISIONS 359・360。387 で10体、388・391・396 で2体ずつ戻した）
  });
  it('倒した魔物だけを数え、討伐数を足していく', () => {
    const s = fresh(['storm']);
    noteKills(s, ['goblin_archer', 'goblin_archer', 'storm', 'dragon']);
    const c = codexOf(s);
    expect(c.kills.goblin_archer).toBe(2);
    expect(c.kills.storm).toBeUndefined();
    expect(codexCount(s, 'monster')).toBe(2);
  });
  it('節目は届いたら1回だけ受け取れる', () => {
    const s = fresh(['storm', 'guardian', 'vulcan', 'phantom', 'medic']);
    const m = CODEX_MILESTONES.hero[0];
    expect(milestoneStatus(s, 'hero', m)).toBe('ready');
    expect(codexReadyCount(s)).toBe(1);
    const gems = s.gems;
    expect(claimMilestone(s, 'hero', 0)).toEqual(m.reward);
    expect(s.gems).toBe(gems + (m.reward.gems ?? 0));
    expect(milestoneStatus(s, 'hero', m)).toBe('claimed');
    expect(claimMilestone(s, 'hero', 0)).toBeNull();
    expect(claimMilestone(s, 'hero', 1)).toBeNull();
  });
  it('壊れた図鑑データは直して読む', () => {
    const s = sanitizeSave({ version: 1, coins: 0, gems: 0, units: [], team: [], gear: [], materials: {}, codex: { heroes: ['storm', 'nope', 3], kills: { goblin_archer: -2, troll: 3 }, claimed: 'x' } })!;
    const c = codexOf(s);
    expect(c.heroes).toEqual(['storm', 'guardian', 'medic']);
    expect(c.kills).toEqual({ troll: 3 });
    expect(c.claimed).toEqual([]);
  });
});
