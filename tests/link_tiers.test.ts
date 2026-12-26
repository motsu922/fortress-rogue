import { describe, expect, it } from 'vitest';
import { LINK_TIER_NAME, applyLink } from '../src/data/links';
import { WEAPONS } from '../src/data/weapons';

describe('連鎖の段階と重ねがけ（DECISIONS 157）', () => {
  it('段階の名前は R＝付与・SR＝変化・SSR＝極（星の覚醒と紛れないよう改名。DECISIONS 390）', () => {
    expect(LINK_TIER_NAME).toEqual({ R: '付与', SR: '変化', SSR: '極' });
  });

  it('連鎖の火の海・吹雪は1ターンだけ（2ターン以上続く効果は連鎖にしない）', () => {
    expect(applyLink(WEAPONS.bullet.warhead, { kind: 'fire', value: 60 }).zone?.turns).toBe(1);
    expect(applyLink(WEAPONS.bullet.warhead, { kind: 'frost', value: 50 }).zone?.turns).toBe(1);
  });
});
