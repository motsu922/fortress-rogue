import { describe, expect, it } from 'vitest';
import { Rng } from '../src/core/rng';
import { newSave, sanitizeSave } from '../src/meta/collection';
import { pull, setPickup } from '../src/meta/gacha';

/** 選んだキャラが、同じレアリティの結果のうちどれだけを占めるか */
function share(id: 'sakura_miko' | 'magic_marksman' | 'rookie_guard', rarity: string): number {
  const s = newSave();
  s.gems = 1e9;
  setPickup(s, id);
  const rng = new Rng(7);
  let same = 0;
  let hit = 0;
  for (let i = 0; i < 600; i++) for (const r of pull(s, 'tank', 10, rng)!) if (r.rarity === rarity) {
    same++;
    if (r.id === id) hit++;
  }
  return hit / same;
}

describe('自分で選ぶピックアップ（DECISIONS 329）', () => {
  it('選んだキャラは、同じレアリティの約半分（R・SR・SSR）', () => {
    expect(share('rookie_guard', 'R')).toBeGreaterThan(0.45);
    expect(share('rookie_guard', 'R')).toBeLessThan(0.6);
    expect(share('sakura_miko', 'SR')).toBeGreaterThan(0.45);
    expect(share('sakura_miko', 'SR')).toBeLessThan(0.6);
    expect(share('magic_marksman', 'SSR')).toBeGreaterThan(0.4);
    expect(share('magic_marksman', 'SSR')).toBeLessThan(0.62);
  });
  it('敵専用は選べない・外せる・セーブに残る', () => {
    const s = newSave();
    expect(setPickup(s, 'abyss_summoner')).toBe(false);
    expect(s.pickup).toBeUndefined();
    expect(setPickup(s, 'sakura_miko')).toBe(true);
    expect(sanitizeSave(JSON.parse(JSON.stringify(s))).pickup).toBe('sakura_miko');
    expect(sanitizeSave({ ...JSON.parse(JSON.stringify(s)), pickup: 'abyss_summoner' }).pickup).toBeUndefined();
    setPickup(s, null);
    expect(s.pickup).toBeUndefined();
  });
});
