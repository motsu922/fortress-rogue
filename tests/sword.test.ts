import { describe, expect, it } from 'vitest';
import { TANK_LIST } from '../src/data/tanks';

describe('騎士（特攻と突き飛ばし）', () => {
  it('ガチャ・編成に出る。忍者は廃止', () => {
    const ids = TANK_LIST.map((t) => t.id);
    expect(ids).toContain('guardian');
    expect(ids as string[]).not.toContain('swordsman'); // 騎士に統合
    expect(ids as string[]).not.toContain('ninja');
  });

});

describe('盗賊（近接）', () => {

  it('古い保存データの忍者は盗賊として引き継ぐ', async () => {
    const { sanitizeSave } = await import('../src/meta/collection');
    const s = sanitizeSave({ tanks: { ninja: 2 } });
    expect(s.tanks.phantom).toBe(1);
    expect(s.units.find((u) => u.tank === 'phantom')!.stars).toBe(4);
  });
});
