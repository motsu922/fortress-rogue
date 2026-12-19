import { describe, expect, it } from 'vitest';
import { Battle } from '../src/core/battle';
import { planAiAction } from '../src/ai/ai';
import { Rng } from '../src/core/rng';
import { ENEMY_ATTACKERS, ENEMY_SUPPORTS, MONSTER_LIST, TANK_LIST, TANKS } from '../src/data/tanks';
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

  it('a party of adventurers can fight a monster pack to a finish', () => {
    const b = new Battle({
      seed: 5,
      stageId: 'canyon',
      mode: 'vsAi',
      units: [
        { tankId: 'storm', team: 0, controller: 'ai', name: 'P1' },
        { tankId: 'vulcan', team: 0, controller: 'ai', name: 'P2' },
        { tankId: 'phantom', team: 0, controller: 'ai', name: 'P3' },
        { tankId: 'goblin_archer', team: 1, controller: 'ai', name: 'E1' },
        { tankId: 'orc_warrior', team: 1, controller: 'ai', name: 'E2' },
        { tankId: 'goblin_shaman', team: 1, controller: 'ai', name: 'E3' },
      ],
    });
    const rng = new Rng(2);
    let guard = 0;
    while (b.phase !== 'over' && guard++ < 300) {
      while (b.phase !== 'aiming' && (b.phase as string) !== 'over') b.step();
      if ((b.phase as string) === 'over') break;
      const p = planAiAction(b, b.activeId, 'hard', rng, false);
      if (p.shot) {
        b.apply({ type: 'weapon', weaponId: p.shot.weaponId });
        b.apply({ type: 'face', facing: p.shot.facing });
        b.apply({ type: 'aim', angle: p.shot.angle });
        b.apply({ type: 'power', power: p.shot.power });
        b.apply({ type: 'fire' });
      } else b.apply({ type: 'endTurn' });
      b.step();
    }
    expect(b.phase).toBe('over');
    expect(b.tanks.filter((t) => TANKS[t.defId].monster)).toHaveLength(3);
  }, 120000);

  it('the dragon boss spawns grounded on its plateau, away from its minions, and can attack', () => {
    const b = new Battle({
      seed: 7,
      stageId: 'lair',
      mode: 'vsAi',
      stageScale: 1.25,
      units: [
        { tankId: 'storm', team: 0, controller: 'ai', name: 'P1' },
        { tankId: 'vulcan', team: 0, controller: 'ai', name: 'P2' },
        { tankId: 'medic', team: 0, controller: 'ai', name: 'P3' },
        { tankId: 'dragon', team: 1, controller: 'ai', name: 'BOSS' },
        { tankId: 'goblin_archer', team: 1, controller: 'ai', name: 'E2' },
        { tankId: 'goblin_shaman', team: 1, controller: 'ai', name: 'E3' },
      ],
    });
    for (let i = 0; i < 600; i++) b.step();
    const boss = b.tanks[3];
    expect(boss.alive).toBe(true);
    expect(boss.fellOut).toBe(false);
    expect(TANKS.dragon.boss).toBe(true);
    for (const m of [b.tanks[4], b.tanks[5]]) expect(Math.abs(m.x - boss.x)).toBeGreaterThan(TANKS.dragon.hitbox.w / 2);
    for (const p of b.tanks.slice(0, 3)) expect(Math.abs(p.x - boss.x)).toBeGreaterThan(400);
    const plan = planAiAction(b, boss.id, 'normal', new Rng(1), false);
    expect(plan.shot).not.toBeNull();
    expect(plan.shot!.selfDamage).toBe(0);
  }, 60000);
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
