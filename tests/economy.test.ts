import { describe, expect, it } from 'vitest';
import { Rng } from '../src/core/rng';
import { GACHA } from '../src/data/gacha';
import { GEAR_ENHANCE } from '../src/data/materials';
import { enhanceSpent } from '../src/meta/gear';
import { bankedGems, clearBonus, EXPEDITION, generateMap } from '../src/meta/expedition';
import type { RunState } from '../src/meta/expedition';
import { battleGems, battleReward } from '../src/meta/rewards';

/** 遠征1周を道なりに進んだときの金貨（戦闘・強敵・宝箱・ボス。商人と出来事は除く） */
function runIncome(seed: number, depth: number): number {
  const nodes = generateMap(seed);
  const rng = new Rng(seed + 7);
  const g = EXPEDITION.gold;
  const k = 1 + (depth - 1) * 0.25;
  let cur = nodes.filter((n) => n.floor === 0)[rng.int(0, 1)];
  let gold = 0;
  for (;;) {
    if (cur.kind === 'battle' || cur.kind === 'elite' || cur.kind === 'boss') gold += Math.round(((cur.kind === 'boss' ? g.boss : cur.kind === 'elite' ? g.elite : g.battle) + cur.floor * g.perFloor) * k);
    if (cur.kind === 'treasure') gold += g.treasure + cur.floor * g.perFloor;
    if (!cur.next.length) break;
    cur = nodes[cur.next[rng.int(0, cur.next.length - 1)]];
  }
  return gold;
}

describe('報酬のつり合い（ダイヤ＝召喚・金貨＝強化。DECISIONS 171・175）', () => {
  const avg = (depth: number) => {
    let t = 0;
    for (let s = 0; s < 400; s++) t += runIncome(500 + s, depth);
    return t / 400;
  };
  it('遠征1周（深度1）の踏破でちょうど10連1回ぶんのダイヤ。深いほど多い', () => {
    expect(clearBonus(1)).toBe(GACHA.costTen);
    expect(clearBonus(3)).toBeGreaterThan(clearBonus(1) * 1.3);
  });
  it('倒れたときのダイヤは進んだ分だけ・踏破より少ない', () => {
    const nodes = generateMap(1);
    const run = { depth: 1, nodes, current: null, over: 'defeat' } as unknown as RunState;
    expect(bankedGems(run)).toBe(0);
    const mid = nodes.find((n) => n.floor === 4)!;
    const g = bankedGems({ ...run, current: mid.id });
    expect(g).toBeGreaterThan(0);
    expect(g).toBeLessThan(clearBonus(1) * 0.3);
    expect(bankedGems({ ...run, over: 'victory' })).toBe(clearBonus(1));
  });
  it('自由戦闘の1勝（普通）のダイヤは遠征1周の 1/30〜1/10。負けは0', () => {
    const r = battleGems(true, 'normal') / clearBonus(1);
    expect(r).toBeGreaterThan(1 / 30);
    expect(r).toBeLessThan(1 / 10);
    expect(battleGems(false, 'hard')).toBe(0);
  });
  it('金貨：装備1つを +10 にするのは、遠征3〜5周か自由戦闘の5〜12勝ぶん', () => {
    let coins = 0;
    for (let p = 0; p < GEAR_ENHANCE.max; p++) coins += GEAR_ENHANCE.coinPerPlus * (p + 1);
    expect(enhanceSpent(GEAR_ENHANCE.max).stone).toBeGreaterThan(0);
    const runs = coins / avg(1);
    expect(runs).toBeGreaterThan(3);
    expect(runs).toBeLessThan(5);
    const wins = coins / battleReward(true, 'normal', 3, { perfectHits: 1, kills: 3 });
    expect(wins).toBeGreaterThan(5);
    expect(wins).toBeLessThan(12);
  });
});
