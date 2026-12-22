import { describe, expect, it } from 'vitest';
import { BattleLogModel, LOG_MAX_LINES, logLineOf, type LogContext } from '../src/ui/battleLog';
import type { BattleEvent } from '../src/core/types';

// DECISIONS 647：左下の戦闘ログ
const names = ['ロッテ', 'ジーク', '紫晶竜', 'スライム'];
const ctx: LogContext = {
  name: (id) => names[id] ?? '？',
  ally: (id) => id <= 1,
  mob: (id) => id === 3,
  weaponName: () => '炎の矢',
};
const dmg = (tick: number, sourceId: number, unitId: number, amount: number, hitType: 'blast' | 'weak' = 'blast'): BattleEvent =>
  ({ type: 'damage', tick, unitId, sourceId, amount, hitType, x: 0, y: 0, hpAfter: 100 });

describe('戦闘ログ', () => {
  it('出来事を1行の文字にする', () => {
    expect(logLineOf({ type: 'turnStart', tick: 0, unitId: 0, wind: 0, turn: 3 }, ctx)?.text).toBe('── ターン3　ロッテの番 ──');
    expect(logLineOf({ type: 'fire', tick: 0, unitId: 0, weaponId: 'normal', x: 0, y: 0, angle: 30, power: 50, facing: 1 }, ctx)?.text).toBe('ロッテの「炎の矢」');
    expect(logLineOf(dmg(1, 0, 2, 120, 'weak'), ctx)).toEqual({ text: 'ロッテ → 紫晶竜に 120ダメージ　クリティカル！', kind: 'hit' });
    expect(logLineOf(dmg(1, 2, 1, 80), ctx)?.kind).toBe('hurt');
    expect(logLineOf({ type: 'destroyed', tick: 2, unitId: 2, cause: 'hp', x: 0, y: 0 }, ctx)?.text).toBe('紫晶竜を倒した！');
    expect(logLineOf({ type: 'destroyed', tick: 2, unitId: 1, cause: 'fall', x: 0, y: 0 }, ctx)?.text).toBe('ジークが落ちた');
    expect(logLineOf({ type: 'battleEnd', tick: 3, result: 'victory' }, ctx)?.text).toBe('勝利！');
  });

  it('群れの雑魚と、狙いの操作などの細かな出来事は出さない', () => {
    expect(logLineOf(dmg(1, 0, 3, 50), ctx)).toBeNull();
    expect(logLineOf({ type: 'destroyed', tick: 2, unitId: 3, cause: 'hp', x: 0, y: 0 }, ctx)).toBeNull();
    expect(logLineOf({ type: 'projectileLost', tick: 2, projId: 1, x: 0, y: 0 }, ctx)).toBeNull();
  });

  it('同じ相手への続けざまのダメージは1行にまとめる', () => {
    const m = new BattleLogModel();
    m.push(dmg(10, 0, 2, 40), ctx);
    m.push(dmg(14, 0, 2, 40), ctx);
    m.push(dmg(18, 0, 2, 50, 'weak'), ctx);
    expect(m.lines.map((l) => l.text)).toEqual(['ロッテ → 紫晶竜に 130ダメージ（×3）　クリティカル！']);
    // 別の相手・間に別の行が入ったら、新しい行
    m.push(dmg(20, 1, 2, 10), ctx);
    m.push({ type: 'heal', tick: 21, unitId: 0, sourceId: 1, amount: 30, hpAfter: 500, x: 0, y: 0 }, ctx);
    m.push(dmg(22, 1, 2, 10), ctx);
    expect(m.lines.map((l) => l.text)).toEqual([
      'ロッテ → 紫晶竜に 130ダメージ（×3）　クリティカル！',
      'ジーク → 紫晶竜に 10ダメージ',
      'ロッテが 30回復',
      'ジーク → 紫晶竜に 10ダメージ',
    ]);
  });

  it('同じコマの同じ発射は1行、古い行は上限で消える', () => {
    const m = new BattleLogModel();
    const fire = (tick: number): BattleEvent => ({ type: 'fire', tick, unitId: 0, weaponId: 'normal', x: 0, y: 0, angle: 0, power: 0, facing: 1 });
    m.push(fire(5), ctx);
    m.push(fire(5), ctx);
    expect(m.lines).toHaveLength(1);
    for (let i = 0; i < LOG_MAX_LINES + 10; i++) m.push({ type: 'turnStart', tick: i, unitId: 0, wind: 0, turn: i + 1 }, ctx);
    expect(m.lines).toHaveLength(LOG_MAX_LINES);
    expect(m.lines.at(-1)?.text).toContain(`ターン${LOG_MAX_LINES + 10}`);
  });
});
