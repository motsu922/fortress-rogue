import { describe, expect, it } from 'vitest';
import { Rng } from '../src/core/rng';
import { GACHA } from '../src/data/gacha';
import { clearBonus, EXPEDITION, generateMap } from '../src/meta/expedition';
import { battleReward } from '../src/meta/rewards';

/** 遠征1周を道なりに進んだときの金貨（戦闘・強敵・宝箱・ボス。商人と出来事は除く）＋踏破の報酬 */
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
  return gold + clearBonus(depth);
}

describe('報酬のつり合い（DECISIONS 171）', () => {
  const avg = (depth: number) => {
    let t = 0;
    for (let s = 0; s < 400; s++) t += runIncome(500 + s, depth);
    return t / 400;
  };
  it('遠征1周（深度1）でおよそ10連1回ぶん。深いほど多い', () => {
    const d1 = avg(1);
    expect(d1).toBeGreaterThan(GACHA.costTen * 0.95);
    expect(d1).toBeLessThan(GACHA.costTen * 1.35);
    expect(avg(3)).toBeGreaterThan(d1 * 1.3);
  });
  it('自由戦闘の1勝（普通・敵3体）は遠征1周のおよそ 1/3', () => {
    const win = battleReward(true, 'normal', 3, { perfectHits: 1, kills: 3 });
    const ratio = win / avg(1);
    expect(ratio).toBeGreaterThan(0.25);
    expect(ratio).toBeLessThan(0.45);
  });
});
