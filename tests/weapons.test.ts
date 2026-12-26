import { describe, expect, it } from 'vitest';
import { TANK_LIST } from '../src/data/tanks';

describe('signature weapons', () => {

  it('every tank has 3 weapons including a unique signature weapon (except Storm)', () => {
    // 騎士（剣士の性能）は盾・特攻の2つ（弾を撃たない）。カイエンは紅蓮の薙ぎ払いが増えて3つ（DECISIONS 134）。
    // からくり系は攻撃が使い魔だけなので、使い魔を置くわざと守り・強化の2つ（DECISIONS 286）
    // 盾を構えるわざは廃止（DECISIONS 378）：トトは特攻だけ
    // マリオネッタは操り糸が増えて3つ（DECISIONS 385）
    // アルト（騎士）は誓いの盾が増えて3つ（DECISIONS 438）
    // 組み合わせで活きる新しい4人は、攻撃と固有スキルの2つ（DECISIONS 480）。マグナ・レオナは3つ目を足した（DECISIONS 497）
    // ヒバナに夜空の千輪を追加。
    const two = ['anemone', 'clock_tinker'];
    const one = ['rookie_guard'];
    for (const t of TANK_LIST) expect(t.weapons, t.id).toHaveLength(one.includes(t.id) ? 1 : two.includes(t.id) ? 2 : 3);
    const sigs = TANK_LIST.filter((t) => t.id !== 'storm' && !t.limited).map((t) => t.weapons[1]);
    expect(new Set(sigs).size).toBeGreaterThanOrEqual(6); // 騎士と盗賊はどちらも跳躍
  });
});
