import { describe, expect, it } from 'vitest';
import { CHEST_TIERS, EXPEDITION_REWARDS } from '../src/data/expeditionRewards';
import { LEGEND_LIST, PILOTS } from '../src/data/pilots';
import { newSave, sanitizeSave } from '../src/meta/collection';
import { chestOdds, featuredLegend, freshRewardState, grantClearReward, legendOdds, nextRewardState, rollClearReward } from '../src/meta/expeditionRewards';

const DAY = '2026-12-19';

describe('遠征の踏破の報酬（DECISIONS 473）', () => {
  it('目玉は伝説の装備で、地図の種で決まる', () => {
    const legends = new Set(LEGEND_LIST.map((p) => p.id));
    const seen = new Set<string>();
    for (let seed = 1; seed < 200; seed++) {
      const id = featuredLegend(seed);
      expect(legends.has(id)).toBe(true);
      expect(featuredLegend(seed)).toBe(id);
      seen.add(id);
    }
    expect(seen.size).toBe(LEGEND_LIST.length);
  });

  it('宝箱の確率は合計1。深度と連続踏破で金・虹が増え、上限で止まる', () => {
    const sum = (o: Record<string, number>) => Object.values(o).reduce((a, b) => a + b, 0);
    const C = EXPEDITION_REWARDS.chest;
    const d1 = chestOdds(1, 0);
    expect(d1).toEqual({ bronze: expect.closeTo(0.55, 6), silver: 0.3, gold: 0.12, rainbow: 0.03 });
    for (const [d, s] of [[1, 0], [5, 2], [30, 9]]) expect(sum(chestOdds(d, s))).toBeCloseTo(1, 9);
    expect(chestOdds(5, 0).gold).toBeCloseTo(0.16, 9);
    expect(chestOdds(99, 0).gold).toBeCloseTo(C.depthCap.gold, 9);
    expect(chestOdds(99, 0).rainbow).toBeCloseTo(C.depthCap.rainbow, 9);
    expect(chestOdds(1, 3).gold).toBeCloseTo(0.18, 9);
    expect(chestOdds(1, 99)).toEqual(chestOdds(1, C.streakMax));
    for (const t of CHEST_TIERS) expect(chestOdds(99, 99)[t]).toBeGreaterThanOrEqual(0);
  });

  it('同じ遠征・同じ記録なら同じ報酬。宝箱と伝説の出方はおおむね確率どおり', () => {
    const st = { ...freshRewardState(), firstClearDay: DAY };
    expect(rollClearReward(42, 1, st, DAY)).toEqual(rollClearReward(42, 1, st, DAY));
    const n = 20000;
    const count: Record<string, number> = {};
    let legend = 0;
    for (let seed = 1; seed <= n; seed++) {
      const r = rollClearReward(seed, 1, st, DAY);
      count[r.tier] = (count[r.tier] ?? 0) + 1;
      if (r.legend) {
        legend++;
        expect(r.legend).toBe(featuredLegend(seed));
      }
      expect(r.firstClearGems).toBe(0);
    }
    expect(count.bronze / n).toBeCloseTo(0.55, 1);
    expect(count.rainbow / n).toBeGreaterThan(0.02);
    expect(count.rainbow / n).toBeLessThan(0.04);
    expect(legend / n).toBeGreaterThan(0.13);
    expect(legend / n).toBeLessThan(0.17);
  });

  it('今日の初踏破：ダイヤが付き、宝箱は銀以上', () => {
    for (let seed = 1; seed < 300; seed++) {
      const r = rollClearReward(seed, 1, freshRewardState(), DAY);
      expect(r.firstClearGems).toBe(EXPEDITION_REWARDS.firstClearToday.gems);
      expect(r.tier).not.toBe('bronze');
      expect(r.gems).toBe((r.contents.gems ?? 0) + r.firstClearGems);
    }
  });

  it('伝説の天井：外れが続くと確定。当たれば数え直し。倒れたら連続踏破だけ0', () => {
    const pity = EXPEDITION_REWARDS.legend.pity;
    let st = { ...freshRewardState(), legendMiss: pity - 1 };
    expect(legendOdds(st).guaranteed).toBe(false);
    st = { ...st, legendMiss: pity };
    expect(legendOdds(st)).toMatchObject({ guaranteed: true, chance: 1 });
    const r = rollClearReward(7, 2, st, DAY);
    expect(r.legend).toBe(featuredLegend(7));
    expect(r.pity).toBe(true);
    const after = nextRewardState({ ...st, streak: 3 }, true, r, DAY);
    expect(after).toEqual({ streak: 4, legendMiss: 0, firstClearDay: DAY });
    const miss = nextRewardState({ streak: 1, legendMiss: 2, firstClearDay: DAY }, true, { ...r, legend: null, firstClearGems: 0 }, '2026-12-20');
    expect(miss).toEqual({ streak: 2, legendMiss: 3, firstClearDay: DAY });
    expect(nextRewardState({ streak: 4, legendMiss: 5 }, false, null, DAY)).toEqual({ streak: 0, legendMiss: 5 });
  });

  it('受け取り：金貨・ダイヤ・素材・装備（伝説の装備も）が入り、保存データに残る', () => {
    const save = newSave();
    const before = { coins: save.coins, gems: save.gems, gear: save.gear.length };
    const r = rollClearReward(7, 3, { streak: 0, legendMiss: EXPEDITION_REWARDS.legend.pity }, DAY);
    const got = grantClearReward(save, 7, 3, r);
    expect(save.coins).toBe(before.coins + r.contents.coins);
    expect(save.gems).toBe(before.gems + r.gems);
    expect(save.gear.length).toBe(before.gear + r.contents.gear.count + 1);
    expect(got.legend && PILOTS[got.legend.id].legend).toBe(true);
    for (const [k, v] of Object.entries(r.contents.materials)) expect(save.materials[k as keyof typeof save.materials]).toBeGreaterThanOrEqual(v);
    save.expeditionRewards = nextRewardState({ streak: 0, legendMiss: 0 }, true, r, DAY);
    const back = sanitizeSave(JSON.parse(JSON.stringify(save)));
    expect(back.expeditionRewards).toEqual(save.expeditionRewards);
    expect(sanitizeSave(JSON.parse(JSON.stringify({ ...save, expeditionRewards: 'x' }))).expeditionRewards).toBeUndefined();
  });
});
