import { describe, expect, it } from 'vitest';
import { ContribLedger, ROOT_SHARE } from '../src/core/contrib';

// 0,1 が味方（陣営0）、2 が敵（陣営1）
const units = (hp: number[]) => hp.map((h, i) => ({ id: i, team: i < 2 ? 0 : 1, hp: h }));

describe('貢献度の記録（DECISIONS 361）', () => {
  it('与ダメージは倒し切った余りを数えない', () => {
    const c = new ContribLedger();
    c.onEvent({ type: 'turnStart', unitId: 0 }, units([100, 100, 50]));
    c.onEvent({ type: 'damage', unitId: 2, sourceId: 0, amount: 80, hpAfter: 0 }, units([100, 100, 0]));
    expect(c.totals().get(0)!.dealt).toBe(50);
  });

  it('強化の取り分は掛けた人へ移り、受け手から引かれる（重なりは掛かった順）', () => {
    const c = new ContribLedger();
    c.onEvent({ type: 'buff', unitId: 0, sourceId: 1 }, units([100, 100, 1000]));
    c.noteFactors(2, [
      { id: 1, m: 1.5 },
      { id: 1, m: 2 },
    ]);
    c.onEvent({ type: 'damage', unitId: 2, sourceId: 0, amount: 300, hpAfter: 700 }, units([100, 100, 700]));
    const t = c.totals();
    expect(t.get(0)!.dealt).toBeCloseTo(100);
    expect(t.get(1)!.buff).toBeCloseTo(200);
    expect(t.get(0)!.dealt + t.get(1)!.buff).toBeCloseTo(300);
  });

  it('軽減で防いだ分は、受ける前の HP を超えない', () => {
    const c = new ContribLedger();
    c.onEvent({ type: 'turnStart', unitId: 2 }, units([60, 100, 100]));
    c.noteFactors(0, [{ id: 1, m: 0.5 }]);
    c.onEvent({ type: 'damage', unitId: 0, sourceId: 2, amount: 50, hpAfter: 10 }, units([10, 100, 100]));
    // 軽減がなければ 100 受けたが、HP は 60 しかなかったので防いだのは 10
    expect(c.totals().get(1)!.prevented).toBeCloseTo(10);
  });

  it('回復は同じ陣営だけ・盾の肩代わりは盾を張った人へ', () => {
    const c = new ContribLedger();
    const u = units([50, 100, 100]);
    c.onEvent({ type: 'heal', unitId: 0, sourceId: 1, amount: 30 }, u);
    c.onEvent({ type: 'status', unitId: 0, sourceId: 1, kind: 'shield', value: 40 }, u);
    c.onEvent({ type: 'status', unitId: 0, sourceId: 2, kind: 'shield', value: -25 }, u);
    const r = c.totals().get(1)!;
    expect(r.healed).toBe(30);
    expect(r.prevented).toBe(25);
  });

  it('眠りで飛ばした手番・移動封じを、その敵の1手番の平均与ダメージで換算する', () => {
    const c = new ContribLedger();
    const u = units([500, 500, 500]);
    c.onEvent({ type: 'turnStart', unitId: 2 }, u);
    c.onEvent({ type: 'damage', unitId: 0, sourceId: 2, amount: 120, hpAfter: 380 }, units([380, 500, 500]));
    c.onEvent({ type: 'status', unitId: 2, sourceId: 1, kind: 'sleep', value: 1 }, u);
    c.onEvent({ type: 'turnStart', unitId: 2 }, u);
    c.onEvent({ type: 'status', unitId: 2, sourceId: 2, kind: 'sleep', value: 0 }, u);
    c.onEvent({ type: 'status', unitId: 2, sourceId: 0, kind: 'root', value: 1 }, u);
    c.rooted(2);
    const t = c.totals();
    expect(t.get(1)!.denied).toBeCloseTo(120);
    expect(t.get(0)!.denied).toBeCloseTo(120 * ROOT_SHARE);
  });

  it('もう一度の手番で出した働きは、与えた人に入る（受け手には入らない）', () => {
    const c = new ContribLedger();
    const u = units([100, 100, 1000]);
    c.onEvent({ type: 'status', unitId: 0, sourceId: 1, kind: 'encore', value: 1 }, u);
    c.onEvent({ type: 'turnStart', unitId: 0 }, u);
    c.onEvent({ type: 'damage', unitId: 2, sourceId: 0, amount: 90, hpAfter: 910 }, units([100, 100, 910]));
    c.onEvent({ type: 'turnEnd', unitId: 0 }, u);
    c.onEvent({ type: 'turnStart', unitId: 0 }, u);
    c.onEvent({ type: 'damage', unitId: 2, sourceId: 0, amount: 10, hpAfter: 900 }, units([100, 100, 900]));
    const t = c.totals();
    expect(t.get(1)!.granted).toBe(90);
    expect(t.get(0)!.dealt).toBe(10);
  });

  it('落として倒したら、残っていた HP を最後に当てた人へ', () => {
    const c = new ContribLedger();
    c.onEvent({ type: 'damage', unitId: 2, sourceId: 0, amount: 30, hpAfter: 70 }, units([100, 100, 70]));
    c.onEvent({ type: 'destroyed', unitId: 2, cause: 'fall' }, units([100, 100, 70]));
    expect(c.totals().get(0)!.dealt).toBe(100);
  });
});
