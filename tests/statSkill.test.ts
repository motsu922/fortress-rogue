import { describe, expect, it } from 'vitest';
import { Battle } from '../src/core/battle';
import { HERO_LIST, TANKS } from '../src/data/tanks';
import type { TankId } from '../src/data/tanks';
import { WEAPONS } from '../src/data/weapons';
import { statSkillText } from '../src/ui/skillInfo';

// ステータスで効くわざ（DECISIONS 439）
const NINE: Record<string, string> = {
  dragonblood: 'missingHp', crimson_sword: 'defense', abyss_knight: 'maxHp', porter: 'allyShield', phantom: 'moveSpeed',
  medic: 'targetMaxHp', twilight_priest: 'targetHp', quick_gunner: 'speed', anemone: 'summonHp',
};
const duel = (a: TankId, b: TankId) => new Battle({ seed: 3, stageId: 'meadow', mode: 'vsAi', units: [
  { tankId: a, team: 0, controller: 'ai', name: 'A' },
  { tankId: b, team: 1, controller: 'ai', name: 'B' },
] });

describe('ステータスで効くわざ（DECISIONS 439）', () => {
  it('9人だけが持ち、わざは本人のわざ。元にしたキャラから引き継がない', () => {
    for (const h of HERO_LIST) {
      const s = h.statSkill;
      if (NINE[h.id]) {
        expect(s?.kind, h.id).toBe(NINE[h.id]);
        expect(h.weapons, h.id).toContain(s!.weapon);
        expect(statSkillText(s, s!.weapon), h.id).not.toBe('');
      } else expect(s, h.id).toBeUndefined();
    }
  });

  it('相手の今のHP（エルド）は当てた威力に足す。カイエンは突撃に防御力', () => {
    const e = duel('twilight_priest', 'guardian');
    const lw = WEAPONS.life_drain.warhead;
    const base = lw.damage * e.firepowerOf(e.tanks[0]);
    expect(e.statHitMult(e.tanks[0], e.tanks[1], lw, 'life_drain')).toBeCloseTo(1 + (e.tanks[1].hp * TANKS.twilight_priest.statSkill!.mult) / base, 5);
    expect(e.statHitMult(e.tanks[0], e.tanks[1], lw, 'repair')).toBe(1);
    const b = duel('crimson_sword', 'storm');
    expect(b.statSkillFlat(b.tanks[0], TANKS.crimson_sword.statSkill!)).toBeCloseTo(b.defOf(b.tanks[0]).defense! * TANKS.crimson_sword.statSkill!.mult, 5);
  });

  it('リリィは相手より素早いときだけ連射が強い', () => {
    const slow = duel('quick_gunner', 'storm'); // ミントは手番の間 ×1.00
    const fast = duel('quick_gunner', 'medic'); // ノエルは ×0.90（リリィより速い）
    const wh = WEAPONS.triple_shot.warhead;
    expect(slow.statHitMult(slow.tanks[0], slow.tanks[1], wh, 'triple_shot')).toBe(TANKS.quick_gunner.statSkill!.mult);
    expect(fast.statHitMult(fast.tanks[0], fast.tanks[1], wh, 'triple_shot')).toBe(1);
  });

  it('アネモネの使い魔は最大HPで硬い・ほかの人形使いは変わらない', () => {
    const a = duel('anemone', 'storm');
    const t = duel('vulcan_titan', 'storm');
    const d = { hp: 700, damage: 120 };
    expect(a.turretStats(a.tanks[0], d).hp).toBe(Math.round(700 + a.tanks[0].maxHp * TANKS.anemone.statSkill!.mult));
    expect(t.turretStats(t.tanks[0], d).hp).toBe(700);
  });

  it('ガルドの逆鱗解放は減ったHPで大きくなる', () => {
    const b = duel('dragonblood', 'storm');
    const g = b.tanks[0];
    const s = TANKS.dragonblood.statSkill!;
    g.hp = g.maxHp - 1000;
    expect(b.statSkillFlat(g, s)).toBeCloseTo(1000 * s.mult, 5);
  });
});
