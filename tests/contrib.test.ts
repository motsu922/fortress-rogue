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

describe('勝利画面の活躍とMVP', () => {
  it('連鎖は実際に減った敵HPを弾に効果を乗せた2人で分け、本人や別陣営を数えない', () => {
    const ledger = new ContribLedger();
    const party = [...units([100, 100, 101]), { id: 3, hp: 100, team: 0 }];
    ledger.onEvent({ type: 'turnStart', unitId: 0 }, party);
    party[2].hp = 0;
    // 発射者と同じ側の2人だけに配分。ダメージ通知より先に別の演出が来ても計上する。
    ledger.onEvent({ type: 'status', kind: 'wake', unitId: 2 }, party);
    ledger.onEvent({ type: 'damage', sourceId: 0, unitId: 2, amount: 500, hpAfter: 0, linkedBy: [0, 1, 2, 3] }, party);
    expect(ledger.performance([0, 1, 3])).toEqual([
      { id: 0, dealt: 101, prevented: 0, chain: 0, healed: 0, mvp: true },
      { id: 1, dealt: 0, prevented: 0, chain: 51, healed: 0, mvp: false },
      { id: 3, dealt: 0, prevented: 0, chain: 50, healed: 0, mvp: false },
    ]);
    expect(ledger.performance([2])[0].chain).toBe(0);
  });

  it('盾の残り・単なる被弾・味方への攻撃は加点せず、実際に守った仲間もMVPになれる', () => {
    const ledger = new ContribLedger();
    const party = units([100, 100, 100]);
    ledger.onEvent({ type: 'status', kind: 'shield', unitId: 0, sourceId: 1, value: 95 }, party);
    ledger.onEvent({ type: 'status', kind: 'shield', unitId: 0, sourceId: 2, value: -41 }, party);
    ledger.onEvent({ type: 'damage', sourceId: 0, unitId: 1, amount: 60, hpAfter: 40, linkedBy: [1] }, units([100, 40, 100]));
    ledger.onEvent({ type: 'damage', sourceId: 0, unitId: 2, amount: 40, hpAfter: 60 }, units([100, 40, 60]));
    expect(ledger.performance([0, 1])).toEqual([
      { id: 0, dealt: 40, prevented: 0, chain: 0, healed: 0, mvp: false },
      { id: 1, dealt: 0, prevented: 41, chain: 0, healed: 0, mvp: true },
    ]);
  });

  it('回復を使った人に再生と蘇生も加算し、自動復活と敵の回復は除く', () => {
    const c = new ContribLedger();
    const party = units([50, 50, 100]);
    const event = (e: { type: string; [key: string]: unknown }) => c.onEvent(e, party);
    event({ type: 'status', kind: 'encore', sourceId: 0, unitId: 1, value: 1 });
    event({ type: 'turnStart', unitId: 1 });
    event({ type: 'heal', unitId: 0, sourceId: 1, amount: 20 });
    event({ type: 'turnEnd', unitId: 1 });
    event({ type: 'status', kind: 'regen', unitId: 0, sourceId: 1, value: 2 });
    event({ type: 'heal', unitId: 0, sourceId: 0, amount: 8, regen: true });
    event({ type: 'heal', unitId: 0, sourceId: 0, amount: 5 });
    event({ type: 'heal', unitId: 2, sourceId: 0, amount: 90 });
    event({ type: 'revive', unitId: 0, sourceId: 0, hp: 100 });
    event({ type: 'revive', unitId: 0, sourceId: 1, hp: 30 });
    const rows = c.performance([0, 1]);
    expect(rows.map(r => r.healed)).toEqual([5, 58]);
    expect(rows[1].mvp).toBe(true);
    expect(c.totals().get(0)?.granted).toBe(20);
  });

  it('同点と1人編成でMVPは1人。結果を何度読んでも変わらない', () => {
    const ledger = new ContribLedger();
    expect(ledger.performance([1, 0]).map(r => r.mvp)).toEqual([true, false]);
    expect(ledger.performance([0])[0].mvp).toBe(true);
    expect(ledger.performance([1, 0]).map(r => r.mvp)).toEqual([true, false]);
  });
});
