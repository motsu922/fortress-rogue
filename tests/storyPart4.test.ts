import { existsSync, readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { STORY_FACES, storyFaceUrl } from '../src/data/portraits';
import { PART_NAME, STORY, partOf, storyStage } from '../src/data/story';
import { STAGE_DESIGN, storyMonsterLevel } from '../src/data/storyDesign';
import { BOSSES, ENEMY_ATTACKERS, ENEMY_SUPPORTS, TANKS, type TankId } from '../src/data/tanks';
import { LINK_BY_MONSTER } from '../src/data/links';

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
  it('第四部の新しい敵（DECISIONS 460）：元の魔物と同じ性能で、名前と絵だけ違う。自由対戦の抽選には入らない', () => {
    const pairs: [string, string][] = [
      ['dragonblood_soldier', 'orc_warrior'], ['earth_drake', 'troll'], ['thunder_wyvern', 'harpy'], ['dragon_hunter_archer', 'dark_elf_sniper'],
      ['dragonbone_warrior', 'skeleton_warrior'], ['dragonblood_shaman', 'goblin_shaman'], ['dragonblood_chief', 'orc_chief'],
      ['dragonblood_giant', 'cyclops'], ['dragonblood_hydra', 'hydra'], ['dragon_soulfire', 'wisp'],
    ];
    const units = JSON.parse(readFileSync('public/sprites/manifest.json', 'utf-8')).units;
    for (const [id, base] of pairs) {
      const d = TANKS[id as TankId];
      const b = TANKS[base as TankId];
      expect(d.storyOnly, id).toBe(true);
      expect(d.name).not.toBe(b.name);
      // 竜骨兵だけは、骸骨戦士の不死をやめた後も不死を残す（DECISIONS 649）
      const keep = id === 'dragonbone_warrior' ? ['reviveOnce', 'trait'] : [];
      for (const k of ['maxHp', 'firepower', 'armor', 'defense', 'moveRange', 'weapons', 'hitbox', 'barrel', 'regen', 'reviveOnce', 'flying', 'hoverHeight', 'intercept', 'auraGuard', 'rallyAura', 'boss', 'rarity', 'roleClass', 'trait'] as const) if (!keep.includes(k)) expect(d[k], `${id}.${k}`).toEqual(b[k]);
      // 頭の当たり（weakPoints）は絵ごとに頭の位置が違うので、それぞれの絵に合わせる（DECISIONS 474）
      expect(LINK_BY_MONSTER[id].kind, id).toBe(LINK_BY_MONSTER[base].kind);
      expect(units[id], id).toBeTruthy();
      expect(existsSync(`public/sprites/${units[id].file}`), id).toBe(true);
      expect(ENEMY_ATTACKERS.concat(ENEMY_SUPPORTS, BOSSES).some((m) => m.id === id), id).toBe(false);
    }
    // 第四部に元の魔物は残らない（ゴブリン弓兵・爆弾兵・盾兵だけそのまま）
    const used = new Set(stages.flatMap((s) => s.enemies.map((e) => e.id as string)));
    for (const [, base] of pairs) expect(used.has(base), base).toBe(false);
    for (const [id] of pairs) expect(used.has(id), id).toBe(true);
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
