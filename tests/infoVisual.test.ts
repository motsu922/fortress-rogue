import { describe, expect, it } from 'vitest';
import { NODE_UI_ICON, fitScale, rateSegments, rowWidth, shortPct } from '../src/ui/infoVisual';
import { STORY_GEAR } from '../src/meta/drops';
import { existsSync } from 'node:fs';

describe('装備の割合の帯（DECISIONS 681）', () => {
  it('どの章でも幅の合計は帯の幅・0 でない割合は細くても見える・左から R→SR→SSR', () => {
    for (const r of STORY_GEAR) {
      const segs = rateSegments(r, 170);
      expect(segs.map((s) => s.rarity)).toEqual(['R', 'SR', 'SSR']);
      expect(segs.reduce((a, s) => a + s.w, 0)).toBe(170);
      for (const s of segs) expect(s.w).toBeGreaterThanOrEqual(8);
      segs.forEach((s, i) => expect(s.x).toBe(i ? segs[i - 1].x + segs[i - 1].w : 0));
      expect(segs[0].p + segs[1].p + segs[2].p).toBeCloseTo(1, 9);
    }
  });
  it('0% の段は出さない・おかしな値でもはみ出さない', () => {
    expect(rateSegments({ SR: 0, SSR: 0 }, 100)).toEqual([{ rarity: 'R', p: 1, x: 0, w: 100 }]);
    const segs = rateSegments({ SR: 0.9, SSR: 0.5 }, 100);
    expect(segs.reduce((a, s) => a + s.w, 0)).toBe(100);
    expect(segs.reduce((a, s) => a + s.p, 0)).toBeCloseTo(1, 9);
  });
  it('割合は短く', () => {
    expect(shortPct(0.005)).toBe('0.5%');
    expect(shortPct(0.955)).toBe('95.5%');
    expect(shortPct(0.12)).toBe('12%');
  });
});

describe('アイコンの対応', () => {
  // 起動時に読む絵（BootScene：icon_ui_{ID}.png・icon_menu_{ID}.png）がある ID か
  const has = (id: string) => existsSync(id.startsWith('menu:') ? `public/sprites/icons/icon_menu_${id.slice(5)}.png` : `public/sprites/icons/icon_ui_${id}.png`);
  it('遠征のマスもすべて', () => {
    for (const v of Object.values(NODE_UI_ICON)) expect(has(v)).toBe(true);
  });
});

describe('並べる幅', () => {
  it('rowWidth・fitScale', () => {
    expect(rowWidth([], 6)).toBe(0);
    expect(rowWidth([36, 36, 36], 6)).toBe(120);
    expect(fitScale(100, 200)).toBe(1);
    expect(fitScale(400, 200)).toBe(0.5);
  });
});
