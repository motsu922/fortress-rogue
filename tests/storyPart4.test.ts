import { existsSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { STORY_FACES, storyFaceUrl } from '../src/data/portraits';
import { PART_NAME, STORY, partOf, storyStage } from '../src/data/story';
import { STAGE_DESIGN, storyMonsterLevel } from '../src/data/storyDesign';
import { TANKS } from '../src/data/tanks';

describe('第四部「竜血の誓い」（10〜12章、DECISIONS 459）', () => {
  const part4 = STORY.filter((c) => partOf(c) === 4);
  const stages = part4.flatMap((c) => c.stages);
  it('10〜12章が6ステージずつ、最後はボス', () => {
    expect(part4.map((c) => c.id)).toEqual([10, 11, 12]);
    for (const c of part4) {
      expect(c.stages.map((s) => s.id)).toEqual([1, 2, 3, 4, 5, 6].map((n) => `${c.id}-${n}`));
      expect(c.stages[5].boss).toBe(true);
    }
    expect(PART_NAME[4].title).toBe('第四部');
  });
  it('どのステージにも会話とステージの作りがある', () => {
    for (const s of stages) {
      expect(s.before.length, s.id).toBeGreaterThan(0);
      expect(s.after.length, s.id).toBeGreaterThan(0);
      expect(STAGE_DESIGN[s.id], s.id).toBeTruthy();
    }
  });
  it('話し手は実在のキャラか語り。名前つきの語りは声だけの老竜。1行50字まで', () => {
    const ids = new Set<string>(Object.keys(TANKS));
    for (const s of stages) {
      for (const e of s.enemies) expect(ids.has(e.id), `${s.id} ${e.id}`).toBe(true);
      for (const l of [...s.before, ...s.after]) {
        if (l.who === 'narr') {
          if (l.name) expect(l.name).toBe('老竜の声');
        } else expect(ids.has(l.who), l.who).toBe(true);
        expect(l.text.length, l.text).toBeLessThanOrEqual(50);
      }
    }
  });
  it('主人公はカイエン。フリージアは 10-3 の後で仲間に', () => {
    const lines = stages.flatMap((s) => [...s.before, ...s.after]);
    const count = (id: string) => lines.filter((l) => l.who === id).length;
    expect(count('crimson_sword')).toBeGreaterThan(count('guardian'));
    expect(storyStage('10-3')!.joins).toBe('frost_witch');
  });
  it('ドラクスは敵だけのキャラで、影盾の騎士と同じ性能。立ち絵と戦闘の絵がある', () => {
    const d = TANKS.drax;
    const g = TANKS.shadow_guard;
    expect(d.enemyOnly).toBe(true);
    for (const k of ['maxHp', 'firepower', 'armor', 'moveRange', 'weapons', 'auraGuard', 'projectile'] as const) expect(d[k], k).toEqual(g[k]);
    expect(existsSync('public/sprites/drax.png')).toBe(true);
    expect(STORY_FACES).toContain('drax');
    expect(existsSync(`public/${storyFaceUrl('drax')}`)).toBe(true);
    const dx = stages.flatMap((s) => [...s.before, ...s.after]).filter((l) => l.who === 'drax');
    expect(dx.length).toBeGreaterThan(0);
    for (const l of dx) expect(l.face).toBe('drax');
    expect(stages.filter((s) => s.enemies.some((e) => e.id === 'drax')).map((s) => s.id)).toEqual(['11-5', '12-5']);
  });
  it('10〜12章に扉絵があり、エンディングの絵が入っている', () => {
    expect(part4.map((c) => c.art)).toEqual(['ch10', 'ch11', 'ch12']);
    for (const id of ['ch10', 'ch11', 'ch12', 'ev_ending4']) expect(existsSync(`public/story/${id}.webp`), id).toBe(true);
    const cgs = stages.flatMap((s) => [...s.before, ...s.after].map((l) => l.cg)).filter(Boolean);
    for (const id of ['ch10', 'ch11', 'ch12', 'ev_ending4']) expect(cgs, id).toContain(id);
  });
  it('魔物のレベルは章ごとに上がる', () => {
    expect(storyMonsterLevel('10-1')).toBeGreaterThan(storyMonsterLevel('9-1'));
    expect(storyMonsterLevel('12-1')).toBeGreaterThan(storyMonsterLevel('11-1'));
  });
  it('第四部で終わる', () => {
    const last = part4[2].stages[5].after;
    expect(last[last.length - 1].text).toBe('アーチクロニクル 第四部 完。');
  });
});
