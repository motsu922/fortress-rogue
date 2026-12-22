import { describe, expect, it } from 'vitest';
import { statusInfos } from '../src/ui/statusInfo';
import type { TankState } from '../src/core/types';

// DECISIONS 657：キャラをタップしたときの効果の説明
describe('かかっている効果の説明', () => {
  const unit = (extra: Partial<TankState>) => extra as TankState;
  it('何も無ければ空', () => {
    expect(statusInfos(unit({}))).toEqual([]);
  });
  it('バフとデバフを、頭上の印と同じアイコン・残りの回数つきで並べる', () => {
    const list = statusInfos(unit({
      poison: { turns: 2, damage: 40, sourceId: 1 },
      ward: 0.5,
      vuln: 0.3,
      buff: { attack: 1.25, actions: 1 },
      healBlock: 1,
    }));
    expect(list.map((i) => [i.mark, i.title, i.good])).toEqual([
      ['poison', '毒', false],
      ['ward', '守りの羽', true],
      ['vuln', '脆弱', false],
      ['buff', '攻撃アップ', true],
      [null, '回復封じ', false],
    ]);
    expect(list[0].desc).toBe('自分の手番のたびに 40ダメージ（あと2回）');
    expect(list[1].desc).toBe('次に受ける一撃が 50% に');
    expect(list[2].desc).toBe('次に受ける一撃が 130% に');
    expect(list[3].desc).toBe('攻撃力 ×1.25（あと1回の攻撃）');
  });
});
