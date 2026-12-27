import { describe, expect, it } from 'vitest';
import { GEAR_MAIN } from '../src/data/gear';
import { GEAR_SLOTS, LEGEND_LIST, gearKindsOf } from '../src/data/pilots';
import { PILOTS } from '../src/data/pilots';
import type { PilotId } from '../src/data/pilots';
import { gearRarity, gearSetMods, mainValue, rollGear, uniqueInactive } from '../src/meta/gear';
import type { GearItem } from '../src/meta/gear';
import { Rng } from '../src/core/rng';

/** 伝説の装備（固有効果。DECISIONS 316） */
const item = (id: PilotId, uid = id): GearItem => ({ uid, id, lv: 1, q: 0.5, opts: [] });

describe('伝説の装備（DECISIONS 316）', () => {
  it('5種あり、普通のくじ（ドロップ・対戦・ショップ）には出ない', () => {
    expect(LEGEND_LIST.map((p) => p.id).sort()).toEqual(['l_holy', 'l_mask', 'l_monocle', 'l_musket', 'l_scythe']);
    for (const slot of GEAR_SLOTS) expect(gearKindsOf(slot).some((p) => p.legend)).toBe(false);
  });

  it('いつも SSR・固有効果の数値は固定（レベル・強化で伸びない）', () => {
    for (const p of LEGEND_LIST) {
      const g = rollGear(p.id, new Rng(1), 'x', undefined, 1);
      expect(gearRarity(g)).toBe('SSR');
      expect(mainValue({ ...g, lv: 5, plus: 10 })).toBe(GEAR_MAIN[p.id].max);
    }
  });

  it('固有効果は1人1つまで：武器 → 防具 → 装飾品の順で最初の1つだけ', () => {
    const scythe = item('l_scythe');
    const mask = item('l_mask');
    const m = gearSetMods([mask, scythe])!;
    expect(m.fx?.uKillCd).toBe(1);
    expect(m.fx?.uHeadStreak).toBeUndefined();
    expect(uniqueInactive(mask, [mask, scythe])).toBe(true);
    expect(uniqueInactive(scythe, [mask, scythe])).toBe(false);
    // 基礎性能（武器の攻撃力）は効く
    expect(m.firepowerMult).toBeGreaterThan(1);
  });
});

describe('伝説の装備の入手（DECISIONS 316）', () => {
  it('強い場所のボスだけが落とす', async () => {
    const { legendChance, GEAR_DROP } = await import('../src/meta/drops');
    expect(legendChance({ difficulty: 'hard', expeditionDepth: 7 }, false)).toBe(0);
    expect(legendChance({ difficulty: 'hard', expeditionDepth: 6 }, true)).toBe(0);
    expect(legendChance({ difficulty: 'hard', expeditionDepth: 7 }, true)).toBe(GEAR_DROP.legend);
    expect(legendChance({ difficulty: 'normal', event: { tier: 1 } }, true)).toBe(0);
    expect(legendChance({ difficulty: 'normal', event: { tier: 2 } }, true)).toBe(GEAR_DROP.legend);
    expect(legendChance({ difficulty: 'normal' }, true)).toBe(0);
  });
  it('伝説のくじは普通の落とし物を変えない・当たりは SSR の伝説', async () => {
    const { rollDrop } = await import('../src/meta/drops');
    let legends = 0;
    for (let s = 1; s <= 400; s++) {
      const a = rollDrop(s, 3, 'hard', true, 0, 0, 4, 0)!;
      const b = rollDrop(s, 3, 'hard', true, 0, 0, 4, 0.12)!;
      if (b.legend) {
        legends++;
        expect(PILOTS[b.id as keyof typeof PILOTS].legend).toBe(true);
        expect(b.rarity).toBe('SSR');
      } else expect(b).toEqual(a);
    }
    expect(legends).toBeGreaterThan(20);
    expect(legends).toBeLessThan(80);
  });
  it('闘技場：ダイヤモンド未満は伝説を持たず、以上はときどき1つだけ持つ', async () => {
    const { arenaGear } = await import('../src/meta/arena');
    const { Rng } = await import('../src/core/rng');
    const count = (rank: number) => {
      let n = 0;
      for (let s = 1; s <= 300; s++) {
        const k = arenaGear(new Rng(s), rank, 1).filter((g) => PILOTS[g.id].legend).length;
        expect(k).toBeLessThanOrEqual(1);
        n += k;
      }
      return n;
    };
    expect(count(3)).toBe(0);
    const n = count(4);
    expect(n).toBeGreaterThan(30);
    expect(n).toBeLessThan(100);
  });
});
