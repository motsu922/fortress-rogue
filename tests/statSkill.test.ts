import { describe, expect, it } from 'vitest';
import { HERO_LIST } from '../src/data/tanks';
import { statSkillText } from '../src/ui/skillInfo';

// ステータスで効くわざ（DECISIONS 439）
const NINE: Record<string, string> = {
  dragonblood: 'missingHp', crimson_sword: 'defense', abyss_knight: 'maxHp', porter: 'allyShield', phantom: 'moveSpeed',
  medic: 'targetMaxHp', twilight_priest: 'targetHp', quick_gunner: 'speed', anemone: 'summonHp',
};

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
});
