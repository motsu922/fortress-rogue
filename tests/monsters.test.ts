import { describe, expect, it } from 'vitest';
import { ENEMY_ATTACKERS, ENEMY_SUPPORTS, MONSTER_LIST, TANK_LIST } from '../src/data/tanks';
import { poolOf } from '../src/meta/gacha';

describe('monsters (enemy-only units)', () => {
  it('are never in the gacha pool or the party roster', () => {
    const ids = new Set(MONSTER_LIST.map((m) => m.id));
    // 16体 ＋ 第四部の新しい敵10体（DECISIONS 460）＋ レア敵3体（DECISIONS 478）
    expect(ids.size).toBe(29);
    for (const t of TANK_LIST) expect(ids.has(t.id)).toBe(false);
    for (const e of poolOf('tank')) expect(ids.has(e.id as never)).toBe(false);
  });

  it('cover the enemy roles: attackers and supports (heal/rally)', () => {
    expect(ENEMY_ATTACKERS.map((m) => m.id).sort()).toEqual(['dark_elf_sniper', 'goblin_archer', 'goblin_bomber', 'harpy', 'necromancer', 'orc_warrior', 'skeleton_warrior']);
    const supportWeapons = ENEMY_SUPPORTS.flatMap((m) => m.weapons);
    for (const w of ['repair', 'rally'] as const) expect(supportWeapons).toContain(w);
    // 飛ぶ魔物はハーピーと鬼火の精だけ（DECISIONS 163）。第四部の雷の子竜・竜の魂火はその色違い（DECISIONS 460）
    expect(MONSTER_LIST.filter((m) => m.flying).map((m) => m.id).sort()).toEqual(['dragon_soulfire', 'harpy', 'thunder_wyvern', 'wisp']);
    for (const m of MONSTER_LIST) {
      // ゴブリン盾兵は構えを外して2つ（DECISIONS 378）
      expect(m.weapons, m.id).toHaveLength(m.id === 'goblin_shield' ? 2 : 3);
      expect(m.weakPoints.length).toBeGreaterThan(0);
      for (const w of m.weapons) expect(m.weaponNames?.[w]).toBeTruthy();
    }
  });
});

describe('大型ボス', () => {
  it('竜・単眼の巨人・水晶ゴーレム・ヒュドラの4体。どれも動かず、弱点がある', async () => {
    const { BOSSES } = await import('../src/data/tanks');
    expect(BOSSES.map((b) => b.id).sort()).toEqual(['cyclops', 'dragon', 'golem', 'hydra']);
    for (const b of BOSSES) {
      expect(b.moveRange).toBe(0);
      expect(b.weakPoints.length).toBeGreaterThan(0);
      expect(b.maxHp).toBeGreaterThanOrEqual(5000);
    }
  });
});

describe('大型ボスの弱点', () => {
  it('弱点（頭・目・首）はすべて体の当たり判定の中にある（弾が頭だけに当たっても素通りしない）', async () => {
    const { BOSSES } = await import('../src/data/tanks');
    for (const b of BOSSES) {
      for (const w of b.weakPoints) {
        expect(Math.abs(w.x) <= b.hitbox.w / 2 && Math.abs(w.x + w.w) <= b.hitbox.w / 2 + 1, `${b.id} x`).toBe(true);
        expect(w.y >= -b.hitbox.h - 1, `${b.id} y`).toBe(true);
      }
    }
  });
});
