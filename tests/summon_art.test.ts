import { existsSync } from 'node:fs';
import { describe, expect, it } from 'vitest';

describe('召喚の演出の画像', () => {
  it('切り出した部品がそろっている（宝箱2種・結晶3種・ロゴ・バッジ・背景3種・隕石・小物）', () => {
    for (const f of ['chest_normal.png', 'chest_ssr.png', 'crystal_r.png', 'crystal_sr.png', 'crystal_ssr.png', 'logo_ssr.png', 'badge_new.png', 'bg_r.webp', 'bg_sr.webp', 'bg_ssr.webp', 'meteor.png', 'particles.png'])
      expect(existsSync(`public/summon/${f}`), f).toBe(true);
  });
});
