import { describe, expect, it } from 'vitest';
import { TANKS } from '../src/data/tanks';

describe('キャラ固有スキル', () => {
  it('名前は個人名、二つ名は epithet。移籍した3体の職業', () => {
    expect(TANKS.abyss_knight.name).toBe('ヴァルゼス');
    expect(TANKS.abyss_knight.epithet).toBe('深淵の黒騎士');
    expect(TANKS.storm_dragoon.base).toBe('storm');
    expect(TANKS.star_princess.base).toBe('vulcan');
    expect(TANKS.hood_sword.base).toBe('phantom');
  });

  it('セラフィナ：盾の肩代わり範囲が2倍', () => {
    expect(TANKS.seraph_knight.intercept).toBe(110);
    expect(TANKS.seraph_knight.interceptHeal).toBeCloseTo(0.08);
  });

  // ── ガチャのハズレ枠（R）4体 ──
  it('ハズレ枠は R で、限定ではない。素の性能は基本職より低い', () => {
    for (const id of ['rookie_guard', 'gambler', 'apprentice_mage', 'porter'] as const) {
      expect(TANKS[id].rarity).toBe('R');
      expect(TANKS[id].limited).toBe(false);
    }
    expect(TANKS.rookie_guard.maxHp).toBeLessThan(TANKS.guardian.maxHp);
    expect(TANKS.apprentice_mage.firepower).toBeLessThan(TANKS.vulcan.firepower);
  });

  describe('新しい仕組みのわざ（DECISIONS 134）', () => {

    it('1人のキャラの中で、同じわざが重ならない・全員3つ以内', () => {
      for (const t of Object.values(TANKS)) {
        if (t.monster || t.retired) continue;
        expect(new Set(t.weapons).size).toBe(t.weapons.length);
        expect(t.weapons.length).toBeLessThanOrEqual(3);
      }
    });
  });
});
