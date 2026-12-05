import { existsSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { BG_ART, bgLayerUrl, groundUrl } from '../src/data/backgroundArt';
import type { BackgroundThemeId } from '../src/data/stages';

describe('生成した絵の背景と地面', () => {
  it('BG_ART に書いたテーマは、変換した画像がある', () => {
    for (const [id, art] of Object.entries(BG_ART) as [BackgroundThemeId, (typeof BG_ART)[BackgroundThemeId]][]) {
      // 借りる絵（from）があれば、その絵のファイル（DECISIONS 241）
      if (art?.layers) expect(existsSync(`public/${bgLayerUrl(art.from ?? id, 'far')}`), id).toBe(true);
      if (art?.ground) {
        expect(existsSync(`public/${groundUrl(id)}`), id).toBe(true);
        expect(art.ground.grassTop, id).toBeGreaterThanOrEqual(0);
      }
    }
  });
});
