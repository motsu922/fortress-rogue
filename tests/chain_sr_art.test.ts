import { existsSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { LINK_LOOK_IDS, linkFor } from '../src/data/links';
import { TANKS } from '../src/data/tanks';

describe('連鎖・変化（SR）の弾の絵', () => {
  it('SR のキャラは全員、連鎖の弾の絵があって、ファイルもある', () => {
    for (const t of Object.values(TANKS).filter((t) => t.rarity === 'SR' && !t.monster && !t.retired)) {
      const l = linkFor(t.id, t.base);
      expect(l?.look, t.id).toBeTruthy();
      expect(LINK_LOOK_IDS as readonly string[], t.id).toContain(l!.look!.proj);
    }
    for (const id of LINK_LOOK_IDS) expect(existsSync(`public/chain/proj_${id}.png`), id).toBe(true);
  });
});
